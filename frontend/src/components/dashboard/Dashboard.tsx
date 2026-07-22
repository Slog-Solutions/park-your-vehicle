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
  Building2,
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
  AreaChart,
  Area,
} from 'recharts';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../ui/card';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';

// ─── Formatters ──────────────────────────────────────────────────────────────

const formatMonthlyEarnings = (data: MonthlyEarning[]) => {
  const monthNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return data.map((item) => ({
    name: `${monthNames[item._id.month - 1]} '${String(item._id.year).slice(2)}`,
    Earnings: item.total,
  }));
};

const formatSpaceStats = (stats: ProviderStats['spaceStats']) =>
  [
    { name: 'Approved', value: stats.approved, color: '#10b981' },
    { name: 'Pending',  value: stats.pending,  color: '#f59e0b' },
    { name: 'Inactive', value: stats.inactive, color: '#ef4444' },
  ].filter((i) => i.value > 0);

const buildBookingTrend = (stats: ProviderStats['bookingsLast7Days']) => {
  const today = new Date();
  return Array.from({ length: 7 }).map((_, idx) => {
    const date = new Date(today);
    date.setDate(today.getDate() - (6 - idx));
    const entry = stats?.find(
      (i) =>
        i.year  === date.getFullYear() &&
        i.month === date.getMonth() + 1 &&
        i.day   === date.getDate()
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

// ─── Custom Glass Tooltip Components ──────────────────────────────────────────

const CustomBarTooltip = ({ active, payload, label }: any) =>
  active && payload?.length ? (
    <div className="glass-modal px-4 py-3 rounded-2xl shadow-2xl border border-white/50 dark:border-white/10 text-xs">
      <p className="font-bold text-slate-900 dark:text-white mb-1">{label}</p>
      <p className="text-rose-600 dark:text-rose-400 font-semibold flex items-center gap-1">
        <span>Revenue:</span>
        <span className="text-sm font-extrabold">${Number(payload[0].value).toFixed(2)}</span>
      </p>
    </div>
  ) : null;

const CustomLineTooltip = ({ active, payload, label }: any) =>
  active && payload?.length ? (
    <div className="glass-modal px-4 py-3 rounded-2xl shadow-2xl border border-white/50 dark:border-white/10 text-xs">
      <p className="font-bold text-slate-900 dark:text-white mb-1">{label}</p>
      <p className="text-indigo-600 dark:text-indigo-400 font-semibold flex items-center gap-1">
        <span>Bookings:</span>
        <span className="text-sm font-extrabold">{payload[0].value} spots</span>
      </p>
    </div>
  ) : null;

const CustomPieTooltip = ({ active, payload }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="glass-modal px-4 py-2.5 rounded-2xl shadow-2xl border border-white/50 dark:border-white/10 text-xs">
      <p className="font-bold text-slate-900 dark:text-white">{payload[0].name}</p>
      <p className="text-emerald-600 dark:text-emerald-400 font-semibold">{payload[0].value} items</p>
    </div>
  );
};

// ─── StatCard ─────────────────────────────────────────────────────────────────

interface StatCardProps {
  title: string;
  value: React.ReactNode;
  icon: React.ReactNode;
  gradient: string;
  subtext?: string;
  badge?: { label: string; positive: boolean };
}

const StatCard: React.FC<StatCardProps> = ({ title, value, icon, gradient, subtext, badge }) => (
  <Card variant="glass" className="relative overflow-hidden group hover:scale-[1.02]">
    <div className="flex items-start justify-between">
      <div className={`w-12 h-12 rounded-2xl bg-gradient-to-tr ${gradient} flex items-center justify-center text-white shadow-lg group-hover:rotate-6 transition-transform duration-300`}>
        {icon}
      </div>
      {badge && (
        <Badge variant={badge.positive ? 'success' : 'danger'}>
          {badge.label}
        </Badge>
      )}
    </div>
    <div className="mt-4">
      <p className="text-[11px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider">{title}</p>
      <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1 tracking-tight">{value}</p>
      {subtext && <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium">{subtext}</p>}
    </div>
  </Card>
);

// ─── MiniKpi ─────────────────────────────────────────────────────────────────

const MiniKpi: React.FC<{ label: string; value: React.ReactNode; span?: boolean }> = ({ label, value, span }) => (
  <div className={`p-3.5 rounded-2xl bg-white/60 dark:bg-slate-900/60 border border-slate-200/50 dark:border-slate-800/50 ${span ? 'col-span-2' : ''}`}>
    <p className="text-[10px] uppercase font-bold tracking-widest text-slate-400 dark:text-slate-400">{label}</p>
    <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">{value}</p>
  </div>
);

// ─── Progress bar ─────────────────────────────────────────────────────────────

const ProgressBar: React.FC<{ label: string; value: number; max?: number; gradient: string }> = ({
  label, value, max = 100, gradient,
}) => {
  const pct = Math.min((value / max) * 100, 100);
  return (
    <div className="space-y-1.5">
      <div className="flex justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
        <span>{label}</span>
        <span className="font-bold text-slate-900 dark:text-white">{value.toFixed(1)}%</span>
      </div>
      <div className="h-2.5 rounded-full bg-slate-200/60 dark:bg-slate-800/60 p-0.5 overflow-hidden">
        <div className={`h-full rounded-full bg-gradient-to-r ${gradient} transition-all duration-700 shadow-sm`} style={{ width: `${pct}%` }} />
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
            <span className="w-2.5 h-2.5 rounded-full flex-shrink-0 shadow-sm" style={{ background: d.color }} />
            <span className="font-medium text-slate-600 dark:text-slate-300">{d.name}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-900 dark:text-white">{d.value}</span>
            <span className="text-slate-400 font-semibold w-10 text-right">{total ? ((d.value / total) * 100).toFixed(0) : 0}%</span>
          </div>
        </div>
      ))}
    </div>
  );
};

// ─── Types ────────────────────────────────────────────────────────────────────

interface DashboardProps {
  provider: Provider;
  bookings?: Booking[];
}

export function Dashboard({ provider }: DashboardProps) {
  const [stats, setStats]                 = useState<ProviderStats | null>(null);
  const [spaceOptions, setSpaceOptions]   = useState<SpaceOption[]>([]);
  const [selectedSpace, setSelectedSpace] = useState<PerSpaceStats | null>(null);
  const [loading, setLoading]             = useState(true);
  const [spaceLoading, setSpaceLoading]   = useState(false);
  const [error, setError]                 = useState<string | null>(null);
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
        setError('Failed to load dashboard statistics.');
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
      setError('Failed to load space statistics.');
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

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[450px] text-slate-400 gap-3">
        <Loader className="animate-spin text-rose-500" size={32} />
        <p className="text-sm font-semibold">Loading business dashboard...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-[450px] p-6">
        <div className="glass-modal max-w-sm w-full p-6 text-center rounded-3xl">
          <AlertCircle className="w-10 h-10 text-rose-500 mx-auto mb-3" />
          <h3 className="font-bold text-slate-900 dark:text-white mb-1">Notice</h3>
          <p className="text-xs text-slate-500 mb-4">{error}</p>
          <Button variant="primary" onClick={() => window.location.reload()}>Retry</Button>
        </div>
      </div>
    );
  }

  if (!stats) return null;

  const topSpaces       = stats.topSpaces ?? [];
  const monthlyChart    = formatMonthlyEarnings(stats.monthlyEarnings ?? []);
  const spacePie        = formatSpaceStats(stats.spaceStats);
  const bookingPie      = [
    { name: 'Completed', value: stats.bookingStats.completed, color: '#10b981' },
    { name: 'Pending',   value: stats.bookingStats.pending,   color: '#f59e0b' },
    { name: 'Accepted',  value: stats.bookingStats.accepted,  color: '#6366f1' },
    { name: 'Cancelled', value: stats.bookingStats.cancelled, color: '#f43f5e' },
  ].filter((i) => i.value > 0);
  const trendData       = buildBookingTrend(stats.bookingsLast7Days ?? []);

  const revNum          = stats.revenueMoM === null ? null : toNumberSafe(stats.revenueMoM, 0);
  const revLabel        = revNum === null ? '0%' : `${revNum >= 0 ? '+' : ''}${revNum.toFixed(1)}%`;
  const revPositive     = revNum === null ? true : revNum >= 0;

  const view = selectedSpace
    ? {
        earnings:         toNumberSafe(selectedSpace.revenue),
        totalBookings:    toNumberSafe(selectedSpace.bookings),
        completed:        selectedSpace.completedBookings ?? 0,
        pending:          selectedSpace.pendingRequests ?? 0,
        active:           selectedSpace.active ?? 0,
        overdue:          selectedSpace.overdue ?? 0,
        cancellationRate: toNumberSafe(selectedSpace.cancellationRate),
        avgSession:       toNumberSafe(selectedSpace.avgSessionMinutes),
        utilization:      toNumberSafe(selectedSpace.utilization),
      }
    : {
        earnings:         stats.totalEarnings,
        totalBookings:    stats.bookingStats.total,
        completed:        stats.bookingStats.completed,
        pending:          stats.bookingStats.pending,
        active:           stats.activeBookings,
        overdue:          stats.overdueCount,
        cancellationRate: toNumberSafe(stats.cancellationRate),
        avgSession:       toNumberSafe(stats.avgSessionMinutes),
        utilization:      toNumberSafe(stats.utilization),
      };

  return (
    <div className="space-y-6 pb-12">

      {/* ── Welcome Greeting Banner ── */}
      <div className="relative glass-panel rounded-3xl p-6 sm:p-8 overflow-hidden shadow-xl border border-white/60 dark:border-white/10">
        <div className="absolute top-0 right-0 w-80 h-80 bg-gradient-to-br from-rose-500/20 via-pink-500/10 to-transparent rounded-full blur-3xl pointer-events-none" />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Badge variant="purple" className="px-3 py-1">Provider Console</Badge>
              <span className="text-xs text-slate-400 font-medium">Real-time Analytics</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Welcome back, {provider?.name || 'Partner'} 👋
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 font-medium">
              Here's how your parking locations are performing today.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="glass-card px-5 py-3 rounded-2xl border border-white/60 dark:border-white/10">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Total Earnings</p>
              <p className="text-2xl font-black text-slate-900 dark:text-white">${stats.totalEarnings.toFixed(2)}</p>
            </div>
          </div>
        </div>
      </div>

      {/* ── Space Selector Filter Pills ── */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 no-scrollbar">
        <span className="text-xs font-bold text-slate-400 uppercase tracking-wider mr-1">Locations:</span>
        {[{ id: 'all', label: 'All Spaces' }, ...spaceOptions.map((s) => ({ id: s.parkingSpaceId, label: s.title }))].map(
          (chip) => {
            const active = selectedSpaceId === chip.id;
            return (
              <button
                key={chip.id}
                onClick={() => handleSpaceSelection(chip.id)}
                disabled={spaceLoading && !active}
                className={`px-4 py-2 rounded-2xl text-xs font-bold transition-all whitespace-nowrap border ${
                  active
                    ? 'bg-gradient-to-r from-rose-600 to-pink-600 text-white border-rose-500 shadow-md shadow-rose-500/20 scale-105'
                    : 'glass-card text-slate-600 dark:text-slate-300 border-white/50 dark:border-white/10 hover:border-rose-400'
                }`}
              >
                {chip.label}
              </button>
            );
          }
        )}
      </div>

      {/* ── Primary Key Metrics Row ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <StatCard
          title="Revenue"
          value={`$${view.earnings.toFixed(2)}`}
          icon={<DollarSign className="w-6 h-6" />}
          gradient="from-emerald-600 to-teal-500"
          subtext={selectedSpace ? selectedSpace.title : 'All spaces combined'}
        />
        <StatCard
          title="Total Bookings"
          value={view.totalBookings}
          icon={<Calendar className="w-6 h-6" />}
          gradient="from-indigo-600 to-purple-500"
          subtext={`${view.completed} completed reservations`}
        />
        <StatCard
          title="Completed"
          value={view.completed}
          icon={<CheckCircle className="w-6 h-6" />}
          gradient="from-sky-600 to-blue-500"
        />
        <StatCard
          title="Pending Requests"
          value={view.pending}
          icon={<Clock className="w-6 h-6" />}
          gradient="from-amber-500 to-orange-500"
        />
      </div>

      {/* ── Secondary Metrics Row ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Active Vehicles"
          value={view.active}
          icon={<Activity className="w-5 h-5" />}
          gradient="from-rose-600 to-pink-500"
        />
        <StatCard
          title="Overdue Slots"
          value={view.overdue}
          icon={<XCircle className="w-5 h-5" />}
          gradient="from-red-600 to-rose-600"
        />
        <StatCard
          title="Cancellation Rate"
          value={`${view.cancellationRate.toFixed(1)}%`}
          icon={<Percent className="w-5 h-5" />}
          gradient="from-amber-600 to-yellow-500"
        />
        <StatCard
          title="Avg Session"
          value={`${view.avgSession.toFixed(0)} min`}
          icon={<Clock className="w-5 h-5" />}
          gradient="from-violet-600 to-indigo-500"
        />
      </div>

      {/* ── Charts Grid Row 1: Monthly Bar Chart & Revenue Breakdown ── */}
      <div className="grid grid-cols-1 xl:grid-cols-8 gap-6">

        {/* Monthly Earnings Recharts Bar Chart */}
        <Card variant="glass" className="xl:col-span-5 flex flex-col justify-between">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-xl">Monthly Earnings</CardTitle>
              <CardDescription>Revenue trajectory across previous months</CardDescription>
            </div>
            <Badge variant="success" className="px-3 py-1 gap-1">
              <TrendingUp className="w-3.5 h-3.5" /> Revenue
            </Badge>
          </CardHeader>
          <CardContent className="pt-2">
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={monthlyChart} margin={{ top: 15, right: 15, left: -15, bottom: 0 }} barSize={32}>
                <defs>
                  <linearGradient id="barGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#e11d48" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#be123c" stopOpacity={0.4} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" vertical={false} strokeOpacity={0.15} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12, fontWeight: 600 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12, fontWeight: 600 }} tickFormatter={(v) => `$${v}`} />
                <Tooltip content={<CustomBarTooltip />} cursor={{ fill: 'rgba(225, 29, 72, 0.05)' }} />
                <Bar dataKey="Earnings" fill="url(#barGradient)" radius={[10, 10, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Revenue Snapshot & Top Spaces */}
        <div className="xl:col-span-3 space-y-6 flex flex-col justify-between">
          {selectedSpaceId === 'all' && (
            <Card variant="glass" className="bg-gradient-to-br from-slate-900 to-slate-950 text-white border-white/10 shadow-2xl">
              <CardHeader className="pb-2">
                <CardDescription className="text-slate-400 uppercase tracking-widest text-[10px] font-bold">
                  Revenue Snapshot
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-3xl font-extrabold tracking-tight">${stats.revenueThisMonth.toFixed(2)}</p>
                    <p className="text-xs text-slate-400 mt-1 font-medium">vs ${stats.revenueLastMonth.toFixed(2)} last month</p>
                  </div>
                  <Badge variant={revPositive ? 'success' : 'danger'} className="text-sm px-3 py-1">
                    {revPositive ? <ArrowUpRight className="w-4 h-4 mr-0.5" /> : <ArrowDownRight className="w-4 h-4 mr-0.5" />}
                    {revLabel}
                  </Badge>
                </div>
              </CardContent>
            </Card>
          )}

          {selectedSpace && (
            <Card variant="glass">
              <CardHeader>
                <CardTitle>{selectedSpace.title}</CardTitle>
                <CardDescription>{toStringSafe(selectedSpace.address) || 'Space details overview'}</CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-3">
                <MiniKpi label="Revenue" value={`$${toNumberSafe(selectedSpace.revenue).toFixed(2)}`} />
                <MiniKpi label="Bookings" value={selectedSpace.bookings} />
                <MiniKpi label="Completed" value={selectedSpace.completedBookings ?? 0} />
                <MiniKpi label="Pending" value={selectedSpace.pendingRequests ?? 0} />
                <MiniKpi label="Active" value={selectedSpace.active} />
                <MiniKpi label="Utilization" value={`${toNumberSafe(selectedSpace.utilization).toFixed(1)}%`} />
              </CardContent>
            </Card>
          )}

          {selectedSpaceId === 'all' && (
            <Card variant="glass" className="flex-1">
              <CardHeader className="flex flex-row items-center justify-between pb-3">
                <CardTitle className="text-base">Top Performing Spaces</CardTitle>
                <Sparkles className="w-4 h-4 text-rose-500" />
              </CardHeader>
              <CardContent className="space-y-3">
                {topSpaces.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-4">No top spaces yet.</p>
                ) : (
                  topSpaces.slice(0, 4).map((space, idx) => (
                    <div key={space.parkingSpaceId} className="flex items-center justify-between p-2.5 rounded-xl bg-white/40 dark:bg-slate-900/40 border border-slate-200/40 dark:border-slate-800/40">
                      <div className="flex items-center space-x-3 min-w-0">
                        <span className="w-6 h-6 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center justify-center flex-shrink-0">
                          #{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{toStringSafe(space.title)}</p>
                          <p className="text-[10px] text-slate-400 truncate">{toStringSafe(space.address)}</p>
                        </div>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <p className="text-xs font-extrabold text-slate-900 dark:text-white">${toNumberSafe(space.revenue).toFixed(2)}</p>
                        <p className="text-[10px] text-slate-400 font-semibold">{space.bookings} bookings</p>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* ── Charts Grid Row 2: Booking Trend Area Chart & Space Status Pie Charts ── */}
      <div className="grid grid-cols-1 xl:grid-cols-8 gap-6">

        {/* Booking Trend Line / Area Chart */}
        <Card variant="glass" className="xl:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-xl">Bookings Trend (7 Days)</CardTitle>
              <CardDescription>Daily reservation activity momentum</CardDescription>
            </div>
            <Badge variant="glass" className="px-3 py-1 gap-1">
              <Activity className="w-3.5 h-3.5 text-indigo-500" /> {view.totalBookings} Total
            </Badge>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={trendData} margin={{ top: 10, right: 15, left: -15, bottom: 0 }}>
                <defs>
                  <linearGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#6366f1" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" vertical={false} strokeOpacity={0.15} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12, fontWeight: 600 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12, fontWeight: 600 }} allowDecimals={false} />
                <Tooltip content={<CustomLineTooltip />} />
                <Area type="monotone" dataKey="count" stroke="#6366f1" strokeWidth={3} fillOpacity={1} fill="url(#areaGradient)"
                  dot={{ r: 4, fill: '#6366f1', strokeWidth: 0 }}
                  activeDot={{ r: 6, fill: '#6366f1', strokeWidth: 0 }} />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Utilization & Pie Distributions */}
        <div className="xl:col-span-3 space-y-6">

          {/* Utilization Bars */}
          <Card variant="glass">
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="text-base">Space Utilization</CardTitle>
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
            </CardHeader>
            <CardContent className="space-y-4">
              <ProgressBar label="Space Utilization (30 Days)" value={view.utilization} gradient="from-emerald-500 to-teal-400" />
              <ProgressBar label="Cancellation Rate" value={view.cancellationRate} gradient="from-amber-500 to-rose-500" />
            </CardContent>
          </Card>

          {/* Status Donut Charts */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Card variant="glass">
              <CardHeader className="pb-1">
                <CardTitle className="text-sm">Spaces Status</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={130}>
                  <PieChart>
                    <Pie data={spacePie} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={40} outerRadius={60} paddingAngle={4}>
                      {spacePie.map((entry, i) => (
                        <Cell key={`sp-${i}`} fill={entry.color} stroke="transparent" />
                      ))}
                    </Pie>
                    <Tooltip content={<CustomPieTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
                <PieLegend data={spacePie} />
              </CardContent>
            </Card>

            <Card variant="glass">
              <CardHeader className="pb-1">
                <CardTitle className="text-sm">Booking Status</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={130}>
                  <PieChart>
                    <Pie data={bookingPie} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={40} outerRadius={60} paddingAngle={4}>
                      {bookingPie.map((entry, i) => (
                        <Cell key={`bp-${i}`} fill={entry.color} stroke="transparent" />
                      ))}
                    </Pie>
                    <Tooltip content={<CustomPieTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
                <PieLegend data={bookingPie} />
              </CardContent>
            </Card>
          </div>

        </div>
      </div>

    </div>
  );
}