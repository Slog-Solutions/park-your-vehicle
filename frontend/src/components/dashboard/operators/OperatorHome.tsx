import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3, BellRing, CalendarDays, CarFront, ChevronRight, CircleCheck, LayoutDashboard,
  Loader2, LucideParkingMeter, PlusSquare, Power, RefreshCw, ShieldCheck, WalletCards,
} from 'lucide-react';
import { toast } from 'react-toastify';
import parkingService from '../../../services/parking.service';
import { canAccessPage } from '../../../utils/operatorAccess';

interface Props {
  operator: any; // operator self DTO (name, permissions, seller)
  onNavigate: (page: string) => void;
}

interface Space {
  _id: string;
  title: string;
  isOnline: boolean;
  totalSpots: number;
  availableSpots: number;
  reservedSpots: number;
  city: string;
}

const TILES = [
  { page: 'spaces', icon: LucideParkingMeter, title: 'Parking spaces', text: 'Slots, availability and online status', tone: 'teal' },
  { page: 'requests', icon: BellRing, title: 'Booking requests', text: 'Accept, check in and check out vehicles', tone: 'amber' },
  { page: 'walkin-booking', icon: CalendarDays, title: 'New walk-in', text: 'Book a vehicle that just arrived', tone: 'blue' },
  { page: 'walkin-list', icon: LayoutDashboard, title: 'Walk-in list', text: 'Vehicles parked right now', tone: 'violet' },
  { page: 'your-pass', icon: WalletCards, title: 'Passes', text: 'Scan monthly and weekly passes', tone: 'rose' },
  { page: 'register', icon: PlusSquare, title: 'Register new parking', text: 'Add a new parking location', tone: 'emerald' },
  { page: 'dashboard', icon: BarChart3, title: 'Reports', text: 'Statistics and analytics', tone: 'slate' },
] as const;

