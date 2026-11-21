/**
 * @openapi
 * tags:
 *   - name: Payment
 *     description: Razorpay Payment Flow
 */

import express from 'express';
import { protect, superAdminOnly, blockCustomerCare } from '../middlewares/auth.js';
import * as paymentController from '../controllers/payment.controller.js';
import { gatewayHealthService } from '../services/gatewayHealth.service.js';

export { calculateFee } from '../services/payment.service.js';
export { refundExpiredCapture } from '../services/refund.service.js';

const router = express.Router();

router.post('/webhook', paymentController.handleWebhook);
router.post('/cashfree-webhook', paymentController.handleCashfreeWebhook);

// ── Gateway health & failover admin endpoints ───────────────────────────────
// GET  /api/payment/gateway-health        → real-time circuit-breaker snapshot (admin only)
// POST /api/payment/gateway-reset/:gw     → manually reset a gateway to HEALTHY (super-admin)
// POST /api/payment/gateway-simulate/:gw  → simulate outage for testing (super-admin)
router.get('/gateway-health', protect, superAdminOnly, (req, res) => {
  res.json(gatewayHealthService.getAllStatus());
});
router.post('/gateway-reset/:gateway', protect, superAdminOnly, (req, res) => {
  const { gateway } = req.params;
  if (!['razorpay', 'cashfree'].includes(gateway)) {
    return res.status(400).json({ success: false, message: 'Invalid gateway. Use razorpay or cashfree.' });
  }
  gatewayHealthService.resetGateway(gateway);
  res.json({ success: true, message: `${gateway} reset to HEALTHY`, status: gatewayHealthService.getAllStatus() });
});
router.post('/gateway-simulate/:gateway', protect, superAdminOnly, (req, res) => {
  const { gateway } = req.params;
  const { durationMs = 60000 } = req.body;
  if (!['razorpay', 'cashfree'].includes(gateway)) {
    return res.status(400).json({ success: false, message: 'Invalid gateway.' });
  }
  gatewayHealthService.simulateOutage(gateway, Number(durationMs));
  res.json({ success: true, message: `Simulated outage for ${gateway} for ${durationMs}ms` });
});
// ────────────────────────────────────────────────────────────────────────────

// Customer Care role is prohibited from making or managing payments
router.use(blockCustomerCare);
router.post('/create-qr', protect, paymentController.createQr);
router.post('/initiate-payment', protect, paymentController.initiatePayment);
router.post('/verify-payment', protect, paymentController.verifyPayment);
router.post('/cashfree-initiate', protect, paymentController.initiateCashfreePayment);
router.post('/cashfree-verify', protect, paymentController.verifyCashfreePayment);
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
