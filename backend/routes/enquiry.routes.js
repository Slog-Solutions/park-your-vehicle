import { Router } from 'express';
import { asyncHandler } from '../middlewares/error.middleware.js';
import { optionalAuth, protect, superAdminOnly } from '../middlewares/auth.js';
import { validate } from '../middlewares/validation.js';
import { enquiryLimiter } from '../middlewares/rateLimiter.js';
import {
  createEnquiryBodySchema,
  listEnquiriesQuerySchema,
  enquiryIdParamsSchema,
  updateEnquiryBodySchema,
} from '../schemas/enquiry/index.js';
import {
  submitEnquiry,
  getMyEnquiries,
  getAdminEnquiries,
  getAdminEnquiryById,
  updateAdminEnquiry,
  deleteAdminEnquiry,
} from '../controllers/enquiry.controller.js';

const router = Router();

// Public submission endpoint (links user automatically if logged in via optionalAuth)
router.post(
  '/',
  enquiryLimiter,
  optionalAuth,
  validate({ body: createEnquiryBodySchema }),
  asyncHandler(submitEnquiry)
);

// Authenticated user's own enquiries
router.get('/mine', protect, asyncHandler(getMyEnquiries));

// SuperAdmin-only management endpoints
router.get(
  '/',
  protect,
  superAdminOnly,
  validate({ query: listEnquiriesQuerySchema }),
  asyncHandler(getAdminEnquiries)
);

router.get(
  '/:id',
  protect,
  superAdminOnly,
  validate({ params: enquiryIdParamsSchema }),
  asyncHandler(getAdminEnquiryById)
);

router.patch(
  '/:id',
  protect,
  superAdminOnly,
  validate({ params: enquiryIdParamsSchema, body: updateEnquiryBodySchema }),
  asyncHandler(updateAdminEnquiry)
);

router.delete(
  '/:id',
  protect,
  superAdminOnly,
  validate({ params: enquiryIdParamsSchema }),
  asyncHandler(deleteAdminEnquiry)
);

export default router;
