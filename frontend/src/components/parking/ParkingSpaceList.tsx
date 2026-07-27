// src/components/parking/ParkingSpaceList.tsx
import React, { useEffect, useState } from 'react';
import { ParkingSpace } from '../../types/parking';
import {
  FaStar,
  FaMapMarkerAlt,
  FaCar,
  FaSearch,
} from 'react-icons/fa';
import axios from 'axios';

interface ParkingSpaceListProps {
  spaces: ParkingSpace[];
  onSpaceSelect: (space: ParkingSpace) => void;
  searchRadius?: number;
  onRadiusChange?: (radius: number) => void;
  userLocation: { lat: number; lng: number };
  filters: {
    amenities: { [key: string]: boolean };
    priceRange: [number, number];
  };
  startTime?: string | null;
  endTime?: string | null;
}

const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
  const toRadians = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

const getAmenityIcon = (amenity: string) => {
  const amenityLower = amenity.toLowerCase();
  const amenityIcons: { [key: string]: React.ElementType } = {
    security: FaShieldAlt,
    cctv: FaVideo,
    surveillance: FaVideo,
    camera: FaVideo,
    charging: FaBolt,
    electric: FaBolt,
    wheelchair: FaWheelchair,
    accessible: FaWheelchair,
    covered: FaUmbrella,
    roof: FaUmbrella,
    indoor: FaUmbrella,
    '24/7': FaClock,
  };

  for (const [key, icon] of Object.entries(amenityIcons)) {
    if (amenityLower.includes(key)) return icon;
  }
  return FaCar;
};

const formatINR = (value: number, showCents = false) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: showCents ? 2 : 0,
  }).format(value);

const computePriceMeta = (space: any) => {
  const baseRaw = space?.priceParking ?? space?.price ?? 0;
  const base = Number(baseRaw) || 0;
  let rawDiscount = space?.discount ?? space?.discountPercent ?? space?.discount_percentage ?? 0;
  if (typeof rawDiscount === 'string') rawDiscount = rawDiscount.replace('%', '');
  if (typeof rawDiscount === 'object' && rawDiscount !== null) rawDiscount = rawDiscount.percent ?? rawDiscount.value ?? rawDiscount.amount ?? 0;
  const discountNum = Number(rawDiscount);
  const discountPercent = Number.isFinite(discountNum) ? Math.max(0, Math.min(100, discountNum)) : 0;
  const discountedPrice = +(base * (1 - discountPercent / 100)).toFixed(2);
  const hasDiscount = discountPercent > 0 && discountedPrice < base;
  return { basePrice: +base.toFixed(2), discountPercent, discountedPrice, hasDiscount };
};

function computeDurationHours(start?: string | null, end?: string | null): number | null {
  if (!start || !end) return null;
  const s = new Date(start);
  const e = new Date(end);
  if (isNaN(s.getTime()) || isNaN(e.getTime()) || e <= s) return null;
  return (e.getTime() - s.getTime()) / (1000 * 60 * 60);
}

