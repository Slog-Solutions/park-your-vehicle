import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import {
  MdArrowBackIosNew, MdFavorite, MdFavoriteBorder, MdLocationOn,
  MdDirectionsCar, MdLocalParking, MdDeleteOutline, MdRefresh,
  MdErrorOutline,
} from 'react-icons/md';
import { parkingService } from '../services/parking.service';
import { ParkingSpace } from '../types/parking';
import { useAuth } from '../context/AuthContext';

const FAV_KEY = 'fav_space_ids';

export function getFavoriteIds(): string[] {
  try { return JSON.parse(localStorage.getItem(FAV_KEY) || '[]'); } catch { return []; }
}

export function toggleFavoriteId(id: string): boolean {
  const ids = getFavoriteIds();
  const idx = ids.indexOf(id);
  if (idx === -1) { ids.push(id); localStorage.setItem(FAV_KEY, JSON.stringify(ids)); return true; }
  ids.splice(idx, 1); localStorage.setItem(FAV_KEY, JSON.stringify(ids)); return false;
}

export function isFavorited(id: string): boolean {
  return getFavoriteIds().includes(id);
}

// ── helpers ────────────────────────────────────────────────────────────────────

function spotsColor(available: number, total: number) {
  const pct = total > 0 ? available / total : 0;
  if (pct > 0.5) return '#16A34A';
  if (pct > 0.2) return '#F59E0B';
  return '#DC2626';
}

