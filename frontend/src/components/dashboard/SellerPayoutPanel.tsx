// frontend/src/components/dashboard/SellerPayoutPanel.tsx
import React, { useEffect, useState, useCallback } from 'react';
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
  MdSpeed,
  MdShield,
  MdCalendarToday,
} from 'react-icons/md';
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

const fmt = (n: number) => `₹${(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const emptyBankForm: BankDetails = { accountHolderName: '', accountNumber: '', ifscCode: '', bankName: '', upiId: '' };

export default function SellerPayoutPanel() {
  const [balance, setBalance] = useState<SellerBalance | null>(null);
  const [analytics, setAnalytics] = useState<DeepAnalytics | null>(null);
  const [payoutAnalytics, setPayoutAnalytics] = useState<PayoutAnalyticsData | null>(null);
  const [topSpaces, setTopSpaces] = useState<TopSpace[]>([]);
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
      const [balanceRes, statsRes, payoutAnalyticsRes]: any = await Promise.all([
        api.get('/payouts/seller/balance'),
        api.get(`/dashboard/provider-stats?timeframe=${timeframe}`),
        api.get(`/payouts/seller/analytics?timeframe=${payoutTimeframe}`),
      ]);

      setBalance(balanceRes.data);
      setBankDetails(balanceRes.data.bankDetails || {});

      if (payoutAnalyticsRes.data?.success) {
        setPayoutAnalytics(payoutAnalyticsRes.data);
      }

      if (statsRes.data?.deepAnalytics) {
        setAnalytics(statsRes.data.deepAnalytics);
      }
      if (Array.isArray(statsRes.data?.topSpaces)) {
        setTopSpaces(statsRes.data.topSpaces);
      }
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

  const handleExportCSV = () => {
    if (!balance && !analytics) {
      toast.error('No financial data available to export');
      return;
    }

    const headers = [
      'Category',
      'Item / Description',
      'Count / Bookings',
      'Revenue (INR)',
      'Status / Actual Price (INR)',
      'Details',
    ];

    const rows: string[][] = [];

    // Helper to calculate actual price going to vendor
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

    // Financial balance summary
    rows.push(['Balance', 'Current Unsettled Balance', String(balance?.currentBalanceBookingCount || 0), String(balance?.currentBalance || 0), 'Pending Clearance', `Cleared every ${balance?.scheduleDays || 7} days`]);
    if (balance?.processing) {
      rows.push(['Balance', 'In-Processing Settlement', String(balance.processing.bookingCount || 0), String(balance.processing.amount || 0), 'Processing', 'Expected within 24-48 hrs']);
    }
    if (balance?.lastSettlement) {
      rows.push(['Balance', 'Last Confirmed Settlement', '—', String(balance.lastSettlement.amount || 0), 'Paid', `Ref: ${balance.lastSettlement.reference} on ${new Date(balance.lastSettlement.date).toLocaleDateString()}`]);
    }

    // Vehicle breakdown - export actual vendor price instead of share percentage
    if (analytics?.vehicles) {
      rows.push(['Vehicle Breakdown', '2-Wheeler', String(analytics.vehicles.twoWheeler.bookings), String(analytics.vehicles.twoWheeler.revenue), getVendorActualPrice(analytics.vehicles.twoWheeler, analytics.vehicles.twoWheeler.revenue), 'Motorcycles, Scooters']);
      rows.push(['Vehicle Breakdown', '4-Wheeler', String(analytics.vehicles.fourWheeler.bookings), String(analytics.vehicles.fourWheeler.revenue), getVendorActualPrice(analytics.vehicles.fourWheeler, analytics.vehicles.fourWheeler.revenue), 'Cars, SUVs, Sedans']);
      rows.push(['Vehicle Breakdown', 'Heavy-Wheeler', String(analytics.vehicles.heavyWheeler.bookings), String(analytics.vehicles.heavyWheeler.revenue), getVendorActualPrice(analytics.vehicles.heavyWheeler, analytics.vehicles.heavyWheeler.revenue), 'Trucks, Buses, Commercial']);
    }

    // Channel breakdown - export actual vendor price instead of share percentage
    if (analytics?.channels) {
      rows.push(['Channel Breakdown', 'Online App Bookings', String(analytics.channels.online.bookings), String(analytics.channels.online.revenue), getVendorActualPrice(analytics.channels.online, analytics.channels.online.revenue), `Completed: ${analytics.channels.online.completed}`]);
      rows.push(['Channel Breakdown', 'Walk-In On-Site Bookings', String(analytics.channels.walkIn.bookings), String(analytics.channels.walkIn.revenue), getVendorActualPrice(analytics.channels.walkIn, analytics.channels.walkIn.revenue), `Completed: ${analytics.channels.walkIn.completed}`]);
    }

    // Space-wise revenue
    topSpaces.forEach((s) => {
      rows.push(['Space Revenue', s.title || 'Space', String(s.bookings), String(s.revenue), 'Active', s.address || '—']);
    });

    // Settlements
    (balance?.recentSettlements || []).forEach((st) => {
      rows.push(['Past Payout', st.batchId, String(st.bookingCount), String(st.amount), st.status.toUpperCase(), new Date(st.date).toLocaleDateString()]);
    });

    const csvContent = [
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
  };

  const hasBankDetails = Boolean(bankDetails?.accountNumber || bankDetails?.upiId);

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

  const v2W = analytics?.vehicles?.twoWheeler || { bookings: 0, revenue: 0, share: 0 };
  const v4W = analytics?.vehicles?.fourWheeler || { bookings: 0, revenue: 0, share: 0 };
  const vHW = analytics?.vehicles?.heavyWheeler || { bookings: 0, revenue: 0, share: 0 };
  const totalVehiclesRev = (v2W.revenue || 0) + (v4W.revenue || 0) + (vHW.revenue || 0);

  return (
    <div className="space-y-6">
      {/* Header and Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 glass-panel rounded-3xl p-6 shadow-xl">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800 mb-2">
            Owner Payouts & Revenue Analytics
          </span>
          <h2 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            Financial Dashboard
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Real-time balance, vehicle revenue breakdown, settlements & CSV export
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Timeframe selector */}
          <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs font-bold">
            {(['today', '7d', '30d', 'all'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTimeframe(t)}
                className={`px-3 py-1.5 rounded-xl transition-all ${
                  timeframe === t
                    ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                {t === 'today' ? 'Today' : t === '7d' ? '7 Days' : t === '30d' ? '30 Days' : 'All Time'}
              </button>
            ))}
          </div>

          <button
            onClick={handleManualRefresh}
            disabled={refreshing}
            className="p-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 transition-colors"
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

      {/* KPI 4-Card Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Current Balance */}
        <div className="bg-gradient-to-br from-emerald-500 to-teal-600 rounded-3xl p-5 text-white shadow-lg relative overflow-hidden">
          <div className="flex items-center justify-between text-emerald-100 text-xs font-bold uppercase tracking-wider">
            <span className="flex items-center gap-1.5">
              <MdAccountBalanceWallet className="text-base" />
              Unsettled Balance
            </span>
            <span className="bg-emerald-400/20 px-2 py-0.5 rounded-full text-[10px]">
              Every {balance?.scheduleDays || 7}d
            </span>
          </div>
          <div className="text-3xl font-black mt-3 tracking-tight">
            {fmt(balance?.currentBalance || 0)}
          </div>
          <p className="text-emerald-100/90 text-xs mt-1.5 font-medium">
            {balance?.currentBalanceBookingCount || 0} booking{(balance?.currentBalanceBookingCount || 0) === 1 ? '' : 's'} pending clearance
          </p>
        </div>

        {/* Card 2: Period Total Revenue */}
        <div className="bg-gradient-to-br from-sky-500 to-indigo-600 rounded-3xl p-5 text-white shadow-lg relative overflow-hidden">
          <div className="flex items-center justify-between text-sky-100 text-xs font-bold uppercase tracking-wider">
            <span className="flex items-center gap-1.5">
              <MdTrendingUp className="text-base" />
              Total Revenue ({timeframe})
            </span>
          </div>
          <div className="text-3xl font-black mt-3 tracking-tight">
            {fmt(analytics?.overview?.totalRevenue || 0)}
          </div>
          <p className="text-sky-100/90 text-xs mt-1.5 font-medium">
            {analytics?.overview?.totalBookings || 0} total · {analytics?.overview?.completedBookings || 0} completed
          </p>
        </div>

        {/* Card 3: In-Processing Settlement */}
        <div className="bg-gradient-to-br from-amber-500 to-orange-600 rounded-3xl p-5 text-white shadow-lg relative overflow-hidden">
          <div className="flex items-center justify-between text-amber-100 text-xs font-bold uppercase tracking-wider">
            <span className="flex items-center gap-1.5">
              <MdHourglassEmpty className="text-base" />
              Processing
            </span>
            <span className="bg-amber-400/20 px-2 py-0.5 rounded-full text-[10px]">
              24-48 hrs
            </span>
          </div>
          <div className="text-3xl font-black mt-3 tracking-tight">
            {fmt(balance?.processing?.amount || 0)}
          </div>
          <p className="text-amber-100/90 text-xs mt-1.5 font-medium">
            {balance?.processing?.bookingCount || 0} booking{(balance?.processing?.bookingCount || 0) === 1 ? '' : 's'} in transit
          </p>
        </div>

        {/* Card 4: Last Settlement Received */}
        <div className="bg-gradient-to-br from-purple-500 to-indigo-700 rounded-3xl p-5 text-white shadow-lg relative overflow-hidden">
          <div className="flex items-center justify-between text-purple-100 text-xs font-bold uppercase tracking-wider">
            <span className="flex items-center gap-1.5">
              <MdCheckCircle className="text-base" />
              Last Payout Received
            </span>
          </div>
          <div className="text-3xl font-black mt-3 tracking-tight">
            {fmt(balance?.lastSettlement?.amount || 0)}
          </div>
          <p className="text-purple-100/90 text-xs mt-1.5 font-medium truncate">
            {balance?.lastSettlement
              ? `${new Date(balance.lastSettlement.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })} · Ref: ${balance.lastSettlement.reference}`
              : 'No completed payouts yet'}
          </p>
        </div>
      </div>

      {/* Ola/Uber Style Weekly Forecast & Payout Health Banner */}
      {balance?.weeklyForecast && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-5 rounded-3xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 shadow-sm space-y-2">
            <div className="flex items-center justify-between text-emerald-800 dark:text-emerald-300 text-xs font-bold uppercase tracking-wider">
              <span className="flex items-center gap-1.5">
                <MdCalendarToday className="text-base text-emerald-600 dark:text-emerald-400" />
                This Week's Earnings
              </span>
              <span className="bg-emerald-200/60 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300 px-2 py-0.5 rounded-full text-[10px] font-black">
                Current Mon–Sun
              </span>
            </div>
            <div className="text-2xl font-black text-slate-900 dark:text-white">
              {fmt(balance.weeklyForecast.currentWeekEarned)}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {balance.weeklyForecast.currentWeekBookingCount} booking{balance.weeklyForecast.currentWeekBookingCount === 1 ? '' : 's'} completed this calendar week
            </p>
          </div>

          <div className="p-5 rounded-3xl bg-indigo-50/80 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/50 shadow-sm space-y-2">
            <div className="flex items-center justify-between text-indigo-800 dark:text-indigo-300 text-xs font-bold uppercase tracking-wider">
              <span className="flex items-center gap-1.5">
                <MdSpeed className="text-base text-indigo-600 dark:text-indigo-400" />
                Projected Next Payout
              </span>
              <span className="bg-indigo-200/60 dark:bg-indigo-900/50 text-indigo-800 dark:text-indigo-300 px-2 py-0.5 rounded-full text-[10px] font-black">
                {new Date(balance.weeklyForecast.projectedNextPayoutDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
              </span>
            </div>
            <div className="text-2xl font-black text-slate-900 dark:text-white">
              {fmt(balance.weeklyForecast.readyForSettlementAmount)}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {balance.weeklyForecast.onHoldAmount > 0
                ? `${fmt(balance.weeklyForecast.onHoldAmount)} pending ${balance.weeklyForecast.holdPeriodHours}h hold clearance`
                : 'All cleared earnings ready for scheduled transfer'}
            </p>
          </div>

          <div className="p-5 rounded-3xl bg-teal-50/80 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800/50 shadow-sm space-y-2">
            <div className="flex items-center justify-between text-teal-800 dark:text-teal-300 text-xs font-bold uppercase tracking-wider">
              <span className="flex items-center gap-1.5">
                <MdShield className="text-base text-teal-600 dark:text-teal-400" />
                Settlement Fulfillment
              </span>
              <span className="bg-teal-200/60 dark:bg-teal-900/50 text-teal-800 dark:text-teal-300 px-2 py-0.5 rounded-full text-[10px] font-black">
                {balance.payoutHealth?.fulfillmentRate || 100}% Health
              </span>
            </div>
            <div className="text-2xl font-black text-slate-900 dark:text-white">
              {fmt(balance.payoutHealth?.allTimeSettledAmount || 0)}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {balance.payoutHealth?.lifetimeBookingsSettled || 0} lifetime bookings successfully disbursed
            </p>
          </div>
        </div>
      )}

      {/* Vehicle Type Deep Revenue Breakdown (2-Wheeler, 4-Wheeler, Heavy) */}
      <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xl space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Vehicle Segment Breakdown
            </span>
            <h3 className="text-lg font-black text-slate-900 dark:text-white">
              Revenue & Bookings By Vehicle Type
            </h3>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
            Total Vehicle Revenue: {fmt(totalVehiclesRev)}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* 2-Wheeler */}
          <div className="p-4 rounded-2xl bg-sky-50/60 dark:bg-sky-950/30 border border-sky-200/60 dark:border-sky-800/40 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                  <MdTwoWheeler className="text-xl" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">2-Wheeler</h4>
                  <p className="text-[10px] text-slate-400">Bikes, Scooters</p>
                </div>
              </div>
              <span className="text-xs font-black text-sky-600 dark:text-sky-400 bg-sky-100 dark:bg-sky-900/50 px-2 py-0.5 rounded-full">
                {v2W.share}% Share
              </span>
            </div>

            <div className="pt-1">
              <div className="text-2xl font-black text-slate-900 dark:text-white">
                {fmt(v2W.revenue)}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {v2W.bookings} booking{v2W.bookings === 1 ? '' : 's'}
              </p>
            </div>

            {/* Visual share bar */}
            <div className="w-full bg-slate-200 dark:bg-slate-700 h-2 rounded-full overflow-hidden">
              <div
                className="bg-sky-500 h-full rounded-full transition-all duration-500"
                style={{ width: `${Math.min(100, v2W.share)}%` }}
              />
            </div>
          </div>

          {/* 4-Wheeler */}
          <div className="p-4 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-800/40 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <MdDirectionsCar className="text-xl" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">4-Wheeler</h4>
                  <p className="text-[10px] text-slate-400">Cars, Sedans, SUVs</p>
                </div>
              </div>
              <span className="text-xs font-black text-emerald-600 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-900/50 px-2 py-0.5 rounded-full">
                {v4W.share}% Share
              </span>
            </div>

            <div className="pt-1">
              <div className="text-2xl font-black text-slate-900 dark:text-white">
                {fmt(v4W.revenue)}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {v4W.bookings} booking{v4W.bookings === 1 ? '' : 's'}
              </p>
            </div>

            {/* Visual share bar */}
            <div className="w-full bg-slate-200 dark:bg-slate-700 h-2 rounded-full overflow-hidden">
              <div
                className="bg-emerald-500 h-full rounded-full transition-all duration-500"
                style={{ width: `${Math.min(100, v4W.share)}%` }}
              />
            </div>
          </div>

          {/* Heavy-Wheeler */}
          <div className="p-4 rounded-2xl bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-800/40 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <MdLocalShipping className="text-xl" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">Heavy-Wheeler</h4>
                  <p className="text-[10px] text-slate-400">Trucks, Buses, Commercial</p>
                </div>
              </div>
              <span className="text-xs font-black text-amber-600 dark:text-amber-400 bg-amber-100 dark:bg-amber-900/50 px-2 py-0.5 rounded-full">
                {vHW.share}% Share
              </span>
            </div>

            <div className="pt-1">
              <div className="text-2xl font-black text-slate-900 dark:text-white">
                {fmt(vHW.revenue)}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {vHW.bookings} booking{vHW.bookings === 1 ? '' : 's'}
              </p>
            </div>

            {/* Visual share bar */}
            <div className="w-full bg-slate-200 dark:bg-slate-700 h-2 rounded-full overflow-hidden">
              <div
                className="bg-amber-500 h-full rounded-full transition-all duration-500"
                style={{ width: `${Math.min(100, vHW.share)}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Channel Breakdown (Online vs Walk-In) & Top Spaces Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Channel & Payment Distribution */}
        <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xl space-y-4">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            Channel & Payment Breakdown
          </span>
          <h3 className="text-lg font-black text-slate-900 dark:text-white">
            Online App vs Walk-In Drivers
          </h3>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/60 dark:border-indigo-800/40">
              <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 block uppercase tracking-wider">
                Online App Bookings
              </span>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                {fmt(analytics?.channels?.online?.revenue || 0)}
              </p>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium block mt-1">
                {analytics?.channels?.online?.bookings || 0} bookings ({analytics?.channels?.online?.bookingShare || 0}%)
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200/60 dark:border-teal-800/40">
              <span className="text-[11px] font-bold text-teal-700 dark:text-teal-300 block uppercase tracking-wider">
                Walk-In On-Site
              </span>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                {fmt(analytics?.channels?.walkIn?.revenue || 0)}
              </p>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium block mt-1">
                {analytics?.channels?.walkIn?.bookings || 0} bookings ({analytics?.channels?.walkIn?.bookingShare || 0}%)
              </span>
            </div>
          </div>

          {/* Payment Methods */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-3 gap-2 text-center text-xs">
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50">
              <span className="text-[10px] text-slate-400 block font-semibold">Razorpay Online</span>
              <span className="font-extrabold text-slate-800 dark:text-white mt-0.5 block">
                {fmt(analytics?.paymentMethods?.razorpay?.revenue || 0)}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50">
              <span className="text-[10px] text-slate-400 block font-semibold">Cash On-Site</span>
              <span className="font-extrabold text-slate-800 dark:text-white mt-0.5 block">
                {fmt(analytics?.paymentMethods?.cash?.revenue || 0)}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50">
              <span className="text-[10px] text-slate-400 block font-semibold">FASTag / Other</span>
              <span className="font-extrabold text-slate-800 dark:text-white mt-0.5 block">
                {fmt(analytics?.paymentMethods?.fastag?.revenue || 0)}
              </span>
            </div>
          </div>
        </div>

        {/* Space-by-Space Revenue Performance */}
        <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xl space-y-4">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            Parking Space Performance
          </span>
          <h3 className="text-lg font-black text-slate-900 dark:text-white">
            Revenue By Space ({topSpaces.length})
          </h3>

          {topSpaces.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              No revenue recorded for your parking spaces in this timeframe.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
              {topSpaces.map((sp) => (
                <div
                  key={sp.parkingSpaceId}
                  className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/50 dark:border-slate-700/50"
                >
                  <div className="min-w-0 pr-2">
                    <span className="font-bold text-sm text-slate-900 dark:text-white block truncate">
                      {sp.title}
                    </span>
                    <span className="text-[11px] text-slate-400 block truncate">
                      {sp.address || 'Address on file'}
                    </span>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <span className="font-extrabold text-sm text-emerald-600 dark:text-emerald-400 block">
                      {fmt(sp.revenue)}
                    </span>
                    <span className="text-[10px] text-slate-400 block">
                      {sp.bookings} booking{sp.bookings === 1 ? '' : 's'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Ola/Uber Driver Partner Style: Week-by-Week Payout Statements */}
      <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xl space-y-4">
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
                {payoutAnalytics.weeklyBreakdown.map((row) => (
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

      {/* Past Payouts History & Bank Details */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Settlement Batches */}
        <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xl space-y-4">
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
              {balance.recentSettlements.map((s) => (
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
        <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xl space-y-4">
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
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/50 dark:border-slate-700/50 space-y-2 text-xs">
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
    </div>
  );
}
