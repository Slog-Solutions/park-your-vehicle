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

export interface WeeklyEarning {
  _id: { year: number; month: number; day: number };
  name: string;
  dayOfWeek?: string;
  total: number;
}

export interface TodayEarning {
  hour: number;
  name: string;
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
  revenue?: number;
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
  monthlyEarnings?: MonthlyEarning[];
  weeklyEarnings?: WeeklyEarning[];
  todayEarnings?: TodayEarning[];
  deepAnalytics?: DeepAnalytics;
}

export interface ProviderStats {
  totalEarnings: number;
  totalSpaces: number;
  bookingStats: BookingStats;
  monthlyEarnings: MonthlyEarning[];
  weeklyEarnings?: WeeklyEarning[];
  todayEarnings?: TodayEarning[];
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
  deepAnalytics?: DeepAnalytics;
}

export interface ChannelMetric {
  bookings: number;
  revenue: number;
  completed: number;
  active: number;
  bookingShare: number;
  revenueShare: number;
}

export interface VehicleMetric {
  bookings: number;
  revenue: number;
  share: number;
}

export interface DeepAnalytics {
  timeframe: string;
  spaceId: string;
  overview: {
    totalRevenue: number;
    totalBookings: number;
    completedBookings: number;
    activeBookings: number;
  };
  channels: {
    online: ChannelMetric;
    walkIn: ChannelMetric;
    fastag: ChannelMetric;
  };
  vehicles: {
    twoWheeler: VehicleMetric;
    fourWheeler: VehicleMetric;
    heavyWheeler: VehicleMetric;
  };
  paymentMethods: {
    cash: { bookings: number; revenue: number };
    razorpay: { bookings: number; revenue: number };
    fastag: { bookings: number; revenue: number };
    other: { bookings: number; revenue: number };
  };
  hourlyTraffic: Array<{
    hour: number;
    label: string;
    count: number;
    revenue: number;
  }>;
  customerInsights: {
    uniqueCustomers: number;
    repeatCustomers: number;
    repeatCustomerRate: number;
  };
  liveCapacitySummary: {
    totalSpaces: number;
    totalCapacity: number;
    currentlyOccupied: number;
    onlineAvailable: number;
    walkInReserved: number;
    walkInAvailable: number;
    occupancyRate: number;
  };
}
