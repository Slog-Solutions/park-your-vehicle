import express from 'express';
import {
  issuePartnerToken,
  protectPartner,
  requirePartnerScope,
} from '../middlewares/partnerAuth.js';
import {
  partnerHealth,
  getPartnerParkingSpaces,
  getPartnerParkingSpaceById,
  getPartnerParkingAvailability,
  quotePartnerBooking,
  createPartnerBooking,
  listPartnerBookings,
  getPartnerBookingById,
  cancelPartnerBooking,
  extendPartnerBooking,
  generatePartnerCheckinOtp,
  verifyPartnerCheckinOtp,
  generatePartnerCheckoutOtp,
  verifyPartnerCheckoutOtp,
  createPartnerPaymentOrder,
  verifyPartnerPayment,
  getPartnerRefundByBooking,
  createPartnerWebhookSubscription,
  deletePartnerWebhookSubscription,
} from '../controllers/partner.controller.js';

const router = express.Router();

router.post('/auth/token', issuePartnerToken);

router.get('/health', protectPartner, partnerHealth);

router.get('/parking/spaces', protectPartner, requirePartnerScope('inventory:read'), getPartnerParkingSpaces);
router.get('/parking/spaces/:spaceId', protectPartner, requirePartnerScope('inventory:read'), getPartnerParkingSpaceById);
router.get(
  '/parking/spaces/:spaceId/availability',
  protectPartner,
  requirePartnerScope('inventory:read'),
  getPartnerParkingAvailability
);

router.post('/bookings/quote', protectPartner, requirePartnerScope('booking:write'), quotePartnerBooking);
router.post('/bookings', protectPartner, requirePartnerScope('booking:write'), createPartnerBooking);
router.get('/bookings', protectPartner, requirePartnerScope('booking:read'), listPartnerBookings);
router.get('/bookings/:bookingId', protectPartner, requirePartnerScope('booking:read'), getPartnerBookingById);
router.post('/bookings/:bookingId/cancel', protectPartner, requirePartnerScope('booking:write'), cancelPartnerBooking);
router.post('/bookings/:bookingId/extend', protectPartner, requirePartnerScope('booking:write'), extendPartnerBooking);

router.post(
  '/bookings/:bookingId/checkin/otp/generate',
  protectPartner,
  requirePartnerScope('booking:write'),
  generatePartnerCheckinOtp
);
router.post(
  '/bookings/:bookingId/checkin/otp/verify',
  protectPartner,
  requirePartnerScope('booking:write'),
  verifyPartnerCheckinOtp
);
router.post(
  '/bookings/:bookingId/checkout/otp/generate',
  protectPartner,
  requirePartnerScope('booking:write'),
  generatePartnerCheckoutOtp
);
router.post(
  '/bookings/:bookingId/checkout/otp/verify',
  protectPartner,
  requirePartnerScope('booking:write'),
  verifyPartnerCheckoutOtp
);

router.post('/payments/orders', protectPartner, requirePartnerScope('payment:write'), createPartnerPaymentOrder);
router.post('/payments/verify', protectPartner, requirePartnerScope('payment:write'), verifyPartnerPayment);
router.get('/refunds/:bookingId', protectPartner, requirePartnerScope('booking:read'), getPartnerRefundByBooking);

router.post(
  '/webhooks/subscriptions',
  protectPartner,
  requirePartnerScope('webhook:manage'),
  createPartnerWebhookSubscription
);
router.delete(
  '/webhooks/subscriptions/:id',
  protectPartner,
  requirePartnerScope('webhook:manage'),
  deletePartnerWebhookSubscription
);

export default router;

