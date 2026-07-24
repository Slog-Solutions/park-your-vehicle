import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Bell,
  Building2,
  BarChart3,
  CircleDollarSign,
  ClipboardList,
  Clock3,
  DoorOpen,
  ParkingSquare,
  Plus,
  HelpCircle,
  ShieldCheck,
  Sparkles,
  TicketCheck,
  UsersRound,
  Send,
  Mail,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import api from "../utils/api";

type Action = {
  label: string;
  description: string;
  page: string;
  icon: typeof DoorOpen;
  tone: string;
};

const actions: Action[] = [
<<<<<<< HEAD
  { label: "Walk-in booking", description: "Check in a visitor", page: "walkin-booking", icon: DoorOpen, tone: "bg-emerald-500" },
  { label: "Booking requests", description: "Review new arrivals", page: "requests", icon: ClipboardList, tone: "bg-indigo-500" },
  { label: "My parking spaces", description: "Manage availability", page: "spaces", icon: Building2, tone: "bg-sky-500" },
  { label: "Passes & subscriptions", description: "View active passes", page: "your-pass", icon: TicketCheck, tone: "bg-violet-500" },
=======
  { label: "Walk-in booking", description: "Check in a visitor directly", page: "walkin-booking", icon: DoorOpen, tone: "bg-emerald-500 shadow-emerald-500/20" },
  { label: "Booking requests", description: "Review incoming reservations", page: "requests", icon: ClipboardList, tone: "bg-indigo-500 shadow-indigo-500/20" },
  { label: "My parking spaces", description: "Manage slot availability & rates", page: "spaces", icon: Building2, tone: "bg-sky-500 shadow-sky-500/20" },
  { label: "Passes & subscriptions", description: "View & extend active passes", page: "your-pass", icon: TicketCheck, tone: "bg-violet-500 shadow-violet-500/20" },
>>>>>>> origin/devops
];