function formatDurationReadable(hours: number) {
  if (!Number.isFinite(hours) || hours <= 0) return '';
  const totalMinutes = Math.round(hours * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

const renderStars = (value: number, sizeClass = 'text-[8px]') => {
  const safe = Number.isFinite(value) ? value : 0;
  const rounded = Math.round(safe * 2) / 2;
  const full = Math.floor(rounded);
  const hasHalf = rounded - full >= 0.5;
  const empty = 5 - full - (hasHalf ? 1 : 0);
  const nodes: React.ReactNode[] = [];
  for (let i = 0; i < full; i++) nodes.push(<FaStar key={`f-${i}`} className={`${sizeClass} text-yellow-400 mr-0.5`} />);
  if (hasHalf) nodes.push(<FaStarHalfAlt key="half" className={`${sizeClass} text-yellow-400 mr-0.5`} />);
  for (let i = 0; i < empty; i++) nodes.push(<FaRegStar key={`e-${i}`} className={`${sizeClass} text-gray-300 mr-0.5`} />);
  return <div className="flex items-center">{nodes}</div>;
};

export default function ParkingSpaceList({
  spaces,
  onSpaceSelect,
  searchRadius,
  userLocation,
  filters,
  startTime,
  endTime,
}: ParkingSpaceListProps) {
  const [ratingsMap, setRatingsMap] = useState<Record<string, { avg: number; count: number }>>({});

  useEffect(() => {
    if (!Array.isArray(spaces) || spaces.length === 0) {
      setRatingsMap({});
      return;
    }

    let mounted = true;
    const token = localStorage.getItem('token') || '';
    const base = import.meta.env.VITE_BASE_URL || '';

    const idOf = (s: any) => {
      if (!s) return null;
      if (s._id && typeof s._id === 'object' && s._id.toString) return s._id.toString();
      if (s._id) return String(s._id);
      if (s.id && typeof s.id === 'object' && s.id.toString) return s.id.toString();
      if (s.id) return String(s.id);
      return null;
    };

    const ids = spaces.map((s: any) => idOf(s)).filter(Boolean) as string[];

    const fetchRatingFor = async (id: string) => {
      try {
        const r = await axios.get(`${base}/api/ratings/parking/${id}`, {
          headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
        });
        const data = r?.data ?? {};
        if (data?.stats && (typeof data.stats.avg === 'number' || typeof data.stats.count === 'number')) {
          return { id, avg: Number(data.stats.avg) || 0, count: Number(data.stats.count) || 0 };
        }
        const directAvgCandidates = [
          data?.avg,
          data?.average,
          data?.avgScore,
          data?.averageScore,
          data?.mean,
          data?.rating,
          data?.average_rating,
        ];
        const foundDirectAvg = directAvgCandidates.find((v) => typeof v === 'number');
        if (typeof foundDirectAvg === 'number') {
          const count = typeof data.count === 'number' ? data.count : typeof data?.ratings?.length === 'number' ? data.ratings.length : 0;
          return { id, avg: Number(foundDirectAvg), count };
        }
        const ratingsArray: any[] = Array.isArray(data) ? data : Array.isArray(data?.ratings) ? data.ratings : [];
        if (ratingsArray.length > 0) {
          const sum = ratingsArray.reduce((s, it) => s + (Number(it.score) || 0), 0);
          const avg = sum / ratingsArray.length;
          return { id, avg, count: ratingsArray.length };
        }
        if (Array.isArray(data?.diagnostics?.sampleDocs) && data.diagnostics.sampleDocs.length > 0) {
          const sample = data.diagnostics.sampleDocs.filter((d: any) => String(d.parkingSpace) === id);
          if (sample.length > 0) {
            const sum = sample.reduce((s: number, it: any) => s + (Number(it.score) || 0), 0);
            return { id, avg: sum / sample.length, count: sample.length };
          }
        }
        try {
          const p = await axios.get(`${base}/api/parking/${id}`, {
            headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
          });
          const pd = p?.data ?? {};
          if (typeof pd.rating === 'number' || typeof pd.avg === 'number' || typeof pd.avgRating === 'number') {
            const avg = pd.rating ?? pd.avg ?? pd.avgRating ?? 0;
            const count = pd.ratingCount ?? pd.ratingsCount ?? 0;
            return { id, avg: Number(avg) || 0, count: Number(count) || 0 };
          }
        } catch (e) {}
        return { id, avg: 0, count: 0 };
      } catch (err) {
        console.error(`rating fetch failed for ${id}`, err?.response?.data ?? err.message ?? err);
        return { id, avg: 0, count: 0 };
      }
    };

    (async () => {
      const results = await Promise.all(ids.map((id) => fetchRatingFor(id)));
      if (!mounted) return;
      const map: Record<string, { avg: number; count: number }> = {};
      results.forEach((r) => {
        if (r && r.id) map[r.id] = { avg: r.avg, count: r.count };
      });
      spaces.forEach((s: any) => {
        const id = idOf(s);
        if (!id) return;
        if (map[id]) return;
        const preAvg =
          typeof s.rating === 'number'
            ? s.rating
            : typeof s.avg === 'number'
            ? s.avg
            : typeof s.avgRating === 'number'
            ? s.avgRating
            : 0;
        const preCount = typeof s.ratingCount === 'number' ? s.ratingCount : typeof s.count === 'number' ? s.count : 0;
        map[id] = { avg: preAvg, count: preCount };
      });
      if (mounted) setRatingsMap(map);
    })();

    return () => {
      mounted = false;
    };
  }, [spaces]);

  const filteredSpaces = spaces.filter((space: any) => {
    const coords = space?.location?.coordinates ?? [0, 0];
    const distance = calculateDistance(userLocation.lat, userLocation.lng, coords[1] ?? 0, coords[0] ?? 0);
    (space as any).distance = distance;
    for (const [key, value] of Object.entries(filters.amenities)) {
      if (value && !space.amenities?.some((amenity: string) => amenity?.toLowerCase?.().includes(key.toLowerCase()))) {
        return false;
      }
    }
    const price = Number(space.priceParking ?? space.price ?? 0);
    if (price < filters.priceRange[0] || price > filters.priceRange[1]) return false;
    return true;
  });

  if (filteredSpaces.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-10 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl mb-2"
          style={{ background: '#EEEDFE' }}>
          <FaSearch className="text-[#534AB7] text-lg" />
        </span>
        <p className="text-sm font-semibold text-gray-700">No parking spaces found</p>
        <p className="text-xs text-gray-400 mt-1 max-w-xs">Try adjusting your filters or searching a different area</p>
      </div>
    );
  }

  const durationHours = computeDurationHours(startTime, endTime);

  const amenityShortLabel = (a: string) => {
    const map: Record<string, string> = {
      covered: 'Covered', security: 'Security', cctv: 'CCTV',
      charging: 'EV', 'ev charging': 'EV', ev_charging: 'EV',
      wheelchair: 'Accessible', accessible: 'Accessible', surveillance: 'CCTV',
    };
    return map[a.toLowerCase()] ?? (a.length > 9 ? a.slice(0, 8) + '…' : a);
  };

  return (
    <div className="space-y-2 max-h-64 overflow-y-auto pr-1 [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[#AFA9EC]">
      {filteredSpaces.map((space: any) => {
        const address: any = space.address || {};
        const amenities = Array.isArray(space.amenities) ? space.amenities : [];
        const photos: string[] = Array.isArray(space.photos) ? space.photos : [];
        const id = space?._id?.toString ? space._id.toString() : String(space._id ?? '');
        const mapped = ratingsMap[id];
        const ratingVal = mapped?.avg ?? (typeof space.rating === 'number' ? space.rating : 0);
        const totalCapacity = Number(space.totalSpots ?? space.total_slots ?? space.capacity ?? 0) || 0;
        const availSpots = typeof space.availableSpots === 'number' ? space.availableSpots : totalCapacity;
        const priceMeta = computePriceMeta(space);
        const { basePrice, discountedPrice, hasDiscount, discountPercent } = priceMeta;
        const perHour = hasDiscount ? discountedPrice : basePrice;
        const totalAmount = durationHours ? +(perHour * durationHours).toFixed(2) : null;
        const durationReadable = durationHours ? formatDurationReadable(durationHours) : null;
        const isGoodRating = ratingVal >= 3.5;
        const locationStr = [address.city, address.zipCode].filter(Boolean).join(', ')
          || address.street || 'Location not specified';

        return (
          <div
            key={id || Math.random()}
            onClick={() => onSpaceSelect(space)}
            className="overflow-hidden rounded-2xl bg-white cursor-pointer transition-all duration-200 hover:shadow-md"
            style={{ border: '0.5px solid rgba(0,0,0,0.08)', boxShadow: '0 2px 6px rgba(0,0,0,0.04)' }}
          >
            <div className="flex">
              {/* ── Image column ── */}
              <div className="relative w-24 flex-shrink-0" style={{ minHeight: 120 }}>
                {photos.length > 0 ? (
                  <img src={photos[0]} alt="" className="absolute inset-0 w-full h-full object-cover" />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center" style={{ background: '#F3F4F6' }}>
                    <FaCar className="text-gray-300 text-2xl" />
                  </div>
                )}
                {/* bottom gradient */}
                <div className="absolute bottom-0 inset-x-0 h-11 pointer-events-none"
                  style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.5), transparent)' }} />
                {/* discount badge */}
                {hasDiscount && (
                  <div className="absolute top-2 left-0 rounded-r px-1.5 py-0.5 text-[9px] font-medium"
                    style={{ background: '#E24B4A', color: '#FCEBEB' }}>
                    {discountPercent}% off
                  </div>
                )}
                {/* distance */}
                {typeof space.distance === 'number' && (
                  <p className="absolute bottom-1.5 inset-x-0 text-center text-[8px] text-white font-medium">
                    {space.distance.toFixed(1)} km
                  </p>
                )}
              </div>

              {/* ── Content column ── */}
              <div className="flex-1 min-w-0 flex flex-col gap-1 p-2.5">
                {/* Title + rating pill */}
                <div className="flex items-start gap-1.5">
                  <div className="flex-1 min-w-0">
                    <p className="truncate text-[13px] font-semibold text-[#1A1A1A] leading-tight">
                      {space.title || 'Parking Space'}
                    </p>
                    {space.fastagEnabled && (
                      <span className="inline-flex mt-0.5 items-center gap-0.5 rounded-full bg-emerald-50 border border-emerald-100 px-1.5 py-0.5 text-[8px] font-black text-emerald-700 uppercase tracking-wider scale-95 origin-left">
                        FASTag
                      </span>
                    )}
                  </div>
                  <span className="shrink-0 flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-medium"
                    style={{
                      background: ratingVal > 0 ? (isGoodRating ? '#1D9E75' : '#BA7517') : '#9CA3AF',
                      color: ratingVal > 0 ? (isGoodRating ? '#E1F5EE' : '#FAEEDA') : '#fff',
                    }}>
                    {ratingVal > 0 ? ratingVal.toFixed(1) : '—'}
                    <FaStar style={{ fontSize: 8 }} />
                  </span>
                </div>

                {/* Location */}
                <div className="flex items-center gap-0.5">
                  <FaMapMarkerAlt style={{ color: '#E24B4A', fontSize: 10, flexShrink: 0 }} />
                  <span className="truncate text-[10px] text-gray-500">{locationStr}</span>
                </div>

                {/* Amenity tags — max 2 + overflow */}
                {amenities.length > 0 && (
                  <div className="flex gap-1 flex-wrap">
                    {amenities.slice(0, 2).map((a: string, i: number) => (
                      <span key={i} className="px-1.5 py-0.5 rounded text-[9px] font-medium"
                        style={{ background: '#EEEDFE', color: '#534AB7', border: '0.5px solid #AFA9EC' }}>
                        {amenityShortLabel(a)}
                      </span>
                    ))}
                    {amenities.length > 2 && (
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-medium"
                        style={{ background: '#EEEDFE', color: '#534AB7', border: '0.5px solid #AFA9EC' }}>
                        +{amenities.length - 2}
                      </span>
                    )}
                  </div>
                )}

                {/* Price grid */}
                <div className="flex gap-1">
                  <div className="flex-1 flex flex-col items-center py-1 rounded"
                    style={{ background: '#F9F9F9', border: '0.5px solid rgba(0,0,0,0.06)' }}>
                    <span className="text-[8px] text-gray-400 font-medium tracking-wide">Price</span>
                    <span className="text-[11px] font-semibold text-[#1A1A1A]">
                      ₹{Math.round(perHour)}<span className="text-[8px] text-gray-400">/hr</span>
                    </span>
                  </div>
                  {hasDiscount && (
                    <div className="flex-1 flex flex-col items-center py-1 rounded"
                      style={{ background: '#F9F9F9', border: '0.5px solid rgba(0,0,0,0.06)' }}>
                      <span className="text-[8px] text-gray-400 font-medium tracking-wide">Was</span>
                      <span className="text-[11px] font-semibold text-gray-400 line-through">₹{Math.round(basePrice)}</span>
                    </div>
                  )}
                  {totalAmount && durationReadable && (
                    <div className="flex-1 flex flex-col items-center py-1 rounded"
                      style={{ background: '#F9F9F9', border: '0.5px solid rgba(0,0,0,0.06)' }}>
                      <span className="text-[8px] text-gray-400 font-medium tracking-wide">{durationReadable}</span>
                      <span className="text-[11px] font-semibold text-[#1A1A1A]">₹{Math.round(totalAmount)}</span>
                    </div>
                  )}
                </div>

                {/* Footer: spots + book button */}
                <div className="flex items-center gap-1.5 mt-1">
                  <div className="flex items-center gap-1 rounded-[5px] px-1.5 h-[26px] flex-shrink-0"
                    style={{ background: '#F3F4F6', minWidth: 60 }}>
                    <span className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                      style={{ background: availSpots > 0 ? '#1D9E75' : '#E24B4A' }} />
                    <span className="text-[9px] text-gray-600">{availSpots}/{totalCapacity || '?'}</span>
                  </div>
                  <button
                    className="flex-1 h-[30px] rounded-[7px] text-[11px] font-semibold text-white"
                    style={{ background: '#3C3489' }}
                    onClick={(e) => { e.stopPropagation(); onSpaceSelect(space); }}
                  >
                    Book now
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}