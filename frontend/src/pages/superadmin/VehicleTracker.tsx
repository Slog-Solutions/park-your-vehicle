import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Search, Car, MapPin, RefreshCw, X, Phone, Clock, ChevronLeft, ChevronRight,
  TriangleAlert, SquareParking, CalendarClock, Inbox, LoaderCircle, ArrowRight, Copy, Check,
} from "lucide-react";
import api from "../../utils/api";

// ─── Types (mirror backend/services/vehicleTracker.service.js) ────────────────

type Phase = "parked" | "upcoming" | "past";

interface Person { _id?: string; name?: string; email?: string; phone?: string }
interface Address { street?: string; city?: string; state?: string; zipCode?: string }
interface SpaceRef { _id: string; parkingId?: string; title?: string; address?: Address; owner?: Person | null }

interface BookingView {
  _id: string;
  phase: Phase;
  status: string;
  paymentStatus?: string;
  paymentMode?: string;
  paymentMethod?: string | null;
  bookingType?: string;
  durationType?: string;
  vehicleNumber: string;
  vehicleType?: string;
  vehicleModel?: string;
  customerName?: string;
  contactNumber?: string;
  user?: Person | null;
  parkingSpace?: SpaceRef | null;
  isPass?: boolean;
  passType?: string | null;
  passEnd?: string;
  passEntries: number;
  startTime?: string;
  endTime?: string | null;
  startedAt?: string | null;
  sessionEndAt?: string | null;
  completedAt?: string | null;
  cancelledAt?: string | null;
  cancelReason?: string | null;
  totalPrice?: number;
  lateFee?: number;
  parkedSince: string | null;
  overstayMinutes: number;
  createdAt: string;
}

interface VehicleResult {
  vehicleNumber: string;
  exactMatch: boolean;
  vehicleType: string | null;
  vehicleModel: string | null;
  chassisNumber: string | null;
  currentStatus: "parked" | "booked" | "idle";
  parked: BookingView[];
  upcoming: BookingView[];
  past: BookingView[];
  totalBookings: number;
  completedBookings: number;
  cancelledBookings: number;
  uniqueLocations: number;
  lastSeen: string;
}

interface SearchResponse {
  query: string;
  normalizedQuery: string;
  total: number;
  truncated: boolean;
  vehicles: VehicleResult[];
}

interface SpaceRow {
  _id: string;
  parkingId?: string;
  title: string;
  address?: Address;
  status?: string;
  isOnline?: boolean;
  isDeleted?: boolean;
  parkingType?: string;
  totalSpots?: number;
  owner?: Person | null;
  currentlyParked: number;
  upcomingBookings: number;
  occupancyPercent: number;
}

interface OccupancyResponse {
  summary: { spacesWithVehicles: number; currentlyParked: number; upcomingBookings: number };
  total: number;
  page: number;
  pages: number;
  spaces: SpaceRow[];
}

interface SpaceDetailResponse {
  space: SpaceRow;
  parked: BookingView[];
  upcoming: BookingView[];
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const MIN_QUERY_LENGTH = 3;
const PAGE_SIZE = 24;
const HISTORY_PREVIEW = 5;

const normalizePlate = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, "");

const errorMessage = (e: any, fallback: string) =>
  e?.response?.data?.error || e?.response?.data?.message || fallback;

const fmtDateTime = (d?: string | null) =>
  d
    ? new Date(d).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })
    : "—";

const fmtDuration = (minutes: number) => {
  if (minutes < 1) return "just now";
  const d = Math.floor(minutes / 1440);
  const h = Math.floor((minutes % 1440) / 60);
  const m = Math.floor(minutes % 60);
  return [d && `${d}d`, h && `${h}h`, !d && m && `${m}m`].filter(Boolean).join(" ");
};

const minutesSince = (d?: string | null) => (d ? Math.max(0, (Date.now() - new Date(d).getTime()) / 60000) : 0);

const VEHICLE_TYPE_LABEL: Record<string, string> = {
  twoWheeler: "2-Wheeler",
  fourWheeler: "4-Wheeler",
  heavyWheeler: "Heavy vehicle",
};

// city and state are often identical ("Delhi, Delhi") — show it once
const addressLine = (a?: Address) =>
  [...new Set([a?.street, a?.city, a?.state].filter(Boolean))].join(", ") || "Address not available";

// ─── Small building blocks ────────────────────────────────────────────────────

