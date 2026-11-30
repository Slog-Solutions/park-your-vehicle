import express from 'express';
import mongoose from 'mongoose';
import { protect, adminOnly, adminOrHiredCaptain } from '../middlewares/auth.js';
import Agreement, { LIVE_STATUSES } from '../models/Agreement.js';
import AgreementTemplate from '../models/AgreementTemplate.js';
import ParkingSpace from '../models/ParkingSpace.js';
import User from '../models/User.js';
import {
  AGREEMENT_VARIABLES,
  AgreementError,
  createDraft,
  documentHash,
  ensureSystemTemplates,
  findUnknownPlaceholders,
  getSettings,
  hasMalformedPlaceholders,
  missingRequired,
  renderAgreement,
  settingsMissing,
  settleTerminations,
  toView,
} from '../services/agreement.service.js';
import { normRegion, spaceInRegion, spaceRegionClause } from '../utils/captainRegion.js';
import { generateAgreementPdf } from '../utils/generateAgreementPdf.js';
import { sendAgreementAccepted, sendAgreementForReview, sellerAgreementLink } from '../utils/agreementMailer.js';
import { logger } from '../utils/logger.js';

const router = express.Router();

const MAX_SENDS = 10;
const MAX_CLAUSES = 40;
const isId = (id) => mongoose.Types.ObjectId.isValid(id);
const str = (v, max) => String(v ?? '').trim().slice(0, max);
const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();

const wrap = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    if (err instanceof AgreementError) return res.status(err.status).json({ message: err.message });
    if (err?.code === 11000) return res.status(409).json({ message: 'Another agreement already exists for this space.' });
    if (err?.name === 'ValidationError') return res.status(400).json({ message: err.message });
    logger.error(`[agreements] ${req.method} ${req.originalUrl}:`, err);
    res.status(500).json({ message: 'Server error' });
  }
};

// Staff = admins or captains who have been hired. Region-bound staff only see their region.
const staff = [protect, adminOrHiredCaptain];
const staffRegion = (req) => (req.user.isAdmin ? '' : normRegion(req.user.region));
const agreementScope = (req) => (staffRegion(req) ? { regionKeys: staffRegion(req) } : {});
const canAccess = (req, a) => !staffRegion(req) || (a.regionKeys || []).includes(staffRegion(req));
const notOperator = (req, res) => {
  if (req.operator) {
    res.status(403).json({ message: 'Operators cannot act on agreements' });
    return false;
  }
  return true;
};

// ───────────────────────── validation ─────────────────────────
const cleanClauses = (clauses) => {
  if (!Array.isArray(clauses)) throw new AgreementError('clauses must be a list');
  if (clauses.length === 0) throw new AgreementError('Add at least one clause');
  if (clauses.length > MAX_CLAUSES) throw new AgreementError(`At most ${MAX_CLAUSES} clauses are allowed`);
  const out = clauses
    .map((c) => ({ heading: str(c?.heading, 200), body: str(c?.body, 6000) }))
    .filter((c) => c.heading || c.body);
  if (out.length === 0) throw new AgreementError('Add at least one clause');
  const unknown = findUnknownPlaceholders(out);
  if (unknown.length) throw new AgreementError(`Unknown placeholder(s): ${unknown.map((k) => `{{${k}}}`).join(', ')}`);
  if (hasMalformedPlaceholders(out)) throw new AgreementError('A placeholder is malformed. Use the format {{group.name}}.');
  return out;
};

const cleanNumber = (v, min, max, label) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new AgreementError(`${label} must be between ${min} and ${max}`);
  return Math.floor(n);
};

