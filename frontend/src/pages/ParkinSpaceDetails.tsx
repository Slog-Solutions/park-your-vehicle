import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import SEO from '../components/SEO';
import { ParkingFacilitySchema, BreadcrumbSchema } from '../components/SchemaMarkup';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Car,
  Shield,
  Camera,
  Wifi,
  Umbrella,
  Zap,
  MapPin,
  Star,
  User,
  X,
  Timer,
  Droplets,
  Tag,
  CalendarDays,
  Bike,
  Truck,
  Clock,
  ChevronRight,
  CheckCircle2,
  AlertCircle,
  MessageSquare,
} from 'lucide-react';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';
import BookingChatModal from '../bookingchat/components/BookingChatModal';

// ─── Types ────────────────────────────────────────────────────────────────────

interface PricingSlab {
  _id: string;
  fromHour: number;
  toHour: number;
  price: number;
  type: 'fixed' | 'per_hour';
}

interface VehicleHourlyPricing {
  slabs: PricingSlab[];
}

interface PricingOverride {
  _id: string;
  type: 'day_of_week' | 'date_range';
  daysOfWeek?: number[];
  pricing: {
    day?: { twoWheeler?: number; fourWheeler?: number; heavyWheeler?: number };
  };
}

interface ParkingSpace {
  _id: string;
  id: string;
  title: string;
  description?: string;
  status: string;
  isOnline: boolean;
  isExpired: boolean;
  totalSpots: number;
  availableSpots: number;
  rating: number;
  pricePerHour: number;
  priceParking?: number;
  lateFeePerHour?: number;
  discount?: number;
  discountedPrice?: number;
  amenities: string[];
  photos: string[];
  pinkParking?: boolean;
  address: {
    street?: string;
    city?: string;
    state?: string;
    zipCode?: string;
    country?: string;
  };
  vehicleSpots: { twoWheeler: number; fourWheeler: number; heavyWheeler: number };
  availableVehicleSpots: { twoWheeler: number; fourWheeler: number; heavyWheeler: number };
  pricing: {
    hourly: {
      twoWheeler: VehicleHourlyPricing;
      fourWheeler: VehicleHourlyPricing;
      heavyWheeler: VehicleHourlyPricing;
    };
    day: { twoWheeler?: number; fourWheeler?: number; heavyWheeler?: number };
  };
  pricingOverrides: PricingOverride[];
  startDateTime?: string;
  endDateTime?: string;
  registrationType?: string;
  owner?: { _id: string; name: string };
  reviews: any[];
  createdAt: string;
  pincodeNumber?: number;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const amenityMeta: Record<string, { label: string; icon: React.ReactNode }> = {
  security:      { label: 'Security',    icon: <Shield   className="w-3.5 h-3.5" /> },
  cctv:          { label: 'CCTV',        icon: <Camera   className="w-3.5 h-3.5" /> },
  wifi:          { label: 'WiFi',        icon: <Wifi     className="w-3.5 h-3.5" /> },
  covered:       { label: 'Covered',     icon: <Umbrella className="w-3.5 h-3.5" /> },
  charging:      { label: 'EV Charging', icon: <Zap      className="w-3.5 h-3.5" /> },
  'ev charging': { label: 'EV Charging', icon: <Zap      className="w-3.5 h-3.5" /> },
  carwash:       { label: 'Car Wash',    icon: <Droplets className="w-3.5 h-3.5" /> },
  'car wash':    { label: 'Car Wash',    icon: <Droplets className="w-3.5 h-3.5" /> },
};

function getAmenityMeta(key: string) {
  return amenityMeta[key.toLowerCase()] ?? { label: key, icon: <Shield className="w-3.5 h-3.5" /> };
}

function fmt(date?: string) {
  if (!date) return '—';
  return new Date(date).toLocaleDateString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
  });
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function SectionLabel({ label }: { label: string }) {
  return (
    <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">
      {label}
    </p>
  );
}

function InfoRow({ label, value, accent }: { label: string; value: React.ReactNode; accent?: boolean }) {
  return (
    <div className="flex items-center justify-between py-2.5 border-b border-gray-50 last:border-0">
      <span className="text-xs text-gray-500">{label}</span>
      <span className={`text-xs font-semibold ${accent ? 'text-[#E24B4A]' : 'text-gray-800'}`}>
        {value}
      </span>
    </div>
  );
}

