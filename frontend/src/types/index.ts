export interface TimeSlot {
  id: string;
  startTime: Date;
  endTime: Date;
  isRecurring: boolean;
  recurringDays?: number[];
}

export interface Booking {
  id: string;
  customerId: string;
  customerName: string;
  serviceId: string;
  serviceName: string;
  startTime: Date;
  endTime: Date;
  status: 'pending' | 'accepted' | 'rejected';
  price: number;
}

export interface Transaction {
  id: string;
  amount: number;
  type: 'credit' | 'debit';
  description: string;
  timestamp: Date;
  status: 'completed' | 'pending';
}

export interface Provider {
  id: string;
  name: string;
  email: string;
  phone: string;
  isVerified: boolean;
  isOnline: boolean;
  walletBalance: number;
}
// New types for dashboard stats
export interface MonthlyEarning {
  _id: { year: number; month: number };
  total: number;
}

export interface BookingStats {
  pending: number;
  accepted: number;
  completed: number;
  cancelled: number;
  total: number;
}

export interface SpaceStats {
  approved: number;
  pending: number;
  inactive: number;
  total: number;
}

export interface SpaceRevenue {
  parkingSpaceId: string;
  title: string;
  address?: string;
  revenue: number;
  bookings: number;
}

export interface SpaceOption {
  parkingSpaceId: string;
  title: string;
}

export interface BookingTrendPoint {
  year: number;
  month: number;
  day: number;
  count: number;
}

export interface PerSpaceStats {
  parkingSpaceId: string;
  title: string;
  address?: string | null;
  totalSpots: number;
  revenue: number;
  bookings: number;
  active: number;
  overdue: number;
  cancelled: number;
  cancellationRate: number;
  utilization: number;
  completedBookings?: number;
  pendingRequests?: number;
  avgSessionMinutes?: number;
}

export interface ProviderStats {
  totalEarnings: number;
  totalSpaces: number;
  bookingStats: BookingStats;
  monthlyEarnings: MonthlyEarning[];
  spaceStats: SpaceStats;
  activeBookings: number;
  overdueCount: number;
  cancellationRate: number;
  avgSessionMinutes: number;
  utilization: number;
  topSpaces: SpaceRevenue[];
  spaces?: SpaceOption[];
  bookingsLast7Days: BookingTrendPoint[];
  revenueThisMonth: number;
  revenueLastMonth: number;
  revenueMoM: number | null;
}
