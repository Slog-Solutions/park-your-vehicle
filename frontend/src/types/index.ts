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
  timeframeStats?: TimeframeStats;
  channelBreakdown?: ChannelBreakdown;
  vehicleTypeStats?: VehicleTypeStats;
  hourlyTraffic?: HourlyTrafficItem[];
  liveSlotSummary?: LiveSlotSummary;
  paymentMethodStats?: PaymentMethodStats;
  paymentModeStats?: PaymentModeStats;
  customerInsights?: CustomerInsights;
}

export interface TimeframeStatItem {
  revenue: number;
  bookings: number;
}

export interface TimeframeStats {
  today: TimeframeStatItem;
  last7Days: TimeframeStatItem;
  last30Days: TimeframeStatItem;
  allTime: TimeframeStatItem;
}

export interface ChannelDetail {
  revenue: number;
  bookings: number;
  revenuePercent: number;
  bookingsPercent: number;
}

export interface ChannelBreakdown {
  online: ChannelDetail;
  walkIn: ChannelDetail;
}

export interface VehicleTypeStatItem {
  revenue: number;
  bookings: number;
}

export interface VehicleTypeStats {
  twoWheeler: VehicleTypeStatItem;
  fourWheeler: VehicleTypeStatItem;
  heavyWheeler: VehicleTypeStatItem;
}

export interface HourlyTrafficItem {
  hour: number;
  label: string;
  count: number;
}

export interface LiveSlotSummary {
  totalCapacity: number;
  reservedForWalkIn: number;
  allocatedOnline: number;
  availableOnline: number;
  availableWalkIn: number;
  occupiedOnline: number;
  occupiedWalkIn: number;
  totalOccupied: number;
  occupancyRate: number;
}

export interface PaymentStatItem {
  revenue: number;
  count: number;
}

export interface PaymentMethodStats {
  cash: PaymentStatItem;
  razorpay: PaymentStatItem;
  fastag: PaymentStatItem;
}

export interface PaymentModeStats {
  pay_in: PaymentStatItem;
  pay_out: PaymentStatItem;
}

export interface CustomerInsights {
  uniqueCustomers: number;
  repeatCustomers: number;
  repeatCustomerRate: number;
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
  timeframeStats?: TimeframeStats;
  channelBreakdown?: ChannelBreakdown;
  vehicleTypeStats?: VehicleTypeStats;
  hourlyTraffic?: HourlyTrafficItem[];
  liveSlotSummary?: LiveSlotSummary;
  paymentMethodStats?: PaymentMethodStats;
  paymentModeStats?: PaymentModeStats;
  customerInsights?: CustomerInsights;
}