function VehicleSpotCard({
  icon,
  label,
  available,
  total,
  color,
}: {
  icon: React.ReactNode;
  label: string;
  available: number;
  total: number;
  color: string;
}) {
  const pct = total > 0 ? Math.round((available / total) * 100) : 0;
  return (
    <div className="flex-1 bg-gray-50 rounded-xl p-3 flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <span style={{ color }} className="flex items-center gap-1">
          {icon}
          <span className="text-xs font-medium text-gray-600">{label}</span>
        </span>
      </div>
      <div className="flex items-end justify-between">
        <span className="text-sm font-bold text-gray-800">{available}</span>
        <span className="text-[10px] text-gray-400">/ {total}</span>
      </div>
      {/* mini progress bar */}
      <div className="w-full h-1 rounded-full bg-gray-200 overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${pct}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
}

function SlabTable({ slabs, vehicleLabel }: { slabs: PricingSlab[]; vehicleLabel: string }) {
  if (!slabs || slabs.length === 0) return null;
  return (
    <div className="mb-3">
      <p className="text-[11px] font-semibold text-gray-500 mb-1.5">{vehicleLabel}</p>
      <div className="rounded-xl border border-gray-100 overflow-hidden">
        {slabs.map((s, i) => (
          <div
            key={s._id}
            className={`flex items-center justify-between px-3 py-2 text-xs ${
              i < slabs.length - 1 ? 'border-b border-gray-100' : ''
            }`}
          >
            <span className="text-gray-500">
              {s.fromHour}h – {s.toHour}h
            </span>
            <span className="font-semibold text-gray-800">
              ₹{s.price} {s.type === 'per_hour' ? '/hr' : '(fixed)'}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function ParkingDetails() {
  const navigate  = useNavigate();
  const socket    = useSocket();
  const { user }  = useAuth();
  const { id }    = useParams();
  const { t }     = useTranslation();

  const [space,     setSpace]     = useState<ParkingSpace | null>(null);
  const [imgIdx,    setImgIdx]    = useState(0);
  const [loading,   setLoading]   = useState(true);
  const [chatModalOpen, setChatModalOpen] = useState(false);

  // ── fetch ──────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!id) return;
    (async () => {
      try {
        const res = await api.get(`/parking/${id}`);
        setSpace(res.data);
      } catch {
        toast.error(t('spaceDetails.failedLoad'));
      } finally {
        setLoading(false);
      }
    })();
  }, [id, t]);

  // ── real-time spot updates ─────────────────────────────────────────────────
  useEffect(() => {
    if (!socket || !space) return;

    const handler = (data: any) => {
      const parkingId = data.parkingId || data._id || data.id;
      const availableSpots =
        typeof data.availableSpots === 'number' ? data.availableSpots : data.available;

      if (!parkingId || typeof availableSpots !== 'number') return;
      if (String(parkingId) === String(space._id || space.id)) {
        setSpace((prev) => prev ? { ...prev, availableSpots } : prev);
      }
    };

    const holdHandler = (data: any) => {
      if (String(data.parkingSpaceId) === String(space._id || space.id)) {
        setSpace((prev: any) => {
          if (!prev) return prev;
          const vt = data.vehicleType as 'twoWheeler' | 'fourWheeler' | 'heavyWheeler';
          if (!prev.availableVehicleSpots || typeof prev.availableVehicleSpots[vt] !== 'number') return prev;
          
          return {
            ...prev,
            availableSpots: Math.max(0, prev.availableSpots - 1),
            availableVehicleSpots: {
              ...prev.availableVehicleSpots,
              [vt]: Math.max(0, prev.availableVehicleSpots[vt] - 1)
            }
          };
        });
      }
    };

    const releaseHandler = (data: any) => {
      if (String(data.parkingSpaceId) === String(space._id || space.id)) {
        setSpace((prev: any) => {
          if (!prev) return prev;
          const vt = data.vehicleType as 'twoWheeler' | 'fourWheeler' | 'heavyWheeler';
          if (!prev.availableVehicleSpots || typeof prev.availableVehicleSpots[vt] !== 'number') return prev;
          
          return {
            ...prev,
            availableSpots: Math.min(prev.totalSpots, prev.availableSpots + 1),
            availableVehicleSpots: {
              ...prev.availableVehicleSpots,
              [vt]: Math.min(prev.vehicleSpots[vt], prev.availableVehicleSpots[vt] + 1)
            }
          };
        });
      }
    };

    socket.on('parking-updated', handler);
    socket.on('parking-released', handler);
    socket.on('slot-held', holdHandler);
    socket.on('slot-released', releaseHandler);
    
    return () => {
      socket.off('parking-updated', handler);
      socket.off('parking-released', handler);
      socket.off('slot-held', holdHandler);
      socket.off('slot-released', releaseHandler);
    };
  }, [socket, space]);

  // ── book ───────────────────────────────────────────────────────────────────
  const handleBookNow = () => {
    if (!user) {
      toast.info('Please log in to book the parking space.');
      return;
    }
    // TEMPORARILY DISABLED FOR TESTING: Verification check bypassed
    // if (!user.isVerified) {
    //   toast.info('Please complete your verification to book.');
    //   return;
    // }
    const sid = space?._id ?? space?.id;
    const uid = (user as any)._id ?? (user as any).id;
    navigate('/vehicle-details', { state: { spaceId: sid, userId: uid, space } });
  };

  // ── loading / empty ────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen text-gray-400 text-sm">
        Loading…
      </div>
    );
  }
  if (!space) {
    return (
      <div className="flex items-center justify-center min-h-screen text-gray-500 text-sm">
        Parking space not found.
      </div>
    );
  }

  // ── derived values ─────────────────────────────────────────────────────────
  const photos      = space.photos?.length ? space.photos : ['https://plus.unsplash.com/premium_photo-1673886205989-24c637783c60?q=80&w=1470&auto=format&fit=crop'];
  const shortAddr   = [space.address?.street, space.address?.city].filter(Boolean).join(', ') || 'No address';
  const fullAddr    = [space.address?.street, space.address?.city, space.address?.state, space.address?.country].filter(Boolean).join(', ');
  const hasDiscount = (space.discount ?? 0) > 0;

  const statusColor = space.isOnline && !space.isExpired ? '#1D9E75' : '#E24B4A';
  const statusLabel = space.isExpired ? 'Expired' : space.isOnline ? 'Online' : 'Offline';

  const hourlySlabs = [
    { slabs: space.pricing?.hourly?.twoWheeler?.slabs   ?? [], label: '2-Wheeler' },
    { slabs: space.pricing?.hourly?.fourWheeler?.slabs  ?? [], label: '4-Wheeler' },
    { slabs: space.pricing?.hourly?.heavyWheeler?.slabs ?? [], label: 'Heavy' },
  ].filter(v => v.slabs.length > 0);

  const dayPricing = space.pricing?.day;

  return (
    <>
      <SEO
        title={space ? `${space.title} – Book Parking in ${space.address?.city || 'India'} | ParkYourVehicles` : 'Parking Details – ParkYourVehicles'}
        description={space ? `Book parking at ${space.title} in ${space.address?.city || 'India'}. ₹${space.pricePerHour}/hr. ${space.description || 'Secure and affordable parking space.'}` : 'View parking space details and book online.'}
        keywords={space ? `${space.title}, parking ${space.address?.city}, book parking ${space.address?.city}, parking space near ${space.address?.city}` : 'parking details, book parking'}
        image={space?.photos?.[0] || undefined}
        url={`https://parking.slogsolutions.com/parking-details/${space?._id || ''}`}
        type="place"
      />
      {space && (
        <ParkingFacilitySchema
          name={space.title}
          description={space.description}
          address={{
            street: space.address?.street,
            city: space.address?.city,
            state: space.address?.state,
            zipCode: space.address?.zipCode,
            country: 'IN',
          }}
          latitude={space.location?.coordinates?.[1]}
          longitude={space.location?.coordinates?.[0]}
          pricePerHour={space.pricePerHour}
          image={space.photos?.[0]}
          url={`https://parking.slogsolutions.com/parking-details/${space._id}`}
        />
      )}
      {space && (
        <BreadcrumbSchema
          items={[
            { name: 'Home', url: 'https://parking.slogsolutions.com/' },
            { name: 'Find Parking', url: 'https://parking.slogsolutions.com/find' },
            { name: space.title, url: `https://parking.slogsolutions.com/parking-details/${space._id}` },
          ]}
        />
      )}
    <div className="min-h-screen bg-gray-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-start justify-center pt-6 md:pb-6 pb-32 px-4 transition-colors duration-200">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl shadow-lg overflow-hidden flex flex-col">

        {/* ── Photo carousel ── */}
        <div className="relative w-full h-52 shrink-0 bg-gray-200">
          <img
            src={photos[imgIdx]}
            alt={space.title}
            className="w-full h-full object-cover"
          />

          {/* discount badge */}
          {hasDiscount && (
            <div className="absolute top-3 left-3 flex items-center gap-1 bg-[#E24B4A] text-white text-[11px] font-bold px-2.5 py-1 rounded-full shadow">
              <Tag className="w-3 h-3" />
              {space.discount}% OFF
            </div>
          )}

          {/* status badge */}
          <div
            className="absolute top-3 right-10 flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full shadow"
            style={{ backgroundColor: statusColor + '22', color: statusColor }}
          >
            {space.isOnline && !space.isExpired
              ? <CheckCircle2 className="w-3 h-3" />
              : <AlertCircle className="w-3 h-3" />}
            {statusLabel}
          </div>

          {/* close */}
          <button
            onClick={() => navigate(-1)}
            className="absolute top-3 right-3 w-7 h-7 rounded-full bg-white/80 backdrop-blur flex items-center justify-center hover:bg-white transition-colors shadow"
          >
            <X className="w-4 h-4 text-gray-600" />
          </button>

          {/* dots */}
          {photos.length > 1 && (
            <div className="absolute bottom-2 left-0 right-0 flex justify-center gap-1.5">
              {photos.map((_, i) => (
                <button
                  key={i}
                  onClick={() => setImgIdx(i)}
                  className={`w-1.5 h-1.5 rounded-full transition-all ${
                    i === imgIdx ? 'bg-white scale-125' : 'bg-white/50'
                  }`}
                />
              ))}
            </div>
          )}
        </div>

        {/* ── Header ── */}
        <div className="px-4 pt-4 pb-3">
          {space.pinkParking && (
            <div className="mb-2 p-3 rounded-2xl bg-gradient-to-r from-pink-500 to-rose-400 text-white flex items-center justify-between shadow-[0_4px_12px_rgba(236,72,153,0.25)] animate-pulse">
              <div className="flex items-center gap-2">
                <span className="text-lg font-black bg-white/20 w-8 h-8 rounded-xl flex items-center justify-center">♀</span>
                <div>
                  <div className="text-[12px] font-black tracking-wide uppercase">{t('spaceDetails.pinkParkingTitle')}</div>
                  <div className="text-[10px] opacity-90 font-medium">{t('spaceDetails.pinkParkingSub')}</div>
                </div>
              </div>
              <span className="text-[10px] font-extrabold bg-white text-pink-600 px-2 py-0.5 rounded-lg shrink-0">{t('spaceDetails.safeSpace')}</span>
            </div>
          )}
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-base font-bold text-[#1A1A1A] leading-tight">{space.title}</h1>
            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
              {space.parkingType === 'home'
                ? t('spaceDetails.homeResidential')
                : space.parkingType === 'government'
                ? t('spaceDetails.govtSmartCity')
                : t('spaceDetails.privateCommercial')}
            </span>
          </div>

          <div className="flex items-start gap-1 mt-1">
            <MapPin className="w-3 h-3 text-[#E24B4A] shrink-0 mt-0.5" />
            <p className="text-xs text-gray-500 leading-relaxed">{fullAddr}</p>
          </div>

          {/* rating + pincode row */}
          <div className="flex items-center gap-3 mt-2">
            <div className="flex items-center gap-1">
              <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
              <span className="text-xs font-semibold text-gray-700">
                {Number(space.rating).toFixed(1)}
              </span>
              <span className="text-xs text-gray-400">
                ({space.reviews?.length ?? 0} {t('spaceDetails.reviews')})
              </span>
            </div>
            {space.pincodeNumber && (
              <span className="text-xs text-gray-400">PIN: {space.pincodeNumber}</span>
            )}
          </div>
        </div>

        <div className="h-px bg-gray-100 mx-4" />

        {/* ── Scrollable body ── */}
        <div className="overflow-y-auto flex-1 px-4 pt-4 pb-6 space-y-5">

          {/* Vehicle availability */}
          <div>
            <SectionLabel label={t('spaceDetails.spotAvailability')} />
            <div className="flex gap-2">
              {space.vehicleSpots.twoWheeler > 0 && (
                <VehicleSpotCard
                  icon={<Bike className="w-3.5 h-3.5" />}
                  label={t('spaceDetails.twoWheeler')}
                  available={space.availableVehicleSpots.twoWheeler}
                  total={space.vehicleSpots.twoWheeler}
                  color="#534AB7"
                />
              )}
              {space.vehicleSpots.fourWheeler > 0 && (
                <VehicleSpotCard
                  icon={<Car className="w-3.5 h-3.5" />}
                  label={t('spaceDetails.fourWheeler')}
                  available={space.availableVehicleSpots.fourWheeler}
                  total={space.vehicleSpots.fourWheeler}
                  color="#1D9E75"
                />
              )}
              {space.vehicleSpots.heavyWheeler > 0 && (
                <VehicleSpotCard
                  icon={<Truck className="w-3.5 h-3.5" />}
                  label={t('spaceDetails.heavy')}
                  available={space.availableVehicleSpots.heavyWheeler}
                  total={space.vehicleSpots.heavyWheeler}
                  color="#BA7517"
                />
              )}
            </div>

            {/* total summary */}
            <div className="mt-2 flex items-center justify-between bg-gray-50 rounded-xl px-4 py-2.5">
              <span className="text-xs text-gray-500">{t('spaceDetails.totalAvailable')}</span>
              <span className="text-sm font-bold text-gray-800">
                {space.availableSpots}
                <span className="text-xs font-normal text-gray-400"> / {space.totalSpots}</span>
              </span>
            </div>
          </div>

          {/* Description */}
          {space.description && (
            <div>
              <SectionLabel label={t('spaceDetails.about')} />
              <p className="text-xs text-gray-600 leading-relaxed">{space.description}</p>
            </div>
          )}

          {/* Amenities */}
          {space.amenities?.length > 0 && (
            <div>
              <SectionLabel label={t('spaceDetails.amenities')} />
              <div className="flex flex-wrap gap-2">
                {space.amenities.map((a) => {
                  const meta = getAmenityMeta(a);
                  return (
                    <div
                      key={a}
                      className="flex items-center gap-1.5 bg-gray-50 border border-gray-100 rounded-lg px-3 py-1.5"
                    >
                      <span className="text-[#E24B4A]">{meta.icon}</span>
                      <span className="text-xs text-gray-600 font-medium">{meta.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Pricing */}
          <div>
            <SectionLabel label={t('spaceDetails.pricing')} />


            {/* Hourly slabs */}
            {hourlySlabs.length > 0 && (
              <div className="mb-3">
                <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-2">
                  {t('spaceDetails.hourlySlabs')}
                </p>
                {hourlySlabs.map((v) => (
                  <SlabTable key={v.label} slabs={v.slabs} vehicleLabel={v.label} />
                ))}
              </div>
            )}

            {/* Day pricing */}
            {dayPricing && (
              <div className="rounded-xl border border-gray-100 overflow-hidden mb-3">
                {dayPricing.twoWheeler != null && (
                  <InfoRow
                    label="Day rate · 2-Wheeler"
                    value={`₹${dayPricing.twoWheeler}/day`}
                  />
                )}
                {dayPricing.fourWheeler != null && (
                  <InfoRow
                    label="Day rate · 4-Wheeler"
                    value={`₹${dayPricing.fourWheeler}/day`}
                  />
                )}
              </div>
            )}

            {/* Pricing overrides */}
            {space.pricingOverrides?.length > 0 && (
              <div>
                <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-2">
                  {t('spaceDetails.weekendSpecial')}
                </p>
                {space.pricingOverrides.map((ov) => (
                  <div
                    key={ov._id}
                    className="rounded-xl border border-amber-100 bg-amber-50 px-3 py-2.5 mb-2"
                  >
                    {ov.type === 'day_of_week' && ov.daysOfWeek && (
                      <p className="text-[11px] text-amber-700 font-semibold mb-1">
                        {ov.daysOfWeek.map((d) => DAY_NAMES[d]).join(', ')}
                      </p>
                    )}
                    {ov.pricing?.day?.twoWheeler != null && (
                      <p className="text-xs text-amber-800">
                        2-Wheeler day: ₹{ov.pricing.day.twoWheeler}
                      </p>
                    )}
                    {ov.pricing?.day?.fourWheeler != null && (
                      <p className="text-xs text-amber-800">
                        4-Wheeler day: ₹{ov.pricing.day.fourWheeler}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Late fee */}
            {(space.lateFeePerHour ?? 0) > 0 && (
              <div className="flex items-center gap-1.5 mt-1">
                <Timer className="w-3.5 h-3.5 text-[#E24B4A]" />
                <span className="text-xs text-[#E24B4A] font-medium">
                  {t('spaceDetails.lateFee')}: ₹{space.lateFeePerHour}/hr
                </span>
              </div>
            )}
          </div>

          {/* Availability window */}
          {(space.startDateTime || space.endDateTime) && (
            <div>
              <SectionLabel label={t('spaceDetails.availabilityWindow')} />
              <div className="rounded-xl border border-gray-100 overflow-hidden">
                <InfoRow
                  label={<span className="flex items-center gap-1"><CalendarDays className="w-3 h-3" />{t('spaceDetails.opens')}</span> as any}
                  value={fmt(space.startDateTime)}
                />
                <InfoRow
                  label={<span className="flex items-center gap-1"><CalendarDays className="w-3 h-3" />{t('spaceDetails.closes')}</span> as any}
                  value={fmt(space.endDateTime)}
                />
                {space.registrationType && (
                  <InfoRow label={t('spaceDetails.type')} value={space.registrationType} />
                )}
                {space.parkingType && (
                  <InfoRow
                    label={t('spaceDetails.category')}
                    value={
                      space.parkingType === 'home'
                        ? t('spaceDetails.homeResidential')
                        : space.parkingType === 'government'
                        ? t('spaceDetails.govtSmartCity')
                        : t('spaceDetails.privateCommercial')
                    }
                  />
                )}
              </div>
            </div>
          )}

          {/* Owner */}
          {space.owner && (
            <div>
              <SectionLabel label={t('spaceDetails.owner')} />
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-[#EEEDFE]">
                  <User className="w-4 h-4 text-[#534AB7]" />
                </div>
                <div>
                  <p className="text-sm font-medium text-[#1A1A1A]">{space.owner.name}</p>
                  <p className="text-[10px] text-gray-400">{t('spaceDetails.parkingOwner')}</p>
                </div>
              </div>
            </div>
          )}

          {/* Meta info */}
          <div>
            <SectionLabel label={t('spaceDetails.details')} />
            <div className="rounded-xl border border-gray-100 overflow-hidden">
              <InfoRow label={t('spaceDetails.listedOn')} value={fmt(space.createdAt)} />
              <InfoRow label={t('spaceDetails.status')} value={space.status} />
            </div>
          </div>

        </div>

        {/* ── Book Now ── */}
        <div className="px-4 pb-5 pt-2 shrink-0 border-t border-gray-100">
          {hasDiscount && (
            <div className="flex items-center justify-between mb-2 px-1">
              <span className="text-xs text-gray-400 line-through">₹{space.pricePerHour}/hr</span>
              <span className="text-sm font-bold text-[#E24B4A]">
                ₹{space.discountedPrice?.toFixed(2)}/hr {t('spaceDetails.afterDiscount')}
              </span>
            </div>
          )}
          <button
            onClick={handleBookNow}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-white font-semibold text-sm transition-opacity hover:opacity-90 active:opacity-80"
            style={{ backgroundColor: '#E24B4A' }}
          >
            <Car className="w-4 h-4" />
            {t('spaceDetails.bookNow')}
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

      </div>

      <BookingChatModal
        isOpen={chatModalOpen}
        bookingId={space?._id || space?.id || null}
        bookingTitle={space?.title || "Parking Space Inquiry"}
        currentUser={
          user
            ? {
                id: (user as any)._id || (user as any).id,
                name: (user as any).name || "Buyer",
                role: "buyer",
                token: localStorage.getItem("token"),
              }
            : null
        }
        onClose={() => setChatModalOpen(false)}
      />
    </div>
    </>
  );
}