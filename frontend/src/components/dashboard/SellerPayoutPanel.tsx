// frontend/src/components/dashboard/SellerPayoutPanel.tsx
import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  MdAccountBalanceWallet,
  MdHourglassEmpty,
  MdCheckCircle,
  MdHistory,
  MdCancel,
  MdEdit,
  MdSave,
  MdClose,
  MdFileDownload,
  MdTrendingUp,
  MdDirectionsCar,
  MdTwoWheeler,
  MdLocalShipping,
  MdStorefront,
  MdPayment,
  MdRefresh,
  MdDateRange,
  MdSearch,
  MdChevronLeft,
  MdChevronRight,
  MdKeyboardArrowDown,
  MdLocalParking,
  MdClear,
  MdConfirmationNumber,
} from 'react-icons/md';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { toast } from 'react-toastify';
import api from '../../utils/api';

interface SettlementSummary {
  batchId: string;
  amount: number;
  bookingCount: number;
  status: 'paid' | 'processing' | 'cancelled';
  windowLabel: string | null;
  date: string;
}

interface BankDetails {
  accountHolderName?: string | null;
  accountNumber?: string | null;
  ifscCode?: string | null;
  bankName?: string | null;
  upiId?: string | null;
  source?: 'captainProfile' | 'selfService' | 'none';
}

export interface WeeklyForecast {
  currentWeekEarned: number;
  currentWeekBookingCount: number;
  projectedNextPayoutDate: string;
  readyForSettlementAmount: number;
  onHoldAmount: number;
  holdPeriodHours: number;
}

export interface PayoutHealth {
  allTimeSettledAmount: number;
  lifetimeBookingsSettled: number;
  averageBatchPayout: number;
  fulfillmentRate: number;
}

interface SellerBalance {
  currentBalance: number;
  currentBalanceBookingCount: number;
  scheduleDays: number;
  processing: { amount: number; bookingCount: number; since: string; etaHours: number } | null;
  lastSettlement: { amount: number; date: string; reference: string } | null;
  recentSettlements: SettlementSummary[];
  bankDetails: BankDetails;
  weeklyForecast?: WeeklyForecast;
  payoutHealth?: PayoutHealth;
}

export interface WeeklyBreakdownRow {
  isoYear: number;
  isoWeek: number;
  weekLabel: string;
  startDate: string;
  endDate: string;
  bookingCount: number;
  grossCustomerPaid: number;
  vendorNetEarning: number;
  platformCommission: number;
  settledAmount: number;
  unsettledAmount: number;
  processingAmount: number;
  settlementStatus: 'settled' | 'processing' | 'unsettled' | 'partially_settled';
}

export interface PayoutAnalyticsData {
  timeframe: {
    type: string;
    label: string;
  };
  financialSummary: {
    grossCustomerPaid: number;
    vendorNetEarning: number;
    platformCommission: number;
    platformCustomerFees: number;
    settledAmount: number;
    processingAmount: number;
    unsettledAmount: number;
    refundImpact: number;
    totalBookings: number;
    completedBookings: number;
    cancelledBookings: number;
  };
  payoutPerformanceMetrics: {
    settlementFulfillmentRate: number;
    avgEarningPerBooking: number;
    cancellationDisputeRate: number;
    activeSpacesCount: number;
    speedOfDisbursement: string;
  };
  weeklyBreakdown: WeeklyBreakdownRow[];
  dailyTrend: Array<{
    date: string;
    dayOfWeek: string;
    bookingsCount: number;
    grossRevenue: number;
    vendorNetEarning: number;
  }>;
  spaceBreakdown: Array<{
    spaceId: string;
    title: string;
    parkingId: string;
    address: string;
    bookingCount: number;
    grossRevenue: number;
    vendorNetEarning: number;
    shareOfTotalPercent: number;
  }>;
}

interface VehicleStat {
  bookings: number;
  revenue: number;
  share: number;
  vendorEarning?: number;
}

interface DeepAnalytics {
  timeframe: string;
  overview: {
    totalRevenue: number;
    totalBookings: number;
    completedBookings: number;
    activeBookings: number;
  };
  channels: {
    online: { bookings: number; revenue: number; vendorEarning?: number; completed: number; active: number; bookingShare: number; revenueShare: number };
    walkIn: { bookings: number; revenue: number; vendorEarning?: number; completed: number; active: number; bookingShare: number; revenueShare: number };
    fastag: { bookings: number; revenue: number; vendorEarning?: number; completed: number; active: number; bookingShare: number; revenueShare: number };
  };
  vehicles: {
    twoWheeler: VehicleStat;
    fourWheeler: VehicleStat;
    heavyWheeler: VehicleStat;
  };
  paymentMethods: {
    cash: { bookings: number; revenue: number };
    razorpay: { bookings: number; revenue: number };
    fastag: { bookings: number; revenue: number };
    other: { bookings: number; revenue: number };
  };
  liveCapacitySummary?: {
    totalSpaces: number;
    totalCapacity: number;
    currentlyOccupied: number;
    onlineAvailable: number;
    walkInReserved: number;
    walkInAvailable: number;
    occupancyRate: number;
  };
}

interface TopSpace {
  parkingSpaceId: string;
  title: string;
  address: string;
  revenue: number;
  bookings: number;
  vendorEarning?: number;
}

export interface RegisteredSpace {
  id: string;
  title: string;
  address: string;
  revenue: number;
  bookings: number;
  vendorEarning: number;
}

