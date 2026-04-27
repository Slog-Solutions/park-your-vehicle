// Shared types and pure helpers — no JSX here.

export interface PassParkingInfo {
  id: string;
  title: string;
  address: string | { street?: string; city?: string; state?: string; zipCode?: string; country?: string } | null;
  discountedPrice: number;
}

export function fmtAddress(address: PassParkingInfo['address']): string {
  if (!address) return 'Location not specified';
  if (typeof address === 'string') return address;
  return [address.street, address.city, address.state, address.zipCode, address.country]
    .filter(Boolean).join(', ') || 'Location not specified';
}

export interface UserPassSummary {
  bookingId: string;
  passCode: string;
  passType: string;
  validFrom: string;
  validTill: string;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  isActive: boolean;
  isCurrentlyParked: boolean;
  vehicleNumber: string;
  vehicleType: string;
  totalEntries: number;
  totalPrice: number;
  baseAmount: number;
  parking: PassParkingInfo;
}

export function fmtDate(iso?: string | null) {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('en-GB', {
    day: '2-digit', month: 'short', year: '2-digit',
  });
}

export function capitalize(s?: string | null) {
  if (!s) return '-';
  return s.length === 0 ? s : s[0].toUpperCase() + s.slice(1);
}

export function getStatusColor(status: string = '', isActive: boolean, isCurrentlyParked: boolean) {
  if (isCurrentlyParked || isActive) return '#10B981';
  switch (status.toLowerCase()) {
    case 'accepted':  return '#3B82F6';
    case 'completed': return '#8B5CF6';
    case 'cancelled': return '#9CA3AF';
    default:          return '#6366F1';
  }
}

export function getStatusLabel(status: string = '', isActive: boolean, isCurrentlyParked: boolean) {
  if (isCurrentlyParked) return 'Checked In';
  if (isActive) return 'Active';
  return status.length === 0 ? '—' : capitalize(status);
}
