// Frontend mirror of what the backend allows operators to do. This only
// decides what to SHOW; the backend enforces access on every request.

// Dashboard page id -> permission an operator needs (null = never for operators)
const PAGE_PERMISSION: Record<string, string | null> = {
  home: 'ANY', // operator control panel: every operator can open it
  spaces: 'parking.operate',
  'slot-control': 'parking.operate',
  'layout-designer': 'parking.edit',
  register: 'parking.register',
  requests: 'bookings.operate',
  'walkin-booking': 'bookings.operate',
  'walkin-list': 'bookings.operate',
  'your-pass': 'bookings.operate',
  dashboard: 'reports.view',
  BookedSlots: 'bookings.operate',
  // Seller-only pages
  operators: null,
  'buyer-chats': null,
  'pay-out': null,
  support: null,
  ProviderDash: null,
  Profile: null,
};

const OPERATOR_LANDING_ORDER = ['home'];

export const isOperator = (user: any): boolean => user?.role === 'operator';

export const canAccessPage = (user: any, page: string): boolean => {
  if (!isOperator(user)) return true;
  const key = page.startsWith('walkin-slot-') ? 'walkin-booking' : page;
  const perm = PAGE_PERMISSION[key];
  if (perm === 'ANY') return true;
  return !!perm && (user.permissions || []).includes(perm);
};

export const firstAllowedPage = (user: any): string =>
  OPERATOR_LANDING_ORDER.find((p) => canAccessPage(user, p)) || 'home';

export interface Preset {
  id: string;
  label: string;
  hint: string;
  permissions: string[];
}

export const PRESETS: Preset[] = [
  {
    id: 'parking',
    label: 'Parking only',
    hint: 'Switch spaces on/off and adjust slots',
    permissions: ['parking.operate'],
  },
  {
    id: 'front-desk',
    label: 'Front desk',
    hint: 'Parking + bookings, walk-ins and customer ratings',
    permissions: ['parking.operate', 'bookings.operate', 'customers.interact'],
  },
  {
    id: 'cashier',
    label: 'Cashier',
    hint: 'Front desk + collecting payments on site',
    permissions: ['parking.operate', 'bookings.operate', 'customers.interact', 'payments.collect'],
  },
];

export const sameSet = (a: string[], b: string[]) =>
  a.length === b.length && a.every((x) => b.includes(x));

export const timeAgo = (iso?: string | null): string => {
  if (!iso) return 'Never';
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'Just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} hr ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d} day${d > 1 ? 's' : ''} ago`;
  return new Date(iso).toLocaleDateString();
};
