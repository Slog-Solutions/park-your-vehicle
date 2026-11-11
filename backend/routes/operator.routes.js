/**
 * @openapi
 * tags:
 *   - name: Operators
 *     description: Seller-managed operator accounts (seller only)
 *
 * /api/operators:
 *   get:
 *     tags: [Operators]
 *     summary: List the seller's operators
 *     security: [{ bearerAuth: [] }]
 *   post:
 *     tags: [Operators]
 *     summary: Create an operator (returns the temporary password once)
 *     security: [{ bearerAuth: [] }]
 */
import express from 'express';
import { protect, sellerOnly } from '../middlewares/auth.js';
import { validate } from '../middlewares/validation.js';
import * as c from '../controllers/operator.controller.js';
import {
  idParamSchema,
  createOperatorSchema,
  listOperatorsQuerySchema,
  updateOperatorSchema,
  setPermissionsSchema,
  setStatusSchema,
  resetPasswordSchema,
  activityQuerySchema,
} from '../schemas/operator/index.js';

const router = express.Router();
router.use(protect, sellerOnly);

// Static paths before parameterised ones
router.get('/permissions', c.getPermissions);
router.get('/', validate({ query: listOperatorsQuerySchema }), c.listOperators);
router.post('/', validate({ body: createOperatorSchema }), c.createOperator);

router.get('/:id', validate({ params: idParamSchema }), c.getOperator);
router.patch('/:id', validate({ params: idParamSchema, body: updateOperatorSchema }), c.updateOperator);
router.put('/:id/permissions', validate({ params: idParamSchema, body: setPermissionsSchema }), c.setPermissions);
router.patch('/:id/status', validate({ params: idParamSchema, body: setStatusSchema }), c.setStatus);
router.post('/:id/reset-password', validate({ params: idParamSchema, body: resetPasswordSchema }), c.resetPassword);
router.get('/:id/activity', validate({ params: idParamSchema, query: activityQuerySchema }), c.getActivity);
router.delete('/:id', validate({ params: idParamSchema }), c.deleteOperator);

export default router;
