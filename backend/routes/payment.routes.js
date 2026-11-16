/**
 * @openapi
 * tags:
 *   - name: Payment
 *     description: Razorpay Payment Flow
 */

import express from 'express';
import { protect, superAdminOnly, blockCustomerCare } from '../middlewares/auth.js';
import * as paymentController from '../controllers/payment.controller.js';

export { calculateFee } from '../services/payment.service.js';
export { refundExpiredCapture } from '../services/refund.service.js';

const router = express.Router();

router.post('/webhook', paymentController.handleWebhook);

// Customer Care role is prohibited from making or managing payments
router.use(blockCustomerCare);
router.post('/create-qr', protect, paymentController.createQr);
router.post('/initiate-payment', protect, paymentController.initiatePayment);
router.post('/verify-payment', protect, paymentController.verifyPayment);
router.post('/cash-payment/:bookingId', protect, paymentController.cashPayment);
router.get('/details', protect, paymentController.getPaymentDetails);
router.post('/create-buyer-qr', protect, paymentController.createBuyerQr);
router.post('/create-fine-qr', protect, paymentController.createFineQr);
router.post('/charge-fee', protect, paymentController.chargeFee);
router.post('/preview-fee', protect, paymentController.previewFee);
router.get('/admin/payments', protect, superAdminOnly, paymentController.getAdminPayments);
router.get('/admin/captains', protect, superAdminOnly, paymentController.getAdminCaptains);
router.get('/admin/refunds-reconciler', protect, superAdminOnly, paymentController.getAdminRefundsAndReconcilerReport);
router.post('/admin/reconcile', protect, superAdminOnly, paymentController.triggerAdminReconcile);
router.get('/invoice/:bookingId', protect, paymentController.getInvoice);

export default router;