function formatTimeAgo(dateString?: string) {
  if (!dateString) return "Just now";
  const date = new Date(dateString);
  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / (1000 * 60));
  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins} mins ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours} hrs ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays} days ago`;
}

function useCountUp(target: number, duration = 900) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    let frame = 0;
    const started = performance.now();
    const tick = (now: number) => {
      const progress = Math.min((now - started) / duration, 1);
      setValue(Math.round(target * (1 - Math.pow(1 - progress, 3))));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);
  return value;
}

interface LiveActivityItem {
  id: string;
  title: string;
  detail: string;
  icon: typeof DoorOpen;
  tone: string;
}

export default function SellerFront() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const reduceMotion = useReducedMotion();
  const [stats, setStats] = useState<{
    totalEarnings?: number;
    activeBookings?: number;
    utilization?: number;
    totalSpaces?: number;
  }>({});
  const [activities, setActivities] = useState<LiveActivityItem[]>([]);
  const [loadingActivities, setLoadingActivities] = useState(true);

  useEffect(() => {
    const loadStatsAndActivities = async () => {
      try {
        const [statsRes, bookingsRes] = await Promise.allSettled([
          api.get('/dashboard/provider-stats'),
          api.get('/booking/provider-bookings')
        ]);

        if (statsRes.status === 'fulfilled' && statsRes.value.data) {
          setStats(statsRes.value.data);
        }

        if (bookingsRes.status === 'fulfilled' && bookingsRes.value.data?.bookings) {
          const list: any[] = bookingsRes.value.data.bookings;
          const sorted = [...list].sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

          const mapped: LiveActivityItem[] = sorted.slice(0, 4).map((b) => {
            const isWalkin = b.bookingType === 'walkin';
            const isPaid = b.paymentStatus === 'paid';
            const spaceName = b.parkingSpace?.title || b.parkingSpace?.name || 'Parking Space';
            const vehicle = b.vehicleNumber ? ` · ${b.vehicleNumber}` : '';
            const amount = b.totalPrice || b.basePrice || 0;
            const timeAgoStr = formatTimeAgo(b.createdAt);

            let title = isWalkin ? `Walk-in Booked${vehicle}` : isPaid ? `Payment Received (₹${amount})` : `Booking ${b.status || 'Received'}`;
            let icon = isWalkin ? DoorOpen : isPaid ? CircleDollarSign : Clock3;
<<<<<<< HEAD
            let tone = isWalkin ? 'bg-emerald-100 text-emerald-700' : isPaid ? 'bg-blue-100 text-blue-700' : 'bg-amber-100 text-amber-700';
=======
            let tone = isWalkin ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : isPaid ? 'bg-blue-500/10 text-blue-400 border-blue-500/20' : 'bg-amber-500/10 text-amber-400 border-amber-500/20';
>>>>>>> origin/devops

            return {
              id: b._id || Math.random().toString(),
              title,
              detail: `${spaceName} · ${timeAgoStr}`,
              icon,
              tone
            };
          });

          setActivities(mapped);
        }
      } catch (err) {
        console.error('Failed to load seller activity:', err);
      } finally {
        setLoadingActivities(false);
      }
    };

    loadStatsAndActivities();
  }, []);

  const realOccupancy = stats.utilization ?? 0;
  const realEarnings = stats.totalEarnings ?? 0;
  const realArrivals = stats.activeBookings ?? 0;
  const realSpaces = stats.totalSpaces ?? 0;

  const occupancy = useCountUp(realOccupancy);
  const earnings = useCountUp(realEarnings, 1100);
  const arrivals = useCountUp(realArrivals, 800);
  const firstName = (user?.name || "Partner").trim().split(/\s+/)[0];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const go = (page: string) => navigate(`/dashboard?page=${page}`, { state: { page } });
  const entrance = (delay = 0) => reduceMotion ? {} : { initial: { opacity: 0, y: 16 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.55, delay } };

  return (
<<<<<<< HEAD
    <main className="min-h-screen overflow-hidden bg-[#f6f8fb] text-slate-900">
      <section className="relative isolate overflow-hidden bg-slate-950">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_12%_10%,rgba(20,184,166,.38),transparent_30%),radial-gradient(circle_at_84%_30%,rgba(59,130,246,.34),transparent_28%),linear-gradient(130deg,#072b31_0%,#0c3f42_44%,#172554_100%)]" />
        <div className="seller-grid absolute inset-0 opacity-30" />
        <div className="absolute -right-24 top-6 h-72 w-72 rounded-full bg-teal-300/15 blur-3xl seller-orbit" />
        <div className="absolute -bottom-20 left-1/3 h-52 w-52 rounded-full bg-blue-400/15 blur-3xl" />

        <div className="relative w-full px-6 sm:px-12 lg:px-16 pb-28 pt-12 sm:pt-16 lg:pb-36">
          <motion.div {...entrance()} className="mb-10 flex items-center justify-between">
            <div className="flex items-center gap-3 text-white">
              <div className="grid h-11 w-11 place-items-center rounded-2xl border border-white/15 bg-white/10 shadow-lg shadow-black/10 backdrop-blur">
                <ParkingSquare size={21} strokeWidth={2.4} className="text-teal-200" />
              </div>
              <div>
                <p className="mt-0.5 text-sm font-semibold text-white">Partner workspace</p>
              </div>
            </div>
            <button onClick={() => navigate("/help")} aria-label="Help and Support" className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl border border-white/15 bg-white/10 text-white text-xs font-bold transition hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-teal-200">
              <HelpCircle size={17} className="text-teal-200" />
              <span>Help & Support</span>
            </button>
          </motion.div>

          <div className="grid items-end gap-10 lg:grid-cols-[1.1fr_.9fr]">
            <motion.div {...entrance(0.08)}>
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-teal-200/20 bg-teal-300/10 px-3 py-1.5 text-xs font-semibold text-teal-100">
                <span className="h-1.5 w-1.5 rounded-full bg-teal-300 animate-pulse" /> Operations are live
              </div>
              <p className="text-sm font-medium text-teal-100/75">{greeting}, {firstName}</p>
              <h1 className="mt-2 max-w-2xl text-4xl font-black tracking-[-0.045em] text-white sm:text-5xl lg:text-6xl">Your parking business, <span className="text-teal-300">in motion.</span></h1>
              <p className="mt-5 max-w-xl text-base leading-7 text-slate-200/70">Stay on top of arrivals, occupancy and earnings—all from one calm, connected workspace.</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <button onClick={() => go("walkin-booking")} className="group inline-flex items-center gap-2 rounded-xl bg-teal-400 px-5 py-3 text-sm font-bold text-teal-950 shadow-xl shadow-teal-950/20 transition hover:-translate-y-0.5 hover:bg-teal-300 focus:outline-none focus:ring-2 focus:ring-white">
                  <Plus size={17} strokeWidth={3} /> New walk-in <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />
                </button>
                <button onClick={() => go("dashboard")} className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-5 py-3 text-sm font-bold text-white transition hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-white">
                  <BarChart3 size={17} /> Open dashboard
=======
    <main className="min-h-screen w-full bg-slate-950 text-slate-900 overflow-x-hidden font-sans">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-slate-950 text-white">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(20,184,166,0.25),transparent_60%)]" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(15,23,42,0.6),rgba(15,23,42,0.92),rgba(15,23,42,1))]" />

        <div className="relative w-full px-4 sm:px-8 lg:px-14 pb-24 pt-10 sm:pt-14 lg:pb-32">
          {/* Top Bar Header */}
          <motion.div {...entrance()} className="mb-8 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 sm:gap-4">
              <div className="grid h-11 w-11 place-items-center rounded-2xl border border-teal-500/30 bg-teal-500/10 shadow-lg shadow-teal-500/10 backdrop-blur-md">
                <ParkingSquare size={22} strokeWidth={2.4} className="text-teal-400" />
              </div>
              <div>
                <p className="text-sm font-black tracking-tight text-white">Partner Workspace</p>
                <p className="text-[10px] font-bold uppercase tracking-wider text-teal-400">Space Management System</p>
              </div>

              {/* Live Badge placed right next to title */}
              <div className="inline-flex items-center gap-2 rounded-full border border-teal-400/30 bg-teal-400/10 px-3.5 py-1.5 text-xs font-bold text-teal-300 backdrop-blur-md sm:ml-2">
                <span className="h-2 w-2 rounded-full bg-teal-400 animate-pulse" />
                Operations are Live & Active
              </div>
            </div>

            <button
              onClick={() => navigate("/help")}
              aria-label="Help and Support"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl border border-slate-700 bg-slate-900/80 text-white text-xs font-bold transition hover:bg-slate-800 hover:border-teal-400/40"
            >
              <HelpCircle size={16} className="text-teal-400" />
              <span className="hidden sm:inline">Help & Support</span>
            </button>
          </motion.div>

          {/* Hero Content */}
          <div className="grid items-end gap-10 lg:grid-cols-[1.2fr_0.8fr]">
            <motion.div {...entrance(0.08)}>
              <p className="text-[20px] font-bold text-slate-300">{greeting}, {firstName}</p>
              <h1 className="mt-2 text-4xl font-black tracking-tight text-white sm:text-5xl lg:text-6xl leading-[1.08]">
                Your parking business, <br />
                <span className="bg-gradient-to-r from-teal-300 via-cyan-400 to-sky-400 bg-clip-text text-transparent">
                  in motion.
                </span>
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-300 font-medium">
                Stay on top of arrivals, slot occupancy, and automated payouts—all from your unified host dashboard.
              </p>
              <div className="mt-8 flex flex-wrap gap-4">
                <button
                  onClick={() => go("walkin-booking")}
                  className="group inline-flex items-center gap-2.5 rounded-2xl bg-gradient-to-r from-teal-400 to-emerald-400 px-6 py-3.5 text-sm font-black text-slate-950 shadow-xl shadow-teal-500/20 transition hover:scale-[1.02] active:scale-[0.98]"
                >
                  <Plus size={18} strokeWidth={2.8} />
                  <span>New Walk-in Check-in</span>
                  <ArrowRight size={16} className="transition group-hover:translate-x-1" />
                </button>
                <button
                  onClick={() => go("dashboard")}
                  className="inline-flex items-center gap-2 rounded-2xl border border-slate-700 bg-slate-900/80 px-6 py-3.5 text-sm font-bold text-white transition hover:bg-slate-800 hover:border-slate-600"
                >
                  <BarChart3 size={17} />
                  <span>Open Full Dashboard</span>
>>>>>>> origin/devops
                </button>
              </div>
            </motion.div>

<<<<<<< HEAD
            <motion.div {...entrance(0.16)} className="hidden lg:block">
              <div className="seller-glass rounded-[28px] p-5 shadow-2xl shadow-slate-950/20">
                <div className="flex items-center justify-between">
                  <div><p className="text-xs font-semibold text-slate-300">Today’s occupancy</p><p className="mt-1 text-3xl font-black text-white">{occupancy}%</p></div>
                  <div className="rounded-xl bg-teal-300/15 p-2.5 text-teal-200"><UsersRound size={21} /></div>
                </div>
                <div className="mt-5 flex h-2 overflow-hidden rounded-full bg-white/10"><div className="rounded-full bg-gradient-to-r from-teal-300 to-cyan-300" style={{ width: `${occupancy}%` }} /></div>
                <div className="mt-5 grid grid-cols-3 gap-2 border-t border-white/10 pt-4 text-center">
                  {[[realArrivals.toString(), 'active slots'], [realSpaces.toString(), 'spaces'], [realArrivals.toString(), 'arrivals due']].map(([value, label]) => <div key={label}><p className="font-bold text-white">{value}</p><p className="mt-1 text-[10px] font-medium text-slate-400">{label}</p></div>)}
=======
            {/* Occupancy Card Widget */}
            <motion.div {...entrance(0.16)} className="hidden lg:block">
              <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-6 shadow-2xl backdrop-blur-xl">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-widest text-teal-400">Live Occupancy</p>
                    <p className="mt-1 text-4xl font-black text-white">{occupancy}%</p>
                  </div>
                  <div className="grid h-12 w-12 place-items-center rounded-2xl bg-teal-500/20 text-teal-300 border border-teal-500/30">
                    <UsersRound size={22} />
                  </div>
                </div>

                <div className="mt-6 flex h-2.5 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="rounded-full bg-gradient-to-r from-teal-400 to-cyan-400 transition-all duration-1000"
                    style={{ width: `${Math.max(occupancy, 5)}%` }}
                  />
                </div>

                <div className="mt-6 grid grid-cols-3 gap-3 border-t border-slate-800 pt-4 text-center">
                  <div>
                    <p className="text-base font-black text-white">{realArrivals}</p>
                    <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">Active Slots</p>
                  </div>
                  <div>
                    <p className="text-base font-black text-white">{realSpaces}</p>
                    <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">Total Spaces</p>
                  </div>
                  <div>
                    <p className="text-base font-black text-teal-400">{realArrivals}</p>
                    <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">Due Today</p>
                  </div>
>>>>>>> origin/devops
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

<<<<<<< HEAD
      <div className="relative z-10 w-full px-6 sm:px-12 lg:px-16 -mt-16 pb-16">
        <motion.section {...entrance(0.22)} className="grid overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_24px_70px_-34px_rgba(15,23,42,.35)] sm:grid-cols-3">
          {[
            { label: "Total Earnings", value: `₹${earnings.toLocaleString("en-IN")}`, hint: "Your total seller earnings", icon: CircleDollarSign, color: "text-emerald-600 bg-emerald-50" },
            { label: "Active parkings", value: arrivals.toString(), hint: "Current active bookings", icon: ParkingSquare, color: "text-indigo-600 bg-indigo-50" },
            { label: "Space utilisation", value: `${occupancy}%`, hint: "Your space occupancy", icon: BarChart3, color: "text-sky-600 bg-sky-50" },
          ].map((stat, index) => { const Icon = stat.icon; return <div key={stat.label} className={`flex items-center gap-4 p-5 ${index ? "border-t border-slate-100 sm:border-l sm:border-t-0" : ""}`}><div className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${stat.color}`}><Icon size={21} /></div><div><p className="text-xs font-semibold text-slate-500">{stat.label}</p><p className="mt-1 text-2xl font-black tracking-tight text-slate-900">{stat.value}</p><p className="mt-1 text-[11px] font-medium text-emerald-600">{stat.hint}</p></div></div> })}
        </motion.section>

        <div className="mt-9 grid gap-8 lg:grid-cols-[1.1fr_.9fr]">
          <motion.section {...entrance(0.3)}>
            <div className="mb-4 flex items-end justify-between"><div><p className="text-sm font-black text-slate-900">Run your day</p><p className="mt-1 text-xs text-slate-500">Your most-used operations, close at hand.</p></div></div>
            <div className="grid gap-3 sm:grid-cols-2">
              {actions.map((action) => { const Icon = action.icon; return <button key={action.page} onClick={() => go(action.page)} className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition duration-200 hover:-translate-y-1 hover:border-teal-200 hover:shadow-xl hover:shadow-slate-200/60 focus:outline-none focus:ring-2 focus:ring-teal-500"><div className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white shadow-lg shadow-slate-200 ${action.tone}`}><Icon size={20} /></div><div className="min-w-0 flex-1"><p className="text-sm font-bold text-slate-800">{action.label}</p><p className="mt-1 text-xs text-slate-500">{action.description}</p></div><ArrowRight size={16} className="text-slate-300 transition group-hover:translate-x-1 group-hover:text-teal-600" /></button> })}
            </div>
          </motion.section>

          <motion.section {...entrance(0.38)} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm font-black text-slate-900">Live activity</p>
                <p className="mt-1 text-xs text-slate-500">The latest at your properties.</p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" /> Live
              </span>
            </div>

            {loadingActivities ? (
              <div className="py-8 text-center text-xs text-slate-400">Loading live activities...</div>
            ) : activities.length > 0 ? (
              <div className="mt-4 divide-y divide-slate-100">
                {activities.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.id} className="flex items-center gap-3 py-3.5 hover:bg-slate-50/50 rounded-xl px-1 transition-colors cursor-pointer" onClick={() => go("walkin-list")}>
                      <div className={`grid h-9 w-9 place-items-center rounded-xl shrink-0 ${item.tone}`}>
                        <Icon size={16} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-slate-800 truncate">{item.title}</p>
                        <p className="mt-0.5 truncate text-[11px] text-slate-500">{item.detail}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-slate-400">
                No recent live activity. Bookings and walk-ins will appear here in real-time.
              </div>
            )}

            <button onClick={() => go("walkin-list")} className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 transition hover:text-teal-700">
              View booking history <ArrowRight size={14} />
=======
      {/* Floating Main Content Area */}
      <div className="relative z-10 w-full px-4 sm:px-8 lg:px-14 -mt-16 pb-20">
        {/* Key Metrics Row */}
        <motion.section
          {...entrance(0.22)}
          className="grid overflow-hidden rounded-3xl border border-slate-200 bg-white p-2 shadow-xl sm:grid-cols-3 gap-2"
        >
          {[
            { label: "Total Revenue", value: `₹${earnings.toLocaleString("en-IN")}`, hint: "Calculated seller earnings", icon: CircleDollarSign, color: "text-emerald-600 bg-emerald-50 border-emerald-100" },
            { label: "Active Parkings", value: arrivals.toString(), hint: "Current active reservations", icon: ParkingSquare, color: "text-indigo-600 bg-indigo-50 border-indigo-100" },
            { label: "Space Utilisation", value: `${occupancy}%`, hint: "Live slot occupancy rate", icon: BarChart3, color: "text-sky-600 bg-sky-50 border-sky-100" },
          ].map((stat, index) => {
            const Icon = stat.icon;
            return (
              <div key={stat.label} className="flex items-center gap-4 p-5 rounded-2xl hover:bg-slate-50 transition-colors">
                <div className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl border ${stat.color}`}>
                  <Icon size={22} />
                </div>
                <div>
                  <p className="text-xs font-black uppercase tracking-wider text-slate-500">{stat.label}</p>
                  <p className="mt-1 text-2xl sm:text-3xl font-black tracking-tight text-slate-900">{stat.value}</p>
                  <p className="mt-0.5 text-xs font-bold text-emerald-600">{stat.hint}</p>
                </div>
              </div>
            );
          })}
        </motion.section>

        {/* Dashboard Grid */}
        <div className="mt-8 grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
          {/* Operations Actions */}
          <motion.section {...entrance(0.3)}>
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-black tracking-tight text-slate-900">Run Your Workspace</h2>
                <p className="mt-0.5 text-xs font-bold text-slate-500">Quick access to daily parking management operations</p>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {actions.map((action) => {
                const Icon = action.icon;
                return (
                  <button
                    key={action.page}
                    onClick={() => go(action.page)}
                    className="group flex items-center gap-4 rounded-3xl border border-slate-200/90 bg-white p-5 text-left shadow-sm transition duration-200 hover:-translate-y-1 hover:border-teal-500/40 hover:shadow-xl hover:shadow-slate-200/60 focus:outline-none"
                  >
                    <div className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-white shadow-md ${action.tone}`}>
                      <Icon size={22} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-black text-slate-900 group-hover:text-teal-700 transition-colors">{action.label}</p>
                      <p className="mt-0.5 text-xs text-slate-500 font-medium truncate">{action.description}</p>
                    </div>
                    <ArrowRight size={18} className="text-slate-300 transition group-hover:translate-x-1 group-hover:text-teal-600" />
                  </button>
                );
              })}
            </div>
          </motion.section>

          {/* Live Activity Feed */}
          <motion.section {...entrance(0.38)} className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <h3 className="text-base font-black text-slate-900">Live Space Feed</h3>
                  <p className="mt-0.5 text-xs font-bold text-slate-500">Real-time check-ins & activity stream</p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-black text-emerald-700 border border-emerald-100">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" /> Live
                </span>
              </div>

              {loadingActivities ? (
                <div className="py-12 text-center text-xs font-bold text-slate-400">Loading live activities...</div>
              ) : activities.length > 0 ? (
                <div className="mt-3 divide-y divide-slate-100">
                  {activities.map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.id}
                        className="flex items-center gap-3.5 py-3.5 hover:bg-slate-50 rounded-2xl px-2 transition-colors cursor-pointer"
                        onClick={() => go("walkin-list")}
                      >
                        <div className={`grid h-10 w-10 place-items-center rounded-xl shrink-0 border ${item.tone}`}>
                          <Icon size={18} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-black text-slate-900 truncate">{item.title}</p>
                          <p className="mt-0.5 truncate text-[11px] font-semibold text-slate-500">{item.detail}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="py-12 text-center text-xs font-bold text-slate-400">
                  No recent activity yet. New walk-ins and reservations will show up here.
                </div>
              )}
            </div>

            <button
              onClick={() => go("walkin-list")}
              className="mt-4 pt-3 border-t border-slate-100 inline-flex items-center gap-2 text-xs font-black text-rose-600 hover:text-rose-500 transition-colors"
            >
              <span>View Full Booking History</span>
              <ArrowRight size={14} />
>>>>>>> origin/devops
            </button>
          </motion.section>
        </div>

<<<<<<< HEAD
        <motion.section {...entrance(0.45)} className="mt-8 grid gap-4 rounded-3xl border border-teal-100 bg-gradient-to-r from-teal-50 via-white to-sky-50 p-5 sm:grid-cols-[auto_1fr_auto] sm:items-center">
          <div className="grid h-11 w-11 place-items-center rounded-2xl bg-teal-600 text-white shadow-lg shadow-teal-200"><Sparkles size={20} /></div><div><p className="text-sm font-black text-slate-800">Keep every space booking-ready</p><p className="mt-1 text-xs leading-5 text-slate-500">Review your listings, rates and slot availability whenever you need.</p></div><button onClick={() => go("spaces")} className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-slate-700">Manage spaces <ArrowRight size={14} /></button>
        </motion.section>

        <footer className="mt-16 w-full rounded-3xl border border-slate-800 bg-[#0B131F] p-8 lg:p-10 text-slate-300 shadow-2xl">
          <div className="grid gap-10 lg:grid-cols-4 md:grid-cols-2">
            {/* Column 1: Brand & Logo */}
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 place-items-center rounded-2xl border border-teal-500/30 bg-teal-500/10 text-teal-300 shadow-md">
                  <ParkingSquare size={22} strokeWidth={2.4} />
                </div>
                <div>
                  <span className="text-base font-extrabold tracking-tight text-white">ParkYourVehicle</span>
                  <span className="block text-[10px] font-bold uppercase tracking-[0.2em] text-teal-400">Partner Workspace</span>
                </div>
              </div>
              <p className="text-xs leading-relaxed text-slate-400">
                Intelligent parking management, instant walk-ins, real-time analytics, and automated payouts for space owners.
              </p>
            </div>

            {/* Column 3: Support & Account */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Support & Account</h4>
              <ul className="mt-4 space-y-2.5 text-xs font-medium">
                <li>
                  <button onClick={() => navigate("/help")} className="hover:text-teal-300 transition-colors text-left">
                    Help & Support
                  </button>
                </li>
                <li>
                  <button onClick={() => navigate("/terms")} className="hover:text-teal-300 transition-colors text-left">
                    Terms & Conditions
                  </button>
                </li>
                <li>
                  <button onClick={() => navigate("/kyc")} className="hover:text-teal-300 transition-colors text-left">
                    KYC Verification
                  </button>
                </li>
                <li>
                  <button onClick={() => navigate("/profileuser")} className="hover:text-teal-300 transition-colors text-left">
                    Partner Profile
                  </button>
                </li>
              </ul>
            </div>

            {/* Column 4: Newsletter / Partner Updates */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Partner Updates</h4>
              <p className="text-xs leading-relaxed text-slate-400">
                Get parking updates, seller insights, and platform feature releases.
              </p>
              <form onSubmit={(e) => { e.preventDefault(); alert('Subscribed to partner updates!'); }} className="flex items-center gap-2">
                <div className="relative flex-1">
                  <input
                    type="email"
                    placeholder="Enter your email"
                    required
                    className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:border-teal-400 focus:outline-none focus:ring-1 focus:ring-teal-400"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-400 px-4 py-2.5 text-xs font-bold text-teal-950 shadow-lg shadow-teal-950/40 transition hover:bg-teal-300"
                >
                  <span>Subscribe</span>
                  <ArrowRight size={14} />
                </button>
              </form>
            </div>
          </div>

          {/* Bottom Bar */}
          <div className="mt-10 border-t border-slate-800/80 pt-6 flex flex-wrap items-center justify-between gap-4 text-xs font-medium text-slate-400">
            <span>© {new Date().getFullYear()} ParkYourVehicle. All rights reserved.</span>
            <div className="flex items-center gap-5">
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <ShieldCheck size={14} className="text-emerald-400" /> Secure Partner Portal
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <span className="h-2 w-2 rounded-full bg-teal-400 animate-pulse" /> Live Real-time Status
              </span>
            </div>
          </div>
        </footer>
      </div>
=======
        {/* Space Readiness Banner */}
        <motion.section
          {...entrance(0.45)}
          className="mt-8 flex flex-col sm:flex-row items-center justify-between gap-6 rounded-3xl border border-teal-200/80 bg-gradient-to-r from-teal-50 via-white to-cyan-50 p-6 sm:p-8 shadow-sm"
        >
          <div className="flex items-center gap-4">
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-teal-600 text-white shadow-lg shadow-teal-600/30 shrink-0">
              <Sparkles size={22} />
            </div>
            <div>
              <p className="text-base font-black text-slate-900">Keep Every Space Booking-Ready</p>
              <p className="mt-0.5 text-xs font-medium text-slate-600">Review your listings, hourly rates, and slot availability anytime.</p>
            </div>
          </div>
          <button
            onClick={() => go("spaces")}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-900 px-6 py-3.5 text-xs font-black text-white transition hover:bg-slate-800 shadow-md shrink-0"
          >
            <span>Manage My Spaces</span>
            <ArrowRight size={15} />
          </button>
        </motion.section>
      </div>

      {/* Footer */}
      <footer className="w-full bg-slate-950 text-white px-4 sm:px-8 lg:px-14 py-16 border-t border-slate-800">
        <div className="w-full grid gap-10 lg:grid-cols-3 sm:grid-cols-2">
          {/* Brand */}
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-2xl border border-teal-500/30 bg-teal-500/10 text-teal-400 shadow-md">
                <ParkingSquare size={22} strokeWidth={2.4} />
              </div>
              <div>
                <span className="text-base font-black tracking-tight text-white">ParkYourVehicle</span>
                <span className="block text-[10px] font-bold uppercase tracking-widest text-teal-400">Partner Workspace</span>
              </div>
            </div>
            <p className="text-xs leading-relaxed text-slate-400 font-medium">
              Intelligent parking management, instant walk-ins, real-time analytics, and automated payouts for space owners across India.
            </p>
          </div>

          {/* Support & Account */}
          <div>
            <h4 className="text-xs font-black uppercase tracking-widest text-slate-400">Support & Verification</h4>
            <ul className="mt-4 space-y-2.5 text-xs font-semibold text-slate-300">
              <li><button onClick={() => navigate("/help")} className="hover:text-teal-400 transition-colors">Help & Support</button></li>
              <li><button onClick={() => navigate("/terms")} className="hover:text-teal-400 transition-colors">Terms of Service</button></li>
              <li><button onClick={() => navigate("/kyc")} className="hover:text-teal-400 transition-colors">KYC Verification</button></li>
              <li><button onClick={() => navigate("/profileuser")} className="hover:text-teal-400 transition-colors">Partner Profile</button></li>
            </ul>
          </div>

          {/* Updates */}
          <div className="space-y-3">
            <h4 className="text-xs font-black uppercase tracking-widest text-slate-400">Partner Insights</h4>
            <p className="text-xs leading-relaxed text-slate-400 font-medium">
              Subscribe to platform updates and host optimization tips.
            </p>
            <form onSubmit={(e) => { e.preventDefault(); alert('Subscribed to partner updates!'); }} className="flex items-center gap-2">
              <input
                type="email"
                placeholder="Enter email address"
                required
                className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:border-teal-400 focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center rounded-xl bg-teal-400 px-4 py-2.5 text-xs font-black text-slate-950 hover:bg-teal-300 transition"
              >
                <span>Join</span>
              </button>
            </form>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="mt-12 border-t border-slate-800/80 pt-6 flex flex-wrap items-center justify-between gap-4 text-xs font-semibold text-slate-500">
          <span>© {new Date().getFullYear()} ParkYourVehicle. All rights reserved.</span>
          <div className="flex items-center gap-5">
            <span className="inline-flex items-center gap-1.5 text-slate-400">
              <ShieldCheck size={14} className="text-emerald-400" /> Verified Host Portal
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-400">
              <span className="h-2 w-2 rounded-full bg-teal-400 animate-pulse" /> Real-time System Active
            </span>
          </div>
        </div>
      </footer>
>>>>>>> origin/devops
    </main>
  );
}
