// backend/middlewares/operatorAccess.js
// Called from `protect` when the authenticated user is an operator.
// Live-checks the operator + seller from the database on every request
// (nothing cached), then enforces the route allowlist / permission and
// switches req.user to the seller so existing ownership checks apply.
import User from '../models/User.js';
import { buildRouteKey, resolveOperatorRoute } from '../constants/operatorRouteMap.js';
import { requestContext } from '../utils/requestContext.js';

const deny = (res, status, message, code) => res.status(status).json({ message, code });

export const handleOperatorRequest = async (req, res, next, operator, decoded) => {
  if (
    operator.isDeletedAccount ||
    !operator.isActive ||
    !operator.operatorOf ||
    (decoded?.tv ?? 0) !== (operator.tokenVersion ?? 0)
  ) {
    return deny(res, 401, 'Not authorized, operator session is no longer valid', 'OPERATOR_SESSION_INVALID');
  }

  const seller = await User.findById(operator.operatorOf).select('-password');
  if (!seller || seller.role !== 'seller' || !seller.isActive || seller.isDeletedAccount) {
    return deny(res, 401, 'Not authorized, the owning seller account is unavailable', 'OPERATOR_SELLER_UNAVAILABLE');
  }

  const route = resolveOperatorRoute(buildRouteKey(req));

  if (route.kind === 'self') {
    req.user = operator;
    req.operator = operator;
    req.operatorSeller = seller;
    return next();
  }

  if (operator.mustChangePassword) {
    return deny(res, 403, 'You must change your temporary password before continuing', 'PASSWORD_CHANGE_REQUIRED');
  }
  if (route.kind !== 'permission') {
    return deny(res, 403, 'Operators cannot access this resource', 'OPERATOR_ROUTE_FORBIDDEN');
  }
  if (!(operator.operatorPermissions || []).includes(route.permission)) {
    return deny(res, 403, 'You do not have permission to do this', 'OPERATOR_PERMISSION_DENIED');
  }

  req.operator = operator;
  req.user = seller; // act as the seller; existing owner checks keep working
  return requestContext.run({ operatorId: operator._id, sellerId: seller._id }, () => next());
};
