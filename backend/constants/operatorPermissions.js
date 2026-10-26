// Operator permission catalog. Keys are stored on User.operatorPermissions.
// Anything not listed here (payouts, bank details, KYC, coupons, seller
// profile, operator management) is never available to operators.
export const OPERATOR_PERMISSIONS = Object.freeze([
  {
    key: 'parking.operate',
    group: 'Parking Management',
    label: 'Run parking spaces',
    description: 'See your spaces and availability, switch spaces online/offline, adjust slots and walk-in reserve.',
    default: true,
    sensitive: false,
  },
  {
    key: 'parking.edit',
    group: 'Parking Management',
    label: 'Edit space details & pricing',
    description: 'Change the details, photos and pricing of a space.',
    default: false,
    sensitive: true,
  },
  {
    key: 'parking.register',
    group: 'Parking Management',
    label: 'Add or delete spaces',
    description: 'Register new parking spaces and delete existing ones.',
    default: false,
    sensitive: true,
  },
  {
    key: 'slots.manage',
    group: 'Parking Management',
    label: 'Block & unblock slots',
    description: 'Take individual slots out of service for a time (maintenance, VIP) and bring them back.',
    default: false,
    sensitive: false,
  },
  {
    key: 'bookings.operate',
    group: 'Booking Management',
    label: 'Handle bookings & walk-ins',
    description: 'View bookings, accept/cancel, verify check-in/check-out OTPs, create walk-ins, handle passes.',
    default: false,
    sensitive: false,
  },
  {
    key: 'payments.collect',
    group: 'Payments',
    label: 'Collect payments on site',
    description: 'Record cash payments, create payment QR codes and charge fees. Money-related.',
    default: false,
    sensitive: true,
  },
  {
    key: 'customers.interact',
    group: 'Customer Management',
    label: 'Rate & review customers',
    description: 'Rate buyers and view buyer feedback.',
    default: false,
    sensitive: false,
  },
  {
    key: 'reports.view',
    group: 'Reports & Analytics',
    label: 'View reports & analytics',
    description: 'Dashboard statistics and analytics. Includes revenue figures.',
    default: false,
    sensitive: true,
  },
]);

export const OPERATOR_PERMISSION_KEYS = Object.freeze(OPERATOR_PERMISSIONS.map((p) => p.key));
export const DEFAULT_OPERATOR_PERMISSIONS = Object.freeze(
  OPERATOR_PERMISSIONS.filter((p) => p.default).map((p) => p.key)
);

export default OPERATOR_PERMISSIONS;