const TONES = {
  green: "bg-emerald-50 text-emerald-700 border-emerald-200",
  red: "bg-red-50 text-red-700 border-red-200",
  blue: "bg-blue-50 text-blue-700 border-blue-200",
  amber: "bg-amber-50 text-amber-700 border-amber-200",
  gray: "bg-gray-100 text-gray-600 border-gray-200",
  purple: "bg-purple-50 text-purple-700 border-purple-200",
} as const;

const Pill = ({ tone, children }: { tone: keyof typeof TONES; children: React.ReactNode }) => (
  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-xs font-semibold whitespace-nowrap ${TONES[tone]}`}>
    {children}
  </span>
);

const bookingTone = (b: BookingView): keyof typeof TONES => {
  if (b.status === "overdue") return "red";
  if (b.phase === "parked") return "green";
  if (b.phase === "upcoming") return "blue";
  if (b.status === "completed") return "gray";
  return "amber"; // cancelled / rejected / expired
};

const paymentTone = (s?: string): keyof typeof TONES =>
  s === "paid" ? "green" : s === "refunded" ? "purple" : s === "failed" ? "red" : "amber";

const PlateBadge = ({ number, large }: { number: string; large?: boolean }) => (
  <span className={`inline-flex items-stretch overflow-hidden rounded-md border-2 border-gray-900 bg-white shadow-sm ${large ? "text-xl" : "text-sm"}`}>
    <span className="bg-blue-700 text-white text-[9px] font-bold px-1.5 flex items-end pb-0.5 leading-none">IND</span>
    <span className={`font-mono font-bold tracking-widest text-gray-900 ${large ? "px-3 py-1.5" : "px-2 py-0.5"}`}>{number}</span>
  </span>
);

// The parking space's short human-facing ID ("PYV-7F3K9A") — click to copy, since its whole
// point is to be read out or pasted into the search box above.
const IdBadge = ({ id, size = "sm" }: { id?: string | null; size?: "sm" | "md" }) => {
  const [copied, setCopied] = useState(false);
  if (!id) return null;

  const copy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(id);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard API can be unavailable (insecure context, permissions) — the badge still
      // shows the code to copy by hand, so failing silently here is fine.
    }
  };

  return (
    <button
      type="button"
      onClick={copy}
      title={copied ? "Copied!" : `Copy ${id}`}
      className={`inline-flex items-center gap-1 font-mono font-semibold tracking-wide rounded border transition-colors ${
        size === "md" ? "text-sm px-2 py-1" : "text-[11px] px-1.5 py-0.5"
      } ${copied ? "bg-emerald-50 border-emerald-300 text-emerald-700" : "bg-gray-50 border-gray-300 text-gray-600 hover:bg-gray-100 hover:text-gray-900"}`}
    >
      {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
      {id}
    </button>
  );
};

const StatTile = ({ label, value, icon, tone }: { label: string; value: number | string; icon: React.ReactNode; tone: string }) => (
  <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs px-4 py-3 flex items-center justify-between hover:shadow-sm transition-all">
    <div className="min-w-0">
      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">{label}</p>
      <p className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums mt-0.5">{value}</p>
    </div>
    <div className={`w-9 h-9 rounded-xl bg-gradient-to-br ${tone} text-white flex items-center justify-center shadow-xs shrink-0`}>
      {icon}
    </div>
  </div>
);

const EmptyState = ({ title, hint }: { title: string; hint?: string }) => (
  <div className="flex flex-col items-center justify-center text-center py-12 px-4 text-gray-500">
    <Inbox className="w-10 h-10 text-gray-300 mb-3" />
    <p className="font-medium text-gray-700">{title}</p>
    {hint && <p className="text-sm mt-1 max-w-md">{hint}</p>}
  </div>
);

const ErrorBanner = ({ message, onRetry }: { message: string; onRetry?: () => void }) => (
  <div className="flex items-center gap-3 bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm">
    <TriangleAlert className="w-5 h-5 shrink-0" />
    <span className="flex-1">{message}</span>
    {onRetry && (
      <button onClick={onRetry} className="font-semibold underline underline-offset-2 hover:text-red-900">
        Retry
      </button>
    )}
  </div>
);

const Spinner = ({ label }: { label: string }) => (
  <div className="flex items-center justify-center gap-2 py-12 text-gray-500 text-sm">
    <LoaderCircle className="w-5 h-5 animate-spin" /> {label}
  </div>
);

// ─── One booking / parking session ────────────────────────────────────────────

/**
 * `focus` decides the headline: the plate (when browsing a location) or the
 * location (when browsing a vehicle's history).
 */
const BookingCard = ({
  b, focus, onOpenSpace,
}: { b: BookingView; focus: "plate" | "location"; onOpenSpace?: (id: string) => void }) => {
  const name = b.customerName || b.user?.name;
  const phone = b.contactNumber || b.user?.phone;
  const space = b.parkingSpace;

  const timeline = (() => {
    if (b.phase === "parked") {
      return (
        <>
          <Clock className="w-3.5 h-3.5" />
          Parked since {fmtDateTime(b.parkedSince)} ({fmtDuration(minutesSince(b.parkedSince))})
          {b.isPass
            ? ` · pass valid till ${fmtDateTime(b.passEnd)}`
            : b.sessionEndAt && ` · ends ${fmtDateTime(b.sessionEndAt)}`}
        </>
      );
    }
    if (b.phase === "upcoming") {
      return (
        <>
          <CalendarClock className="w-3.5 h-3.5" />
          {b.isPass
            ? `Pass valid till ${fmtDateTime(b.passEnd)}`
            : `${fmtDateTime(b.startTime)} → ${b.endTime ? fmtDateTime(b.endTime) : "open-ended"}`}
        </>
      );
    }
    return (
      <>
        <Clock className="w-3.5 h-3.5" />
        {fmtDateTime(b.startedAt || b.startTime)} → {fmtDateTime(b.completedAt || b.cancelledAt || b.endTime)}
      </>
    );
  })();

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4 hover:border-gray-300 transition-colors">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          {focus === "plate" ? (
            <PlateBadge number={b.vehicleNumber} />
          ) : (
            <button
              type="button"
              disabled={!space?._id || !onOpenSpace}
              onClick={() => space?._id && onOpenSpace?.(space._id)}
              className="group text-left disabled:cursor-default"
            >
              <span className="flex items-center gap-1.5 font-semibold text-gray-900 group-enabled:group-hover:text-red-600">
                <MapPin className="w-4 h-4 text-gray-400 shrink-0" />
                {space?.title || "Parking space removed"}
                {space?._id && onOpenSpace && <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />}
              </span>
              <span className="flex items-center gap-2 ml-5 mt-0.5">
                <span className="text-xs text-gray-500">{addressLine(space?.address)}</span>
                <IdBadge id={space?.parkingId} />
              </span>
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Pill tone={bookingTone(b)}>{b.status}</Pill>
          {b.overstayMinutes > 0 && <Pill tone="red">Overstay {fmtDuration(b.overstayMinutes)}</Pill>}
          {b.isPass && <Pill tone="purple">{b.passType || "pass"}{b.passEntries ? ` · ${b.passEntries} entries` : ""}</Pill>}
        </div>
      </div>

      <div className="mt-2 text-sm text-gray-700 flex flex-wrap items-center gap-x-4 gap-y-1">
        {/* in the vehicle view the card header already shows the vehicle, so only repeat it per-plate */}
        {focus === "plate" && (
          <span>
            {[VEHICLE_TYPE_LABEL[b.vehicleType || ""] || b.vehicleType, b.vehicleModel].filter(Boolean).join(" · ") || "Vehicle details not provided"}
          </span>
        )}
        {(name || phone) && (
          <span className="flex items-center gap-1.5">
            {name}
            {phone && (
              <a href={`tel:${phone}`} className="inline-flex items-center gap-1 text-blue-600 hover:underline">
                <Phone className="w-3 h-3" />{phone}
              </a>
            )}
          </span>
        )}
      </div>

      <p className="mt-2 text-xs text-gray-500 flex items-center gap-1.5">{timeline}</p>

      <div className="mt-3 pt-3 border-t border-gray-100 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-gray-500">
        <Pill tone={paymentTone(b.paymentStatus)}>{b.paymentStatus || "unknown"}</Pill>
        {b.paymentMethod && <span className="capitalize">{b.paymentMethod}</span>}
        {b.bookingType === "walkin" && <span>Walk-in</span>}
        {b.durationType && !b.isPass && <span className="capitalize">{b.durationType}</span>}
        <span className="ml-auto font-semibold text-gray-800">
          ₹{Number(b.totalPrice || 0).toLocaleString("en-IN")}
          {b.lateFee ? <span className="text-red-600 font-medium"> (+₹{b.lateFee} late fee)</span> : null}
        </span>
      </div>
      {b.user?.email && (
        <p className="mt-1 text-[11px] text-gray-400 truncate">
          Booked from account {b.user.name && b.user.name !== name ? `${b.user.name} · ` : ""}{b.user.email}
        </p>
      )}
    </div>
  );
};

// ─── Vehicle search results ───────────────────────────────────────────────────

const STATUS_HEADLINE = {
  parked: { tone: "green", label: "Parked right now" },
  booked: { tone: "blue", label: "Has an upcoming booking" },
  idle: { tone: "gray", label: "Not currently parked" },
} as const;

const VehicleCard = ({ v, onOpenSpace }: { v: VehicleResult; onOpenSpace: (id: string) => void }) => {
  const [showAllHistory, setShowAllHistory] = useState(false);
  const headline = STATUS_HEADLINE[v.currentStatus];
  const history = showAllHistory ? v.past : v.past.slice(0, HISTORY_PREVIEW);

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
      <div className="p-5 flex flex-wrap items-center justify-between gap-4 border-b border-gray-100">
        <div className="flex flex-wrap items-center gap-4">
          <PlateBadge number={v.vehicleNumber} large />
          <div>
            <Pill tone={headline.tone}>{headline.label}</Pill>
            <p className="text-sm text-gray-600 mt-1.5">
              {[VEHICLE_TYPE_LABEL[v.vehicleType || ""] || v.vehicleType, v.vehicleModel].filter(Boolean).join(" · ") || "Vehicle details not provided"}
              {v.chassisNumber ? ` · Chassis ${v.chassisNumber}` : ""}
            </p>
          </div>
        </div>
        <dl className="flex gap-6 text-center">
          {[
            ["Bookings", v.totalBookings],
            ["Locations", v.uniqueLocations],
            ["Completed", v.completedBookings],
            ["Cancelled", v.cancelledBookings],
          ].map(([label, value]) => (
            <div key={label as string}>
              <dd className="text-xl font-bold text-gray-900 tabular-nums">{value}</dd>
              <dt className="text-[11px] uppercase tracking-wide text-gray-500">{label}</dt>
            </div>
          ))}
        </dl>
      </div>

      <div className="p-5 space-y-6 bg-gray-50/60">
        {v.parked.length > 0 && (
          <section>
            <h4 className="flex items-center gap-2 text-sm font-bold text-emerald-700 mb-2">
              <span className="relative flex h-2.5 w-2.5"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" /><span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" /></span>
              Currently parked
            </h4>
            <div className="space-y-2">{v.parked.map((b) => <BookingCard key={b._id} b={b} focus="location" onOpenSpace={onOpenSpace} />)}</div>
          </section>
        )}

        {v.upcoming.length > 0 && (
          <section>
            <h4 className="text-sm font-bold text-blue-700 mb-2">Current &amp; upcoming bookings ({v.upcoming.length})</h4>
            <div className="space-y-2">{v.upcoming.map((b) => <BookingCard key={b._id} b={b} focus="location" onOpenSpace={onOpenSpace} />)}</div>
          </section>
        )}

        <section>
          <h4 className="text-sm font-bold text-gray-700 mb-2">Parking history ({v.past.length})</h4>
          {v.past.length === 0 ? (
            <p className="text-sm text-gray-500">No past bookings recorded for this vehicle.</p>
          ) : (
            <>
              <div className="space-y-2">{history.map((b) => <BookingCard key={b._id} b={b} focus="location" onOpenSpace={onOpenSpace} />)}</div>
              {v.past.length > HISTORY_PREVIEW && (
                <button onClick={() => setShowAllHistory((s) => !s)} className="mt-3 text-sm font-semibold text-red-600 hover:text-red-800">
                  {showAllHistory ? "Show less" : `Show all ${v.past.length} past bookings`}
                </button>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
};

// ─── Live parking: location card + detail drawer ──────────────────────────────

const SpaceCard = ({ s, onOpen }: { s: SpaceRow; onOpen: () => void }) => {
  const busy = s.currentlyParked > 0;
  const barTone = s.occupancyPercent >= 90 ? "bg-red-500" : s.occupancyPercent >= 60 ? "bg-amber-500" : "bg-emerald-500";

  return (
    <button
      onClick={onOpen}
      className="text-left bg-white rounded-xl border border-gray-200 shadow-sm p-5 hover:shadow-md hover:border-red-200 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-semibold text-gray-900 truncate">{s.title}</h3>
          <p className="text-xs text-gray-500 flex items-center gap-1 mt-0.5 truncate">
            <MapPin className="w-3 h-3 shrink-0" />{addressLine(s.address)}
          </p>
          <div className="mt-1.5"><IdBadge id={s.parkingId} /></div>
        </div>
        {s.isDeleted ? <Pill tone="red">Deleted</Pill> : s.isOnline === false ? <Pill tone="gray">Offline</Pill> : null}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className={`rounded-lg px-3 py-2 ${busy ? "bg-emerald-50" : "bg-gray-50"}`}>
          <p className={`text-2xl font-bold tabular-nums ${busy ? "text-emerald-700" : "text-gray-400"}`}>{s.currentlyParked}</p>
          <p className="text-[11px] uppercase tracking-wide text-gray-500">Parked now</p>
        </div>
        <div className={`rounded-lg px-3 py-2 ${s.upcomingBookings ? "bg-blue-50" : "bg-gray-50"}`}>
          <p className={`text-2xl font-bold tabular-nums ${s.upcomingBookings ? "text-blue-700" : "text-gray-400"}`}>{s.upcomingBookings}</p>
          <p className="text-[11px] uppercase tracking-wide text-gray-500">Open bookings</p>
        </div>
      </div>

      <div className="mt-4">
        <div className="flex justify-between text-xs text-gray-500 mb-1">
          <span>Occupancy</span>
          <span>{s.currentlyParked} / {s.totalSpots ?? "?"} spots · {s.occupancyPercent}%</span>
        </div>
        <div className="h-1.5 rounded-full bg-gray-100 overflow-hidden">
          <div className={`h-full rounded-full ${barTone}`} style={{ width: `${s.occupancyPercent}%` }} />
        </div>
      </div>
    </button>
  );
};

const SpaceDrawer = ({ spaceId, onClose }: { spaceId: string; onClose: () => void }) => {
  const [data, setData] = useState<SpaceDetailResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const req = ++latest.current;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<SpaceDetailResponse>(`/admin/parking-occupancy/${spaceId}`);
      if (req === latest.current) setData(res.data);
    } catch (e) {
      if (req === latest.current) setError(errorMessage(e, "Failed to load this parking space"));
    } finally {
      if (req === latest.current) setLoading(false);
    }
  }, [spaceId]);

  useEffect(() => { setData(null); load(); }, [load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const space = data?.space;

  // Portalled to <body>: the admin shell is wrapped in `zoom: 90%`, which offsets position:fixed children.
  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Parking space details">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <aside className="relative w-full max-w-2xl h-full bg-gray-50 shadow-2xl overflow-y-auto">
        <header className="sticky top-0 z-10 bg-white border-b border-gray-200 px-6 py-4 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-gray-900 truncate">{space?.title || "Parking space"}</h2>
              <IdBadge id={space?.parkingId} size="md" />
            </div>
            {space && <p className="text-sm text-gray-500 truncate">{addressLine(space.address)}</p>}
            {space?.owner && (
              <p className="text-xs text-gray-500 mt-0.5">
                Owner: {space.owner.name || "—"}
                {space.owner.phone && <a href={`tel:${space.owner.phone}`} className="ml-2 text-blue-600 hover:underline">{space.owner.phone}</a>}
              </p>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button onClick={load} disabled={loading} title="Refresh" className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 disabled:opacity-50">
              <RefreshCw className={`w-5 h-5 ${loading ? "animate-spin" : ""}`} />
            </button>
            <button onClick={onClose} title="Close (Esc)" className="p-2 rounded-lg text-gray-500 hover:bg-gray-100">
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        <div className="p-6 space-y-6">
          {error && <ErrorBanner message={error} onRetry={load} />}
          {loading && !data && <Spinner label="Loading vehicles…" />}

          {data && space && (
            <>
              <div className="grid grid-cols-3 gap-3">
                {[
                  ["Parked now", data.parked.length, "text-emerald-700"],
                  ["Open bookings", data.upcoming.length, "text-blue-700"],
                  ["Occupancy", `${space.occupancyPercent}%`, "text-gray-900"],
                ].map(([label, value, color]) => (
                  <div key={label as string} className="bg-white rounded-lg border border-gray-200 px-4 py-3">
                    <p className={`text-2xl font-bold tabular-nums ${color}`}>{value}</p>
                    <p className="text-[11px] uppercase tracking-wide text-gray-500">{label}</p>
                  </div>
                ))}
              </div>

              <section>
                <h3 className="flex items-center gap-2 text-sm font-bold text-emerald-700 mb-2">
                  <Car className="w-4 h-4" /> Parked now ({data.parked.length})
                </h3>
                {data.parked.length === 0 ? (
                  <div className="bg-white rounded-lg border border-dashed border-gray-300"><EmptyState title="No vehicles parked here right now" /></div>
                ) : (
                  <div className="space-y-2">{data.parked.map((b) => <BookingCard key={b._id} b={b} focus="plate" />)}</div>
                )}
              </section>

              <section>
                <h3 className="flex items-center gap-2 text-sm font-bold text-blue-700 mb-2">
                  <CalendarClock className="w-4 h-4" /> Current &amp; upcoming bookings ({data.upcoming.length})
                </h3>
                {data.upcoming.length === 0 ? (
                  <div className="bg-white rounded-lg border border-dashed border-gray-300"><EmptyState title="No open bookings" hint="Bookings that are confirmed but not checked in yet appear here." /></div>
                ) : (
                  <div className="space-y-2">{data.upcoming.map((b) => <BookingCard key={b._id} b={b} focus="plate" />)}</div>
                )}
              </section>
            </>
          )}
        </div>
      </aside>
    </div>,
    document.body
  );
};

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function VehicleTracker({ initialQuery }: { initialQuery?: string } = {}) {
  // vehicle search
  const [plateInput, setPlateInput] = useState(() => {
    const fromStorage = sessionStorage.getItem("vehicle_tracker_query");
    if (fromStorage) {
      sessionStorage.removeItem("vehicle_tracker_query");
      return fromStorage;
    }
    const params = new URLSearchParams(window.location.search);
    return params.get("plate") || params.get("vehicle") || initialQuery || "";
  });
  const [plateError, setPlateError] = useState<string | null>(null);
  const [searchResult, setSearchResult] = useState<SearchResponse | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const searchReq = useRef(0);

  // live parking
  const [spaceQuery, setSpaceQuery] = useState("");
  const [debouncedSpaceQuery, setDebouncedSpaceQuery] = useState("");
  const [onlyOccupied, setOnlyOccupied] = useState(false);
  const [page, setPage] = useState(1);
  const [occupancy, setOccupancy] = useState<OccupancyResponse | null>(null);
  const [loadingOccupancy, setLoadingOccupancy] = useState(true);
  const [occupancyError, setOccupancyError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const occupancyReq = useRef(0);

  const [openSpaceId, setOpenSpaceId] = useState<string | null>(null);

  const executeSearch = useCallback(async (plate: string) => {
    const normalized = normalizePlate(plate);
    if (normalized.length < MIN_QUERY_LENGTH) {
      setPlateError(`Enter at least ${MIN_QUERY_LENGTH} letters or digits of the vehicle number.`);
      return;
    }
    setPlateError(null);
    setSearchError(null);
    setSearching(true);
    const req = ++searchReq.current;
    try {
      const res = await api.get<SearchResponse>("/admin/vehicles/search", { params: { q: normalized } });
      if (req === searchReq.current) setSearchResult(res.data);
    } catch (err) {
      if (req === searchReq.current) {
        setSearchResult(null);
        setSearchError(errorMessage(err, "Vehicle search failed"));
      }
    } finally {
      if (req === searchReq.current) setSearching(false);
    }
  }, []);

  const runSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    executeSearch(plateInput);
  };

  useEffect(() => {
    if (plateInput && normalizePlate(plateInput).length >= MIN_QUERY_LENGTH) {
      executeSearch(plateInput);
    }
  }, [executeSearch]);

  const clearSearch = () => {
    searchReq.current++; // drop any in-flight response
    setPlateInput("");
    setPlateError(null);
    setSearchError(null);
    setSearchResult(null);
    setSearching(false);
  };

  const loadOccupancy = useCallback(async () => {
    const req = ++occupancyReq.current;
    setLoadingOccupancy(true);
    setOccupancyError(null);
    try {
      const res = await api.get<OccupancyResponse>("/admin/parking-occupancy", {
        params: { q: debouncedSpaceQuery || undefined, occupied: onlyOccupied || undefined, page, limit: PAGE_SIZE },
      });
      if (req === occupancyReq.current) {
        setOccupancy(res.data);
        setUpdatedAt(new Date());
      }
    } catch (err) {
      if (req === occupancyReq.current) setOccupancyError(errorMessage(err, "Failed to load parking spaces"));
    } finally {
      if (req === occupancyReq.current) setLoadingOccupancy(false);
    }
  }, [debouncedSpaceQuery, onlyOccupied, page]);

  // debounce the location text filter, and go back to page 1 whenever a filter changes
  useEffect(() => {
    const t = setTimeout(() => { setDebouncedSpaceQuery(spaceQuery.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [spaceQuery]);
  useEffect(() => { setPage(1); }, [onlyOccupied]);

  useEffect(() => { loadOccupancy(); }, [loadOccupancy]);

  const showingSearch = searching || !!searchResult || !!searchError;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Vehicle Tracker</h2>
          <p className="text-sm text-slate-500">Live vehicle lookup, booking logs, and parking lot occupancy tracking.</p>
        </div>
        {updatedAt && (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600 self-start sm:self-auto">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            Updated {updatedAt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
          </div>
        )}
      </div>

      {/* Compact Live Summary on Top */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <StatTile
          label="Vehicles Parked Now"
          value={occupancy?.summary.currentlyParked ?? "—"}
          icon={<Car className="w-4.5 h-4.5" />}
          tone="from-emerald-500 to-emerald-700"
        />
        <StatTile
          label="Open Bookings"
          value={occupancy?.summary.upcomingBookings ?? "—"}
          icon={<CalendarClock className="w-4.5 h-4.5" />}
          tone="from-blue-500 to-blue-700"
        />
        <StatTile
          label="Locations with Vehicles"
          value={occupancy?.summary.spacesWithVehicles ?? "—"}
          icon={<SquareParking className="w-4.5 h-4.5" />}
          tone="from-red-600 to-rose-700"
        />
      </div>

      {/* Dual Search Controls Side-by-Side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Left: Search by Vehicle Number */}
        <form onSubmit={runSearch} className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <label htmlFor="plate-search" className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Car className="w-4 h-4 text-red-600" />
                Search by Vehicle Number
              </label>
              {showingSearch && (
                <button
                  type="button"
                  onClick={clearSearch}
                  className="text-xs font-semibold text-red-600 hover:text-red-800 transition-colors cursor-pointer"
                >
                  Clear Search
                </button>
              )}
            </div>

            <div className="relative">
              <Car className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                id="plate-search"
                value={plateInput}
                onChange={(e) => { setPlateInput(e.target.value.toUpperCase()); if (plateError) setPlateError(null); }}
                maxLength={15}
                autoComplete="off"
                spellCheck={false}
                placeholder="e.g. MH12AB1234 or partial"
                className="w-full pl-10 pr-24 py-2.5 border border-slate-300 rounded-xl font-mono text-base uppercase tracking-wider placeholder:normal-case placeholder:tracking-normal placeholder:font-sans placeholder:text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent transition-all"
              />
              {plateInput && (
                <button
                  type="button"
                  onClick={clearSearch}
                  title="Clear"
                  className="absolute right-20 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                type="submit"
                disabled={searching}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-red-600 to-rose-700 text-white text-xs font-semibold shadow-xs hover:shadow disabled:opacity-60 transition-all cursor-pointer"
              >
                {searching ? <LoaderCircle className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                Find
              </button>
            </div>
          </div>

          <p className={`mt-2.5 text-[11px] ${plateError ? "text-red-600 font-medium" : "text-slate-400"}`}>
            {plateError || "Partial vehicle numbers work (min 3 chars). Spaces and dashes are ignored."}
          </p>
        </form>

        {/* Right: Search by Name, State, Pincode, Parking ID */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <label htmlFor="space-search" className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <MapPin className="w-4 h-4 text-rose-600" />
                Search by Name, State, Pin Code, ID
              </label>
              <button
                onClick={loadOccupancy}
                disabled={loadingOccupancy}
                title="Reload occupancy"
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-red-600 transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingOccupancy ? "animate-spin" : ""}`} />
                Refresh
              </button>
            </div>

            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                id="space-search"
                value={spaceQuery}
                onChange={(e) => setSpaceQuery(e.target.value)}
                placeholder="Search by name, city, state, pin, or PYV-XXXXXX…"
                className="w-full pl-10 pr-9 py-2.5 border border-slate-300 rounded-xl text-sm placeholder:text-slate-400 focus:ring-2 focus:ring-red-500 focus:border-transparent transition-all"
              />
              {spaceQuery && (
                <button
                  type="button"
                  onClick={() => setSpaceQuery("")}
                  title="Clear"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <div className="mt-2.5 flex items-center justify-between text-xs">
            <label className="inline-flex items-center gap-2 font-medium text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyOccupied}
                onChange={(e) => setOnlyOccupied(e.target.checked)}
                className="rounded border-slate-300 text-red-600 focus:ring-red-500 cursor-pointer"
              />
              Only occupied locations
            </label>
            {occupancy && (
              <span className="text-[11px] text-slate-400">
                {occupancy.total} {occupancy.total === 1 ? "location" : "locations"} found
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Search results or Live Parking Content */}
      {showingSearch ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200/90 shadow-xs">
            <p className="text-sm text-slate-600">
              {searching
                ? "Searching…"
                : searchResult && (
                    <>
                      <span className="font-semibold text-slate-900">{searchResult.total}</span>{" "}
                      {searchResult.total === 1 ? "vehicle matches" : "vehicles match"}{" "}
                      <span className="font-mono font-bold text-red-600 px-2 py-0.5 rounded bg-red-50">{searchResult.normalizedQuery}</span>
                    </>
                  )}
            </p>
            <button onClick={clearSearch} className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 hover:text-red-800 bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-lg transition-colors cursor-pointer">
              ← Back to live parking
            </button>
          </div>

          {searchError && <ErrorBanner message={searchError} onRetry={() => runSearch()} />}
          {searching && !searchResult && <Spinner label="Looking up vehicle…" />}

          {searchResult?.truncated && (
            <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-4 py-3 text-sm">
              <TriangleAlert className="w-4 h-4 shrink-0" />
              Too many matches — showing the most recent only. Type more of the number to narrow it down.
            </div>
          )}

          {searchResult && searchResult.total === 0 && (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-8">
              <EmptyState
                title="No vehicle found"
                hint="No booking has ever been made with this number. Check for typos, or try fewer characters."
              />
            </div>
          )}

          {searchResult?.vehicles.map((v) => (
            <VehicleCard key={v.vehicleNumber} v={v} onOpenSpace={setOpenSpaceId} />
          ))}
        </div>
      ) : (
        <div className="space-y-5">
          {occupancyError && <ErrorBanner message={occupancyError} onRetry={loadOccupancy} />}
          {loadingOccupancy && !occupancy && <Spinner label="Loading parking spaces…" />}

          {occupancy && (
            <>
              <div className="flex items-center justify-between">
                <p className="text-xs sm:text-sm font-medium text-slate-500">
                  <span className="font-bold text-slate-900">{occupancy.total}</span> {occupancy.total === 1 ? "Location" : "Locations"} available · Busiest first · Click any card to inspect all parked vehicles
                </p>
              </div>

              {occupancy.spaces.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200/90 p-8">
                  <EmptyState title="No parking spaces match" hint="Try adjusting or clearing your filters." />
                </div>
              ) : (
                <div className={`grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 transition-opacity ${loadingOccupancy ? "opacity-60" : ""}`}>
                  {occupancy.spaces.map((s) => <SpaceCard key={s._id} s={s} onOpen={() => setOpenSpaceId(s._id)} />)}
                </div>
              )}

              {occupancy.pages > 1 && (
                <div className="flex items-center justify-center gap-3 pt-4">
                  <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 disabled:opacity-40 shadow-xs cursor-pointer">
                    <ChevronLeft className="w-4 h-4" /> Prev
                  </button>
                  <span className="text-xs font-medium text-slate-500">Page {occupancy.page} of {occupancy.pages}</span>
                  <button disabled={page >= occupancy.pages} onClick={() => setPage((p) => p + 1)} className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 disabled:opacity-40 shadow-xs cursor-pointer">
                    Next <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {openSpaceId && <SpaceDrawer spaceId={openSpaceId} onClose={() => setOpenSpaceId(null)} />}
    </div>
  );
}
