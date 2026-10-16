import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useTranslation } from 'react-i18next';
import {
  Clock,
  CheckCircle,
  XCircle,
  Loader,
  TrendingUp,
  Calendar,
  ArrowUpRight,
  ArrowDownRight,
  Activity,
  ShieldCheck,
  Percent,
  Sparkles,
  AlertCircle,
  IndianRupee,
  Car,
  Bike,
  Truck,
  Users,
  CreditCard,
  Banknote,
  Smartphone,
  Flame,
  Zap,
  BarChart3,
  Layers,
} from 'lucide-react';
import {
  Booking,
  Provider,
  ProviderStats,
  MonthlyEarning,
  PerSpaceStats,
  SpaceOption,
} from '../../types';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';

// ─── Formatters ──────────────────────────────────────────────────────────────

const formatMonthlyEarnings = (data: MonthlyEarning[]) => {
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return data.map((item) => ({
    name: `${monthNames[item._id.month - 1]} ${String(item._id.year).slice(2)}`,
    Earnings: item.total,
  }));
};

const formatSpaceStats = (stats: ProviderStats['spaceStats']) =>
  [
    { name: 'Approved', value: stats.approved, color: '#10b981' },
    { name: 'Pending', value: stats.pending, color: '#f59e0b' },
    { name: 'Inactive', value: stats.inactive, color: '#ef4444' },
  ].filter((i) => i.value > 0);

const buildBookingTrend = (stats: ProviderStats['bookingsLast7Days']) => {
  const today = new Date();
  return Array.from({ length: 7 }).map((_, idx) => {
    const date = new Date(today);
    date.setDate(today.getDate() - (6 - idx));
    const entry = stats?.find(
      (i) =>
        i.year === date.getFullYear() &&
        i.month === date.getMonth() + 1 &&
        i.day === date.getDate()
    );
    return {
      name: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      count: entry?.count ?? 0,
    };
  });
};

const toStringSafe = (v: any): string => {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (typeof v === 'object' && 'city' in v) return `${v.street ?? ''}, ${v.city ?? ''}`.trim().replace(/^,\s*/, '');
  try { return JSON.stringify(v); } catch { return String(v); }
};

const toNumberSafe = (v: any, fallback = 0): number => {
  if (v === null || v === undefined) return fallback;
  if (typeof v === 'number') return v;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

// ─── Tooltip components ───────────────────────────────────────────────────────

const BarTip = ({ active, payload, label }: any) =>
  active && payload?.length ? (
    <div className="bg-gray-900 text-white text-xs px-3 py-2 rounded-lg shadow-xl border border-gray-700">
      <p className="font-semibold mb-1">{label}</p>
      <p className="text-emerald-400">Earnings: <span className="font-bold">₹{Number(payload[0].value).toFixed(2)}</span></p>
    </div>
  ) : null;

const LineTip = ({ active, payload, label }: any) =>
  active && payload?.length ? (
    <div className="bg-gray-900 text-white text-xs px-3 py-2 rounded-lg shadow-xl border border-gray-700">
      <p className="font-semibold mb-1">{label}</p>
      <p className="text-sky-400">Bookings: <span className="font-bold">{payload[0].value}</span></p>
    </div>
  ) : null;

const AreaTip = ({ active, payload, label }: any) =>
  active && payload?.length ? (
    <div className="bg-gray-900 text-white text-xs px-3 py-2 rounded-lg shadow-xl border border-gray-700">
      <p className="font-semibold mb-1">{label}</p>
      <p className="text-indigo-400">Traffic: <span className="font-bold">{payload[0].value} vehicles</span></p>
    </div>
  ) : null;

const PieTip = ({ active, payload }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-gray-900 text-white text-xs px-3 py-2 rounded-lg shadow-xl border border-gray-700">
      <p className="font-semibold mb-1">{payload[0].name}</p>
      <p className="text-emerald-400">Count: <span className="font-bold">{payload[0].value}</span></p>
    </div>
  );
};

// ─── StatCard ─────────────────────────────────────────────────────────────────

interface StatCardProps {
  title: string;
  value: React.ReactNode;
  icon: React.ReactNode;
  accent: string;
  iconColor: string;
  subtext?: string;
  badge?: { label: string; positive: boolean };
}

const StatCard: React.FC<StatCardProps> = ({ title, value, icon, accent, iconColor, subtext, badge }) => (
  <div className="relative bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 flex flex-col gap-3 hover:shadow-md transition-shadow duration-200">
    <div className="flex items-start justify-between">
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${accent}`}>
        <span className={iconColor}>{icon}</span>
      </div>
      {badge && (
        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${badge.positive ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400' : 'bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400'}`}>
          {badge.label}
        </span>
      )}
    </div>
    <div>
      <p className="text-xs font-medium text-gray-400 dark:text-gray-500 uppercase tracking-widest mb-1">{title}</p>
      <p className="text-2xl font-bold text-gray-900 dark:text-white leading-none">{value}</p>
      {subtext && <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">{subtext}</p>}
    </div>
  </div>
);