// Latin letters only: the PDF uses built-in fonts, and Aadhaar carries an English rendering of the name.
const NAME_RE = /^[A-Za-z][A-Za-z .'-]{2,99}$/;

// ───────────────────────── meta / settings (staff) ─────────────────────────
router.get('/meta', ...staff, wrap(async (req, res) => {
  const settings = await getSettings();
  res.json({
    variables: AGREEMENT_VARIABLES,
    company: settings.company,
    settingsMissing: settingsMissing(settings.company),
    canEditSettings: Boolean(req.user.isAdmin),
  });
}));

router.put('/settings', protect, adminOnly, wrap(async (req, res) => {
  const b = req.body?.company || {};
  const email = str(b.email, 200).toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AgreementError('Company email is not valid');
  const settings = await getSettings();
  settings.company = {
    legalName: str(b.legalName, 200),
    brandName: str(b.brandName, 100) || 'Park Your Vehicle',
    gstin: str(b.gstin, 20).toUpperCase(),
    registeredAddress: str(b.registeredAddress, 500),
    email,
    phone: str(b.phone, 30),
    signatoryName: str(b.signatoryName, 100),
    signatoryTitle: str(b.signatoryTitle, 100) || 'Authorised Signatory',
    jurisdictionCity: str(b.jurisdictionCity, 100),
  };
  settings.updatedBy = req.user._id;
  await settings.save();
  res.json({ company: settings.company, settingsMissing: settingsMissing(settings.company) });
}));

// ───────────────────────── templates (staff) ─────────────────────────
router.get('/templates', ...staff, wrap(async (_req, res) => {
  await ensureSystemTemplates();
  const templates = await AgreementTemplate.find({ isActive: true }).sort({ isSystem: -1, createdAt: 1 }).lean();
  res.json({ templates });
}));

const templatePayload = (b) => ({
  name: str(b.name, 150),
  description: str(b.description, 500),
  defaults: {
    termMonths: cleanNumber(b.defaults?.termMonths ?? 12, 1, 120, 'Term (months)'),
    noticePeriodDays: cleanNumber(b.defaults?.noticePeriodDays ?? 30, 0, 365, 'Notice period (days)'),
  },
  clauses: cleanClauses(b.clauses),
});

router.post('/templates', ...staff, wrap(async (req, res) => {
  const p = templatePayload(req.body || {});
  if (!p.name) throw new AgreementError('Template name is required');
  const t = await AgreementTemplate.create({ ...p, createdBy: req.user._id, updatedBy: req.user._id });
  res.status(201).json({ template: t });
}));

router.post('/templates/:id/duplicate', ...staff, wrap(async (req, res) => {
  if (!isId(req.params.id)) throw new AgreementError('Invalid id');
  const src = await AgreementTemplate.findById(req.params.id).lean();
  if (!src) throw new AgreementError('Template not found', 404);
  const t = await AgreementTemplate.create({
    name: `${src.name} (copy)`.slice(0, 150),
    description: src.description,
    defaults: src.defaults,
    clauses: src.clauses,
    forkedFrom: src._id,
    createdBy: req.user._id,
    updatedBy: req.user._id,
  });
  res.status(201).json({ template: t });
}));

router.put('/templates/:id', ...staff, wrap(async (req, res) => {
  if (!isId(req.params.id)) throw new AgreementError('Invalid id');
  const t = await AgreementTemplate.findById(req.params.id);
  if (!t) throw new AgreementError('Template not found', 404);
  if (t.isSystem) throw new AgreementError('Built-in templates are read-only. Duplicate it to customise.', 403);
  const p = templatePayload(req.body || {});
  if (!p.name) throw new AgreementError('Template name is required');
  Object.assign(t, p, { updatedBy: req.user._id });
  t.version += 1;
  await t.save();
  res.json({ template: t });
}));

router.delete('/templates/:id', ...staff, wrap(async (req, res) => {
  if (!isId(req.params.id)) throw new AgreementError('Invalid id');
  const t = await AgreementTemplate.findById(req.params.id);
  if (!t) throw new AgreementError('Template not found', 404);
  if (t.isSystem) throw new AgreementError('Built-in templates cannot be deleted', 403);
  await t.deleteOne();
  res.json({ ok: true });
}));

// ───────────────────────── agreements (staff) ─────────────────────────
router.get('/manage', ...staff, wrap(async (req, res) => {
  await settleTerminations();
  const scope = agreementScope(req);
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20));
  const filter = { ...scope };
  if (req.query.status && req.query.status !== 'all') filter.status = String(req.query.status);
  if (req.query.q) {
    const rx = new RegExp(escapeRegExp(String(req.query.q).trim().slice(0, 60)), 'i');
    filter.$or = [{ number: rx }, { 'seller.aadhaarName': rx }, { 'spaceSnapshot.title': rx }, { 'spaceSnapshot.parkingId': rx }];
  }

  const [items, total, counts] = await Promise.all([
    Agreement.find(filter)
      .select('number status version title seller.aadhaarName spaceSnapshot terms delivery.sentAt delivery.viewedAt acceptance.at notice template.name updatedAt createdAt')
      .sort({ updatedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Agreement.countDocuments(filter),
    Agreement.aggregate([{ $match: scope }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
  ]);
  res.json({ items, total, page, pages: Math.ceil(total / limit), counts: Object.fromEntries(counts.map((c) => [c._id, c.n])) });
}));

// Spaces an agreement can be prepared for: every request that is still alive — pending ones included,
// because the agreement is sent when the seller asks, not only after approval.
router.get('/eligible-spaces', ...staff, wrap(async (req, res) => {
  const taken = await Agreement.distinct('space', { status: { $in: LIVE_STATUSES } });
  const and = [];
  const region = spaceRegionClause(staffRegion(req));
  if (region) and.push(region);
  if (req.query.q) {
    const rx = new RegExp(escapeRegExp(String(req.query.q).trim().slice(0, 60)), 'i');
    and.push({ $or: [{ title: rx }, { parkingId: rx }] });
  }
  const filter = {
    _id: { $nin: taken },
    status: { $in: ['pending', 'submitted', 'approved', 'active'] },
    isDeleted: { $ne: true },
    ...(and.length ? { $and: and } : {}),
  };
  const spaces = await ParkingSpace.find(filter)
    .select('title parkingId address totalSpots owner status createdAt')
    .populate('owner', 'name email')
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  res.json({ spaces });
}));

// Latest agreement for one space (used by the captain's space review screen).
router.get('/manage/by-space/:spaceId', ...staff, wrap(async (req, res) => {
  if (!isId(req.params.spaceId)) throw new AgreementError('Invalid id');
  const space = await ParkingSpace.findById(req.params.spaceId).select('region address').lean();
  if (!space) throw new AgreementError('Parking space not found', 404);
  if (!spaceInRegion(staffRegion(req), space)) throw new AgreementError('This space is outside your region', 403);
  const agreement = await Agreement.findOne({ space: req.params.spaceId })
    .select('number status title terms delivery.sentAt delivery.viewedAt')
    .sort({ createdAt: -1 })
    .lean();
  res.json({ agreement: agreement || null });
}));

router.post('/manage', ...staff, wrap(async (req, res) => {
  const { spaceId, templateId } = req.body || {};
  if (!isId(spaceId) || !isId(templateId)) throw new AgreementError('spaceId and templateId are required');
  await ensureSystemTemplates();
  const [space, template] = await Promise.all([
    ParkingSpace.findById(spaceId).populate('owner').lean(),
    AgreementTemplate.findOne({ _id: templateId, isActive: true }),
  ]);
  if (!space || space.isDeleted) throw new AgreementError('Parking space not found', 404);
  if (!template) throw new AgreementError('Template not found', 404);
  if (!spaceInRegion(staffRegion(req), space)) throw new AgreementError('This space is outside your region', 403);
  const draft = await createDraft({ space, template, createdBy: req.user._id });
  res.status(201).json({ agreement: toView(draft) });
}));

const loadStaff = async (req) => {
  if (!isId(req.params.id)) throw new AgreementError('Invalid id');
  const a = await Agreement.findById(req.params.id);
  if (!a) throw new AgreementError('Agreement not found', 404);
  if (!canAccess(req, a)) throw new AgreementError('This agreement is outside your region', 403);
  return a;
};

router.get('/manage/:id', ...staff, wrap(async (req, res) => {
  const a = await loadStaff(req);
  const view = toView(a);
  // Show who the document will be emailed to (the owner's account email).
  view.owner = await User.findById(a.owner).select('name email').lean();
  res.json({ agreement: view });
}));

router.patch('/manage/:id', ...staff, wrap(async (req, res) => {
  const a = await loadStaff(req);
  if (a.status !== 'draft') throw new AgreementError('Only drafts can be edited. Withdraw the agreement first.', 409);
  const b = req.body || {};

  if (b.title !== undefined) a.title = str(b.title, 200) || a.title;
  if (b.terms) {
    if (b.terms.termMonths !== undefined) a.terms.termMonths = cleanNumber(b.terms.termMonths, 1, 120, 'Term (months)');
    if (b.terms.noticePeriodDays !== undefined) a.terms.noticePeriodDays = cleanNumber(b.terms.noticePeriodDays, 0, 365, 'Notice period (days)');
  }
  if (b.clauses !== undefined) a.clauses = cleanClauses(b.clauses);
  if (b.commercial) {
    for (const k of ['commission', 'settlementCycle', 'holdPeriod', 'minWithdrawal', 'gst', 'lateExit']) {
      if (b.commercial[k] !== undefined) a.commercial[k] = str(b.commercial[k], 400);
    }
  }
  if (b.seller) {
    const s = b.seller;
    if (s.aadhaarName !== undefined) {
      const name = str(s.aadhaarName, 100);
      if (name && !NAME_RE.test(name)) throw new AgreementError('Name must use English letters, spaces, dots or hyphens only (as printed on Aadhaar)');
      a.seller.aadhaarName = name;
    }
    if (s.aadhaarLast4 !== undefined) {
      const v = String(s.aadhaarLast4 || '').trim();
      if (v && !/^\d{4}$/.test(v)) throw new AgreementError('Aadhaar last 4 digits must be exactly 4 digits');
      a.seller.aadhaarLast4 = v || undefined;
    }
    for (const [k, max] of [['fatherName', 100], ['address', 400], ['phone', 30], ['businessType', 50], ['gstin', 20], ['entityName', 200]]) {
      if (s[k] !== undefined) a.seller[k] = str(s[k], max);
    }
  }
  a.version += 1;
  a.history.push({ by: req.user._id, action: 'edited' });
  await a.save();
  res.json({ agreement: toView(a) });
}));

router.delete('/manage/:id', ...staff, wrap(async (req, res) => {
  const a = await loadStaff(req);
  if (a.status !== 'draft') throw new AgreementError('Only drafts can be deleted', 409);
  await a.deleteOne();
  res.json({ ok: true });
}));

router.get('/manage/:id/pdf', ...staff, wrap(async (req, res) => {
  const a = await loadStaff(req);
  const pdf = await generateAgreementPdf(a);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${a.number}${a.status === 'draft' ? '-draft' : ''}.pdf"`);
  res.send(pdf);
}));

router.post('/manage/:id/send', ...staff, wrap(async (req, res) => {
  const a = await loadStaff(req);
  if (!['draft', 'sent'].includes(a.status)) throw new AgreementError(`A ${a.status} agreement cannot be sent`, 409);
  if ((a.delivery?.sendCount || 0) >= MAX_SENDS) throw new AgreementError(`This agreement was already emailed ${MAX_SENDS} times`, 429);

  // Always the owner's ACCOUNT email — never the editable proforma email — so a draft can't redirect the document.
  const owner = await User.findById(a.owner).select('email name').lean();
  if (!owner?.email) throw new AgreementError('The space owner has no email address on their account', 422);

  if (a.status === 'draft') {
    // Pick up the latest company profile so the document never goes out with stale / blank details.
    const settings = await getSettings();
    const missingCompany = settingsMissing(settings.company);
    if (missingCompany.length) throw new AgreementError(`Complete the Company profile first (missing: ${missingCompany.join(', ')})`, 422);
    const c = settings.company;
    a.company = {
      legalName: c.legalName,
      brandName: c.brandName,
      gstin: c.gstin,
      address: c.registeredAddress,
      email: c.email,
      phone: c.phone,
      signatoryName: c.signatoryName,
      signatoryTitle: c.signatoryTitle,
      jurisdiction: c.jurisdictionCity,
    };
  }

  const missing = missingRequired(a);
  if (missing.length) return res.status(422).json({ message: `Fill the missing details before sending: ${missing.join(', ')}`, missing });

  const firstSend = a.status === 'draft';
  const sentAt = firstSend ? new Date() : a.delivery.sentAt;
  a.delivery.sentAt = sentAt;
  a.delivery.sentTo = owner.email;
  a.delivery.sentBy = req.user._id;
  a.delivery.sentHash = documentHash(a);

  const ccMe = req.body?.ccMe && req.user.email ? req.user.email : undefined;
  try {
    const pdf = await generateAgreementPdf(a);
    await sendAgreementForReview({
      to: owner.email,
      cc: ccMe,
      agreement: a,
      ctx: renderAgreement(a).context,
      pdf,
      note: str(req.body?.note, 1000),
      link: sellerAgreementLink(a._id),
    });
  } catch (err) {
    logger.error('[agreements] send failed:', err);
    await Agreement.updateOne({ _id: a._id }, { $set: { 'delivery.lastError': String(err.message).slice(0, 300) } });
    return res.status(502).json({ message: 'Email could not be sent. Check the SMTP settings and try again.' });
  }

  a.status = 'sent';
  a.delivery.sendCount = (a.delivery.sendCount || 0) + 1;
  a.delivery.lastError = undefined;
  a.history.push({ by: req.user._id, action: firstSend ? 'sent' : 'resent', note: `to ${owner.email}` });
  await a.save();
  res.json({ agreement: toView(a), message: `Agreement emailed to ${owner.email}` });
}));

router.post('/manage/:id/withdraw', ...staff, wrap(async (req, res) => {
  const a = await loadStaff(req);
  if (!['sent', 'declined'].includes(a.status)) throw new AgreementError('Only sent or declined agreements can be reopened for editing', 409);
  a.status = 'draft';
  a.version += 1;
  a.delivery.sentAt = undefined;
  a.delivery.viewedAt = undefined;
  a.delivery.sentHash = undefined;
  a.decline = undefined;
  a.history.push({ by: req.user._id, action: 'withdrawn', note: 'Reopened as draft' });
  await a.save();
  res.json({ agreement: toView(a) });
}));

// ───────────────────────── seller ─────────────────────────
const loadMine = async (req) => {
  if (!isId(req.params.id)) throw new AgreementError('Invalid id');
  const a = await Agreement.findOne({ _id: req.params.id, owner: req.user._id, status: { $ne: 'draft' } });
  if (!a) throw new AgreementError('Agreement not found', 404);
  return a;
};

router.get('/mine', protect, wrap(async (req, res) => {
  await settleTerminations();
  const items = await Agreement.find({ owner: req.user._id, status: { $ne: 'draft' } })
    .select('number status title spaceSnapshot terms delivery.sentAt acceptance.at notice')
    .sort({ updatedAt: -1 })
    .lean();
  res.json({ agreements: items });
}));

router.get('/my/by-space/:spaceId', protect, wrap(async (req, res) => {
  await settleTerminations();
  if (!isId(req.params.spaceId)) throw new AgreementError('Invalid id');
  const a = await Agreement.findOne({ space: req.params.spaceId, owner: req.user._id, status: { $ne: 'draft' } })
    .select('number status title terms delivery.sentAt acceptance.at notice')
    .sort({ createdAt: -1 })
    .lean();
  res.json({ agreement: a || null });
}));

router.get('/my/:id', protect, wrap(async (req, res) => {
  await settleTerminations();
  const a = await loadMine(req);
  if (a.status === 'sent' && !a.delivery.viewedAt) {
    a.delivery.viewedAt = new Date();
    a.history.push({ by: req.user._id, action: 'viewed' });
    await a.save();
  }
  res.json({ agreement: toView(a, { forOwner: true }) });
}));

router.get('/my/:id/pdf', protect, wrap(async (req, res) => {
  const a = await loadMine(req);
  const pdf = await generateAgreementPdf(a);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${a.number}.pdf"`);
  res.send(pdf);
}));

router.post('/my/:id/accept', protect, wrap(async (req, res) => {
  if (!notOperator(req, res)) return;
  const a = await loadMine(req);
  if (a.status !== 'sent') throw new AgreementError('This agreement is no longer open for acceptance', 409);

  const b = req.body || {};
  if (Number(b.version) !== a.version) throw new AgreementError('This agreement was updated. Please reload and review it again.', 409);
  if (b.consent !== true) throw new AgreementError('You must confirm that you have read and agree to the agreement');

  const aadhaarName = str(b.aadhaarName, 100).replace(/\s+/g, ' ');
  if (!NAME_RE.test(aadhaarName)) throw new AgreementError('Enter your name exactly as on your Aadhaar card (English letters only)');
  const last4 = String(b.aadhaarLast4 || '').trim();
  if (!/^\d{4}$/.test(last4)) throw new AgreementError('Enter the last 4 digits of your Aadhaar number');
  const address = str(b.address, 400);
  if (address.length < 10) throw new AgreementError('Enter your full address');
  const signatureName = str(b.signatureName, 100);
  if (norm(signatureName) !== norm(aadhaarName)) throw new AgreementError('Your typed signature must match your name as per Aadhaar');

  const preview = a.toObject();
  const seller = {
    ...preview.seller,
    aadhaarName,
    aadhaarLast4: last4,
    address,
    fatherName: str(b.fatherName, 100),
    phone: str(b.phone, 30) || preview.seller.phone,
  };

  const now = new Date();
  const end = new Date(now);
  end.setMonth(end.getMonth() + a.terms.termMonths);

  // Hash exactly what the partner is agreeing to (their confirmed details included).
  preview.seller = seller;
  preview.terms = { ...preview.terms, startDate: now, endDate: end };
  const hash = documentHash(preview);

  const updated = await Agreement.findOneAndUpdate(
    { _id: a._id, status: 'sent', version: a.version },
    {
      $set: {
        status: 'accepted',
        seller,
        'terms.startDate': now,
        'terms.endDate': end,
        acceptance: { at: now, signatureName, ip: req.ip, userAgent: str(req.headers['user-agent'], 300), hash },
      },
      $push: { history: { by: req.user._id, action: 'accepted', note: `IP ${req.ip}` } },
    },
    { new: true }
  );
  if (!updated) throw new AgreementError('This agreement was just changed. Please reload.', 409);

  // Signed copy to the partner (and the captain who issued it) — best effort.
  (async () => {
    try {
      const full = await Agreement.findById(updated._id).populate('createdBy', 'email').lean();
      const pdf = await generateAgreementPdf(full);
      await sendAgreementAccepted({
        to: full.delivery?.sentTo || req.user.email,
        cc: full.createdBy?.email,
        agreement: full,
        ctx: renderAgreement(full).context,
        pdf,
      });
    } catch (e) {
      logger.error('[agreements] acceptance mail failed:', e.message);
    }
  })();

  res.json({ agreement: toView(updated, { forOwner: true }) });
}));

router.post('/my/:id/decline', protect, wrap(async (req, res) => {
  if (!notOperator(req, res)) return;
  const a = await loadMine(req);
  if (a.status !== 'sent') throw new AgreementError('This agreement is no longer open', 409);
  a.status = 'declined';
  a.decline = { at: new Date(), reason: str(req.body?.reason, 1000) };
  a.history.push({ by: req.user._id, action: 'declined', note: a.decline.reason });
  await a.save();
  res.json({ agreement: toView(a, { forOwner: true }) });
}));

router.post('/my/:id/notice', protect, wrap(async (req, res) => {
  if (!notOperator(req, res)) return;
  const a = await loadMine(req);
  if (a.status !== 'accepted') throw new AgreementError('Notice can only be given on an active agreement', 409);
  const now = new Date();
  a.status = 'notice_given';
  a.notice = {
    givenAt: now,
    reason: str(req.body?.reason, 1000),
    effectiveAt: new Date(now.getTime() + a.terms.noticePeriodDays * 86400000),
  };
  a.history.push({ by: req.user._id, action: 'notice_given', note: a.notice.reason });
  await a.save();
  res.json({ agreement: toView(a, { forOwner: true }) });
}));

export default router;
