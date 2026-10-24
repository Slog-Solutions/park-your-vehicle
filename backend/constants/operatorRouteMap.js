// Allowlist of routes an operator may call, mapped to the permission needed.
// Key format: "<METHOD> <baseUrl><route path>" with /api/bookings normalised
// to /api/booking. Any route NOT listed here is denied for operators.
const P = (perm, routes) => routes.map((r) => [r, perm]);

export const OPERATOR_ROUTE_PERMISSIONS = Object.freeze(
  Object.fromEntries([
    ...P('parking.operate', [
      'GET /api/parking/my-spaces',
      'GET /api/parking/:id/availability',
      'GET /api/parking/:id/slot-grid',
      'GET /api/parking/:id/slots/live',
      'GET /api/parking/:id/slots/timeline',
      'PATCH /api/parking/:id/online',
      'PATCH /api/parking/:id/slots',
      'PATCH /api/parking/:id/reserve',
    ]),
    ...P('parking.edit', [
      'PUT /api/parking/:id',
      'PATCH /api/parking/:id',
      'PATCH /api/parking/:id/pricing',
      'GET /api/parking/:id/layout',
      'PUT /api/parking/:id/layout',
      'GET /api/parking/:id/layout/preview',
      'POST /api/parking/:id/layout/publish',
      'PATCH /api/parking/:id/slot-mode',
    ]),
    ...P('parking.register', [
      'POST /api/parking',
      'DELETE /api/parking/:id',
    ]),
    ...P('slots.manage', [
      'POST /api/parking/:id/slots/:slotId/blocks',
      'DELETE /api/parking/:id/slots/blocks/:blockId',
    ]),
    ...P('bookings.operate', [
      'PATCH /api/booking/:id/slot',
      'GET /api/booking/provider-bookings',
      'GET /api/booking/:id',
      'PUT /api/booking/:id/status',
      'POST /api/booking/:id/generate-otp',
      'POST /api/booking/:id/verify-otp',
      'POST /api/booking/:id/verify-second-otp',
      'POST /api/booking/:id/force-checkout',
      'POST /api/booking/seller/walk-in',
      'POST /api/booking/seller/:id/otp/send',
      'POST /api/booking/seller/:id/checkin-otp/send',
      'POST /api/booking/seller/:id/checkin-otp/verify',
      'POST /api/booking/seller/:id/checkout-otp/send',
      'POST /api/booking/seller/:id/checkout-otp/verify',
      'GET /api/booking/seller/:id/checkout-readiness',
      'GET /api/booking/seller/pass-booking-data',
      'GET /api/booking/seller/pass-history/:id',
      'POST /api/booking/seller/pass-check-in',
      'POST /api/booking/seller/pass-check-out',
    ]),
    ...P('payments.collect', [
      'POST /api/payment/cash-payment/:bookingId',
      'POST /api/payment/create-qr',
      'POST /api/payment/create-fine-qr',
      'POST /api/payment/charge-fee',
      'POST /api/payment/preview-fee',
    ]),
    ...P('customers.interact', [
      'POST /api/seller-rating/rate-buyer',
      'GET /api/seller-rating/rating/:bookingId',
    ]),
    ...P('reports.view', [
      'GET /api/dashboard/provider-stats',
      'GET /api/dashboard/provider-stats/:spaceId',
      'GET /api/dashboard/deep-analytics',
    ]),
  ])
);

// Routes an operator may call as themselves (req.user stays the operator).
// These are also the only routes allowed while mustChangePassword is set.
export const OPERATOR_SELF_ROUTES = Object.freeze([
  'GET /api/auth/me',
  'POST /api/auth/operator/change-password',
  // Logout cleanup: removes only the caller's own push token (scoped to req.user)
  'POST /api/users/delete-token',
]);

export const buildRouteKey = (req) => {
  if (!req.route || typeof req.route.path !== 'string') return null;
  const base = String(req.baseUrl || '').replace(/^\/api\/bookings/, '/api/booking');
  const path = req.route.path === '/' ? '' : req.route.path;
  let full = `${base}${path}`;
  if (full.length > 1) full = full.replace(/\/+$/, '');
  return `${req.method.toUpperCase()} ${full}`;
};

export const resolveOperatorRoute = (key) => {
  if (!key) return { kind: 'unknown' };
  if (OPERATOR_SELF_ROUTES.includes(key)) return { kind: 'self' };
  const permission = OPERATOR_ROUTE_PERMISSIONS[key];
  return permission ? { kind: 'permission', permission } : { kind: 'unknown' };
};
