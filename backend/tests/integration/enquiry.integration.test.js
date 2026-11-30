import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/testApp.js';
import {
  createBuyer,
  createSeller,
  createAdmin,
  generateAccessToken,
} from '../helpers/testFactory.js';
import Enquiry from '../../models/Enquiry.js';

describe('Enquiry Routes Integration Suite (/api/enquiries)', () => {
  const app = createTestApp();
  let buyer, seller, admin, superAdmin;
  let buyerToken, sellerToken, adminToken, superAdminToken;

  beforeEach(async () => {
    await Enquiry.deleteMany({});
    const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    buyer = await createBuyer({ email: `enq_buyer_${suffix}@test.com` });
    seller = await createSeller({ email: `enq_seller_${suffix}@test.com` });
    admin = await createAdmin({ email: `enq_admin_${suffix}@test.com`, isSuperAdmin: false });
    superAdmin = await createAdmin({
      email: `enq_super_${suffix}@test.com`,
      isAdmin: true,
      isSuperAdmin: true,
    });

    buyerToken = generateAccessToken(buyer);
    sellerToken = generateAccessToken(seller);
    adminToken = generateAccessToken(admin);
    superAdminToken = generateAccessToken(superAdmin);
  });

  describe('POST /api/enquiries (Public & Authenticated Submission)', () => {
    it('allows an unauthenticated seller to submit a first enquiry', async () => {
      const res = await request(app).post('/api/enquiries').send({
        enquiryType: 'seller',
        category: 'first_enquiry',
        name: 'Rajesh Sharma',
        email: 'rajesh@example.com',
        phone: '9876543210',
        city: 'Dehradun',
        referenceId: 'Clock Tower Commercial Plot',
        subject: 'First enquiry about listing 12 car spots',
        message: 'I have an empty commercial lot near Clock Tower and want to know commission & onboarding steps.',
        source: 'main_page',
      });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.enquiry.enquiryNumber).toMatch(/^ENQ-\d{8}-[A-Z0-9]{5}$/);
      expect(res.body.enquiry.enquiryType).toBe('seller');
      expect(res.body.enquiry.status).toBe('new');
      expect(res.body.enquiry.userRole).toBe('guest');
      expect(res.body.enquiry.userId).toBeNull();
    });

    it('allows an unauthenticated buyer to report an issue', async () => {
      const res = await request(app).post('/api/enquiries').send({
        enquiryType: 'buyer',
        category: 'payment_refund',
        name: 'Ananya Verma',
        email: 'ananya@example.com',
        phone: '+91 9811223344',
        city: 'Bengaluru',
        referenceId: 'BKG-10928',
        subject: 'Payment deducted but booking not confirmed',
        message: 'Money was deducted via UPI at 2:15 PM today, please verify and help with refund.',
        source: 'navbar',
      });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.enquiry.enquiryType).toBe('buyer');
      expect(res.body.enquiry.category).toBe('payment_refund');
      expect(res.body.enquiry.source).toBe('navbar');
    });

    it('associates authenticated seller or buyer userId automatically', async () => {
      const res = await request(app)
        .post('/api/enquiries')
        .set('Authorization', `Bearer ${sellerToken}`)
        .send({
          enquiryType: 'seller',
          category: 'payout_settlement',
          name: seller.name,
          email: seller.email,
          subject: 'Weekly payout settlement query',
          message: 'My payout from last week is still pending in the ledger, please check.',
          source: 'seller_home',
        });

      expect(res.status).toBe(201);
      expect(res.body.enquiry.userId).toBe(seller._id.toString());
      expect(res.body.enquiry.userRole).toBe('seller');
    });

    it('rejects invalid payloads with 400 VALIDATION_ERROR', async () => {
      const res = await request(app).post('/api/enquiries').send({
        enquiryType: 'invalid_role',
        name: 'A',
        email: 'not-an-email',
        subject: 'Hi',
        message: 'short',
      });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('GET /api/enquiries/mine', () => {
    it('returns 401 when unauthenticated', async () => {
      const res = await request(app).get('/api/enquiries/mine');
      expect(res.status).toBe(401);
    });

    it('returns enquiries belonging to the logged-in buyer', async () => {
      await Enquiry.create({
        enquiryType: 'buyer',
        category: 'booking_issue',
        name: buyer.name,
        email: buyer.email,
        subject: 'Gate closed at arrival',
        message: 'Arrived on time but the parking gate was locked.',
        userId: buyer._id,
        userRole: 'buyer',
      });

      await Enquiry.create({
        enquiryType: 'seller',
        category: 'first_enquiry',
        name: 'Other Person',
        email: 'other@example.com',
        subject: 'Other enquiry',
        message: 'Should not appear in buyer own list.',
      });

      const res = await request(app)
        .get('/api/enquiries/mine')
        .set('Authorization', `Bearer ${buyerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.enquiries).toHaveLength(1);
      expect(res.body.enquiries[0].subject).toBe('Gate closed at arrival');
    });
  });

  describe('SuperAdmin Endpoints (/api/enquiries & /api/enquiries/:id)', () => {
    let sellerEnquiry, buyerEnquiry;

    beforeEach(async () => {
      sellerEnquiry = await Enquiry.create({
        enquiryType: 'seller',
        category: 'first_enquiry',
        name: 'Host One',
        email: 'host1@example.com',
        city: 'Delhi',
        subject: 'First seller onboarding query',
        message: 'Want to onboard 20 parking bays in South Delhi.',
        status: 'new',
        priority: 'high',
      });

      buyerEnquiry = await Enquiry.create({
        enquiryType: 'buyer',
        category: 'parking_access',
        name: 'Driver Two',
        email: 'driver2@example.com',
        city: 'Bengaluru',
        subject: 'QR pass scan failed at entry',
        message: 'QR pass did not scan at the basement entry gate.',
        status: 'in_review',
        priority: 'medium',
      });
    });

    it('blocks unauthenticated, buyer, seller, and non-superadmin users', async () => {
      expect((await request(app).get('/api/enquiries')).status).toBe(401);
      expect(
        (await request(app).get('/api/enquiries').set('Authorization', `Bearer ${buyerToken}`)).status
      ).toBe(403);
      expect(
        (await request(app).get('/api/enquiries').set('Authorization', `Bearer ${sellerToken}`)).status
      ).toBe(403);
      expect(
        (await request(app).get('/api/enquiries').set('Authorization', `Bearer ${adminToken}`)).status
      ).toBe(403);
    });

    it('lists enquiries with summary counts and filters for SuperAdmin', async () => {
      const allRes = await request(app)
        .get('/api/enquiries')
        .set('Authorization', `Bearer ${superAdminToken}`);

      expect(allRes.status).toBe(200);
      expect(allRes.body.success).toBe(true);
      expect(allRes.body.enquiries).toHaveLength(2);
      expect(allRes.body.summary).toMatchObject({
        total: 2,
        sellerCount: 1,
        buyerCount: 1,
        newCount: 1,
        inReviewCount: 1,
      });

      const sellerOnlyRes = await request(app)
        .get('/api/enquiries?enquiryType=seller')
        .set('Authorization', `Bearer ${superAdminToken}`);

      expect(sellerOnlyRes.status).toBe(200);
      expect(sellerOnlyRes.body.enquiries).toHaveLength(1);
      expect(sellerOnlyRes.body.enquiries[0].enquiryType).toBe('seller');

      const searchRes = await request(app)
        .get('/api/enquiries?search=Bengaluru')
        .set('Authorization', `Bearer ${superAdminToken}`);

      expect(searchRes.status).toBe(200);
      expect(searchRes.body.enquiries).toHaveLength(1);
      expect(searchRes.body.enquiries[0]._id).toBe(buyerEnquiry._id.toString());
    });

    it('allows SuperAdmin to view, update status/notes, and delete an enquiry', async () => {
      const detailRes = await request(app)
        .get(`/api/enquiries/${sellerEnquiry._id}`)
        .set('Authorization', `Bearer ${superAdminToken}`);
      expect(detailRes.status).toBe(200);
      expect(detailRes.body.enquiry.subject).toBe('First seller onboarding query');

      const patchRes = await request(app)
        .patch(`/api/enquiries/${sellerEnquiry._id}`)
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({
          status: 'resolved',
          priority: 'urgent',
          adminNotes: 'Called host and shared onboarding checklist.',
          resolutionSummary: 'Onboarding guidance sent via email and phone.',
        });

      expect(patchRes.status).toBe(200);
      expect(patchRes.body.enquiry.status).toBe('resolved');
      expect(patchRes.body.enquiry.priority).toBe('urgent');
      expect(patchRes.body.enquiry.resolvedAt).toBeTruthy();
      expect(patchRes.body.enquiry.history.length).toBeGreaterThanOrEqual(1);

      const deleteRes = await request(app)
        .delete(`/api/enquiries/${buyerEnquiry._id}`)
        .set('Authorization', `Bearer ${superAdminToken}`);
      expect(deleteRes.status).toBe(200);

      const remaining = await Enquiry.countDocuments();
      expect(remaining).toBe(1);
    });
  });
});
