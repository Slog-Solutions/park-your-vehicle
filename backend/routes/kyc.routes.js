import express from 'express';
import { adminOnly, protect } from '../middlewares/auth.js';
import { submitKYC, getKYCStatus, getAllKYCSubmissions, approveKYCSubmission } from '../controllers/kyc.controller.js';
import { upload, validateUploadMagicBytes } from '../middlewares/upload.js';

const router = express.Router();

router.post('/', protect, upload.single('idDocument'), validateUploadMagicBytes, submitKYC);
router.get('/status', protect, getKYCStatus);

router.get('/admin', protect, adminOnly, getAllKYCSubmissions);
router.post('/admin/approve/:selectedKycId', protect, approveKYCSubmission);

export default router;