function FavoriteCard({
  space, onBook, onRemove,
}: { space: ParkingSpace; onBook: () => void; onRemove: () => void }) {
  const { t } = useTranslation();
  const [confirmRemove, setConfirmRemove] = useState(false);
  const available = space.availableSpots ?? 0;
  const total = space.totalSpots ?? 0;
  const color = spotsColor(available, total);

  return (
    <div
      className="bg-white rounded-[18px] overflow-hidden mb-3"
      style={{ border: '1.2px solid #E9EBF0', boxShadow: '0 2px 10px rgba(0,0,0,0.06)' }}
    >
      <div className="flex items-center gap-3 px-4 pt-4 pb-3">
        {/* Icon */}
        <div
          className="w-12 h-12 rounded-[14px] flex items-center justify-center flex-shrink-0"
          style={{ backgroundColor: 'rgba(220,38,38,0.08)' }}
        >
          <MdLocalParking className="text-[26px]" style={{ color: '#DC2626' }} />
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0">
          <p className="text-[15px] font-black truncate" style={{ color: '#1C1C2E' }}>
            {space.name}
          </p>
          {space.description && (
            <p className="text-[12px] font-medium truncate mt-0.5" style={{ color: '#9CA3AF' }}>
              {space.description}
            </p>
          )}
          <div className="flex items-center gap-1 mt-1">
            <MdLocationOn className="text-[12px] flex-shrink-0" style={{ color: '#9CA3AF' }} />
            <span className="text-[11px] font-medium" style={{ color: '#9CA3AF' }}>
              {space.location?.coordinates
                ? `${space.location.coordinates[1].toFixed(4)}, ${space.location.coordinates[0].toFixed(4)}`
                : 'Location unavailable'}
            </span>
          </div>
        </div>

        {/* Spots badge */}
        <div
          className="flex-shrink-0 rounded-[10px] px-2.5 py-1.5 flex flex-col items-center"
          style={{ backgroundColor: color + '15' }}
        >
          <span className="text-[15px] font-black leading-tight" style={{ color }}>{available}</span>
          <span className="text-[9px] font-bold uppercase" style={{ color }}>{t('favorites.spots')}</span>
        </div>
      </div>

      {/* Stats strip */}
      <div
        className="mx-4 mb-3 rounded-[10px] px-3 py-2 flex items-center gap-4"
        style={{ backgroundColor: '#F6F7F9' }}
      >
        <div className="flex items-center gap-1.5">
          <MdDirectionsCar className="text-[13px]" style={{ color: '#9CA3AF' }} />
          <span className="text-[11px] font-medium" style={{ color: '#9CA3AF' }}>{t('favorites.total')}</span>
          <span className="text-[11px] font-bold" style={{ color: '#1C1C2E' }}>{total}</span>
        </div>
        {space.priceParking != null && (
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-medium" style={{ color: '#9CA3AF' }}>{t('favorites.rate')}</span>
            <span className="text-[11px] font-bold" style={{ color: '#1C1C2E' }}>₹{space.priceParking}/hr</span>
          </div>
        )}
        {/* availability bar */}
        <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: '#E9EBF0' }}>
          <div
            className="h-full rounded-full"
            style={{ width: `${total > 0 ? (available / total) * 100 : 0}%`, backgroundColor: color }}
          />
        </div>
      </div>

      {/* Action row */}
      <div className="flex gap-2 px-4 pb-4">
        {confirmRemove ? (
          <>
            <button
              onClick={() => setConfirmRemove(false)}
              className="flex-1 h-9 rounded-[10px] text-[12px] font-bold border"
              style={{ borderColor: '#E9EBF0', color: '#6B7280' }}
            >
              {t('favorites.cancel')}
            </button>
            <button
              onClick={() => { onRemove(); setConfirmRemove(false); }}
              className="flex-1 h-9 rounded-[10px] text-[12px] font-bold text-white"
              style={{ backgroundColor: '#DC2626' }}
            >
              {t('favorites.remove')}
            </button>
          </>
        ) : (
          <>
            <button
              onClick={() => setConfirmRemove(true)}
              className="h-9 w-9 rounded-[10px] flex items-center justify-center flex-shrink-0 border"
              style={{ borderColor: '#E9EBF0' }}
            >
              <MdDeleteOutline className="text-[17px]" style={{ color: '#9CA3AF' }} />
            </button>
            <button
              onClick={onBook}
              className="flex-1 h-9 rounded-[10px] text-white text-[13px] font-extrabold"
              style={{ backgroundColor: '#DC2626' }}
            >
              {t('favorites.bookNow')}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

// ── Empty state ────────────────────────────────────────────────────────────────

function EmptyState() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center justify-center flex-1 px-8 py-16">
      <div
        className="w-24 h-24 rounded-[24px] flex items-center justify-center mb-5"
        style={{ backgroundColor: 'white', border: '1.2px solid #F0F0F5', boxShadow: '0 4px 14px rgba(0,0,0,0.05)' }}
      >
        <MdFavoriteBorder className="text-[52px]" style={{ color: 'rgba(220,38,38,0.35)' }} />
      </div>
      <h3 className="text-[20px] font-black mb-2" style={{ color: '#1C1C2E' }}>{t('favorites.noSavedSpaces')}</h3>
      <p className="text-[13px] font-medium text-center leading-relaxed mb-6" style={{ color: '#9CA3AF' }}>
        {t('favorites.noSavedDesc')}
      </p>
      <button
        onClick={() => navigate('/')}
        className="flex items-center gap-2 px-7 py-3 rounded-[12px] text-white text-[14px] font-extrabold"
        style={{ backgroundColor: '#DC2626' }}
      >
        <MdLocalParking className="text-[18px]" />
        {t('favorites.findParking')}
      </button>
    </div>
  );
}

// ── Error state ────────────────────────────────────────────────────────────────

function ErrorState({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center justify-center flex-1 px-8 py-16">
      <div
        className="w-24 h-24 rounded-[24px] flex items-center justify-center mb-5"
        style={{ backgroundColor: '#FEF2F2', border: '1.2px solid #FECACA' }}
      >
        <MdErrorOutline className="text-[52px] text-[#EF4444]" />
      </div>
      <p className="text-[15px] text-center mb-6 font-medium" style={{ color: '#6B7280' }}>
        {t('favorites.failedToLoad')}
      </p>
      <button
        onClick={onRetry}
        className="flex items-center gap-2 px-7 py-3 rounded-[12px] text-white text-[14px] font-extrabold"
        style={{ backgroundColor: '#DC2626' }}
      >
        <MdRefresh className="text-[18px]" />
        {t('favorites.retry')}
      </button>
    </div>
  );
}