const fmt = (n: number | null | undefined) => {
  const num = typeof n === 'number' && Number.isFinite(n) ? n : 0;
  return `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};
const emptyBankForm: BankDetails = { accountHolderName: '', accountNumber: '', ifscCode: '', bankName: '', upiId: '' };

const getStatusBadgeClass = (status: string) => {
  switch (status) {
    case 'completed':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800';
    case 'active':
      return 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-400 dark:border-sky-800';
    case 'cancelled':
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800';
    case 'pending':
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800';
    case 'accepted':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-400 dark:border-indigo-800';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
};

const getPaymentStatusBadgeClass = (paymentStatus: string) => {
  switch (paymentStatus) {
    case 'paid':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800';
    case 'refunded':
      return 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-400 dark:border-purple-800';
    case 'pending':
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
};

const formatItemDescription = (b: any) => {
  const rawType = String(b?.vehicleType || '').toLowerCase();
  let formattedType = '2-Wheeler';
  if (rawType.includes('four') || rawType.includes('4') || rawType === 'car' || rawType === 'suv' || rawType === 'sedan') {
    formattedType = '4-Wheeler';
  } else if (rawType.includes('heavy') || rawType === 'truck' || rawType === 'bus') {
    formattedType = 'Heavy-Wheeler';
  } else if (rawType.includes('two') || rawType.includes('2') || rawType === 'bike' || rawType === 'scooter' || rawType === 'motorcycle') {
    formattedType = '2-Wheeler';
  } else if (b?.vehicleType) {
    formattedType = String(b.vehicleType);
  } else if (b?.bookingType === 'walkin') {
    formattedType = 'Walk-In Booking';
  } else {
    formattedType = 'Online App Booking';
  }

  if (b?.vehicleModel) {
    return `${formattedType} (${b.vehicleModel})`;
  }
  return formattedType;
};

export default function SellerPayoutPanel() {
  const [balance, setBalance] = useState<SellerBalance | null>(null);
  const [analytics, setAnalytics] = useState<DeepAnalytics | null>(null);
  const [payoutAnalytics, setPayoutAnalytics] = useState<PayoutAnalyticsData | null>(null);
  const [topSpaces, setTopSpaces] = useState<TopSpace[]>([]);
  const [registeredSpaces, setRegisteredSpaces] = useState<RegisteredSpace[]>([]);
  const [selectedSpaceId, setSelectedSpaceId] = useState<string>('all');
  const [bookingsList, setBookingsList] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [txPage, setTxPage] = useState(1);
  const [txPerPage, setTxPerPage] = useState(10);
  const [timeframe, setTimeframe] = useState<'today' | '7d' | '30d' | 'all'>('30d');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [bankDetails, setBankDetails] = useState<BankDetails | null>(null);
  const [bankEditing, setBankEditing] = useState(false);
  const [bankForm, setBankForm] = useState<BankDetails>(emptyBankForm);
  const [bankSaving, setBankSaving] = useState(false);

  const fetchData = useCallback(async () => {
    setError(null);
    try {
      const payoutTimeframe = timeframe === 'today' ? 'this_week' : (timeframe === '7d' ? 'last_4_weeks' : (timeframe === 'all' ? 'all' : 'this_month'));
      const [balanceRes, statsRes, payoutAnalyticsRes, mySpacesRes, bookingsRes]: any = await Promise.all([
        api.get('/payouts/seller/balance'),
        api.get(`/dashboard/provider-stats?timeframe=${timeframe}`),
        api.get(`/payouts/seller/analytics?timeframe=${payoutTimeframe}`),
        api.get('/parking/my-spaces').catch(() => ({ data: [] })),
        api.get('/booking/provider-bookings').catch(() => ({ data: { bookings: [] } })),
      ]);

      setBalance(balanceRes.data);
      setBankDetails(balanceRes.data.bankDetails || {});

      if (payoutAnalyticsRes.data?.success) {
        setPayoutAnalytics(payoutAnalyticsRes.data);
      }

      if (statsRes.data?.deepAnalytics) {
        setAnalytics(statsRes.data.deepAnalytics);
      }

      const topSpacesData = Array.isArray(statsRes.data?.topSpaces) ? statsRes.data.topSpaces : [];
      setTopSpaces(topSpacesData);

      // Raw spaces from my-spaces (contains all spaces registered by the vendor)
      const rawSpaces: any[] = Array.isArray(mySpacesRes.data)
        ? mySpacesRes.data
        : (Array.isArray(mySpacesRes.data?.parkingSpaces) ? mySpacesRes.data.parkingSpaces : []);

      const spacesMap = new Map<string, RegisteredSpace>();

      rawSpaces.forEach((sp: any) => {
        const id = String(sp._id || sp.id || '');
        if (!id) return;
        const addr = sp.address;
        const formattedAddress = typeof addr === 'string'
          ? addr
          : [addr?.street, addr?.city, addr?.state].filter(Boolean).join(', ') || 'Address on file';

        spacesMap.set(id, {
          id,
          title: sp.title || 'Parking Space',
          address: formattedAddress,
          revenue: 0,
          bookings: 0,
          vendorEarning: 0,
        });
      });

      // Overlay stats from topSpaces and payoutAnalytics.spaceBreakdown
      topSpacesData.forEach((ts: any) => {
        const id = String(ts.parkingSpaceId || ts._id || '');
        if (!id) return;
        const existing = spacesMap.get(id);
        if (existing) {
          existing.revenue = ts.revenue || 0;
          existing.bookings = ts.bookings || 0;
          existing.vendorEarning = ts.vendorEarning || 0;
          if (ts.address && (!existing.address || existing.address === 'Address on file')) {
            existing.address = ts.address;
          }
        } else {
          spacesMap.set(id, {
            id,
            title: ts.title || 'Parking Space',
            address: ts.address || 'Address on file',
            revenue: ts.revenue || 0,
            bookings: ts.bookings || 0,
            vendorEarning: ts.vendorEarning || 0,
          });
        }
      });

      if (Array.isArray(payoutAnalyticsRes.data?.spaceBreakdown)) {
        payoutAnalyticsRes.data.spaceBreakdown.forEach((sb: any) => {
          const id = String(sb.spaceId || sb.parkingId || '');
          if (!id) return;
          const existing = spacesMap.get(id);
          if (existing && existing.revenue === 0) {
            existing.revenue = sb.grossRevenue || 0;
            existing.bookings = sb.bookingCount || 0;
            existing.vendorEarning = sb.vendorNetEarning || 0;
          }
        });
      }

      const sortedSpaces = Array.from(spacesMap.values()).sort((a, b) => b.revenue - a.revenue);
      setRegisteredSpaces(sortedSpaces);

      const rawBookings: any[] = Array.isArray(bookingsRes.data?.bookings)
        ? bookingsRes.data.bookings
        : (Array.isArray(bookingsRes.data) ? bookingsRes.data : []);
      setBookingsList(rawBookings);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to load payout and analytics data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [timeframe]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleManualRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  const startEditingBank = () => {
    setBankForm({
      accountHolderName: bankDetails?.accountHolderName || '',
      accountNumber: bankDetails?.accountNumber || '',
      ifscCode: bankDetails?.ifscCode || '',
      bankName: bankDetails?.bankName || '',
      upiId: bankDetails?.upiId || '',
    });
    setBankEditing(true);
  };

  const saveBankDetails = async () => {
    setBankSaving(true);
    try {
      await api.put('/payouts/seller/bank-details', bankForm);
      await fetchData();
      setBankEditing(false);
      toast.success('Payout account details updated successfully');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update bank details');
    } finally {
      setBankSaving(false);
    }
  };

  const handleExportCSV = async () => {
    if (!balance && !analytics) {
      toast.error('No financial data available to export');
      return;
    }

    const headers = [
      'Date & Time',
      'Booking ID',
      'Customer Name',
      'Vehicle No.',
      'Parking Name',
      'Item / Description',
      'Status',
      'Payment Status',
      'Payment Method',
      'Parking Revenue ₹',
      'Commission ₹',
      'Vendor Earning ₹',
    ];

    const rows: string[][] = [];

    // Helper to format vehicle category / description
    const formatItemDescription = (b: any) => {
      const rawType = String(b?.vehicleType || '').toLowerCase();
      let formattedType = '2-Wheeler';
      if (rawType.includes('four') || rawType.includes('4') || rawType === 'car' || rawType === 'suv' || rawType === 'sedan') {
        formattedType = '4-Wheeler';
      } else if (rawType.includes('heavy') || rawType === 'truck' || rawType === 'bus') {
        formattedType = 'Heavy-Wheeler';
      } else if (rawType.includes('two') || rawType.includes('2') || rawType === 'bike' || rawType === 'scooter' || rawType === 'motorcycle') {
        formattedType = '2-Wheeler';
      } else if (b?.vehicleType) {
        formattedType = String(b.vehicleType);
      } else if (b?.bookingType === 'walkin') {
        formattedType = 'Walk-In Booking';
      } else {
        formattedType = 'Online App Booking';
      }

      if (b?.vehicleModel) {
        return `${formattedType} (${b.vehicleModel})`;
      }
      return formattedType;
    };

    try {
      // 1. Fetch vendor bookings
      let bookings: any[] = [];
      try {
        const bookingsRes = await api.get('/booking/provider-bookings');
        if (Array.isArray(bookingsRes.data?.bookings)) {
          bookings = bookingsRes.data.bookings;
        } else if (Array.isArray(bookingsRes.data)) {
          bookings = bookingsRes.data;
        }
      } catch (fetchErr) {
        console.warn('Failed to fetch provider-bookings for export, will use fallback summary:', fetchErr);
      }

      // 2. Filter bookings by timeframe if applicable
      let filteredBookings = bookings;
      if (timeframe !== 'all' && bookings.length > 0) {
        const now = new Date();
        const cutoff = new Date();
        if (timeframe === 'today') {
          cutoff.setHours(0, 0, 0, 0);
        } else if (timeframe === '7d') {
          cutoff.setDate(now.getDate() - 7);
        } else if (timeframe === '30d') {
          cutoff.setDate(now.getDate() - 30);
        }
        const tfFiltered = bookings.filter((b: any) => {
          const bDate = new Date(b.createdAt || b.startTime || b.date);
          return bDate >= cutoff;
        });
        if (tfFiltered.length > 0) {
          filteredBookings = tfFiltered;
        }
      }

      // Sort bookings by date descending (newest first, matching superadmin report)
      filteredBookings.sort((a: any, b: any) => {
        const dateA = new Date(a.createdAt || a.startTime || 0).getTime();
        const dateB = new Date(b.createdAt || b.startTime || 0).getTime();
        return dateB - dateA;
      });

      let totalParkingRevenue = 0;
      let totalCommission = 0;
      let totalVendorEarning = 0;

      if (filteredBookings.length > 0) {
        filteredBookings.forEach((b: any) => {
          const dateTime = b?.createdAt
            ? new Date(b.createdAt).toLocaleString('en-IN')
            : (b?.startTime ? new Date(b.startTime).toLocaleString('en-IN') : '—');
          const bookingId = String(b?._id || b?.bookingId || '—');
          const customerName = b?.user?.name || b?.customerName || (b?.bookingType === 'walkin' ? 'Walk-in Customer' : 'Customer');
          const contact = b?.contactNumber || b?.user?.contactNumber || b?.user?.phone || '—';
          const vehicleNo = b?.vehicleNumber || '—';
          const parkingName = b?.parkingSpace?.title || b?.parkingSpaceTitle || 'Parking Space';
          const itemDescription = formatItemDescription(b);
          const status = String(b?.status || 'accepted');
          const paymentStatus = String(b?.paymentStatus || 'paid');
          const paymentMethod = String(b?.paymentMethod || 'razorpay');

          const isPaid = paymentStatus.toLowerCase() === 'paid';
          const isRefunded = paymentStatus.toLowerCase() === 'refunded';

          // A booking yields revenue only if it was actually paid and not refunded.
          // Unpaid (pending, failed) and refunded bookings have 0.00 revenue.
          // For all paid bookings, parking revenue matches the dashboard's paid revenue formula.
          let parkingRevenue = 0;
          let commission = 0;
          let vendorEarning = 0;

          if (isPaid && !isRefunded) {
            parkingRevenue = Number(
              b?.financialBreakdown?.parkingRevenue ??
              b?.priceAfterDiscount ??
              b?.parkingPrice ??
              b?.totalPrice ??
              0
            );
            commission = Number(
              b?.financialBreakdown?.platformCommission ?? 0
            );
            vendorEarning = Number(
              b?.financialBreakdown?.vendorNetEarning ??
              Math.max(0, parkingRevenue - commission)
            );
          }

          totalParkingRevenue += parkingRevenue;
          totalCommission += commission;
          totalVendorEarning += vendorEarning;

          rows.push([
            dateTime,
            bookingId,
            customerName,
            vehicleNo,
            parkingName,
            itemDescription,
            status,
            paymentStatus,
            paymentMethod,
            parkingRevenue.toFixed(2),
            commission.toFixed(2),
            vendorEarning.toFixed(2),
          ]);
        });

        // Totals row at the bottom
        rows.push([
          'TOTALS',
          '—',
          '—',
          '—',
          '—',
          `${filteredBookings.length} Bookings`,
          '—',
          '—',
          '—',
          totalParkingRevenue.toFixed(2),
          totalCommission.toFixed(2),
          totalVendorEarning.toFixed(2),
        ]);
      } else {
        // Fallback: If no individual bookings returned, present summary categories mapped to the new columns
        const getVendorActualPrice = (item?: { vendorEarning?: number; revenue?: number }, fallbackRevenue = 0) => {
          if (item && item.vendorEarning !== undefined && item.vendorEarning !== null) {
            return Number(item.vendorEarning).toFixed(2);
          }
          const totalVendorNet = payoutAnalytics?.financialSummary?.vendorNetEarning;
          const totalGross = payoutAnalytics?.financialSummary?.grossCustomerPaid;
          if (totalVendorNet !== undefined && totalGross && totalGross > 0 && fallbackRevenue > 0) {
            return Number(fallbackRevenue * (totalVendorNet / totalGross)).toFixed(2);
          }
          return Number(fallbackRevenue || 0).toFixed(2);
        };

        if (analytics?.vehicles) {
          const v2Rev = Number(analytics.vehicles.twoWheeler.revenue || 0);
          const v2Earn = Number(getVendorActualPrice(analytics.vehicles.twoWheeler, v2Rev));
          const v2Comm = Number((v2Rev - v2Earn).toFixed(2));
          rows.push(['—', '—', '—', '—', 'All Spaces', '2-Wheeler', 'Active', 'Paid', 'Online', v2Rev.toFixed(2), v2Comm.toFixed(2), v2Earn.toFixed(2)]);

          const v4Rev = Number(analytics.vehicles.fourWheeler.revenue || 0);
          const v4Earn = Number(getVendorActualPrice(analytics.vehicles.fourWheeler, v4Rev));
          const v4Comm = Number((v4Rev - v4Earn).toFixed(2));
          rows.push(['—', '—', '—', '—', 'All Spaces', '4-Wheeler', 'Active', 'Paid', 'Online', v4Rev.toFixed(2), v4Comm.toFixed(2), v4Earn.toFixed(2)]);

          const vHRev = Number(analytics.vehicles.heavyWheeler.revenue || 0);
          const vHEarn = Number(getVendorActualPrice(analytics.vehicles.heavyWheeler, vHRev));
          const vHComm = Number((vHRev - vHEarn).toFixed(2));
          rows.push(['—', '—', '—', '—', 'All Spaces', 'Heavy-Wheeler', 'Active', 'Paid', 'Online', vHRev.toFixed(2), vHComm.toFixed(2), vHEarn.toFixed(2)]);
        }

        if (rows.length === 0) {
          rows.push(['—', '—', 'No Data', '—', '—', 'No bookings recorded in this timeframe', '—', '—', '—', '0.00', '0.00', '0.00']);
        }
      }

      // Prepend UTF-8 BOM (\uFEFF) so Excel opens UTF-8 symbols like ₹ cleanly
      const csvContent = '\uFEFF' + [
        headers.join(','),
        ...rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')),
      ].join('\n');

      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `owner_payout_analytics_${timeframe}_${new Date().toISOString().split('T')[0]}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success('Payout & revenue report exported to CSV!');
    } catch (err: any) {
      console.error('Failed to export CSV:', err);
      toast.error('Failed to export report');
    }
  };

  const handleSpaceSelect = (spaceId: string) => {
    setSelectedSpaceId(spaceId);
    setTxPage(1);
  };

  const selectedSpace = useMemo(() => {
    if (selectedSpaceId === 'all') return null;
    return registeredSpaces.find((s) => s.id === selectedSpaceId) || null;
  }, [selectedSpaceId, registeredSpaces]);

  const filteredBookings = useMemo(() => {
    let list = bookingsList;

    // Filter by timeframe
    if (timeframe !== 'all' && list.length > 0) {
      const now = new Date();
      const cutoff = new Date();
      if (timeframe === 'today') {
        cutoff.setHours(0, 0, 0, 0);
      } else if (timeframe === '7d') {
        cutoff.setDate(now.getDate() - 7);
      } else if (timeframe === '30d') {
        cutoff.setDate(now.getDate() - 30);
      }
      const tfFiltered = list.filter((b: any) => {
        const bDate = new Date(b.createdAt || b.startTime || b.date);
        return bDate >= cutoff;
      });
      if (tfFiltered.length > 0) {
        list = tfFiltered;
      }
    }

    // Filter by selected space
    if (selectedSpaceId !== 'all') {
      list = list.filter((b: any) => {
        const spaceId = String(b?.parkingSpace?._id || b?.parkingSpace || '');
        return spaceId === selectedSpaceId;
      });
    }

    // Filter by search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((b: any) => {
        const id = String(b?._id || '').toLowerCase();
        const customer = String(b?.user?.name || b?.customerName || '').toLowerCase();
        const vehicle = String(b?.vehicleNumber || '').toLowerCase();
        const space = String(b?.parkingSpace?.title || b?.parkingSpaceTitle || '').toLowerCase();
        return id.includes(q) || customer.includes(q) || vehicle.includes(q) || space.includes(q);
      });
    }

    // Sort newest first
    return [...list].sort((a: any, b: any) => {
      const dateA = new Date(a.createdAt || a.startTime || 0).getTime();
      const dateB = new Date(b.createdAt || b.startTime || 0).getTime();
      return dateB - dateA;
    });
  }, [bookingsList, selectedSpaceId, searchQuery, timeframe]);

  const txTotals = useMemo(() => {
    let totalRevenue = 0;
    let totalCommission = 0;
    let totalVendorEarning = 0;

    filteredBookings.forEach((b: any) => {
      const paymentStatus = String(b?.paymentStatus || 'paid').toLowerCase();
      const isPaid = paymentStatus === 'paid';
      const isRefunded = paymentStatus === 'refunded';

      if (isPaid && !isRefunded) {
        const parkingRevenue = Number(
          b?.financialBreakdown?.parkingRevenue ??
          b?.priceAfterDiscount ??
          b?.parkingPrice ??
          b?.totalPrice ??
          0
        );
        const commission = Number(b?.financialBreakdown?.platformCommission ?? (parkingRevenue * 0.1));
        const storedVendorEarning = Number(b?.financialBreakdown?.vendorNetEarning ?? 0);
        const vendorEarning = storedVendorEarning > 0
          ? storedVendorEarning
          : Math.max(0, parkingRevenue - commission);
        totalRevenue += parkingRevenue;
        totalCommission += commission;
        totalVendorEarning += vendorEarning;
      }
    });

    return { totalRevenue, totalCommission, totalVendorEarning };
  }, [filteredBookings]);

  const totalPages = Math.max(1, Math.ceil(filteredBookings.length / txPerPage));
  const paginatedBookings = filteredBookings.slice((txPage - 1) * txPerPage, txPage * txPerPage);

  const hasBankDetails = Boolean(bankDetails?.accountNumber || bankDetails?.upiId);

  const v2W = analytics?.vehicles?.twoWheeler || { bookings: 0, revenue: 0, share: 0 };
  const v4W = analytics?.vehicles?.fourWheeler || { bookings: 0, revenue: 0, share: 0 };
  const vHW = analytics?.vehicles?.heavyWheeler || { bookings: 0, revenue: 0, share: 0 };

  const bookingsSettledTotal = useMemo(() => {
    return filteredBookings
      .filter((b: any) => b?.settlement?.status === 'settled' || b?.settlement?.status === 'paid' || b?.settlementStatus === 'settled')
      .reduce((sum: number, b: any) => {
        const val = Number(
          b?.settlement?.settledAmount ??
          b?.financialBreakdown?.vendorNetEarning ??
          ((b?.totalPrice || 0) * 0.9)
        );
        return sum + val;
      }, 0);
  }, [filteredBookings]);

  const settlementsPaidTotal = useMemo(() => {
    return (balance?.recentSettlements || [])
      .filter((s: any) => s.status === 'paid')
      .reduce((sum: number, s: any) => sum + Number(s.amount || 0), 0);
  }, [balance?.recentSettlements]);

  const totalBaseRevenue = filteredBookings.length > 0
    ? txTotals.totalRevenue
    : Number(analytics?.overview?.totalRevenue || payoutAnalytics?.financialSummary?.grossCustomerPaid || 0);
  const totalBookingsCount = filteredBookings.length || analytics?.overview?.totalBookings || payoutAnalytics?.financialSummary?.totalBookings || 0;
  const completedBookingsCount = filteredBookings.length > 0
    ? filteredBookings.filter((b: any) => String(b?.status || '').toLowerCase() === 'completed').length
    : Number(analytics?.overview?.completedBookings || payoutAnalytics?.financialSummary?.completedBookings || 0);

  const netEarnings = filteredBookings.length > 0
    ? txTotals.totalVendorEarning
    : Number(payoutAnalytics?.financialSummary?.vendorNetEarning || 0);

  const settledAmount = Math.max(
    Number(payoutAnalytics?.financialSummary?.settledAmount || 0),
    Number(balance?.payoutHealth?.allTimeSettledAmount || 0),
    Number(settlementsPaidTotal || 0),
    Number(bookingsSettledTotal || 0),
    Number(balance?.lastSettlement?.amount || 0)
  );
  const unsettledBal = Math.max(0, netEarnings - settledAmount);

  const revenueTrendData = useMemo(() => {
    if (payoutAnalytics?.dailyTrend && payoutAnalytics.dailyTrend.length > 0) {
      return payoutAnalytics.dailyTrend.slice(-6).map((d) => ({
        label: d.dayOfWeek || (d.date ? new Date(d.date).toLocaleDateString('en-IN', { weekday: 'short' }) : 'Day'),
        gross: Number(d.grossRevenue || 0),
        net: Number(d.vendorNetEarning || 0),
      }));
    }

    if (payoutAnalytics?.weeklyBreakdown && payoutAnalytics.weeklyBreakdown.length > 0) {
      return payoutAnalytics.weeklyBreakdown.slice(-6).map((w) => ({
        label: w.weekLabel ? w.weekLabel.split(' - ')[0] : `W${w.isoWeek}`,
        gross: Number(w.grossCustomerPaid || 0),
        net: Number(w.vendorNetEarning || 0),
      }));
    }

    // Fallback: 6 recent dates from filteredBookings
    const dateMap: Record<string, { label: string; gross: number; net: number }> = {};
    const days = 6;
    const now = new Date();
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-IN', { weekday: 'short' });
      dateMap[key] = { label, gross: 0, net: 0 };
    }

    filteredBookings.forEach((b: any) => {
      const isPaid = String(b?.paymentStatus || 'paid').toLowerCase() === 'paid';
      const isRefunded = String(b?.paymentStatus || '').toLowerCase() === 'refunded';
      if (isPaid && !isRefunded) {
        const dStr = (b.createdAt ? String(b.createdAt) : '').slice(0, 10);
        const rev = Number(b?.financialBreakdown?.parkingRevenue ?? b?.totalPrice ?? 0);
        const earn = Number(b?.financialBreakdown?.vendorNetEarning ?? (rev * 0.9));
        if (dateMap[dStr]) {
          dateMap[dStr].gross += rev;
          dateMap[dStr].net += earn;
        }
      }
    });

    return Object.values(dateMap);
  }, [payoutAnalytics, filteredBookings]);

  const vehicleChartData = useMemo(() => {
    return [
      {
        name: '2-Wheeler',
        revenue: Number(v2W.revenue || 0),
        bookings: Number(v2W.bookings || 0),
      },
      {
        name: '4-Wheeler',
        revenue: Number(v4W.revenue || 0),
        bookings: Number(v4W.bookings || 0),
      },
      {
        name: 'Heavy',
        revenue: Number(vHW.revenue || 0),
        bookings: Number(vHW.bookings || 0),
      },
    ];
  }, [v2W, v4W, vHW]);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-32 bg-slate-200 dark:bg-slate-800 rounded-3xl" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="h-28 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
          <div className="h-28 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
          <div className="h-28 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
          <div className="h-28 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (error && !balance) {
    return (
      <div className="p-6 rounded-3xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400">
        <p className="font-bold text-sm">{error}</p>
        <button
          onClick={handleManualRefresh}
          className="mt-3 px-4 py-2 text-xs font-bold bg-rose-600 text-white rounded-xl hover:bg-rose-700"
        >
          Try Again
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Modern, User-Friendly Vendor Financial Overview & Compact Charts Hub (Reference-Styled) */}
      <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xl space-y-5">
        {/* Upper Side: Timeframe Filter, Currency Note & Action Buttons */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            {/* Timeframe selector (Today, 7 Days, 30 Days, All Time) */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs font-bold">
              {(['today', '7d', '30d', 'all'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setTimeframe(t)}
                  className={`px-3 py-1.5 rounded-xl transition-all ${
                    timeframe === t
                      ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {t === 'today' ? 'Today' : t === '7d' ? '7 Days' : t === '30d' ? '30 Days' : 'All Time'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              onClick={handleManualRefresh}
              disabled={refreshing}
              className="p-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              title="Refresh Financials"
            >
              <MdRefresh className={`text-lg ${refreshing ? 'animate-spin' : ''}`} />
            </button>

            <button
              onClick={handleExportCSV}
              className="flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-black shadow-md shadow-emerald-500/20 transition-all cursor-pointer"
            >
              <MdFileDownload className="text-base" />
              Export CSV
            </button>
          </div>
        </div>

        {/* Row of 5 Compact, Sleek Reference-Style KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
          {/* Card 1: Total Revenue on Base Price */}
          <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-900/40 shadow-sm hover:shadow transition-all space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Total Revenue on Base Price</span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-purple-50 text-purple-600 dark:bg-purple-950/60 dark:text-purple-300">
                ₹
              </span>
            </div>
            <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              {fmt(totalBaseRevenue)}
            </div>
            <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500 truncate">
              {totalBookingsCount} total bookings
            </p>
          </div>

          {/* Card 2: Orders Count */}
          <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-sky-200 dark:border-sky-900/40 shadow-sm hover:shadow transition-all space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Orders Count</span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300">
                #
              </span>
            </div>
            <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              {totalBookingsCount}
            </div>
            <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500 truncate">
              {completedBookingsCount} completed ({totalBookingsCount > 0 ? Math.round((completedBookingsCount / totalBookingsCount) * 100) : 0}%)
            </p>
          </div>

          {/* Card 4: Net Earnings */}
          <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/40 shadow-sm hover:shadow transition-all space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Net Earnings</span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300">
                NET
              </span>
            </div>
            <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              {fmt(netEarnings)}
            </div>
            <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500 truncate">
              Vendor profit share
            </p>
          </div>

          {/* Card 5: Unsettled Balance */}
          <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-900/40 shadow-sm hover:shadow transition-all space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Unsettled Balance</span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300">
                PEND
              </span>
            </div>
            <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              {fmt(unsettledBal)}
            </div>
            <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500 truncate">
              Payout every {balance?.scheduleDays || 7} days
            </p>
          </div>

          {/* Card 6: Settled Payouts */}
          <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900/40 shadow-sm hover:shadow transition-all space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Settled Payouts</span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300">
                PAID
              </span>
            </div>
            <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              {fmt(settledAmount)}
            </div>
            <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500 truncate">
              {balance?.lastSettlement ? 'Last payout completed' : 'Direct deposit verified'}
            </p>
          </div>
        </div>

        {/* 2 Compact Bar Charts Side by Side (No Round Charts, Non-Occupying Height) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
          {/* Chart 1: Revenue & Net Earnings Trend */}
          <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800/70 space-y-2">
            <div className="flex items-center justify-between border-b border-slate-200/60 dark:border-slate-700/60 pb-2">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Period Overview
                </span>
                <h4 className="text-xs font-black text-slate-900 dark:text-white">
                  Gross Revenue vs Vendor Net Earnings
                </h4>
              </div>
              <div className="flex items-center gap-3 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-sky-400 inline-block" /> Gross
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" /> Net
                </span>
              </div>
            </div>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={revenueTrendData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" strokeOpacity={0.6} />
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tick={{ fontSize: 10, fill: '#64748b' }}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 10, fill: '#64748b' }}
                    tickFormatter={(v) => (v >= 1000 ? `₹${(v / 1000).toFixed(0)}k` : `₹${v}`)}
                  />
                  <Tooltip
                    content={({ active, payload, label }) => {
                      if (active && payload && payload.length) {
                        return (
                          <div className="p-2.5 rounded-xl bg-slate-900 text-white shadow-xl text-xs space-y-1 border border-slate-700 pointer-events-none">
                            <p className="font-bold text-slate-300">{label}</p>
                            <p className="text-sky-400 font-semibold">Gross: ₹{Number(payload[0]?.value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</p>
                            <p className="text-emerald-400 font-semibold">Net: ₹{Number(payload[1]?.value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</p>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Bar dataKey="gross" fill="#38bdf8" radius={[4, 4, 0, 0]} maxBarSize={24} />
                  <Bar dataKey="net" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={24} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Chart 2: Vehicle Segment Breakdown */}
          <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800/70 space-y-2">
            <div className="flex items-center justify-between border-b border-slate-200/60 dark:border-slate-700/60 pb-2">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Vehicle Type Breakdown
                </span>
                <h4 className="text-xs font-black text-slate-900 dark:text-white">
                  Revenue (₹) & Bookings by Vehicle
                </h4>
              </div>
              <div className="flex items-center gap-3 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-blue-500 inline-block" /> Revenue (₹)
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-purple-500 inline-block" /> Bookings
                </span>
              </div>
            </div>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={vehicleChartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" strokeOpacity={0.6} />
                  <XAxis
                    dataKey="name"
                    tickLine={false}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tick={{ fontSize: 10, fill: '#64748b' }}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 10, fill: '#64748b' }}
                    tickFormatter={(v) => (v >= 1000 ? `₹${(v / 1000).toFixed(0)}k` : `${v}`)}
                  />
                  <Tooltip
                    content={({ active, payload, label }) => {
                      if (active && payload && payload.length) {
                        return (
                          <div className="p-2.5 rounded-xl bg-slate-900 text-white shadow-xl text-xs space-y-1 border border-slate-700 pointer-events-none">
                            <p className="font-bold text-slate-300">{label}</p>
                            <p className="text-blue-400 font-semibold">Revenue: ₹{Number(payload[0]?.value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</p>
                            <p className="text-purple-400 font-semibold">Bookings: {payload[1]?.value || 0}</p>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Bar dataKey="revenue" fill="#3b82f6" radius={[4, 4, 0, 0]} maxBarSize={28} />
                  <Bar dataKey="bookings" fill="#a855f7" radius={[4, 4, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {/* Parking Space Transactions (Unified with Dropdown Selector) */}
      <div id="parking-transactions-section" className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xl space-y-4">
        {/* Header with Title, Active Space Stats & Dropdown Selector */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Parking Space Transactions
            </span>
            <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
              <MdLocalParking className="text-emerald-500" />
              {selectedSpace ? selectedSpace.title : 'All Parking Spaces'} Transactions
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                {filteredBookings.length} {filteredBookings.length === 1 ? 'record' : 'records'}
              </span>
            </h3>
            {selectedSpace ? (
              <p className="text-xs text-slate-400 mt-0.5">
                {selectedSpace.address || 'Address on file'} · <span className="font-bold text-emerald-600 dark:text-emerald-400">{fmt(selectedSpace.revenue)}</span> ({selectedSpace.bookings} {selectedSpace.bookings === 1 ? 'booking' : 'bookings'})
              </p>
            ) : (
              <p className="text-xs text-slate-400 mt-0.5">
                Showing transactions across all {registeredSpaces.length} registered parking spaces
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Parking Spaces Dropdown */}
            <div className="w-full sm:w-auto min-w-[220px]">
              <select
                value={selectedSpaceId}
                onChange={(e) => handleSpaceSelect(e.target.value)}
                className="w-full text-xs font-bold px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer shadow-sm transition-all"
                title="Select a parking space to view transactions"
              >
                <option value="all">All Parking Spaces ({registeredSpaces.length})</option>
                {registeredSpaces.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {sp.title}
                  </option>
                ))}
              </select>
            </div>

            {selectedSpaceId !== 'all' && (
              <button
                onClick={() => handleSpaceSelect('all')}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center gap-1"
                title="Reset to all spaces"
              >
                <MdClear className="text-sm" />
                Show All
              </button>
            )}

            <div className="relative">
              <MdSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm" />
              <input
                type="text"
                placeholder="Search booking ID, customer, vehicle..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setTxPage(1);
                }}
                className="pl-8 pr-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 w-52 sm:w-60"
              />
            </div>
          </div>
        </div>

        {filteredBookings.length === 0 ? (
          <div className="text-center py-10 text-xs text-slate-400 space-y-1">
            <p className="font-semibold text-slate-500 dark:text-slate-400 text-sm">No transactions found</p>
            <p>No bookings found matching your selected space and timeframe.</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs whitespace-nowrap">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    <th className="pb-3 pr-3">Date & Time</th>
                    <th className="pb-3 px-3">Booking ID</th>
                    <th className="pb-3 px-3">Customer Name</th>
                    <th className="pb-3 px-3">Vehicle No.</th>
                    <th className="pb-3 px-3">Parking Name</th>
                    <th className="pb-3 px-3">Item / Description</th>
                    <th className="pb-3 px-3 text-center">Status</th>
                    <th className="pb-3 px-3 text-center">Payment Status</th>
                    <th className="pb-3 px-3 text-center">Payment Method</th>
                    <th className="pb-3 px-3 text-right">Parking Revenue ₹</th>
                    <th className="pb-3 px-3 text-right">Commission ₹</th>
                    <th className="pb-3 pl-3 text-right">Vendor Earning ₹</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
                  {paginatedBookings.map((b: any) => {
                    const bId = String(b?._id || b?.bookingId || '');
                    const dateTime = b?.createdAt
                      ? new Date(b.createdAt).toLocaleString('en-IN')
                      : (b?.startTime ? new Date(b.startTime).toLocaleString('en-IN') : '—');
                    const customerName = b?.user?.name || b?.customerName || (b?.bookingType === 'walkin' ? 'Walk-in Customer' : 'Customer');
                    const vehicleNo = b?.vehicleNumber || '—';
                    const parkingName = b?.parkingSpace?.title || b?.parkingSpaceTitle || 'Parking Space';
                    const itemDescription = formatItemDescription(b);
                    const status = String(b?.status || 'accepted').toLowerCase();
                    const paymentStatus = String(b?.paymentStatus || 'paid').toLowerCase();
                    const paymentMethod = String(b?.paymentMethod || 'razorpay').toLowerCase();

                    const isPaid = paymentStatus === 'paid';
                    const isRefunded = paymentStatus === 'refunded';

                    let parkingRev = 0;
                    let comm = 0;
                    let vendorEarn = 0;

                    if (isPaid && !isRefunded) {
                      parkingRev = Number(
                        b?.financialBreakdown?.parkingRevenue ??
                        b?.priceAfterDiscount ??
                        b?.parkingPrice ??
                        b?.totalPrice ??
                        0
                      );
                      comm = Number(b?.financialBreakdown?.platformCommission ?? 0);
                      vendorEarn = Number(
                        b?.financialBreakdown?.vendorNetEarning ??
                        Math.max(0, parkingRev - comm)
                      );
                    }

                    return (
                      <tr key={bId || Math.random()} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-3 pr-3 text-slate-600 dark:text-slate-300 font-medium">
                          {dateTime}
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px] text-slate-700 dark:text-slate-300 select-all" title={bId}>
                          {bId}
                        </td>
                        <td className="py-3 px-3 text-slate-800 dark:text-white font-bold">
                          {customerName}
                        </td>
                        <td className="py-3 px-3 text-slate-700 dark:text-slate-200 font-mono text-xs">
                          {vehicleNo}
                        </td>
                        <td className="py-3 px-3 text-slate-800 dark:text-slate-200">
                          {parkingName}
                        </td>
                        <td className="py-3 px-3 text-slate-600 dark:text-slate-400">
                          {itemDescription}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${getStatusBadgeClass(status)}`}>
                            {status}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${getPaymentStatusBadgeClass(paymentStatus)}`}>
                            {paymentStatus}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center text-slate-600 dark:text-slate-400 font-semibold uppercase text-[11px]">
                          {paymentMethod}
                        </td>
                        <td className="py-3 px-3 text-right font-semibold text-slate-700 dark:text-slate-200">
                          {fmt(parkingRev)}
                        </td>
                        <td className="py-3 px-3 text-right font-semibold text-rose-500/80">
                          {comm > 0 ? `-${fmt(comm)}` : fmt(0)}
                        </td>
                        <td className="py-3 pl-3 text-right font-black text-emerald-600 dark:text-emerald-400">
                          {fmt(vendorEarn)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-200 dark:border-slate-700 font-black text-slate-900 dark:text-white bg-slate-50/50 dark:bg-slate-800/20">
                    <td colSpan={9} className="py-3.5 pr-3 text-right uppercase tracking-wider text-xs">
                      TOTALS
                    </td>
                    <td className="py-3.5 px-3 text-right text-slate-900 dark:text-white">
                      {fmt(txTotals.totalRevenue)}
                    </td>
                    <td className="py-3.5 px-3 text-right text-rose-600 dark:text-rose-400">
                      {txTotals.totalCommission > 0 ? `-${fmt(txTotals.totalCommission)}` : fmt(0)}
                    </td>
                    <td className="py-3.5 pl-3 text-right text-emerald-600 dark:text-emerald-400 text-sm">
                      {fmt(txTotals.totalVendorEarning)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Pagination Controls */}
            {filteredBookings.length > 0 && (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-slate-600 dark:text-slate-300">Rows per page:</span>
                  <div className="relative inline-flex items-center">
                    <select
                      value={txPerPage}
                      onChange={(e) => {
                        setTxPerPage(Number(e.target.value));
                        setTxPage(1);
                      }}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg pl-3 pr-7 py-1 text-slate-700 dark:text-slate-200 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer shadow-sm appearance-none min-w-[64px]"
                    >
                      <option value={10}>10</option>
                      <option value={20}>20</option>
                      <option value={50}>50</option>
                      <option value={100}>100</option>
                    </select>
                    <MdKeyboardArrowDown className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none text-base" />
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span>
                    Page <strong className="text-slate-800 dark:text-white">{txPage}</strong> of{' '}
                    <strong className="text-slate-800 dark:text-white">{totalPages || 1}</strong>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setTxPage((p) => Math.max(1, p - 1))}
                      disabled={txPage <= 1}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-30 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      title="Previous Page"
                    >
                      <MdChevronLeft className="text-base" />
                    </button>
                    <button
                      onClick={() => setTxPage((p) => Math.min(totalPages, p + 1))}
                      disabled={txPage >= totalPages}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-30 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      title="Next Page"
                    >
                      <MdChevronRight className="text-base" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Combined Payout Hub: Settlement History, Bank Details & Weekly Partner Statements */}
      <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xl space-y-6">
        {/* Upper Side: Payout History & Payout Bank Details */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Settlement Batches */}
          <div className="p-5 rounded-2xl bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800/60 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Settlement Records
                </span>
                <h3 className="text-lg font-black text-slate-900 dark:text-white">
                  Payout History
                </h3>
              </div>
              <MdHistory className="text-2xl text-slate-400" />
            </div>

            {(!balance?.recentSettlements || balance.recentSettlements.length === 0) ? (
              <div className="text-center py-8 text-xs text-slate-400">
                No completed settlement batches yet. Payouts are generated every {balance?.scheduleDays || 7} days.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {(balance?.recentSettlements || []).map((s) => (
                  <div key={s.batchId} className="flex items-center justify-between py-3 first:pt-0 last:pb-0">
                    <div>
                      <div className="flex items-center gap-1.5">
                        {s.status === 'paid' ? (
                          <MdCheckCircle className="text-emerald-500 text-sm" />
                        ) : (
                          <MdCancel className="text-slate-400 text-sm" />
                        )}
                        <span className="text-sm font-bold text-slate-900 dark:text-white">
                          {fmt(s.amount)}
                        </span>
                        {s.status === 'cancelled' && (
                          <span className="text-[10px] font-bold uppercase text-rose-500 bg-rose-50 px-1.5 py-0.5 rounded">
                            Cancelled
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5">
                        {new Date(s.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                        {' · '}{s.bookingCount} booking{s.bookingCount === 1 ? '' : 's'}
                      </div>
                    </div>
                    <span className="text-[10px] text-slate-400 font-mono truncate max-w-[100px]" title={s.batchId}>
                      {s.batchId}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Bank & UPI Account Details */}
          <div className="p-5 rounded-2xl bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800/60 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Direct Deposit Account
                </span>
                <h3 className="text-lg font-black text-slate-900 dark:text-white">
                  Payout Bank Details
                </h3>
              </div>
              {!bankEditing && (
                <button
                  onClick={startEditingBank}
                  className="flex items-center gap-1 text-xs font-bold text-emerald-600 hover:text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800 transition-colors"
                >
                  <MdEdit className="text-sm" />
                  {hasBankDetails ? 'Edit / Override' : 'Add Bank'}
                </button>
              )}
            </div>

            {!bankEditing && !hasBankDetails && (
              <div className="p-4 rounded-2xl bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-800/40 text-xs text-amber-700 dark:text-amber-300">
                No payout account on file yet. Please add a bank account or UPI ID to receive automatic payouts.
              </div>
            )}

            {!bankEditing && hasBankDetails && (
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70 space-y-2 text-xs shadow-sm">
                {bankDetails?.accountHolderName && (
                  <div className="flex justify-between">
                    <span className="text-slate-400 font-medium">Account Holder:</span>
                    <span className="font-bold text-slate-800 dark:text-white">{bankDetails.accountHolderName}</span>
                  </div>
                )}
                {bankDetails?.accountNumber && (
                  <div className="flex justify-between">
                    <span className="text-slate-400 font-medium">Account Number:</span>
                    <span className="font-mono font-bold text-slate-800 dark:text-white">••••{bankDetails.accountNumber.slice(-4)}</span>
                  </div>
                )}
                {bankDetails?.ifscCode && (
                  <div className="flex justify-between">
                    <span className="text-slate-400 font-medium">IFSC Code:</span>
                    <span className="font-mono font-bold text-slate-800 dark:text-white">{bankDetails.ifscCode}</span>
                  </div>
                )}
                {bankDetails?.bankName && (
                  <div className="flex justify-between">
                    <span className="text-slate-400 font-medium">Bank Name:</span>
                    <span className="font-bold text-slate-800 dark:text-white">{bankDetails.bankName}</span>
                  </div>
                )}
                {bankDetails?.upiId && (
                  <div className="flex justify-between">
                    <span className="text-slate-400 font-medium">UPI ID:</span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">{bankDetails.upiId}</span>
                  </div>
                )}
                <div className="text-[10px] text-slate-400 pt-2 border-t border-slate-200/40 dark:border-slate-700/40">
                  {bankDetails?.source === 'captainProfile'
                    ? 'Source: Verified onboarding profile.'
                    : 'Source: Self-service override entered by vendor.'}
                </div>
              </div>
            )}

            {bankEditing && (
              <div className="space-y-3 pt-1">
                <input
                  type="text"
                  placeholder="Account Holder Name"
                  value={bankForm.accountHolderName || ''}
                  onChange={(e) => setBankForm({ ...bankForm, accountHolderName: e.target.value })}
                  className="w-full text-xs font-semibold border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 bg-white dark:bg-slate-900 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <input
                  type="text"
                  placeholder="Bank Account Number"
                  value={bankForm.accountNumber || ''}
                  onChange={(e) => setBankForm({ ...bankForm, accountNumber: e.target.value })}
                  className="w-full text-xs font-semibold border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 bg-white dark:bg-slate-900 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    placeholder="IFSC Code"
                    value={bankForm.ifscCode || ''}
                    onChange={(e) => setBankForm({ ...bankForm, ifscCode: e.target.value.toUpperCase() })}
                    className="w-full text-xs font-semibold border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 bg-white dark:bg-slate-900 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <input
                    type="text"
                    placeholder="Bank Name"
                    value={bankForm.bankName || ''}
                    onChange={(e) => setBankForm({ ...bankForm, bankName: e.target.value })}
                    className="w-full text-xs font-semibold border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 bg-white dark:bg-slate-900 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div className="text-center text-[10px] text-slate-400 font-bold uppercase">or UPI</div>
                <input
                  type="text"
                  placeholder="UPI ID (e.g. name@okhdfcbank)"
                  value={bankForm.upiId || ''}
                  onChange={(e) => setBankForm({ ...bankForm, upiId: e.target.value })}
                  className="w-full text-xs font-semibold border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 bg-white dark:bg-slate-900 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <div className="flex gap-2 pt-2">
                  <button
                    onClick={saveBankDetails}
                    disabled={bankSaving}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50 transition-colors"
                  >
                    <MdSave className="text-sm" />
                    {bankSaving ? 'Saving...' : 'Save Bank Details'}
                  </button>
                  <button
                    onClick={() => setBankEditing(false)}
                    disabled={bankSaving}
                    className="flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 text-xs font-bold hover:bg-slate-50 transition-colors"
                  >
                    <MdClose className="text-sm" />
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Lower Side: Weekly Disbursement Breakdown (Ola/Uber Driver Partner Style) */}
        <div className="border-t border-slate-100 dark:border-slate-800 pt-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Ola / Uber Style Partner Statements
              </span>
              <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                <MdDateRange className="text-emerald-500" />
                Weekly Disbursement Breakdown
              </h3>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
              {payoutAnalytics?.weeklyBreakdown?.length || 0} Week{(payoutAnalytics?.weeklyBreakdown?.length || 0) === 1 ? '' : 's'} in Selected Window
            </span>
          </div>

          {(!payoutAnalytics?.weeklyBreakdown || payoutAnalytics.weeklyBreakdown.length === 0) ? (
            <div className="text-center py-8 text-xs text-slate-400">
              No weekly earning statements found for the selected timeframe.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    <th className="pb-3 font-bold">Week Period</th>
                    <th className="pb-3 font-bold text-center">Bookings</th>
                    <th className="pb-3 font-bold text-right">Gross Paid</th>
                    <th className="pb-3 font-bold text-right">Commission</th>
                    <th className="pb-3 font-bold text-right">Your Net Earning</th>
                    <th className="pb-3 font-bold text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {(payoutAnalytics?.weeklyBreakdown || []).map((row) => (
                    <tr key={`${row.isoYear}-W${row.isoWeek}`} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-3.5 pr-3 font-bold text-slate-800 dark:text-slate-200">
                        {row.weekLabel}
                      </td>
                      <td className="py-3.5 px-2 text-center text-slate-600 dark:text-slate-300 font-medium">
                        {row.bookingCount}
                      </td>
                      <td className="py-3.5 px-2 text-right font-medium text-slate-500">
                        {fmt(row.grossCustomerPaid)}
                      </td>
                      <td className="py-3.5 px-2 text-right font-medium text-rose-500/80">
                        -{fmt(row.platformCommission)}
                      </td>
                      <td className="py-3.5 pl-2 text-right font-black text-emerald-600 dark:text-emerald-400 text-sm">
                        {fmt(row.vendorNetEarning)}
                      </td>
                      <td className="py-3.5 pl-3 text-center">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                          row.settlementStatus === 'settled'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800'
                            : row.settlementStatus === 'processing'
                            ? 'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800'
                            : row.settlementStatus === 'partially_settled'
                            ? 'bg-sky-50 text-sky-700 border border-sky-200 dark:bg-sky-950/40 dark:text-sky-400 dark:border-sky-800'
                            : 'bg-slate-100 text-slate-600 border border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                        }`}>
                          {row.settlementStatus === 'settled'
                            ? 'Settled'
                            : row.settlementStatus === 'processing'
                            ? 'In Transit'
                            : row.settlementStatus === 'partially_settled'
                            ? 'Partial'
                            : 'Pending'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
