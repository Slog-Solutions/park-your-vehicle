import React, { useState, useEffect } from 'react';
import axios from 'axios';
import {
  Clock,
  CheckCircle,
  XCircle,
  Loader,
  TrendingUp,
  DollarSign,
  Calendar,
  ArrowUpRight,
  ArrowDownRight,
  Activity,
  ShieldCheck,
  Percent,
  Sparkles,
  AlertCircle,
  IndianRupee,
} from 'lucide-react';
import { Booking, Provider, ProviderStats, MonthlyEarning, PerSpaceStats, SpaceOption } from '../../types';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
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

const formatSpaceStats = (stats?: ProviderStats['spaceStats']) =>
  !stats ? [] : [
    { name: 'Approved', value: stats.approved ?? 0, color: '#10b981' },
    { name: 'Pending', value: stats.pending ?? 0, color: '#f59e0b' },
    { name: 'Inactive', value: stats.inactive ?? 0, color: '#ef4444' },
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
      <p className="text-emerald-400">Earnings: <span className="font-bold">${Number(payload[0].value).toFixed(2)}</span></p>
    </div>
  ) : null;

const LineTip = ({ active, payload, label }: any) =>
  active && payload?.length ? (
    <div className="bg-gray-900 text-white text-xs px-3 py-2 rounded-lg shadow-xl border border-gray-700">
      <p className="font-semibold mb-1">{label}</p>
      <p className="text-sky-400">Bookings: <span className="font-bold">{payload[0].value}</span></p>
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
  accent: string;          // tailwind bg colour for icon bubble
  iconColor: string;       // tailwind text colour for icon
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

// ─── MiniKpi (used in per-space grid) ────────────────────────────────────────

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

// ─── Types ────────────────────────────────────────────────────────────────────

interface DashboardProps {
  provider: Provider;
  bookings?: Booking[];
}

// ─── Dashboard ────────────────────────────────────────────────────────────────

export function Dashboard({ provider }: DashboardProps) {
  const [stats, setStats] = useState<ProviderStats | null>(null);
  const [spaceOptions, setSpaceOptions] = useState<SpaceOption[]>([]);
  const [selectedSpace, setSelectedSpace] = useState<PerSpaceStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [spaceLoading, setSpaceLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedSpaceId, setSelectedSpaceId] = useState<string>('all');
  
  // Tabs & Date Range state
  const [dashboardMode, setDashboardMode] = useState<'new' | 'classic'>('new');
  const [revenueTab, setRevenueTab] = useState<'day' | 'week' | 'month' | 'custom'>('day');
  const [bookingTab, setBookingTab] = useState<'live' | 'incoming' | 'completed'>('live');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  const API_BASE_URL = import.meta.env.VITE_BASE_URL as string;

  const fetchStats = async (spaceId: string = selectedSpaceId, sDate: string = startDate, eDate: string = endDate) => {
    try {
      setLoading(true);
      const token = localStorage.getItem('token');
      const params = new URLSearchParams();
      if (spaceId && spaceId !== 'all') params.append('spaceId', spaceId);
      if (sDate) params.append('startDate', sDate);
      if (eDate) params.append('endDate', eDate);

      const queryString = params.toString() ? `?${params.toString()}` : '';
      const res = await axios.get(`${API_BASE_URL}/api/dashboard/provider-stats${queryString}`, {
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

  useEffect(() => {
    fetchStats('all', startDate, endDate);
  }, [API_BASE_URL]);

  const handleSpaceSelection = async (spaceId: string) => {
    setSelectedSpaceId(spaceId);
    await fetchStats(spaceId, startDate, endDate);
  };

  const handleDateFilterApply = async (sDate: string, eDate: string) => {
    setStartDate(sDate);
    setEndDate(eDate);
    if (sDate && eDate) {
      setRevenueTab('custom');
    }
    await fetchStats(selectedSpaceId, sDate, eDate);
  };

  const handleClearDateFilter = async () => {
    setStartDate('');
    setEndDate('');
    setRevenueTab('day');
    await fetchStats(selectedSpaceId, '', '');
  };

  // ── Loading ────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[500px] text-gray-400 gap-3">
        <Loader className="animate-spin" size={28} />
        <p className="text-sm font-medium">Loading dashboard…</p>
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
    { name: 'Completed', value: stats.bookingStats?.completed ?? 0, color: '#10b981' },
    { name: 'Pending', value: stats.bookingStats?.pending ?? 0, color: '#f59e0b' },
    { name: 'Accepted', value: stats.bookingStats?.accepted ?? 0, color: '#3b82f6' },
    { name: 'Cancelled', value: stats.bookingStats?.cancelled ?? 0, color: '#ef4444' },
  ].filter((i) => i.value > 0);
  const trendData = buildBookingTrend(stats.bookingsLast7Days ?? []);

  const revNum = stats.revenueMoM === null || stats.revenueMoM === undefined ? null : toNumberSafe(stats.revenueMoM, 0);
  const revLabel = revNum === null ? 'No change' : `${revNum >= 0 ? '+' : ''}${revNum.toFixed(1)}%`;
  const revPositive = revNum === null ? true : revNum >= 0;

  // ── Chip-selected space or total ───────────────────────────────────────────

  // Aggregated values for the "Total" view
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
      earnings: stats.totalEarnings ?? 0,
      totalBookings: stats.bookingStats?.total ?? 0,
      completed: stats.bookingStats?.completed ?? 0,
      pending: stats.bookingStats?.pending ?? 0,
      active: stats.activeBookings ?? 0,
      overdue: stats.overdueCount ?? 0,
      cancellationRate: toNumberSafe(stats.cancellationRate),
      avgSession: toNumberSafe(stats.avgSessionMinutes),
      utilization: toNumberSafe(stats.utilization),
    };

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950 p-4 sm:p-6 lg:p-8 space-y-7">

      {/* ── Page header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-indigo-500 mb-1">Provider Dashboard</p>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            {provider?.name ? `Welcome back, ${provider.name}` : 'Overview'}
          </h1>
          <p className="text-sm text-gray-400 dark:text-gray-500 mt-0.5">Your parking business at a glance</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {/* Mode Switcher Tabs */}
          <div className="flex items-center bg-gray-200 dark:bg-gray-800 p-1 rounded-xl shadow-inner">
            <button
              onClick={() => setDashboardMode('new')}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition-all ${
                dashboardMode === 'new'
                  ? 'bg-indigo-600 text-white shadow-md'
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900'
              }`}
            >
              ✨ Advanced Dashboard
            </button>
            <button
              onClick={() => setDashboardMode('classic')}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition-all ${
                dashboardMode === 'classic'
                  ? 'bg-indigo-600 text-white shadow-md'
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900'
              }`}
            >
              📊 Classic Overview
            </button>
          </div>

          <div className="bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-xl px-5 py-2.5 text-right shadow-sm">
            <p className="text-[10px] uppercase tracking-widest text-gray-400 mb-0.5">Total Balance</p>
            <p className="text-xl font-bold text-gray-900 dark:text-white">₹{stats.totalEarnings.toFixed(2)}</p>
          </div>
        </div>
      </div>

      {/* ── Space selector chips ── */}
      <div className="flex flex-wrap gap-2">
        {[{ id: 'all', label: 'Total' }, ...spaceOptions.map((s) => ({ id: s.parkingSpaceId, label: s.title }))].map(
          (chip) => {
            const active = selectedSpaceId === chip.id;
            return (
              <button
                key={chip.id}
                onClick={() => handleSpaceSelection(chip.id)}
                disabled={spaceLoading && !active}
                className={`px-4 py-1.5 rounded-full text-sm font-medium border transition-all duration-150 ${active
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                  : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-indigo-400 hover:text-indigo-600'
                  } ${spaceLoading && !active ? 'opacity-60 cursor-not-allowed' : ''}`}
              >
                {chip.label}
              </button>
            );
          }
        )}
      </div>

      {dashboardMode === 'new' ? (
        /* ════════════════ NEW ADVANCED DASHBOARD ════════════════ */
        <div className="space-y-7">

          {/* ── 📅 Date Range Calendar & Filter Bar ── */}
          <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Calendar className="text-indigo-600 dark:text-indigo-400" size={20} />
              <div>
                <h3 className="text-sm font-bold text-gray-900 dark:text-white">Filter Revenue by Date</h3>
                <p className="text-[11px] text-gray-400">Pick custom start & end dates to inspect date-wise revenue</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="flex items-center gap-1.5 bg-gray-50 dark:bg-gray-900 px-3 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700">
                <span className="text-gray-400 font-medium">From:</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => handleDateFilterApply(e.target.value, endDate)}
                  className="bg-transparent text-gray-800 dark:text-white font-semibold outline-none cursor-pointer"
                />
              </div>

              <div className="flex items-center gap-1.5 bg-gray-50 dark:bg-gray-900 px-3 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700">
                <span className="text-gray-400 font-medium">To:</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => handleDateFilterApply(startDate, e.target.value)}
                  className="bg-transparent text-gray-800 dark:text-white font-semibold outline-none cursor-pointer"
                />
              </div>

              {/* Quick Presets */}
              <button
                onClick={() => {
                  const todayStr = new Date().toISOString().split('T')[0];
                  handleDateFilterApply(todayStr, todayStr);
                }}
                className="px-2.5 py-1.5 bg-gray-100 dark:bg-gray-700/60 hover:bg-indigo-50 hover:text-indigo-600 text-gray-700 dark:text-gray-300 font-semibold rounded-lg transition-all"
              >
                Today
              </button>

              <button
                onClick={() => {
                  const y = new Date();
                  y.setDate(y.getDate() - 1);
                  const yStr = y.toISOString().split('T')[0];
                  handleDateFilterApply(yStr, yStr);
                }}
                className="px-2.5 py-1.5 bg-gray-100 dark:bg-gray-700/60 hover:bg-indigo-50 hover:text-indigo-600 text-gray-700 dark:text-gray-300 font-semibold rounded-lg transition-all"
              >
                Yesterday
              </button>

              <button
                onClick={() => {
                  const end = new Date();
                  const start = new Date();
                  start.setDate(end.getDate() - 29);
                  handleDateFilterApply(start.toISOString().split('T')[0], end.toISOString().split('T')[0]);
                }}
                className="px-2.5 py-1.5 bg-gray-100 dark:bg-gray-700/60 hover:bg-indigo-50 hover:text-indigo-600 text-gray-700 dark:text-gray-300 font-semibold rounded-lg transition-all"
              >
                Last 30 Days
              </button>

              {(startDate || endDate) && (
                <button
                  onClick={handleClearDateFilter}
                  className="px-2.5 py-1.5 bg-red-50 text-red-600 hover:bg-red-100 font-semibold rounded-lg transition-all"
                >
                  Clear Filter
                </button>
              )}
            </div>
          </div>

          {/* ── 4-Card Revenue Summary Row ── */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {startDate && endDate ? (
              <StatCard
                title={`Selected Range (${startDate} → ${endDate})`}
                value={`₹${(stats.customDateRevenue || 0).toFixed(2)}`}
                icon={<Calendar size={18} />}
                accent="bg-purple-50 dark:bg-purple-900/20"
                iconColor="text-purple-600 dark:text-purple-400"
                subtext={`${stats.customDateBookingsCount || 0} completed bookings`}
              />
            ) : (
              <StatCard
                title="Today's Revenue"
                value={`₹${(stats.revenueToday || 0).toFixed(2)}`}
                icon={<IndianRupee size={18} />}
                accent="bg-emerald-50 dark:bg-emerald-900/20"
                iconColor="text-emerald-600 dark:text-emerald-400"
                subtext="Earned today"
              />
            )}

            <StatCard
              title="This Week's Revenue"
              value={`₹${(stats.revenueThisWeek || 0).toFixed(2)}`}
              icon={<TrendingUp size={18} />}
              accent="bg-indigo-50 dark:bg-indigo-900/20"
              iconColor="text-indigo-600 dark:text-indigo-400"
              subtext="Earned this week"
            />
            <StatCard
              title="This Month's Revenue"
              value={`₹${(stats.revenueThisMonth || 0).toFixed(2)}`}
              icon={<Calendar size={18} />}
              accent="bg-teal-50 dark:bg-teal-900/20"
              iconColor="text-teal-600 dark:text-teal-400"
              subtext="Earned this month"
            />
            <StatCard
              title="All-Time Revenue"
              value={`₹${(stats.totalEarnings || 0).toFixed(2)}`}
              icon={<DollarSign size={18} />}
              accent="bg-blue-50 dark:bg-blue-900/20"
              iconColor="text-blue-600 dark:text-blue-400"
              subtext="Total revenue earned"
            />
          </div>

          {/* ── Secondary KPI row ── */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Live Parked Now"
              value={view.active}
              icon={<Activity size={18} />}
              accent="bg-sky-50 dark:bg-sky-900/20"
              iconColor="text-sky-600 dark:text-sky-400"
              subtext="Currently occupying spot"
            />
            <StatCard
              title="Incoming Bookings"
              value={view.pending}
              icon={<Clock size={18} />}
              accent="bg-amber-50 dark:bg-amber-900/20"
              iconColor="text-amber-600 dark:text-amber-400"
              subtext="Pending / Accepted"
            />
            <StatCard
              title="Completed Bookings"
              value={view.completed}
              icon={<CheckCircle size={18} />}
              accent="bg-green-50 dark:bg-green-900/20"
              iconColor="text-green-600 dark:text-green-400"
              subtext="Successfully finished"
            />
            <StatCard
              title="Overdue Sessions"
              value={view.overdue}
              icon={<XCircle size={18} />}
              accent="bg-red-50 dark:bg-red-900/20"
              iconColor="text-red-600 dark:text-red-400"
              subtext="Fine pending"
            />
          </div>

          {/* ── Interactive Revenue Charts (Day-wise / Week-wise / Month-wise / Custom Range) ── */}
          <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">Revenue Performance</h2>
                <p className="text-xs text-gray-400">Track day-wise, week-wise, month-wise, and custom date range revenue trends</p>
              </div>
              <div className="flex gap-1.5 bg-gray-100 dark:bg-gray-700/50 p-1 rounded-xl">
                {(['day', 'week', 'month', 'custom'] as const).map(tab => (
                  <button
                    key={tab}
                    onClick={() => setRevenueTab(tab)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg capitalize transition-all ${
                      revenueTab === tab
                        ? 'bg-white dark:bg-gray-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                        : 'text-gray-500 dark:text-gray-400 hover:text-gray-900'
                    }`}
                  >
                    {tab === 'day' ? 'Day-wise' : tab === 'week' ? 'Week-wise' : tab === 'month' ? 'Month-wise' : '📅 Custom Range'}
                  </button>
                ))}
              </div>
            </div>

            <ResponsiveContainer width="100%" height={280}>
              {revenueTab === 'custom' ? (
                <BarChart data={(stats.customDateBreakdown || []).map(d => ({ name: d.date, Earnings: d.revenue, Bookings: d.count }))} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} strokeOpacity={0.5} />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#9ca3af', fontSize: 10 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: '#9ca3af', fontSize: 11 }} tickFormatter={(v) => `₹${v}`} />
                  <Tooltip content={<BarTip />} cursor={{ fill: 'rgba(0,0,0,0.04)' }} />
                  <Bar dataKey="Earnings" fill="#a855f7" radius={[6, 6, 0, 0]} />
                </BarChart>
              ) : revenueTab === 'day' ? (
                <BarChart data={(stats.dayWiseRevenue || []).map(d => ({ name: d.date, Earnings: d.revenue, Bookings: d.count }))} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} strokeOpacity={0.5} />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#9ca3af', fontSize: 10 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: '#9ca3af', fontSize: 11 }} tickFormatter={(v) => `₹${v}`} />
                  <Tooltip content={<BarTip />} cursor={{ fill: 'rgba(0,0,0,0.04)' }} />
                  <Bar dataKey="Earnings" fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              ) : revenueTab === 'week' ? (
                <BarChart data={(stats.weekWiseRevenue || []).map(w => ({ name: w.weekLabel, Earnings: w.revenue, Bookings: w.count }))} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} strokeOpacity={0.5} />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#9ca3af', fontSize: 10 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: '#9ca3af', fontSize: 11 }} tickFormatter={(v) => `₹${v}`} />
                  <Tooltip content={<BarTip />} cursor={{ fill: 'rgba(0,0,0,0.04)' }} />
                  <Bar dataKey="Earnings" fill="#6366f1" radius={[6, 6, 0, 0]} />
                </BarChart>
              ) : (
                <BarChart data={(stats.monthWiseRevenue || []).map(m => ({ name: m.monthLabel, Earnings: m.revenue, Bookings: m.count }))} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} strokeOpacity={0.5} />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#9ca3af', fontSize: 10 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: '#9ca3af', fontSize: 11 }} tickFormatter={(v) => `₹${v}`} />
                  <Tooltip content={<BarTip />} cursor={{ fill: 'rgba(0,0,0,0.04)' }} />
                  <Bar dataKey="Earnings" fill="#06b6d4" radius={[6, 6, 0, 0]} />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>

          {/* ── Bookings & Live Status Tabs ── */}
          <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">Bookings Overview</h2>
                <p className="text-xs text-gray-400">View live currently parked, incoming, and completed sessions</p>
              </div>
              <div className="flex gap-1.5 bg-gray-100 dark:bg-gray-700/50 p-1 rounded-xl">
                {(['live', 'incoming', 'completed'] as const).map(tab => (
                  <button
                    key={tab}
                    onClick={() => setBookingTab(tab)}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg capitalize transition-all ${
                      bookingTab === tab
                        ? 'bg-white dark:bg-gray-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                        : 'text-gray-500 dark:text-gray-400 hover:text-gray-900'
                    }`}
                  >
                    {tab === 'live' ? '🟢 Live Parked' : tab === 'incoming' ? '⏳ Incoming' : '✅ Completed'}
                  </button>
                ))}
              </div>
            </div>

            {/* Booking Card List */}
            <div className="space-y-3">
              {bookingTab === 'live' && (
                (stats.liveBookings || []).length === 0 ? (
                  <p className="text-sm text-gray-400 text-center py-6">No vehicles currently parked live.</p>
                ) : (
                  (stats.liveBookings || []).map((b: any) => (
                    <div key={b._id} className="flex flex-col sm:flex-row sm:items-center justify-between p-4 bg-sky-50/50 dark:bg-sky-950/20 border border-sky-100 dark:border-sky-900/40 rounded-xl gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-gray-900 dark:text-white">{b.user?.name || b.customerName || 'Customer'}</span>
                          <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-sky-100 text-sky-700 uppercase">{(b.vehicleNumber || '').toUpperCase()}</span>
                          <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-green-100 text-green-700 uppercase">{b.status}</span>
                        </div>
                        <p className="text-xs text-gray-500 mt-1">📍 {b.parkingSpace?.title} · 📞 {b.contactNumber || b.user?.contactNumber || '—'}</p>
                      </div>
                      <div className="text-right">
                        <span className="text-sm font-black text-gray-900 dark:text-white">₹{b.totalPrice?.toFixed(2)}</span>
                        <p className="text-[10px] text-gray-400">{b.bookingType}</p>
                      </div>
                    </div>
                  ))
                )
              )}

              {bookingTab === 'incoming' && (
                (stats.incomingBookings || []).length === 0 ? (
                  <p className="text-sm text-gray-400 text-center py-6">No incoming or pending bookings.</p>
                ) : (
                  (stats.incomingBookings || []).map((b: any) => (
                    <div key={b._id} className="flex flex-col sm:flex-row sm:items-center justify-between p-4 bg-amber-50/50 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/40 rounded-xl gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-gray-900 dark:text-white">{b.user?.name || b.customerName || 'Customer'}</span>
                          <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-amber-100 text-amber-700 uppercase">{(b.vehicleNumber || '').toUpperCase()}</span>
                          <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-blue-100 text-blue-700 uppercase">{b.status}</span>
                        </div>
                        <p className="text-xs text-gray-500 mt-1">📍 {b.parkingSpace?.title} · Start: {new Date(b.startTime).toLocaleString('en-IN')}</p>
                      </div>
                      <div className="text-right">
                        <span className="text-sm font-black text-gray-900 dark:text-white">₹{b.totalPrice?.toFixed(2)}</span>
                        <p className="text-[10px] text-gray-400">{b.bookingType}</p>
                      </div>
                    </div>
                  ))
                )
              )}

              {bookingTab === 'completed' && (
                (stats.completedBookings || []).length === 0 ? (
                  <p className="text-sm text-gray-400 text-center py-6">No completed bookings recorded.</p>
                ) : (
                  (stats.completedBookings || []).map((b: any) => (
                    <div key={b._id} className="flex flex-col sm:flex-row sm:items-center justify-between p-4 bg-gray-50 dark:bg-gray-900 border border-gray-100 dark:border-gray-700 rounded-xl gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-gray-900 dark:text-white">{b.user?.name || b.customerName || 'Customer'}</span>
                          <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-gray-200 text-gray-700 uppercase">{(b.vehicleNumber || '').toUpperCase()}</span>
                          <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-700 uppercase">Completed</span>
                        </div>
                        <p className="text-xs text-gray-500 mt-1">📍 {b.parkingSpace?.title} · {new Date(b.createdAt).toLocaleDateString('en-IN')}</p>
                      </div>
                      <div className="text-right">
                        <span className="text-sm font-black text-gray-900 dark:text-white">₹{b.totalPrice?.toFixed(2)}</span>
                        <p className="text-[10px] text-emerald-600 font-bold">Paid</p>
                      </div>
                    </div>
                  ))
                )
              )}
            </div>
          </div>

          {/* ── Ratings & Customer Feedback Section ── */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Rating Score & Star Distribution Card */}
            <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 shadow-sm flex flex-col justify-between">
              <div>
                <SectionHeader title="Customer Ratings" sub="Seller average score" />
                <div className="flex items-center gap-4 my-4">
                  <div className="text-4xl font-black text-amber-500">{stats.ratingsSummary?.averageRating || 0.0}</div>
                  <div>
                    <div className="flex text-amber-400 text-sm">
                      {'★'.repeat(Math.round(stats.ratingsSummary?.averageRating || 0)) + '☆'.repeat(5 - Math.round(stats.ratingsSummary?.averageRating || 0))}
                    </div>
                    <p className="text-xs text-gray-400 mt-0.5">{stats.ratingsSummary?.totalRatings || 0} customer reviews</p>
                  </div>
                </div>

                {/* Star Distribution */}
                <div className="space-y-1.5 mt-4">
                  {[5, 4, 3, 2, 1].map((star) => {
                    const count = stats.ratingsSummary?.breakdown?.[star as keyof typeof stats.ratingsSummary.breakdown] || 0;
                    const total = stats.ratingsSummary?.totalRatings || 1;
                    const percent = Math.round((count / total) * 100);
                    return (
                      <div key={star} className="flex items-center gap-2 text-xs">
                        <span className="w-4 font-bold text-gray-500">{star}★</span>
                        <div className="flex-1 h-2 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                          <div className="h-full bg-amber-400 rounded-full" style={{ width: `${percent}%` }} />
                        </div>
                        <span className="w-8 text-right text-gray-400">{count}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Customer Reviews Feed Card */}
            <div className="lg:col-span-2 bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 shadow-sm">
              <SectionHeader title="Recent Reviews" sub="Latest customer feedback" />
              <div className="space-y-3 mt-3">
                {(stats.ratingsSummary?.recentReviews || []).length === 0 ? (
                  <p className="text-sm text-gray-400 text-center py-6">No customer reviews available yet.</p>
                ) : (
                  (stats.ratingsSummary?.recentReviews || []).map((rev) => (
                    <div key={rev._id} className="p-3 bg-gray-50 dark:bg-gray-900 rounded-xl border border-gray-100 dark:border-gray-700">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-gray-800 dark:text-gray-200">{rev.userName}</span>
                        <span className="text-xs font-bold text-amber-500">{'★'.repeat(rev.score)}</span>
                      </div>
                      <p className="text-xs text-gray-600 dark:text-gray-300 mt-1 leading-relaxed">{rev.comment || 'No written comment provided.'}</p>
                      <p className="text-[10px] text-gray-400 mt-1">📍 {rev.spaceTitle} · {new Date(rev.createdAt).toLocaleDateString('en-IN')}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* ════════════════ OLD CLASSIC DASHBOARD ════════════════ */
        <div className="space-y-7">
          {/* Primary KPI row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Earnings"
              value={`₹${view.earnings.toFixed(2)}`}
              icon={<IndianRupee size={18} />}
              accent="bg-emerald-50 dark:bg-emerald-900/20"
              iconColor="text-emerald-600 dark:text-emerald-400"
              subtext={selectedSpace ? selectedSpace.title : 'All spaces combined'}
            />
            <StatCard
              title="Total Bookings"
              value={view.totalBookings}
              icon={<Calendar size={18} />}
              accent="bg-indigo-50 dark:bg-indigo-900/20"
              iconColor="text-indigo-600 dark:text-indigo-400"
              subtext={`${view.completed} completed`}
            />
            <StatCard
              title="Completed"
              value={view.completed}
              icon={<CheckCircle size={18} />}
              accent="bg-green-50 dark:bg-green-900/20"
              iconColor="text-green-600 dark:text-green-400"
            />
            <StatCard
              title="Pending"
              value={view.pending}
              icon={<Clock size={18} />}
              accent="bg-amber-50 dark:bg-amber-900/20"
              iconColor="text-amber-600 dark:text-amber-400"
            />
          </div>

          {/* Secondary KPI row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Active Now"
              value={view.active}
              icon={<Activity size={18} />}
              accent="bg-sky-50 dark:bg-sky-900/20"
              iconColor="text-sky-600 dark:text-sky-400"
            />
            <StatCard
              title="Overdue"
              value={view.overdue}
              icon={<XCircle size={18} />}
              accent="bg-red-50 dark:bg-red-900/20"
              iconColor="text-red-600 dark:text-red-400"
            />
            <StatCard
              title="Cancellation Rate"
              value={`${view.cancellationRate.toFixed(1)}%`}
              icon={<Percent size={18} />}
              accent="bg-orange-50 dark:bg-orange-900/20"
              iconColor="text-orange-600 dark:text-orange-400"
            />
            <StatCard
              title="Avg Session"
              value={`${view.avgSession.toFixed(0)} min`}
              icon={<Clock size={18} />}
              accent="bg-violet-50 dark:bg-violet-900/20"
              iconColor="text-violet-600 dark:text-violet-400"
            />
          </div>

          {/* Charts row 1: Monthly earnings + Revenue card + Top spaces */}
          <div className="grid grid-cols-1 xl:grid-cols-8 gap-5">
            {/* Monthly bar chart */}
            <div className="xl:col-span-5 bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 shadow-sm">
              <SectionHeader
                title="Monthly Earnings"
                sub="Revenue performance over time"
                right={
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30 px-2.5 py-1 rounded-full">
                    <TrendingUp size={13} /> Revenue
                  </span>
                }
              />
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={monthlyChart} margin={{ top: 10, right: 16, left: -10, bottom: 0 }} barSize={28}>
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
              {/* Revenue snapshot */}
              {selectedSpaceId === 'all' && (
                <div className="bg-gray-950 dark:bg-gray-900 text-white rounded-2xl p-5 border border-gray-800 shadow-sm">
                  <p className="text-[10px] uppercase tracking-widest text-gray-500 mb-3">Revenue Snapshot</p>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-2xl font-bold">₹{stats.revenueThisMonth?.toFixed(2) || '0.00'}</p>
                      <p className="text-xs text-gray-500 mt-1">vs ₹{stats.revenueLastMonth?.toFixed(2) || '0.00'} last month</p>
                    </div>
                    <span className={`flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-full ${revPositive ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'}`}>
                      {revPositive ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
                      {revLabel}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-4 leading-5">Month-over-month revenue momentum across all your spaces.</p>
                </div>
              )}

              {/* Per-space detail card */}
              {selectedSpace && (
                <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 shadow-sm flex-1">
                  <SectionHeader
                    title={selectedSpace.title}
                    sub={toStringSafe(selectedSpace.address) || 'No address'}
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <MiniKpi label="Revenue" value={`₹${toNumberSafe(selectedSpace.revenue).toFixed(2)}`} />
                    <MiniKpi label="Bookings" value={selectedSpace.bookings} />
                    <MiniKpi label="Completed" value={selectedSpace.completedBookings ?? 0} />
                    <MiniKpi label="Pending" value={selectedSpace.pendingRequests ?? 0} />
                    <MiniKpi label="Active" value={selectedSpace.active} />
                    <MiniKpi label="Overdue" value={selectedSpace.overdue} />
                    <MiniKpi label="Cancellation" value={`${toNumberSafe(selectedSpace.cancellationRate).toFixed(1)}%`} />
                    <MiniKpi label="Avg Session" value={`${toNumberSafe(selectedSpace.avgSessionMinutes).toFixed(0)} min`} />
                    <MiniKpi label="Utilization (30d)" value={`${toNumberSafe(selectedSpace.utilization).toFixed(1)}%`} span />
                  </div>
                </div>
              )}

              {/* Top spaces list */}
              {selectedSpaceId === 'all' && (
                <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 shadow-sm flex-1">
                  <SectionHeader
                    title="Top Spaces"
                    sub="By revenue"
                    right={<Sparkles size={16} className="text-amber-400" />}
                  />
                  <div className="space-y-3">
                    {topSpaces.length === 0 ? (
                      <p className="text-sm text-gray-400 text-center py-4">No spaces available yet.</p>
                    ) : (
                      topSpaces.slice(0, 5).map((space, idx) => (
                        <div key={space.parkingSpaceId} className="flex items-center gap-3 py-2 border-b border-gray-50 dark:border-gray-700 last:border-0">
                          <span className="w-5 h-5 flex-shrink-0 rounded-full bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 text-[10px] font-bold flex items-center justify-center">
                            {idx + 1}
                          </span>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-gray-800 dark:text-gray-200 truncate">{toStringSafe(space.title)}</p>
                            <p className="text-xs text-gray-400 truncate">{toStringSafe(space.address)}</p>
                          </div>
                          <div className="text-right flex-shrink-0">
                            <p className="text-sm font-semibold text-gray-900 dark:text-white">₹{toNumberSafe(space.revenue).toFixed(2)}</p>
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

          {/* Charts row 2: Trend line + Utilization + Pie charts */}
          <div className="grid grid-cols-1 xl:grid-cols-8 gap-5">
            {/* Bookings trend */}
            <div className="xl:col-span-5 bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 shadow-sm">
              <SectionHeader
                title="Bookings — Last 7 Days"
                sub="Daily booking momentum"
                right={
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-gray-500 bg-gray-50 dark:bg-gray-700 px-2.5 py-1 rounded-full">
                    <Activity size={12} /> {view.totalBookings} total
                  </span>
                }
              />
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={trendData} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="lg" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.15} />
                      <stop offset="100%" stopColor="#3b82f6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} strokeOpacity={0.45} />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#9ca3af', fontSize: 11 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: '#9ca3af', fontSize: 11 }} allowDecimals={false} />
                  <Tooltip content={<LineTip />} />
                  <Line type="monotone" dataKey="count" stroke="#3b82f6" strokeWidth={2.5}
                    dot={{ r: 3.5, fill: '#3b82f6', strokeWidth: 0 }}
                    activeDot={{ r: 5.5, fill: '#3b82f6', strokeWidth: 0 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>

            {/* Right column: Utilization + Pie charts */}
            <div className="xl:col-span-3 flex flex-col gap-5">
              {/* Utilization progress bars */}
              <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 shadow-sm">
                <SectionHeader
                  title="Utilization & Cancellation"
                  sub="Past 30 days"
                  right={<ShieldCheck size={16} className="text-emerald-500" />}
                />
                <div className="flex flex-col gap-4">
                  <ProgressBar label="Utilization" value={view.utilization} color="bg-emerald-500" />
                  <ProgressBar label="Cancellation Rate" value={view.cancellationRate} color="bg-orange-400" />
                </div>
              </div>

              {/* Space status pie */}
              <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 shadow-sm">
                <SectionHeader title="Space Status" />
                {spacePie.length === 0 ? (
                  <p className="text-sm text-gray-400 text-center py-4">No space data available.</p>
                ) : (
                  <>
                    <ResponsiveContainer width="100%" height={160}>
                      <PieChart>
                        <Pie data={spacePie} dataKey="value" nameKey="name" cx="50%" cy="50%"
                          innerRadius={50} outerRadius={75} paddingAngle={3} label={false} labelLine={false}>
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
              <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 shadow-sm">
                <SectionHeader title="Booking Status" />
                {bookingPie.length === 0 ? (
                  <p className="text-sm text-gray-400 text-center py-4">No booking data available.</p>
                ) : (
                  <>
                    <ResponsiveContainer width="100%" height={160}>
                      <PieChart>
                        <Pie data={bookingPie} dataKey="value" nameKey="name" cx="50%" cy="50%"
                          innerRadius={50} outerRadius={75} paddingAngle={3} label={false} labelLine={false}>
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
        </div>
      )}
    </div>
  );
}
