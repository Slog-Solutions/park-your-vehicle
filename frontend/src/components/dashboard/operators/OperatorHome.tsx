import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CarFront, ChevronDown, CircleCheck, Loader2, Power,
  RefreshCw, ShieldCheck, Wifi, WifiOff, MapPin,
} from 'lucide-react';
import { toast } from 'react-toastify';
import parkingService from '../../../services/parking.service';
import { canAccessPage } from '../../../utils/operatorAccess';
import InlineSlotGrid from './InlineSlotGrid';

interface Props {
  operator: any;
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

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

export default function OperatorHome({ operator, onNavigate }: Props) {
  const canSeeSpaces = canAccessPage(operator, 'spaces');
  const [spaces, setSpaces] = useState<Space[] | null>(null);
  const [loadingSpaces, setLoadingSpaces] = useState(false);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string>('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async (silent = false) => {
    if (!canSeeSpaces) return;
    if (!silent) setLoadingSpaces(true);
    setError('');
    try {
      const list = (await parkingService.getMySpaces()) as any[];
      const mapped = (list || []).map((s) => ({
        _id: s._id,
        title: s.title,
        isOnline: Boolean(s.isOnline),
        totalSpots: Number(s.totalSpots ?? 0),
        availableSpots: Number(s.availableSpots ?? s.totalSpots ?? 0),
        reservedSpots: Number(s.reservedSpots ?? 0),
        city: s.address?.city || '',
      }));
      setSpaces(mapped);
      setSelectedId((prev) => prev || mapped[0]?._id || '');
    } catch {
      setError('Could not load parking spaces');
      setSpaces([]);
    } finally {
      if (!silent) setLoadingSpaces(false);
    }
  }, [canSeeSpaces]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const toggle = async (s: Space) => {
    setBusyId(s._id);
    try {
      await parkingService.toggleOnline(s._id, !s.isOnline);
      setSpaces((prev) => prev?.map((x) => x._id === s._id ? { ...x, isOnline: !s.isOnline } : x) ?? prev);
      toast.success(s.title + ' is now ' + (!s.isOnline ? 'online' : 'offline'));
    } catch {
      toast.error('Could not change status');
    } finally {
      setBusyId(null);
    }
  };

  const selectedSpace = spaces?.find((s) => s._id === selectedId) ?? null;
  const online = spaces?.filter((s) => s.isOnline).length ?? 0;
  const free = spaces?.reduce((n, s) => n + s.availableSpots, 0) ?? 0;
  const reserved = spaces?.reduce((n, s) => n + s.reservedSpots, 0) ?? 0;

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950 flex flex-col">
      <header className="bg-gradient-to-r from-teal-700 via-teal-600 to-teal-800 text-white px-6 py-4 shadow-lg flex-shrink-0">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <div>
            <p className="text-teal-200 text-xs uppercase tracking-widest font-semibold">Operator Control Panel</p>
            <h1 className="text-xl sm:text-2xl font-extrabold mt-0.5">
              {greeting()}, {operator?.name?.split(' ')[0] || 'there'}
            </h1>
            <p className="text-teal-100 text-xs mt-0.5">
              Managing <span className="font-bold">{operator?.seller?.name || 'your seller'}</span>
              {' \u00b7 '}{new Date().toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}
            </p>
          </div>
          {canSeeSpaces && spaces && (
            <div className="hidden sm:flex items-center gap-2">
              {[
                { label: 'Spaces', value: spaces.length, icon: CarFront, color: 'bg-white/15' },
                { label: 'Online', value: online, icon: Wifi, color: 'bg-emerald-500/30' },
                { label: 'Free', value: free, icon: CircleCheck, color: 'bg-sky-500/30' },
                { label: 'Reserved', value: reserved, icon: ShieldCheck, color: 'bg-violet-500/30' },
              ].map(({ label, value, icon: Icon, color }) => (
                <div key={label} className={'flex items-center gap-2 px-3 py-2 rounded-xl ' + color + ' backdrop-blur-sm'}>
                  <Icon className="h-4 w-4 text-white/80" />
                  <div>
                    <p className="text-[10px] text-white/70 leading-none">{label}</p>
                    <p className="text-base font-extrabold text-white tabular-nums leading-tight">{value}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
          <button
            id="operator-refresh-btn"
            onClick={() => load()}
            disabled={loadingSpaces}
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 transition-colors text-white disabled:opacity-50"
            title="Refresh"
          >
            <RefreshCw className={'h-5 w-5 ' + (loadingSpaces ? 'animate-spin' : '')} />
          </button>
        </div>
      </header>

      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 space-y-4">
        {error && (
          <div className="rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 px-4 py-3 text-sm text-red-700 dark:text-red-400">
            {error}
          </div>
        )}

        {canSeeSpaces && (
          <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm">
            <div className="flex flex-wrap items-center gap-3 p-4 border-b border-gray-100 dark:border-gray-800">
              <p className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider flex-shrink-0">Parking</p>

              {loadingSpaces && !spaces ? (
                <div className="flex items-center gap-2 text-gray-400 text-sm">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading spaces...
                </div>
              ) : (spaces?.length ?? 0) === 0 ? (
                <p className="text-sm text-gray-400">No parking spaces found.</p>
              ) : (
                <div ref={dropdownRef} className="relative flex-1 min-w-[220px] max-w-xs">
                  <button
                    id="parking-dropdown-btn"
                    onClick={() => setDropdownOpen((v) => !v)}
                    className="w-full flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm font-semibold text-gray-900 dark:text-white hover:border-teal-400 dark:hover:border-teal-600 transition-colors"
                  >
                    <span className="flex items-center gap-2 truncate">
                      {selectedSpace ? (
                        <>
                          <span className={'w-2 h-2 rounded-full flex-shrink-0 ' + (selectedSpace.isOnline ? 'bg-emerald-500' : 'bg-gray-400')} />
                          <span className="truncate">{selectedSpace.title}</span>
                          {selectedSpace.city && (
                            <span className="text-gray-400 font-normal flex-shrink-0">&middot; {selectedSpace.city}</span>
                          )}
                        </>
                      ) : (
                        <span className="text-gray-400">Select a parking...</span>
                      )}
                    </span>
                    <ChevronDown className={'h-4 w-4 text-gray-400 flex-shrink-0 transition-transform duration-200 ' + (dropdownOpen ? 'rotate-180' : '')} />
                  </button>
                  {dropdownOpen && (
                    <div className="absolute top-full left-0 right-0 mt-1.5 z-30 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 shadow-xl overflow-hidden">
                      {spaces!.map((s) => (
                        <button
                          key={s._id}
                          id={'parking-option-' + s._id}
                          onClick={() => { setSelectedId(s._id); setDropdownOpen(false); }}
                          className={'w-full flex items-center gap-3 px-4 py-3 text-sm text-left transition-colors ' + (
                            selectedId === s._id
                              ? 'bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300'
                              : 'hover:bg-gray-50 dark:hover:bg-gray-800 text-gray-800 dark:text-gray-200'
                          )}
                        >
                          <span className={'w-2.5 h-2.5 rounded-full flex-shrink-0 ' + (s.isOnline ? 'bg-emerald-500' : 'bg-gray-400')} />
                          <span className="flex-1 font-semibold truncate">{s.title}</span>
                          {s.city && (
                            <span className="flex items-center gap-1 text-gray-400 text-xs flex-shrink-0">
                              <MapPin className="h-3 w-3" />{s.city}
                            </span>
                          )}
                          <span className="text-xs tabular-nums text-gray-500 flex-shrink-0">
                            {s.availableSpots}/{s.totalSpots}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {selectedSpace && (
                <div className="flex items-center gap-3 ml-auto">
                  <div className="hidden sm:flex items-center gap-4 text-center">
                    <div>
                      <p className="text-lg font-extrabold text-gray-900 dark:text-white tabular-nums leading-none">
                        {selectedSpace.availableSpots}
                        <span className="text-sm font-normal text-gray-400">/{selectedSpace.totalSpots}</span>
                      </p>
                      <p className="text-[10px] text-gray-500 uppercase tracking-wide">Free</p>
                    </div>
                    <div>
                      <p className="text-lg font-extrabold text-indigo-600 tabular-nums leading-none">{selectedSpace.reservedSpots}</p>
                      <p className="text-[10px] text-gray-500 uppercase tracking-wide">Reserved</p>
                    </div>
                  </div>
                  <button
                    id={'toggle-online-' + selectedSpace._id}
                    onClick={() => toggle(selectedSpace)}
                    disabled={busyId === selectedSpace._id}
                    className={'inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all disabled:opacity-60 ' + (
                      selectedSpace.isOnline
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-200 dark:shadow-none'
                        : 'bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200'
                    )}
                  >
                    {busyId === selectedSpace._id
                      ? <Loader2 className="h-4 w-4 animate-spin" />
                      : selectedSpace.isOnline ? <Wifi className="h-4 w-4" /> : <WifiOff className="h-4 w-4" />
                    }
                    {selectedSpace.isOnline ? 'Online' : 'Offline'}
                  </button>
                </div>
              )}
            </div>

            {selectedSpace ? (
              <InlineSlotGrid
                key={selectedSpace._id}
                spaceId={selectedSpace._id}
                spaceTitle={selectedSpace.title}
              />
            ) : !loadingSpaces && (spaces?.length ?? 0) > 0 ? (
              <div className="flex flex-col items-center justify-center py-16 gap-3 text-center">
                <CarFront className="h-10 w-10 text-gray-300 dark:text-gray-700" />
                <p className="text-sm text-gray-500 dark:text-gray-400">Select a parking space above to view its slot grid</p>
              </div>
            ) : null}
          </div>
        )}

        <p className="text-xs text-gray-400 dark:text-gray-600 text-center pb-2">
          {(operator?.permissions || []).length} permission{(operator?.permissions || []).length === 1 ? '' : 's'} active
          {' \u00b7 '}Need more? Ask <span className="font-semibold">{operator?.seller?.name || 'your seller'}</span>
        </p>
      </div>
    </div>
  );
}
