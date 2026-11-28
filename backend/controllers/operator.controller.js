import { logger } from '../utils/logger.js';
import * as operatorService from '../services/operator.service.js';

const run = (fn, { status = 200, noStore = false } = {}) => async (req, res) => {
  try {
    const data = await fn(req);
    if (noStore) res.set('Cache-Control', 'no-store');
    return res.status(status).json({ success: true, data });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        success: false,
        message: error.message,
        ...(error.code && { code: error.code }),
      });
    }
    logger.error('[operator] error:', error.message); // never log request bodies (passwords)
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

export const getPermissions = run(() => operatorService.getPermissionCatalog());
export const createOperator = run(
  (req) => operatorService.createOperator({ seller: req.user, body: req.body, ip: req.ip }),
  { status: 201, noStore: true }
);
export const listOperators = run((req) => operatorService.listOperators({ seller: req.user, query: req.query }));
export const getOperator = run((req) => operatorService.getOperator({ seller: req.user, id: req.params.id }));
export const updateOperator = run((req) =>
  operatorService.updateOperator({ seller: req.user, id: req.params.id, body: req.body, ip: req.ip }));
export const setPermissions = run((req) =>
  operatorService.setPermissions({ seller: req.user, id: req.params.id, permissions: req.body.permissions, ip: req.ip }));
export const setStatus = run((req) =>
  operatorService.setStatus({ seller: req.user, id: req.params.id, ...req.body, ip: req.ip }));
export const resetPassword = run(
  (req) => operatorService.resetPassword({ seller: req.user, id: req.params.id, password: req.body.password, ip: req.ip }),
  { noStore: true }
);
export const deleteOperator = run((req) =>
  operatorService.deleteOperator({ seller: req.user, id: req.params.id, ip: req.ip }));
export const getActivity = run((req) =>
  operatorService.getActivity({ seller: req.user, id: req.params.id, query: req.query }));