const TONES: Record<string, string> = {
  teal: 'bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300',
  amber: 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
  blue: 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
  violet: 'bg-violet-50 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300',
  rose: 'bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300',
  emerald: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
  slate: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

export default function OperatorHome({ operator, onNavigate }: Props) {
  const canSeeSpaces = canAccessPage(operator, 'spaces');
  const [spaces, setSpaces] = useState<Space[] | null>(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!canSeeSpaces) return;
    setError('');
    try {
      const list = (await parkingService.getMySpaces()) as any[];
      setSpaces(
        (list || []).map((s) => ({
          _id: s._id,
          title: s.title,
          isOnline: Boolean(s.isOnline),
          totalSpots: Number(s.totalSpots ?? 0),
          availableSpots: Number(s.availableSpots ?? s.totalSpots ?? 0),
          reservedSpots: Number(s.reservedSpots ?? 0),
          city: s.address?.city || '',
        }))
      );
    } catch {
      setError('Could not load your spaces');
      setSpaces([]);
    }
  }, [canSeeSpaces]);

  useEffect(() => { load(); }, [load]);

  const toggle = async (s: Space) => {
    setBusyId(s._id);
    try {
      await parkingService.toggleOnline(s._id, !s.isOnline);
      setSpaces((prev) => prev?.map((x) => (x._id === s._id ? { ...x, isOnline: !s.isOnline } : x)) ?? prev);
      toast.success(`${s.title} is now ${!s.isOnline ? 'online' : 'offline'}`);
    } catch {
      toast.error('Could not change status');
    } finally {
      setBusyId(null);
    }
  };

  const tiles = TILES.filter((t) => canAccessPage(operator, t.page));
  const online = spaces?.filter((s) => s.isOnline).length ?? 0;
  const free = spaces?.reduce((n, s) => n + s.availableSpots, 0) ?? 0;
  const reserved = spaces?.reduce((n, s) => n + s.reservedSpots, 0) ?? 0;
  const perms: string[] = operator?.permissions || [];

  const stats = [
    { label: 'Spaces', value: spaces?.length ?? '–', icon: CarFront },
    { label: 'Online now', value: spaces ? online : '–', icon: Power },
    { label: 'Free slots', value: spaces ? free : '–', icon: CircleCheck },
    { label: 'Reserved', value: spaces ? reserved : '–', icon: ShieldCheck },
  ];

  return (
    <div className="p-5 sm:p-8 max-w-6xl mx-auto space-y-8">
      {/* Welcome */}
      <div className="rounded-3xl bg-gradient-to-br from-teal-600 to-teal-800 text-white p-6 sm:p-8 shadow-lg">
        <p className="text-teal-100 text-sm sm:text-base">
          {new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
        </p>
        <h1 className="text-3xl sm:text-4xl font-extrabold mt-1">
          {greeting()}, {operator?.name?.split(' ')[0] || 'there'}
        </h1>
        <p className="mt-2 text-teal-50 text-base sm:text-lg">
          You're running <b>{operator?.seller?.name || 'your seller'}</b>'s parking today.
        </p>
      </div>

      {/* Live numbers */}
      {canSeeSpaces && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {stats.map(({ label, value, icon: Icon }) => (
            <div key={label} className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-5 shadow-sm">
              <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
                <span className="text-sm font-semibold">{label}</span>
                <Icon className="h-5 w-5" />
              </div>
              <p className="mt-2 text-4xl font-extrabold text-gray-900 dark:text-white tabular-nums">{value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Big actions */}
      <section>
        <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-4">What would you like to do?</h2>
        {tiles.length === 0 ? (
          <p className="p-6 rounded-2xl bg-amber-50 dark:bg-amber-900/20 text-amber-800 dark:text-amber-300">
            You don't have access to any tools yet. Ask your seller to turn some on.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {tiles.map(({ page, icon: Icon, title, text, tone }) => (
              <button
                key={page}
                onClick={() => onNavigate(page)}
                className="group flex items-center gap-4 text-left p-5 min-h-[110px] rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-sm hover:shadow-md hover:border-teal-400 transition-all"
              >
                <span className={`flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-2xl ${TONES[tone]}`}>
                  <Icon className="h-7 w-7" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-lg font-bold text-gray-900 dark:text-white">{title}</span>
                  <span className="block text-sm text-gray-500 dark:text-gray-400">{text}</span>
                </span>
                <ChevronRight className="h-5 w-5 text-gray-400 group-hover:text-teal-600 transition-colors" />
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Quick controls */}
      {canSeeSpaces && (
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold text-gray-900 dark:text-white">Quick controls</h2>
            <button onClick={load} className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 dark:text-teal-300 hover:underline">
              <RefreshCw className="h-4 w-4" /> Refresh
            </button>
          </div>
          {error && <p className="text-sm text-red-600 mb-3">{error}</p>}
          {!spaces ? (
            <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-teal-600" /></div>
          ) : spaces.length === 0 ? (
            <p className="p-6 rounded-2xl border-2 border-dashed border-gray-300 dark:border-gray-700 text-gray-500">
              No parking spaces yet.
            </p>
          ) : (
            <ul className="space-y-3">
              {spaces.map((s) => (
                <li key={s._id} className="flex flex-wrap items-center gap-4 p-4 sm:p-5 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-sm">
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="text-lg font-bold text-gray-900 dark:text-white truncate">{s.title}</p>
                    <p className="text-sm text-gray-500 dark:text-gray-400">{s.city || 'Parking space'}</p>
                  </div>
                  <div className="flex items-center gap-6 text-center">
                    <div>
                      <p className="text-2xl font-extrabold text-gray-900 dark:text-white tabular-nums">{s.availableSpots}<span className="text-base font-semibold text-gray-400">/{s.totalSpots}</span></p>
                      <p className="text-xs text-gray-500">free</p>
                    </div>
                    <div>
                      <p className="text-2xl font-extrabold text-indigo-600 tabular-nums">{s.reservedSpots}</p>
                      <p className="text-xs text-gray-500">reserved</p>
                    </div>
                  </div>
                  <button
                    onClick={() => toggle(s)}
                    disabled={busyId === s._id}
                    aria-pressed={s.isOnline}
                    className={`inline-flex items-center justify-center gap-2 min-w-[130px] px-5 py-3 rounded-xl text-base font-bold transition-colors disabled:opacity-60 ${
                      s.isOnline
                        ? 'bg-green-600 hover:bg-green-700 text-white'
                        : 'bg-gray-200 hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200'
                    }`}
                  >
                    {busyId === s._id ? <Loader2 className="h-5 w-5 animate-spin" /> : <Power className="h-5 w-5" />}
                    {s.isOnline ? 'Online' : 'Offline'}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Access summary */}
      <p className="text-sm text-gray-500 dark:text-gray-400 text-center">
        You have {perms.length} permission{perms.length === 1 ? '' : 's'}. Need more access? Ask {operator?.seller?.name || 'your seller'}.
      </p>
    </div>
  );
}