// ── Shimmer ────────────────────────────────────────────────────────────────────

function ShimmerList() {
  return (
    <div className="px-4 py-5">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="rounded-[18px] animate-pulse mb-3" style={{ height: 148, backgroundColor: '#E5E7EB' }} />
      ))}
    </div>
  );
}

// ── Main ───────────────────────────────────────────────────────────────────────

export default function Favorite() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { t } = useTranslation();
  const [spaces, setSpaces] = useState<ParkingSpace[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [favIds, setFavIds] = useState<string[]>(getFavoriteIds);

  const load = useCallback(async () => {
    setLoading(true); setError(false);
    try {
      const all = await parkingService.getAllSpaces();
      const ids = getFavoriteIds();
      setFavIds(ids);
      setSpaces((all || []).filter((s: ParkingSpace) => ids.includes(s._id)));
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleRemove = (id: string) => {
    toggleFavoriteId(id);
    setSpaces((prev) => prev.filter((s) => s._id !== id));
    setFavIds((prev) => prev.filter((f) => f !== id));
    toast.success(t('favorites.removedSuccess'));
  };

  const handleBook = (space: ParkingSpace) => {
    navigate('/parking-details', { state: { space, user } });
  };

  return (
    <div
      className="min-h-screen flex flex-col bg-[#F2F4F8]"
      style={{ fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', sans-serif" }}
    >
      {/* ── Header ──────────────────────────────────────────────────────── */}
      <div
        className="relative overflow-hidden flex-shrink-0"
        style={{ background: 'linear-gradient(135deg, #DC2626 0%, #352121 100%)' }}
      >
        <div className="pointer-events-none absolute rounded-full"
          style={{ top: -35, right: -25, width: 140, height: 140, backgroundColor: 'rgba(255,255,255,0.06)' }} />
        <div className="pointer-events-none absolute rounded-full"
          style={{ bottom: -20, left: 40, width: 90, height: 90, backgroundColor: 'rgba(255,255,255,0.04)' }} />

        <div className="relative flex items-center gap-3.5 px-5 pt-14 pb-[22px]">
          <button
            onClick={() => navigate(-1)}
            className="flex-shrink-0 flex items-center justify-center rounded-[10px]"
            style={{ width: 38, height: 38, backgroundColor: 'rgba(255,255,255,0.15)', border: '1px solid rgba(255,255,255,0.25)' }}
          >
            <MdArrowBackIosNew className="text-white text-[15px]" />
          </button>

          <div className="flex-1 min-w-0">
            <h1 className="text-white font-black text-[22px] leading-tight" style={{ letterSpacing: -0.4 }}>
              {t('favorites.title')}
            </h1>
            <p className="text-[12px] font-medium mt-0.5" style={{ color: 'rgba(255,255,255,0.72)' }}>
              {favIds.length > 0
                ? (favIds.length === 1 ? t('favorites.savedSpaces', { count: favIds.length }) : t('favorites.savedSpacesPlural', { count: favIds.length }))
                : t('favorites.favouriteSpots')}
            </p>
          </div>

          <div
            className="flex-shrink-0 w-10 h-10 rounded-[12px] flex items-center justify-center"
            style={{ backgroundColor: 'rgba(255,255,255,0.15)', border: '1px solid rgba(255,255,255,0.25)' }}
          >
            <MdFavorite className="text-white text-[20px]" />
          </div>
        </div>
      </div>

      {/* ── Body ────────────────────────────────────────────────────────── */}
      {loading ? (
        <ShimmerList />
      ) : error ? (
        <ErrorState onRetry={load} />
      ) : spaces.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="flex-1 overflow-y-auto px-4 py-5">
          {spaces.map((space) => (
            <FavoriteCard
              key={space._id}
              space={space}
              onBook={() => handleBook(space)}
              onRemove={() => handleRemove(space._id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
