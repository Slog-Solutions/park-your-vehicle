import { describe, it, expect, beforeEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';

import transporter from '../../config/mail.config.js';
import agreementRoutes from '../../routes/agreement.routes.js';
import captainRoutes from '../../routes/captain.routes.js';
import Agreement from '../../models/Agreement.js';
import AgreementSettings from '../../models/AgreementSettings.js';
import ParkingSpace from '../../models/ParkingSpace.js';
import { settleTerminations } from '../../services/agreement.service.js';
import { createAdmin, createBuyer, createParkingSpace, createSeller, generateAccessToken } from '../helpers/testFactory.js';

// No real SMTP in tests: stub the transport the real mailer uses, so the real email HTML/attachments are exercised.
const sendMail = vi.fn().mockResolvedValue({ messageId: 'test' });
transporter.sendMail = sendMail;

const app = express();
app.use(express.json());
app.use('/api/agreements', agreementRoutes);
app.use('/api/captain', captainRoutes);

const bearer = (u) => ({ Authorization: `Bearer ${generateAccessToken(u)}` });
const COMPANY = {
  legalName: 'KIWI FOUNDATION',
  brandName: 'Park Your Vehicle',
  gstin: '05AAKCK1274H1ZK',
  registeredAddress: '12 Test Road, Dehradun, Uttarakhand',
  email: 'legal@example.com',
  phone: '',
  signatoryName: 'A. Signatory',
  signatoryTitle: 'Director',
  jurisdictionCity: 'Dehradun',
};

describe('Agreements (/api/agreements)', () => {
  let admin, hiredCaptain, unhiredCaptain, regionCaptain, owner, stranger, space;
  let templateId;

  const completeCompany = () => request(app).put('/api/agreements/settings').set(bearer(admin)).send({ company: COMPANY });
  const createDraft = (s = space, who = admin) =>
    request(app).post('/api/agreements/manage').set(bearer(who)).send({ spaceId: String(s._id), templateId });

  // A draft with all required details filled, ready to send.
  const readyDraft = async () => {
    await completeCompany();
    const res = await createDraft();
    expect(res.status).toBe(201);
    const id = res.body.agreement._id;
    const patch = await request(app)
      .patch(`/api/agreements/manage/${id}`)
      .set(bearer(admin))
      .send({ seller: { aadhaarName: 'Aryan Farswan', aadhaarLast4: '1234', address: 'Rajpur Road, Dehradun, Uttarakhand', gstin: '05ABCDE1234F1Z5', entityName: 'Aryan Parking' } });
    expect(patch.status).toBe(200);
    return id;
  };

  const sendIt = (id) => request(app).post(`/api/agreements/manage/${id}/send`).set(bearer(admin)).send({ note: 'Welcome' });

  const acceptBody = (version, over = {}) => ({
    version,
    aadhaarName: 'Aryan Farswan',
    aadhaarLast4: '1234',
    address: 'Rajpur Road, Dehradun, Uttarakhand',
    fatherName: 'R Farswan',
    signatureName: 'aryan  farswan',
    consent: true,
    ...over,
  });

  beforeEach(async () => {
    await Agreement.deleteMany({});
    await AgreementSettings.deleteMany({});
    sendMail.mockClear();
    const sfx = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    admin = await createAdmin({ email: `ag_admin_${sfx}@test.com` });
    hiredCaptain = await createBuyer({ email: `ag_cap_${sfx}@test.com`, isCaptain: true, isCaptainHired: true });
    unhiredCaptain = await createBuyer({ email: `ag_cap2_${sfx}@test.com`, isCaptain: true, isCaptainHired: false });
    regionCaptain = await createBuyer({ email: `ag_cap3_${sfx}@test.com`, isCaptain: true, isCaptainHired: true, region: 'mumbai' });
    owner = await createSeller({ email: `ag_owner_${sfx}@test.com` });
    stranger = await createSeller({ email: `ag_stranger_${sfx}@test.com` });
    // Seeds the built-in templates on first use, and re-seeds if a previous test's cleanup wiped them.
    const tpl = await request(app).get('/api/agreements/templates').set(bearer(admin));
    expect(tpl.status).toBe(200);
    templateId = tpl.body.templates.find((t) => t.slug === 'standard-12m')._id;
    space = await createParkingSpace(owner, { status: 'submitted', region: 'dehradun', parkingId: `PYV-T${Math.random().toString(36).slice(2, 7).toUpperCase()}` });
  });

  describe('access control', () => {
    it('blocks buyers and captains who are not hired; allows admins and hired captains', async () => {
      const buyer = await createBuyer();
      expect((await request(app).get('/api/agreements/manage').set(bearer(buyer))).status).toBe(403);
      expect((await request(app).get('/api/agreements/manage').set(bearer(unhiredCaptain))).status).toBe(403);
      expect((await request(app).get('/api/agreements/manage').set(bearer(hiredCaptain))).status).toBe(200);
      expect((await request(app).get('/api/agreements/manage').set(bearer(admin))).status).toBe(200);
      expect((await request(app).get('/api/agreements/manage')).status).toBe(401);
    });

    it('only an admin can edit the company profile', async () => {
      const res = await request(app).put('/api/agreements/settings').set(bearer(hiredCaptain)).send({ company: COMPANY });
      expect(res.status).toBe(403);
      expect((await completeCompany()).status).toBe(200);
    });

    it('region-bound captains cannot touch agreements outside their region', async () => {
      const id = (await createDraft()).body.agreement._id; // dehradun
      expect((await request(app).get(`/api/agreements/manage/${id}`).set(bearer(regionCaptain))).status).toBe(403);
      const other = await createParkingSpace(owner, { status: 'submitted', region: 'dehradun' });
      expect((await createDraft(other, regionCaptain)).status).toBe(403);
      const list = await request(app).get('/api/agreements/manage').set(bearer(regionCaptain));
      expect(list.body.items).toHaveLength(0);
    });
  });

  describe('templates', () => {
    it('ships 3 built-in templates that are read-only but can be duplicated and customised', async () => {
      const list = (await request(app).get('/api/agreements/templates').set(bearer(admin))).body.templates;
      expect(list.filter((t) => t.isSystem).map((t) => t.slug).sort()).toEqual(['registered-business-12m', 'standard-12m', 'trial-3m']);

      expect((await request(app).put(`/api/agreements/templates/${templateId}`).set(bearer(admin)).send({ name: 'x', clauses: [{ heading: 'a', body: 'b' }] })).status).toBe(403);
      expect((await request(app).delete(`/api/agreements/templates/${templateId}`).set(bearer(admin))).status).toBe(403);

      const dup = await request(app).post(`/api/agreements/templates/${templateId}/duplicate`).set(bearer(admin));
      expect(dup.status).toBe(201);
      expect(dup.body.template.isSystem).toBe(false);

      const edit = await request(app)
        .put(`/api/agreements/templates/${dup.body.template._id}`)
        .set(bearer(admin))
        .send({ name: 'My terms', defaults: { termMonths: 6, noticePeriodDays: 45 }, clauses: [{ heading: 'Hello', body: 'Dear {{seller.aadhaarName}}, welcome to {{company.brandName}}.' }] });
      expect(edit.status).toBe(200);
      expect(edit.body.template.defaults.noticePeriodDays).toBe(45);
      expect((await request(app).delete(`/api/agreements/templates/${dup.body.template._id}`).set(bearer(admin))).status).toBe(200);
    });

    it('rejects unknown or malformed placeholders', async () => {
      const bad = await request(app).post('/api/agreements/templates').set(bearer(admin)).send({ name: 'T', clauses: [{ heading: 'h', body: 'PAN {{seller.pan}}' }] });
      expect(bad.status).toBe(400);
      expect(bad.body.message).toMatch(/seller\.pan/);
      const malformed = await request(app).post('/api/agreements/templates').set(bearer(admin)).send({ name: 'T', clauses: [{ heading: 'h', body: 'Hi {{ seller }}' }] });
      expect(malformed.status).toBe(400);
    });
  });

  describe('drafting', () => {
    it('creates a draft prefilled with commercial terms and company snapshot, one live agreement per space', async () => {
      await completeCompany();
      const res = await createDraft();
      expect(res.status).toBe(201);
      const a = res.body.agreement;
      expect(a.status).toBe('draft');
      expect(a.number).toMatch(/^PYV-AGR-\d{4}-[A-Z0-9]{6}$/);
      expect(a.terms).toMatchObject({ termMonths: 12, noticePeriodDays: 30 });
      expect(a.company.legalName).toBe('KIWI FOUNDATION');
      expect(a.commercial.commission).toBeTruthy();
      expect(a.seller.aadhaarName).toBeTruthy(); // prefilled from the owner's account
      expect(a.rendered.clauses.length).toBeGreaterThan(5);
      expect(a.rendered.context['seller.aadhaarName']).toBeTruthy();

      expect((await createDraft()).status).toBe(409);
    });

    it('validates edits and never stores more than the last 4 Aadhaar digits', async () => {
      const id = (await createDraft()).body.agreement._id;
      const patch = (seller) => request(app).patch(`/api/agreements/manage/${id}`).set(bearer(admin)).send({ seller });
      expect((await patch({ aadhaarLast4: '123456789012' })).status).toBe(400);
      expect((await patch({ aadhaarName: 'आर्यन' })).status).toBe(400);
      expect((await patch({ aadhaarName: 'Aryan Farswan', aadhaarLast4: '9876' })).status).toBe(200);
      expect((await request(app).patch(`/api/agreements/manage/${id}`).set(bearer(admin)).send({ terms: { termMonths: 500 } })).status).toBe(400);
      const doc = await Agreement.findById(id).lean();
      expect(doc.seller.aadhaarLast4).toBe('9876');
      expect(JSON.stringify(doc)).not.toContain('123456789012'); // the rejected full number is nowhere in the record
    });

    it('lists eligible spaces and hides ones that already have an agreement', async () => {
      const before = await request(app).get('/api/agreements/eligible-spaces').set(bearer(admin));
      expect(before.body.spaces.map((s) => s._id)).toContain(String(space._id));
      await createDraft();
      const after = await request(app).get('/api/agreements/eligible-spaces').set(bearer(admin));
      expect(after.body.spaces.map((s) => s._id)).not.toContain(String(space._id));
    });
  });

  describe('sending', () => {
    it('refuses to send while the company profile is incomplete', async () => {
      const id = (await createDraft()).body.agreement._id;
      const res = await sendIt(id);
      expect(res.status).toBe(422);
      expect(res.body.message).toMatch(/Company profile/);
      expect(sendMail).not.toHaveBeenCalled();
    });

    it('refuses to send while required partner details are empty', async () => {
      await completeCompany();
      const id = (await createDraft()).body.agreement._id;
      await request(app).patch(`/api/agreements/manage/${id}`).set(bearer(admin)).send({ seller: { aadhaarName: '', address: '' } });
      const res = await sendIt(id);
      expect(res.status).toBe(422);
      expect(res.body.missing).toEqual(expect.arrayContaining(['Partner name (as per Aadhaar)', 'Partner address']));
    });

    it("emails the owner's ACCOUNT address (not the editable proforma email) with the PDF and locks the draft", async () => {
      const id = await readyDraft();
      await request(app).patch(`/api/agreements/manage/${id}`).set(bearer(admin)).send({ seller: { phone: '999' } });
      await Agreement.updateOne({ _id: id }, { $set: { 'seller.email': 'attacker@evil.test' } });

      const res = await sendIt(id);
      expect(res.status).toBe(200);
      expect(res.body.agreement.status).toBe('sent');
      expect(sendMail).toHaveBeenCalledTimes(1);
      const mail = sendMail.mock.calls[0][0];
      expect(mail.to).toBe(owner.email);
      expect(mail.to).not.toBe('attacker@evil.test');
      expect(mail.subject).toMatch(/Action required/);
      expect(mail.html).toContain(`/agreements/${id}`);
      expect(mail.html).toContain('Welcome');
      const pdf = mail.attachments[0].content;
      expect(Buffer.isBuffer(pdf)).toBe(true);
      expect(pdf.subarray(0, 4).toString()).toBe('%PDF');

      // locked
      expect((await request(app).patch(`/api/agreements/manage/${id}`).set(bearer(admin)).send({ title: 'sneaky' })).status).toBe(409);
      expect((await request(app).delete(`/api/agreements/manage/${id}`).set(bearer(admin))).status).toBe(409);
    });

    it('keeps the draft as a draft when the email fails', async () => {
      const id = await readyDraft();
      sendMail.mockRejectedValueOnce(new Error('smtp down'));
      const res = await sendIt(id);
      expect(res.status).toBe(502);
      expect((await Agreement.findById(id)).status).toBe('draft');
      expect((await Agreement.findById(id)).delivery.lastError).toMatch(/smtp down/);
    });

    it('escapes user-controlled text in the email', async () => {
      const id = await readyDraft();
      await request(app).post(`/api/agreements/manage/${id}/send`).set(bearer(admin)).send({ note: '<script>alert(1)</script>' });
      const html = sendMail.mock.calls[0][0].html;
      expect(html).not.toContain('<script>');
      expect(html).toContain('&lt;script&gt;');
    });

    it('caps the number of resends', async () => {
      const id = await readyDraft();
      for (let i = 0; i < 10; i++) expect((await sendIt(id)).status).toBe(200);
      expect((await sendIt(id)).status).toBe(429);
    });
  });

  describe('seller side', () => {
    it('never exposes drafts, and never exposes agreements to other users', async () => {
      const id = await readyDraft();
      expect((await request(app).get(`/api/agreements/my/${id}`).set(bearer(owner))).status).toBe(404);
      expect((await request(app).get(`/api/agreements/my/by-space/${space._id}`).set(bearer(owner))).body.agreement).toBeNull();
      expect((await request(app).get('/api/agreements/mine').set(bearer(owner))).body.agreements).toHaveLength(0);

      await sendIt(id);
      expect((await request(app).get(`/api/agreements/my/${id}`).set(bearer(stranger))).status).toBe(404);
      expect((await request(app).get(`/api/agreements/my/${id}/pdf`).set(bearer(stranger))).status).toBe(404);
      expect((await request(app).get('/api/agreements/mine').set(bearer(stranger))).body.agreements).toHaveLength(0);

      const mine = await request(app).get(`/api/agreements/my/${id}`).set(bearer(owner));
      expect(mine.status).toBe(200);
      expect(mine.body.agreement.history).toBeUndefined();
      expect(mine.body.agreement.createdBy).toBeUndefined();
      expect(mine.body.agreement.delivery.sentTo).toBeUndefined();
      expect((await Agreement.findById(id)).delivery.viewedAt).toBeTruthy();
    });

    it('serves the PDF to the owner', async () => {
      const id = await readyDraft();
      await sendIt(id);
      const res = await request(app).get(`/api/agreements/my/${id}/pdf`).set(bearer(owner)).buffer(true).parse((r, cb) => {
        const chunks = [];
        r.on('data', (c) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      });
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/application\/pdf/);
      expect(res.body.subarray(0, 4).toString()).toBe('%PDF');
    });

    it('validates the proforma before accepting', async () => {
      const id = await readyDraft();
      await sendIt(id);
      const v = (await Agreement.findById(id)).version;
      const accept = (body) => request(app).post(`/api/agreements/my/${id}/accept`).set(bearer(owner)).send(body);

      expect((await accept(acceptBody(v + 1))).status).toBe(409); // stale version
      expect((await accept(acceptBody(v, { consent: false }))).status).toBe(400);
      expect((await accept(acceptBody(v, { aadhaarLast4: '12' }))).status).toBe(400);
      expect((await accept(acceptBody(v, { aadhaarName: 'A1' }))).status).toBe(400);
      expect((await accept(acceptBody(v, { address: 'short' }))).status).toBe(400);
      const mismatch = await accept(acceptBody(v, { signatureName: 'Someone Else' }));
      expect(mismatch.status).toBe(400);
      expect(mismatch.body.message).toMatch(/signature/i);
      expect((await accept(acceptBody(v, { aadhaarLast4: '1234', version: undefined }))).status).toBe(409);
      expect((await Agreement.findById(id)).status).toBe('sent');
      expect((await request(app).post(`/api/agreements/my/${id}/accept`).set(bearer(stranger)).send(acceptBody(v))).status).toBe(404);
    });

    it('accepts with a typed signature, records evidence, starts the term and emails the signed copy', async () => {
      const id = await readyDraft();
      await sendIt(id);
      const v = (await Agreement.findById(id)).version;
      const res = await request(app).post(`/api/agreements/my/${id}/accept`).set(bearer(owner)).set('User-Agent', 'vitest').send(acceptBody(v, { aadhaarName: 'Aryan  Farswan', address: 'New Address, Rajpur Road, Dehradun' }));
      expect(res.status).toBe(200);
      const a = res.body.agreement;
      expect(a.status).toBe('accepted');
      expect(a.seller.aadhaarName).toBe('Aryan Farswan');
      expect(a.rendered.clauses.map((c) => c.body).join(' ')).toContain('New Address, Rajpur Road, Dehradun');
      expect(a.acceptance.userAgent).toBeUndefined();

      const doc = await Agreement.findById(id).lean();
      expect(doc.acceptance.hash).toMatch(/^[a-f0-9]{64}$/);
      expect(doc.acceptance.userAgent).toBe('vitest');
      expect(doc.acceptance.ip).toBeTruthy();
      const months = (new Date(doc.terms.endDate).getFullYear() - new Date(doc.terms.startDate).getFullYear()) * 12 + new Date(doc.terms.endDate).getMonth() - new Date(doc.terms.startDate).getMonth();
      expect(months).toBe(12);
      expect(doc.history.map((h) => h.action)).toEqual(expect.arrayContaining(['draft_created', 'sent', 'accepted']));

      await new Promise((r) => setTimeout(r, 200)); // acceptance mail is fire-and-forget
      expect(sendMail).toHaveBeenCalledTimes(2); // review mail + signed copy
      const signed = sendMail.mock.calls[1][0];
      expect(signed.to).toBe(owner.email);
      expect(signed.cc).toBe(admin.email); // the captain/admin who issued it
      expect(signed.attachments[0].filename).toMatch(/-signed\.pdf$/);

      // cannot accept twice
      expect((await request(app).post(`/api/agreements/my/${id}/accept`).set(bearer(owner)).send(acceptBody(v))).status).toBe(409);
    });

    it('lets exactly one of two simultaneous acceptances win', async () => {
      const id = await readyDraft();
      await sendIt(id);
      const v = (await Agreement.findById(id)).version;
      const go = () => request(app).post(`/api/agreements/my/${id}/accept`).set(bearer(owner)).send(acceptBody(v));
      const results = await Promise.all([go(), go(), go()]);
      expect(results.filter((r) => r.status === 200)).toHaveLength(1);
      expect(results.filter((r) => r.status === 409)).toHaveLength(2);
    });

    it('declining returns it to the captain, who can withdraw, edit and resend (version bumps invalidate old tabs)', async () => {
      const id = await readyDraft();
      await sendIt(id);
      const v = (await Agreement.findById(id)).version;
      const dec = await request(app).post(`/api/agreements/my/${id}/decline`).set(bearer(owner)).send({ reason: 'notice too long' });
      expect(dec.status).toBe(200);
      expect(dec.body.agreement.status).toBe('declined');
      expect((await Agreement.findById(id)).liveSpaceKey).toBeUndefined();

      const wd = await request(app).post(`/api/agreements/manage/${id}/withdraw`).set(bearer(admin));
      expect(wd.status).toBe(200);
      expect(wd.body.agreement.status).toBe('draft');
      expect(wd.body.agreement.version).toBeGreaterThan(v);
      expect((await request(app).get(`/api/agreements/my/${id}`).set(bearer(owner))).status).toBe(404); // draft again => hidden

      await request(app).patch(`/api/agreements/manage/${id}`).set(bearer(admin)).send({ terms: { noticePeriodDays: 15 } });
      expect((await sendIt(id)).status).toBe(200);
      const now = (await Agreement.findById(id)).version;
      expect((await request(app).post(`/api/agreements/my/${id}/accept`).set(bearer(owner)).send(acceptBody(v))).status).toBe(409); // old version
      expect((await request(app).post(`/api/agreements/my/${id}/accept`).set(bearer(owner)).send(acceptBody(now))).status).toBe(200);
    });
  });

  describe('notice period and termination', () => {
    const acceptedAgreement = async () => {
      const id = await readyDraft();
      await sendIt(id);
      const v = (await Agreement.findById(id)).version;
      await request(app).post(`/api/agreements/my/${id}/accept`).set(bearer(owner)).send(acceptBody(v));
      return id;
    };

    it('only the owner can serve notice, only once, and only on an accepted agreement', async () => {
      const id = await readyDraft();
      await sendIt(id);
      expect((await request(app).post(`/api/agreements/my/${id}/notice`).set(bearer(owner)).send({})).status).toBe(409); // not accepted yet

      const v = (await Agreement.findById(id)).version;
      await request(app).post(`/api/agreements/my/${id}/accept`).set(bearer(owner)).send(acceptBody(v));
      expect((await request(app).post(`/api/agreements/my/${id}/notice`).set(bearer(stranger)).send({})).status).toBe(404);

      const res = await request(app).post(`/api/agreements/my/${id}/notice`).set(bearer(owner)).send({ reason: 'relocating' });
      expect(res.status).toBe(200);
      expect(res.body.agreement.status).toBe('notice_given');
      const days = (new Date(res.body.agreement.notice.effectiveAt) - new Date(res.body.agreement.notice.givenAt)) / 86400000;
      expect(Math.round(days)).toBe(30);
      expect((await request(app).post(`/api/agreements/my/${id}/notice`).set(bearer(owner)).send({})).status).toBe(409);
    });

    it('keeps the space live during the notice period and takes it offline afterwards', async () => {
      const id = await acceptedAgreement();
      await request(app).post(`/api/agreements/my/${id}/notice`).set(bearer(owner)).send({});

      expect(await settleTerminations()).toBe(0);
      expect((await ParkingSpace.findById(space._id)).isOnline).toBe(true);
      expect((await Agreement.findById(id)).status).toBe('notice_given');

      await Agreement.updateOne({ _id: id }, { $set: { 'notice.effectiveAt': new Date(Date.now() - 1000) } });
      expect(await settleTerminations()).toBe(1);
      const a = await Agreement.findById(id);
      expect(a.status).toBe('terminated');
      expect(a.liveSpaceKey).toBeUndefined();
      const s = await ParkingSpace.findById(space._id);
      expect(s.isOnline).toBe(false);
      expect(s.status).toBe('inactive');

      // a new agreement may now be created for the space
      expect((await createDraft()).status).toBe(201);
    });
  });

  describe('pending requests and regions', () => {
    const dehradun = { street: 'Rajpur Rd', city: 'Dehradun', state: 'Uttarakhand', zipCode: '248001', country: 'India' };
    let pending, elsewhere, dehradunCaptain;

    beforeEach(async () => {
      // Nothing in the app sets space.region, so these have only an address — like real new requests.
      pending = await createParkingSpace(owner, { title: 'Pending Dehradun', status: 'pending', address: dehradun });
      elsewhere = await createParkingSpace(owner, { title: 'Pending Pune', status: 'pending', address: { ...dehradun, city: 'Pune', state: 'Maharashtra' } });
      dehradunCaptain = await createBuyer({ email: `ag_dd_${Date.now()}@test.com`, isCaptain: true, isCaptainHired: true, region: 'dehradun' });
    });

    it('a region-bound captain sees pending spaces whose address is in their region (the reported bug)', async () => {
      const list = await request(app).get('/api/captain/parkingspaces?status=pending').set(bearer(dehradunCaptain));
      expect(list.status).toBe(200);
      const titles = list.body.spaces.map((s) => s.title);
      expect(titles).toContain('Pending Dehradun');
      expect(titles).not.toContain('Pending Pune');
    });

    it('an explicit space.region still wins over the address', async () => {
      const tagged = await createParkingSpace(owner, { title: 'Tagged', status: 'pending', region: 'mumbai', address: dehradun });
      const list = await request(app).get('/api/captain/parkingspaces?status=pending').set(bearer(dehradunCaptain));
      expect(list.body.spaces.map((s) => s.title)).not.toContain('Tagged');
      expect(String(tagged._id)).toBeTruthy();
    });

    it('admins are never region-restricted, even when they have a region set', async () => {
      const regionAdmin = await createAdmin({ email: `ag_ra_${Date.now()}@test.com`, isCaptain: true, region: 'dehradun' });
      const list = await request(app).get('/api/captain/parkingspaces?status=pending').set(bearer(regionAdmin));
      const titles = list.body.spaces.map((s) => s.title);
      expect(titles).toContain('Pending Dehradun');
      expect(titles).toContain('Pending Pune');
    });

    it('region-bound captains can review spaces in their city but not elsewhere', async () => {
      const ok = await request(app).patch(`/api/captain/parkingspaces/${pending._id}/status`).set(bearer(dehradunCaptain)).send({ status: 'rejected' });
      expect(ok.status).toBe(200);
      const no = await request(app).patch(`/api/captain/parkingspaces/${elsewhere._id}/status`).set(bearer(dehradunCaptain)).send({ status: 'rejected' });
      expect(no.status).toBe(403);
    });

    it('lets the captain create and send an agreement for a PENDING request, scoped to their region', async () => {
      await completeCompany();
      const el = await request(app).get('/api/agreements/eligible-spaces').set(bearer(dehradunCaptain));
      const ids = el.body.spaces.map((s) => s._id);
      expect(ids).toContain(String(pending._id));
      expect(ids).not.toContain(String(elsewhere._id));
      expect(el.body.spaces.find((s) => s._id === String(pending._id)).status).toBe('pending');

      expect((await createDraft(elsewhere, dehradunCaptain)).status).toBe(403);
      const created = await createDraft(pending, dehradunCaptain);
      expect(created.status).toBe(201);
      const id = created.body.agreement._id;

      const by = await request(app).get(`/api/agreements/manage/by-space/${pending._id}`).set(bearer(dehradunCaptain));
      expect(by.body.agreement).toMatchObject({ status: 'draft' });
      expect((await request(app).get(`/api/agreements/manage/by-space/${elsewhere._id}`).set(bearer(dehradunCaptain))).status).toBe(403);
      expect((await request(app).get(`/api/agreements/manage/${id}`).set(bearer(dehradunCaptain))).status).toBe(200);
      expect((await request(app).get(`/api/agreements/manage/${id}`).set(bearer(regionCaptain))).status).toBe(403); // mumbai captain

      await request(app).patch(`/api/agreements/manage/${id}`).set(bearer(dehradunCaptain)).send({ seller: { aadhaarName: 'Aryan Farswan', aadhaarLast4: '1234', address: 'Rajpur Road, Dehradun, Uttarakhand', gstin: 'x', entityName: 'y' } });
      const sent = await request(app).post(`/api/agreements/manage/${id}/send`).set(bearer(dehradunCaptain)).send({});
      expect(sent.status).toBe(200);
      expect(sendMail.mock.calls[0][0].html).not.toContain('has been approved');

      // the space is still pending — the seller can accept before approval
      const v = (await Agreement.findById(id)).version;
      const acc = await request(app).post(`/api/agreements/my/${id}/accept`).set(bearer(owner)).send(acceptBody(v));
      expect(acc.status).toBe(200);
      expect((await ParkingSpace.findById(pending._id)).status).toBe('pending');
    });

    it('approving a space that already has an agreement keeps that agreement (no duplicate draft)', async () => {
      await createDraft(pending, admin);
      const res = await request(app).patch(`/api/captain/parkingspaces/${pending._id}/status`).set(bearer(hiredCaptain)).send({ status: 'submitted' });
      expect(res.status).toBe(200);
      expect(res.body.agreement).toBeNull();
      expect(await Agreement.countDocuments({ space: pending._id })).toBe(1);
    });
  });

  describe('auto-draft on approval', () => {
    it('creates a draft from the standard template, and never throws if one already exists', async () => {
      const { createDraftOnApproval } = await import('../../services/agreement.service.js');
      const first = await createDraftOnApproval({ space, createdBy: admin._id });
      expect(first.status).toBe('draft');
      expect(first.template.name).toMatch(/Standard Partner Agreement/);
      expect(await createDraftOnApproval({ space, createdBy: admin._id })).toBeNull();
    });
  });
});