// ─── MiniKpi ─────────────────────────────────────────────────────────────────

const MiniKpi: React.FC<{ label: string; value: React.ReactNode; span?: boolean }> = ({ label, value, span }) => (
  <div className={`bg-gray-50 dark:bg-gray-900/50 rounded-xl p-3 ${span ? 'col-span-2' : ''}`}>
    <p className="text-[10px] uppercase tracking-widest text-gray-400 dark:text-gray-500 mb-1">{label}</p>
    <p className="text-sm font-semibold text-gray-900 dark:text-white">{value}</p>
  </div>
);

// ─── Progress bar ─────────────────────────────────────────────────────────────

const ProgressBar: React.FC<{ label: string; value: number; max?: number; color: string }> = ({
  label, value, max = 100, color,
}) => {
  const pct = Math.min((value / max) * 100, 100);
  return (
    <div>
      <div className="flex justify-between text-xs text-gray-500 dark:text-gray-400 mb-1.5">
        <span>{label}</span>
        <span className="font-semibold text-gray-700 dark:text-gray-300">{value.toFixed(1)}%</span>
      </div>
      <div className="h-2 rounded-full bg-gray-100 dark:bg-gray-700 overflow-hidden">
        <div className={`h-full rounded-full transition-all duration-700 ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
};

// ─── Pie Legend ───────────────────────────────────────────────────────────────

const PieLegend: React.FC<{ data: { name: string; value: number; color: string }[] }> = ({ data }) => {
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div className="flex flex-col gap-2 mt-3">
      {data.map((d) => (
        <div key={d.name} className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{ background: d.color }} />
            <span className="text-gray-600 dark:text-gray-400">{d.name}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-gray-800 dark:text-gray-200">{d.value}</span>
            <span className="text-gray-400 w-9 text-right">{total ? ((d.value / total) * 100).toFixed(0) : 0}%</span>
          </div>
        </div>
      ))}
    </div>
  );
};

// ─── Section header ───────────────────────────────────────────────────────────

const SectionHeader: React.FC<{ title: string; sub?: string; right?: React.ReactNode }> = ({ title, sub, right }) => (
  <div className="flex items-start justify-between mb-5">
    <div>
      <h2 className="text-base font-semibold text-gray-900 dark:text-white leading-tight">{title}</h2>
      {sub && <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">{sub}</p>}
    </div>
    {right}
  </div>
);

// ─── Dashboard Component ──────────────────────────────────────────────────────

interface DashboardProps {
  provider: Provider;
  bookings?: Booking[];
}

export function Dashboard({ provider }: DashboardProps) {
  const { t } = useTranslation();
  const [stats, setStats] = useState<ProviderStats | null>(null);
  const [spaceOptions, setSpaceOptions] = useState<SpaceOption[]>([]);
  const [selectedSpace, setSelectedSpace] = useState<PerSpaceStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [spaceLoading, setSpaceLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedSpaceId, setSelectedSpaceId] = useState<string>('all');

  const API_BASE_URL = import.meta.env.VITE_BASE_URL as string;

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const token = localStorage.getItem('token');
        const res = await axios.get(`${API_BASE_URL}/api/dashboard/provider-stats`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        setStats(res.data);
        setSpaceOptions(res.data.spaces ?? []);
      } catch (err) {
        console.error('Error fetching dashboard stats:', err);
        setError('Failed to load dashboard statistics. Please try again.');
      } finally {
        setLoading(false);
      }
    };
    fetchStats();
  }, [API_BASE_URL]);

  const fetchSpaceStats = async (spaceId: string) => {
    setSpaceLoading(true);
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`${API_BASE_URL}/api/dashboard/provider-stats/${spaceId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setSelectedSpace(res.data as PerSpaceStats);
    } catch (err) {
      console.error('Error fetching space stats:', err);
      setError('Failed to load selected parking space statistics.');
    } finally {
      setSpaceLoading(false);
    }
  };

  const handleSpaceSelection = async (spaceId: string) => {
    setSelectedSpaceId(spaceId);
    if (spaceId === 'all') {
      setSelectedSpace(null);
      return;
    }
    await fetchSpaceStats(spaceId);
  };

  // ── Loading ────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[500px] text-gray-400 gap-3">
        <Loader className="animate-spin" size={28} />
        <p className="text-sm font-medium">Loading deep dashboard analytics…</p>
      </div>
    );
  }

  // ── Error ──────────────────────────────────────────────────────────────────
  if (error) {
    return (
      <div className="flex items-center justify-center min-h-[500px] p-6">
        <div className="max-w-sm w-full bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-2xl p-6 text-center">
          <AlertCircle className="w-10 h-10 text-red-400 mx-auto mb-3" />
          <h3 className="font-semibold text-red-700 dark:text-red-300 mb-1">Failed to load</h3>
          <p className="text-sm text-red-500 dark:text-red-400 mb-4">{error}</p>
          <button onClick={() => window.location.reload()} className="px-4 py-2 text-sm bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors">
            Retry
          </button>
        </div>
      </div>
    );
  }

  // ── No data ────────────────────────────────────────────────────────────────
  if (!stats) {
    return (
      <div className="flex items-center justify-center min-h-[500px] p-6">
        <div className="max-w-sm w-full bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-2xl p-6 text-center">
          <Calendar className="w-10 h-10 text-amber-400 mx-auto mb-3" />
          <h3 className="font-semibold text-amber-700 dark:text-amber-300 mb-1">No data yet</h3>
          <p className="text-sm text-amber-500 dark:text-amber-400">Register your first space to see statistics.</p>
        </div>
      </div>
    );
  }

  // ── Derived data ───────────────────────────────────────────────────────────
  const topSpaces = stats.topSpaces ?? [];
  const monthlyChart = formatMonthlyEarnings(stats.monthlyEarnings ?? []);
  const spacePie = formatSpaceStats(stats.spaceStats);
  const bookingPie = [
    { name: 'Completed', value: stats.bookingStats.completed, color: '#10b981' },
    { name: 'Pending', value: stats.bookingStats.pending, color: '#f59e0b' },
    { name: 'Accepted', value: stats.bookingStats.accepted, color: '#3b82f6' },
    { name: 'Cancelled', value: stats.bookingStats.cancelled, color: '#ef4444' },
  ].filter((i) => i.value > 0);
  const trendData = buildBookingTrend(stats.bookingsLast7Days ?? []);

  const revNum = stats.revenueMoM === null ? null : toNumberSafe(stats.revenueMoM, 0);
  const revLabel = revNum === null ? 'No change' : `${revNum >= 0 ? '+' : ''}${revNum.toFixed(1)}%`;
  const revPositive = revNum === null ? true : revNum >= 0;

  // Active view metrics
  const view = selectedSpace
    ? {
      earnings: toNumberSafe(selectedSpace.revenue),
      totalBookings: toNumberSafe(selectedSpace.bookings),
      completed: selectedSpace.completedBookings ?? 0,
      pending: selectedSpace.pendingRequests ?? 0,
      active: selectedSpace.active ?? 0,
      overdue: selectedSpace.overdue ?? 0,
      cancellationRate: toNumberSafe(selectedSpace.cancellationRate),
      avgSession: toNumberSafe(selectedSpace.avgSessionMinutes),
      utilization: toNumberSafe(selectedSpace.utilization),
    }
    : {
      earnings: stats.totalEarnings,
      totalBookings: stats.bookingStats.total,
      completed: stats.bookingStats.completed,
      pending: stats.bookingStats.pending,
      active: stats.activeBookings,
      overdue: stats.overdueCount,
      cancellationRate: toNumberSafe(stats.cancellationRate),
      avgSession: toNumberSafe(stats.avgSessionMinutes),
      utilization: toNumberSafe(stats.utilization),
    };

  // Deep analytics selectors (falls back to global if selectedSpace missing sub-field)
  const currentLiveSlots = selectedSpace?.liveSlotSummary || stats.liveSlotSummary;
  const currentChannels = selectedSpace?.channelBreakdown || stats.channelBreakdown;
  const currentVehicles = selectedSpace?.vehicleTypeStats || stats.vehicleTypeStats;
  const currentHourlyTraffic = (selectedSpace?.hourlyTraffic || stats.hourlyTraffic || []).map((h) => ({
    name: h.label,
    count: h.count,
  }));
  const currentTimeframes = selectedSpace?.timeframeStats || stats.timeframeStats;
  const currentPaymentMethods = selectedSpace?.paymentMethodStats || stats.paymentMethodStats;
  const currentPaymentModes = selectedSpace?.paymentModeStats || stats.paymentModeStats;
  const currentCustomerInsights = selectedSpace?.customerInsights || stats.customerInsights;

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950 p-4 sm:p-6 lg:p-8 space-y-7">

      {/* ── Page header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 mb-2">
            <Sparkles size={13} />
            <span>{t('dashboard.providerDashboard', 'Seller Analytics & Business Hub')}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 dark:text-white tracking-tight">
            {provider?.name ? `${t('auth.welcomeBack', 'Welcome back')}, ${provider.name}` : t('seller.overview', 'Overview')}
          </h1>
          <p className="text-sm text-gray-400 dark:text-gray-500 mt-0.5">
            Real-time occupancy, channel revenue breakdown, and demand patterns.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-2xl px-6 py-3.5 text-right shadow-sm">
            <p className="text-[10px] uppercase tracking-widest text-gray-400 mb-0.5">{t('dashboard.totalEarnings', 'Total Earnings')}</p>
            <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400">₹{stats.totalEarnings.toFixed(2)}</p>
          </div>
        </div>
      </div>

      {/* ── Space selector chips ── */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-gray-400 mr-1 flex items-center gap-1">
          <Layers size={14} /> Filter Space:
        </span>
        {[{ id: 'all', label: t('dashboard.allSpaces', 'Total (All Spaces)') }, ...spaceOptions.map((s) => ({ id: s.parkingSpaceId, label: s.title }))].map(
          (chip) => {
            const active = selectedSpaceId === chip.id;
            return (
              <button
                key={chip.id}
                onClick={() => handleSpaceSelection(chip.id)}
                disabled={spaceLoading && !active}
                className={`px-4 py-1.5 rounded-full text-sm font-semibold border transition-all duration-150 ${active
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-md ring-2 ring-indigo-500/20'
                  : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-indigo-400 hover:text-indigo-600'
                  } ${spaceLoading && !active ? 'opacity-60 cursor-not-allowed' : ''}`}
              >
                {chip.label}
              </button>
            );
          }
        )}
      </div>

      {/* ── 1. Live Slot Allocation & Real-time Quota Meter ── */}
      {currentLiveSlots && (
        <div className="bg-gradient-to-r from-gray-900 via-indigo-950 to-gray-900 text-white rounded-3xl p-6 shadow-xl border border-indigo-900/40">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-400 mb-1">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                Live Slot Quota & Occupancy Health
              </div>
              <h2 className="text-xl font-extrabold text-white">Real-Time Capacity Allocation</h2>
              <p className="text-xs text-indigo-200/70 mt-0.5">
                Online Bookings vs Walk-In Reserves vs Physical Occupancy
              </p>
            </div>
            <div className="flex items-center gap-2 bg-white/10 backdrop-blur-md px-4 py-2 rounded-2xl border border-white/10">
              <span className="text-xs text-indigo-200">Live Occupancy:</span>
              <span className="text-lg font-black text-emerald-400">{currentLiveSlots.occupancyRate.toFixed(1)}%</span>
            </div>
          </div>

          {/* Segmented Multi-Color Progress Bar */}
          <div className="h-4 w-full bg-gray-800/80 rounded-full overflow-hidden flex p-0.5 gap-0.5 mb-5 border border-white/10">
            {currentLiveSlots.totalCapacity > 0 ? (
              <>
                <div
                  style={{ width: `${(currentLiveSlots.availableOnline / currentLiveSlots.totalCapacity) * 100}%` }}
                  className="bg-emerald-500 rounded-l-full transition-all duration-700"
                  title={`Online Free: ${currentLiveSlots.availableOnline}`}
                />
                <div
                  style={{ width: `${(currentLiveSlots.availableWalkIn / currentLiveSlots.totalCapacity) * 100}%` }}
                  className="bg-indigo-500 transition-all duration-700"
                  title={`Walk-in Free: ${currentLiveSlots.availableWalkIn}`}
                />
                <div
                  style={{ width: `${(currentLiveSlots.totalOccupied / currentLiveSlots.totalCapacity) * 100}%` }}
                  className="bg-rose-500 rounded-r-full transition-all duration-700"
                  title={`Occupied: ${currentLiveSlots.totalOccupied}`}
                />
              </>
            ) : (
              <div className="w-full bg-gray-700 rounded-full" />
            )}
          </div>

          {/* Breakdown cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5 backdrop-blur-sm">
              <p className="text-[10px] uppercase font-bold tracking-wider text-indigo-200/70 mb-1">Total Capacity</p>
              <p className="text-2xl font-black text-white">{currentLiveSlots.totalCapacity} <span className="text-xs font-normal text-indigo-300">spots</span></p>
              <p className="text-[11px] text-indigo-200/50 mt-1">Total lot capacity</p>
            </div>
            <div className="bg-emerald-950/40 border border-emerald-500/20 rounded-2xl p-3.5 backdrop-blur-sm">
              <p className="text-[10px] uppercase font-bold tracking-wider text-emerald-400 mb-1">Online Free</p>
              <p className="text-2xl font-black text-emerald-300">{currentLiveSlots.availableOnline} <span className="text-xs font-normal text-emerald-400">spots</span></p>
              <p className="text-[11px] text-emerald-200/60 mt-1">Available for app buyers</p>
            </div>
            <div className="bg-indigo-950/40 border border-indigo-500/20 rounded-2xl p-3.5 backdrop-blur-sm">
              <p className="text-[10px] uppercase font-bold tracking-wider text-indigo-300 mb-1">Walk-In Free</p>
              <p className="text-2xl font-black text-indigo-200">{currentLiveSlots.availableWalkIn} <span className="text-xs font-normal text-indigo-300">spots</span></p>
              <p className="text-[11px] text-indigo-200/60 mt-1">Reserved for direct entries</p>
            </div>
            <div className="bg-rose-950/40 border border-rose-500/20 rounded-2xl p-3.5 backdrop-blur-sm">
              <p className="text-[10px] uppercase font-bold tracking-wider text-rose-300 mb-1">Live Occupied</p>
              <p className="text-2xl font-black text-rose-400">{currentLiveSlots.totalOccupied} <span className="text-xs font-normal text-rose-300">parked</span></p>
              <p className="text-[11px] text-rose-200/60 mt-1">
                {currentLiveSlots.occupiedOnline} online + {currentLiveSlots.occupiedWalkIn} walk-in
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── 2. Timeframe Revenue Momentum ── */}
      {currentTimeframes && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-4 shadow-sm hover:border-indigo-200 transition-colors">
            <div className="flex items-center justify-between text-xs text-gray-400 mb-1">
              <span className="font-semibold uppercase tracking-wider">Today</span>
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
            </div>
            <p className="text-2xl font-black text-gray-900 dark:text-white">₹{currentTimeframes.today.revenue.toFixed(2)}</p>
            <p className="text-xs text-gray-500 mt-1">{currentTimeframes.today.bookings} bookings today</p>
          </div>
          <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-4 shadow-sm hover:border-indigo-200 transition-colors">
            <div className="flex items-center justify-between text-xs text-gray-400 mb-1">
              <span className="font-semibold uppercase tracking-wider">Last 7 Days</span>
              <Activity size={14} className="text-indigo-500" />
            </div>
            <p className="text-2xl font-black text-gray-900 dark:text-white">₹{currentTimeframes.last7Days.revenue.toFixed(2)}</p>
            <p className="text-xs text-gray-500 mt-1">{currentTimeframes.last7Days.bookings} bookings in 7 days</p>
          </div>
          <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-4 shadow-sm hover:border-indigo-200 transition-colors">
            <div className="flex items-center justify-between text-xs text-gray-400 mb-1">
              <span className="font-semibold uppercase tracking-wider">Last 30 Days</span>
              <TrendingUp size={14} className="text-blue-500" />
            </div>
            <p className="text-2xl font-black text-gray-900 dark:text-white">₹{currentTimeframes.last30Days.revenue.toFixed(2)}</p>
            <p className="text-xs text-gray-500 mt-1">{currentTimeframes.last30Days.bookings} bookings in 30 days</p>
          </div>
          <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-4 shadow-sm hover:border-indigo-200 transition-colors">
            <div className="flex items-center justify-between text-xs text-gray-400 mb-1">
              <span className="font-semibold uppercase tracking-wider">All Time Revenue</span>
              <Zap size={14} className="text-amber-500" />
            </div>
            <p className="text-2xl font-black text-gray-900 dark:text-white">₹{currentTimeframes.allTime.revenue.toFixed(2)}</p>
            <p className="text-xs text-gray-500 mt-1">{currentTimeframes.allTime.bookings} lifetime bookings</p>
          </div>
        </div>
      )}

      {/* ── 3. Primary KPI row ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title={t('dashboard.earnings', 'Earnings')}
          value={`₹${view.earnings.toFixed(2)}`}
          icon={<IndianRupee size={18} />}
          accent="bg-emerald-50 dark:bg-emerald-900/20"
          iconColor="text-emerald-600 dark:text-emerald-400"
          subtext={selectedSpace ? selectedSpace.title : t('dashboard.allSpaces', 'All spaces combined')}
        />
        <StatCard
          title={t('dashboard.totalBookings', 'Total Bookings')}
          value={view.totalBookings}
          icon={<Calendar size={18} />}
          accent="bg-indigo-50 dark:bg-indigo-900/20"
          iconColor="text-indigo-600 dark:text-indigo-400"
          subtext={`${view.completed} completed bookings`}
        />
        <StatCard
          title={t('common.completed', 'Completed')}
          value={view.completed}
          icon={<CheckCircle size={18} />}
          accent="bg-green-50 dark:bg-green-900/20"
          iconColor="text-green-600 dark:text-green-400"
        />
        <StatCard
          title={t('common.pending', 'Pending')}
          value={view.pending}
          icon={<Clock size={18} />}
          accent="bg-amber-50 dark:bg-amber-900/20"
          iconColor="text-amber-600 dark:text-amber-400"
        />
      </div>

      {/* ── 4. Deep Channel Split (Online Pre-Bookings vs Walk-In Offline) ── */}
      {currentChannels && (
        <div className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 p-6 shadow-sm">
          <SectionHeader
            title="Channel Revenue Breakdown (Online Pre-Bookings vs Walk-In Entries)"
            sub="Compare performance between digital app bookings and on-premise walk-in drivers"
            right={
              <span className="text-xs font-semibold px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400">
                Channel Analytics
              </span>
            }
          />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Online Channel */}
            <div className="bg-gradient-to-br from-emerald-50/70 to-teal-50/30 dark:from-emerald-950/20 dark:to-transparent border border-emerald-200/60 dark:border-emerald-800/40 rounded-2xl p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500 text-white flex items-center justify-center shadow-sm">
                    <Smartphone size={18} />
                  </div>
                  <div>
                    <h3 className="font-bold text-gray-900 dark:text-white">Online Pre-Bookings</h3>
                    <p className="text-xs text-gray-400">Reserved via customer app</p>
                  </div>
                </div>
                <span className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                  {currentChannels.online.revenuePercent}% Share
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 mt-4">
                <div className="bg-white dark:bg-gray-800/80 rounded-xl p-3 border border-emerald-100 dark:border-emerald-900/40">
                  <p className="text-[10px] uppercase font-bold text-gray-400">Revenue</p>
                  <p className="text-xl font-bold text-gray-900 dark:text-white">₹{currentChannels.online.revenue.toFixed(2)}</p>
                </div>
                <div className="bg-white dark:bg-gray-800/80 rounded-xl p-3 border border-emerald-100 dark:border-emerald-900/40">
                  <p className="text-[10px] uppercase font-bold text-gray-400">Bookings</p>
                  <p className="text-xl font-bold text-gray-900 dark:text-white">{currentChannels.online.bookings}</p>
                </div>
              </div>
              <div className="mt-4">
                <div className="flex justify-between text-xs text-gray-500 mb-1">
                  <span>Revenue Contribution</span>
                  <span className="font-semibold text-emerald-600">{currentChannels.online.revenuePercent}%</span>
                </div>
                <div className="h-2 rounded-full bg-emerald-200/50 dark:bg-emerald-950 overflow-hidden">
                  <div className="h-full bg-emerald-500 rounded-full transition-all duration-700" style={{ width: `${currentChannels.online.revenuePercent}%` }} />
                </div>
              </div>
            </div>

            {/* Walk-In Channel */}
            <div className="bg-gradient-to-br from-indigo-50/70 to-purple-50/30 dark:from-indigo-950/20 dark:to-transparent border border-indigo-200/60 dark:border-indigo-800/40 rounded-2xl p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
                    <Car size={18} />
                  </div>
                  <div>
                    <h3 className="font-bold text-gray-900 dark:text-white">Walk-In & Direct Entries</h3>
                    <p className="text-xs text-gray-400">Offline on-spot parking entries</p>
                  </div>
                </div>
                <span className="text-sm font-black text-indigo-600 dark:text-indigo-400">
                  {currentChannels.walkIn.revenuePercent}% Share
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 mt-4">
                <div className="bg-white dark:bg-gray-800/80 rounded-xl p-3 border border-indigo-100 dark:border-indigo-900/40">
                  <p className="text-[10px] uppercase font-bold text-gray-400">Revenue</p>
                  <p className="text-xl font-bold text-gray-900 dark:text-white">₹{currentChannels.walkIn.revenue.toFixed(2)}</p>
                </div>
                <div className="bg-white dark:bg-gray-800/80 rounded-xl p-3 border border-indigo-100 dark:border-indigo-900/40">
                  <p className="text-[10px] uppercase font-bold text-gray-400">Bookings</p>
                  <p className="text-xl font-bold text-gray-900 dark:text-white">{currentChannels.walkIn.bookings}</p>
                </div>
              </div>
              <div className="mt-4">
                <div className="flex justify-between text-xs text-gray-500 mb-1">
                  <span>Revenue Contribution</span>
                  <span className="font-semibold text-indigo-600">{currentChannels.walkIn.revenuePercent}%</span>
                </div>
                <div className="h-2 rounded-full bg-indigo-200/50 dark:bg-indigo-950 overflow-hidden">
                  <div className="h-full bg-indigo-600 rounded-full transition-all duration-700" style={{ width: `${currentChannels.walkIn.revenuePercent}%` }} />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── 5. Vehicle Type Analytics ── */}
      {currentVehicles && (
        <div className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 p-6 shadow-sm">
          <SectionHeader
            title="Vehicle Type Revenue & Volume"
            sub="Understand demand distribution across Two-Wheelers, Four-Wheelers, and Heavy Vehicles"
          />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="flex items-center gap-4 p-4 rounded-2xl bg-sky-50/50 dark:bg-sky-950/20 border border-sky-100 dark:border-sky-900/30">
              <div className="w-12 h-12 rounded-2xl bg-sky-500 text-white flex items-center justify-center flex-shrink-0">
                <Bike size={24} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">Two-Wheelers (Bikes)</p>
                <p className="text-xl font-black text-gray-900 dark:text-white mt-0.5">₹{currentVehicles.twoWheeler.revenue.toFixed(2)}</p>
                <p className="text-xs text-gray-500">{currentVehicles.twoWheeler.bookings} vehicle bookings</p>
              </div>
            </div>

            <div className="flex items-center gap-4 p-4 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-100 dark:border-indigo-900/30">
              <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center flex-shrink-0">
                <Car size={24} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">Four-Wheelers (Cars)</p>
                <p className="text-xl font-black text-gray-900 dark:text-white mt-0.5">₹{currentVehicles.fourWheeler.revenue.toFixed(2)}</p>
                <p className="text-xs text-gray-500">{currentVehicles.fourWheeler.bookings} vehicle bookings</p>
              </div>
            </div>

            <div className="flex items-center gap-4 p-4 rounded-2xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/30">
              <div className="w-12 h-12 rounded-2xl bg-amber-500 text-white flex items-center justify-center flex-shrink-0">
                <Truck size={24} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">Heavy Vehicles (Buses/Trucks)</p>
                <p className="text-xl font-black text-gray-900 dark:text-white mt-0.5">₹{currentVehicles.heavyWheeler.revenue.toFixed(2)}</p>
                <p className="text-xs text-gray-500">{currentVehicles.heavyWheeler.bookings} vehicle bookings</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── 6. Hourly Rush Demand Curve & Monthly Earnings ── */}
      <div className="grid grid-cols-1 xl:grid-cols-8 gap-5">
        {/* 24-Hour Peak Traffic Area Chart */}
        <div className="xl:col-span-5 bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 p-6 shadow-sm">
          <SectionHeader
            title="Hourly Peak Traffic Demand Curve"
            sub="24-hour vehicle arrival pattern showing peak lot rush hours"
            right={
              <span className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-900/30 px-2.5 py-1 rounded-full">
                <Flame size={13} className="text-amber-500" /> Rush Hours
              </span>
            }
          />
          <ResponsiveContainer width="100%" height={280}>
            <AreaChart data={currentHourlyTraffic} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
              <defs>
                <linearGradient id="rushGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366f1" stopOpacity={0.8} />
                  <stop offset="95%" stopColor="#6366f1" stopOpacity={0.05} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} strokeOpacity={0.5} />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#9ca3af', fontSize: 10 }} interval={2} />
              <YAxis axisLine={false} tickLine={false} tick={{ fill: '#9ca3af', fontSize: 11 }} allowDecimals={false} />
              <Tooltip content={<AreaTip />} />
              <Area type="monotone" dataKey="count" stroke="#6366f1" strokeWidth={3} fillOpacity={1} fill="url(#rushGrad)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Payment & Customer Retention summary */}
        <div className="xl:col-span-3 flex flex-col gap-5">
          {/* Payment Methods */}
          {currentPaymentMethods && (
            <div className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 p-6 shadow-sm">
              <SectionHeader title="Payment Collection Mode" sub="Cash vs Online Gateway" right={<CreditCard size={16} className="text-indigo-500" />} />
              <div className="space-y-3">
                <div className="flex items-center justify-between p-3 rounded-xl bg-gray-50 dark:bg-gray-900/50">
                  <div className="flex items-center gap-2.5">
                    <CreditCard size={18} className="text-blue-500" />
                    <div>
                      <p className="text-xs font-bold text-gray-800 dark:text-gray-200">Razorpay / Online</p>
                      <p className="text-[10px] text-gray-400">{currentPaymentMethods.razorpay.count} transactions</p>
                    </div>
                  </div>
                  <p className="text-sm font-bold text-gray-900 dark:text-white">₹{currentPaymentMethods.razorpay.revenue.toFixed(2)}</p>
                </div>

                <div className="flex items-center justify-between p-3 rounded-xl bg-gray-50 dark:bg-gray-900/50">
                  <div className="flex items-center gap-2.5">
                    <Banknote size={18} className="text-emerald-500" />
                    <div>
                      <p className="text-xs font-bold text-gray-800 dark:text-gray-200">Cash Collected</p>
                      <p className="text-[10px] text-gray-400">{currentPaymentMethods.cash.count} transactions</p>
                    </div>
                  </div>
                  <p className="text-sm font-bold text-gray-900 dark:text-white">₹{currentPaymentMethods.cash.revenue.toFixed(2)}</p>
                </div>
              </div>
            </div>
          )}

          {/* Customer Retention */}
          {currentCustomerInsights && (
            <div className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 p-6 shadow-sm flex-1">
              <SectionHeader title="Customer Insights" sub="Driver loyalty & retention" right={<Users size={16} className="text-indigo-500" />} />
              <div className="grid grid-cols-2 gap-3 mb-4">
                <div className="bg-indigo-50/50 dark:bg-indigo-950/20 rounded-xl p-3 border border-indigo-100 dark:border-indigo-900/30">
                  <p className="text-[10px] uppercase font-bold text-gray-400">Unique Drivers</p>
                  <p className="text-xl font-bold text-gray-900 dark:text-white">{currentCustomerInsights.uniqueCustomers}</p>
                </div>
                <div className="bg-emerald-50/50 dark:bg-emerald-950/20 rounded-xl p-3 border border-emerald-100 dark:border-emerald-900/30">
                  <p className="text-[10px] uppercase font-bold text-gray-400">Repeat Drivers</p>
                  <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400">{currentCustomerInsights.repeatCustomers}</p>
                </div>
              </div>
              <ProgressBar label="Repeat Customer Rate" value={currentCustomerInsights.repeatCustomerRate} color="bg-indigo-600" />
            </div>
          )}
        </div>
      </div>

      {/* ── 7. Charts row: Monthly earnings & Top Spaces ── */}
      <div className="grid grid-cols-1 xl:grid-cols-8 gap-5">
        {/* Monthly bar chart */}
        <div className="xl:col-span-5 bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 p-6 shadow-sm">
          <SectionHeader
            title={t('dashboard.monthlyEarnings', 'Monthly Revenue History')}
            sub="Revenue performance over the past 6 months"
            right={
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30 px-2.5 py-1 rounded-full">
                <TrendingUp size={13} /> {t('dashboard.earnings', 'Revenue')}
              </span>
            }
          />
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={monthlyChart} margin={{ top: 10, right: 16, left: -10, bottom: 0 }} barSize={32}>
              <defs>
                <linearGradient id="eg" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" stopOpacity={0.9} />
                  <stop offset="100%" stopColor="#10b981" stopOpacity={0.4} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} strokeOpacity={0.5} />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#9ca3af', fontSize: 11 }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fill: '#9ca3af', fontSize: 11 }} tickFormatter={(v) => `₹${v}`} />
              <Tooltip content={<BarTip />} cursor={{ fill: 'rgba(0,0,0,0.04)' }} />
              <Bar dataKey="Earnings" fill="url(#eg)" radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Right column: Revenue snapshot + Top spaces */}
        <div className="xl:col-span-3 flex flex-col gap-5">
          {selectedSpaceId === 'all' && (
            <div className="bg-gray-950 dark:bg-gray-900 text-white rounded-3xl p-6 border border-gray-800 shadow-sm">
              <p className="text-[10px] uppercase tracking-widest text-gray-500 mb-3">Revenue Momentum</p>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-3xl font-black text-white">₹{stats.revenueThisMonth.toFixed(2)}</p>
                  <p className="text-xs text-gray-400 mt-1">vs ₹{stats.revenueLastMonth.toFixed(2)} last month</p>
                </div>
                <span className={`flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-full ${revPositive ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'}`}>
                  {revPositive ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
                  {revLabel}
                </span>
              </div>
              <p className="text-xs text-gray-400 mt-4 leading-5">Month-over-month revenue momentum across all your spaces.</p>
            </div>
          )}

          {/* Top spaces list */}
          {selectedSpaceId === 'all' && (
            <div className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 p-6 shadow-sm flex-1">
              <SectionHeader
                title="Top Performing Spaces"
                sub="Ranked by total earnings"
                right={<Sparkles size={16} className="text-amber-400" />}
              />
              <div className="space-y-3">
                {topSpaces.length === 0 ? (
                  <p className="text-sm text-gray-400 text-center py-4">No spaces available yet.</p>
                ) : (
                  topSpaces.slice(0, 5).map((space, idx) => (
                    <div key={space.parkingSpaceId} className="flex items-center gap-3 py-2.5 border-b border-gray-50 dark:border-gray-700 last:border-0">
                      <span className="w-6 h-6 flex-shrink-0 rounded-full bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 text-xs font-bold flex items-center justify-center">
                        {idx + 1}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-gray-800 dark:text-gray-200 truncate">{toStringSafe(space.title)}</p>
                        <p className="text-xs text-gray-400 truncate">{toStringSafe(space.address)}</p>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <p className="text-sm font-bold text-gray-900 dark:text-white">₹{toNumberSafe(space.revenue).toFixed(2)}</p>
                        <p className="text-[10px] text-gray-400">{space.bookings} bookings</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── 8. Status and Distribution Row ── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Utilization progress bars */}
        <div className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 p-6 shadow-sm">
          <SectionHeader
            title={t('dashboard.utilization', 'Utilization & Health')}
            sub="Past 30 days operational rate"
            right={<ShieldCheck size={16} className="text-emerald-500" />}
          />
          <div className="flex flex-col gap-5">
            <ProgressBar label="Lot Utilization" value={view.utilization} color="bg-emerald-500" />
            <ProgressBar label="Cancellation Rate" value={view.cancellationRate} color="bg-orange-400" />
          </div>
        </div>

        {/* Space status pie */}
        <div className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 p-6 shadow-sm">
          <SectionHeader title={t('dashboard.spaceStatus', 'Space Status')} sub="Approval status" />
          {spacePie.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-4">No space data available.</p>
          ) : (
            <>
              <ResponsiveContainer width="100%" height={150}>
                <PieChart>
                  <Pie data={spacePie} dataKey="value" nameKey="name" cx="50%" cy="50%"
                    innerRadius={45} outerRadius={65} paddingAngle={3} label={false} labelLine={false}>
                    {spacePie.map((entry, i) => (
                      <Cell key={`sp-${i}`} fill={entry.color} stroke="transparent" />
                    ))}
                  </Pie>
                  <Tooltip content={<PieTip />} />
                </PieChart>
              </ResponsiveContainer>
              <PieLegend data={spacePie} />
            </>
          )}
        </div>

        {/* Booking status pie */}
        <div className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 p-6 shadow-sm">
          <SectionHeader title={t('dashboard.bookingStatus', 'Booking Status')} sub="Completed vs Active vs Cancelled" />
          {bookingPie.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-4">No booking data available.</p>
          ) : (
            <>
              <ResponsiveContainer width="100%" height={150}>
                <PieChart>
                  <Pie data={bookingPie} dataKey="value" nameKey="name" cx="50%" cy="50%"
                    innerRadius={45} outerRadius={65} paddingAngle={3} label={false} labelLine={false}>
                    {bookingPie.map((entry, i) => (
                      <Cell key={`bp-${i}`} fill={entry.color} stroke="transparent" />
                    ))}
                  </Pie>
                  <Tooltip content={<PieTip />} />
                </PieChart>
              </ResponsiveContainer>
              <PieLegend data={bookingPie} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}