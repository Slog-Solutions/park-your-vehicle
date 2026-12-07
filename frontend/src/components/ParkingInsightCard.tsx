import React from "react";
import { AlertTriangle, ArrowRight, BarChart3, Bike, Car, Clock, Lightbulb, MapPin, ParkingSquare } from "lucide-react";
import { formatAiMarkdown } from "./common/MarkdownRenderer";

type Tone = "good" | "warn" | "bad" | "info";

interface StatItem { label: string; value: string; sub?: string; tone?: Tone }
interface BarItem { label: string; value: number; highlight?: boolean }
interface SplitSide { label: string; pct: number; count?: number }

type Block =
  | { kind: "stats"; items: StatItem[] }
  | { kind: "bars"; title?: string; unit?: string; items: BarItem[] }
  | { kind: "split"; title?: string; a: SplitSide; b: SplitSide }
  | { kind: "chips"; title?: string; items: string[] }
  | { kind: "tip"; text: string };

export interface VehicleCategoryAvailability {
  vehicle_type: string;
  vehicle_code: string;
  vehicle_label: string;
  total_slots: number;
  occupied_slots: number;
  available_slots: number;
  availability_status: string;
}

export interface SearchResultItem {
  parking_id: string;
  mongo_id: string;
  parking_name: string;
  city?: string | null;
  address?: string | null;
  vehicle_type?: string | null;
  vehicle_code?: string | null;
  total_slots: number;
  occupied_slots: number;
  available_slots: number;
  amenities?: string[];
  pink_parking?: boolean;
  hourly_rate?: number | null;
}

export interface VenueInfoCardData {
  parking_id: string;
  mongo_id: string;
  parking_name: string;
  address: string;
  total_capacity: number;
  operating_hours: string;
  supported_categories: Array<{
    vehicle_type: string;
    vehicle_code: string;
    vehicle_label: string;
    capacity: number;
    hourly_rate?: string | null;
    day_rate?: string | null;
    weekly_pass?: string | null;
    monthly_pass?: string | null;
  }>;
  amenities: string[];
  restrictions: string[];
  discount_percent?: number;
  late_fee_per_hour?: number | null;
  rating?: number | null;
}

export interface ComparisonItem {
  parking_id: string;
  mongo_id: string;
  parking_name: string;
  city?: string | null;
  vehicle_type?: string | null;
  vehicle_code?: string | null;
  supported: boolean;
  total_slots: number;
  occupied_slots: number;
  available_slots: number;
  hourly_rate?: string | null;
  amenities?: string[];
  amenity_labels?: string[];
  pink_parking?: boolean;
  is_best_overall?: boolean;
}

export interface ChatUiAction {
  action: "select_vehicle_for_search" | "select_vehicle_for_prediction" | "select_venue_for_prediction";
  vehicleType?: string;
  parkingId?: string;
  parkingName?: string;
  searchType?: string;
  searchId?: string;
}

export interface InsightCard {
  type:
    | "parking_insight"
    | "vehicle_availability_card"
    | "parking_search_results_card"
    | "vehicle_choice_card"
    | "venue_choice_card"
    | "venue_information_card"
    | "parking_comparison_card"
    | "booking_handoff_card"
    | "booking_guidance_card"
    | "future_prediction_card";
  intent: string;
  title: string;
  subtitle?: string;
  search_id?: string;
  options?: Array<{
    label: string;
    value: string;
    vehicle_type?: string;
    parking_id?: string;
    parking_name?: string;
    sub?: string;
  }>;
  status?: { tone: Tone; label?: string; value: string; sub?: string };
  blocks?: Block[];
  forecast_for?: string;
  summary?: string;
  limitation?: string | null;
  mongo_id?: string;
  parking_id?: string;
  handoff_url?: string;
  cta_label?: string;
  steps?: string[];
  vehicle_type?: string | null;
  vehicle_code?: string | null;
  total_slots?: number;
  occupied_slots?: number;
  available_slots?: number;
  availability_status?: string;
  categories?: VehicleCategoryAvailability[];
  results?: SearchResultItem[];
  venue_info?: VenueInfoCardData;
  comparison?: ComparisonItem[];
  recommendation?: string | null;
  as_of?: string;
  follow_up_prompt?: string;
  footer?: string;
}

const TONES: Record<Tone, { bg: string; fg: string; dot: string }> = {
  good: { bg: "rgba(34,197,94,0.12)", fg: "#16a34a", dot: "#22c55e" },
  warn: { bg: "rgba(245,158,11,0.14)", fg: "#d97706", dot: "#f59e0b" },
  bad: { bg: "rgba(239,68,68,0.12)", fg: "#dc2626", dot: "#ef4444" },
  info: { bg: "rgba(224,30,66,0.10)", fg: "#E01E42", dot: "#E01E42" },
};

const SectionTitle: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1.5">
    {children}
  </div>
);

const StatsBlock: React.FC<{ items: StatItem[] }> = ({ items }) => (
  <div
    className="grid gap-2"
    style={{ gridTemplateColumns: `repeat(${Math.min(items.length, 3)}, minmax(0, 1fr))` }}
  >
    {items.map((it, i) => (
      <div
        key={i}
        className="rounded-xl px-2.5 py-2 bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-700"
      >
        <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{it.label}</div>
        <div
          className="text-[15px] font-extrabold leading-tight mt-0.5"
          style={{ color: it.tone ? TONES[it.tone].fg : undefined }}
        >
          {it.value}
        </div>
        {it.sub && <div className="text-[10px] text-slate-400 mt-0.5">{it.sub}</div>}
      </div>
    ))}
  </div>
);

const BarsBlock: React.FC<{ title?: string; unit?: string; items: BarItem[] }> = ({ title, unit, items }) => {
  const max = Math.max(1, ...items.map((i) => i.value));
  const cap = unit === "%" ? 100 : max;
  return (
    <div>
      {title && <SectionTitle>{title}</SectionTitle>}
      <div className="flex items-end gap-[3px]" style={{ height: 64 }}>
        {items.map((it, i) => {
          const h = Math.max(3, Math.round((it.value / cap) * 100));
          return (
            <div
              key={i}
              className="flex-1 rounded-t-[3px]"
              title={`${it.label}: ${it.value}${unit || ""}`}
              style={{
                height: `${h}%`,
                background: it.highlight ? "#E01E42" : "rgba(148,163,184,0.45)",
              }}
            />
          );
        })}
      </div>
      <div className="flex gap-[3px] mt-1">
        {items.map((it, i) => (
          <div
            key={i}
            className="flex-1 text-center text-slate-400"
            style={{ fontSize: 8, fontWeight: it.highlight ? 800 : 500, color: it.highlight ? "#E01E42" : undefined }}
          >
            {items.length > 12 && i % 2 === 1 ? "" : it.label}
          </div>
        ))}
      </div>
    </div>
  );
};

const SplitBlock: React.FC<{ title?: string; a: SplitSide; b: SplitSide }> = ({ title, a, b }) => (
  <div>
    {title && <SectionTitle>{title}</SectionTitle>}
    <div className="flex h-3 rounded-full overflow-hidden bg-slate-100 dark:bg-slate-700">
      <div style={{ width: `${a.pct}%`, background: "#E01E42" }} />
      <div style={{ width: `${b.pct}%`, background: "#64748b" }} />
    </div>
    <div className="flex justify-between mt-1.5 text-[11px] font-semibold">
      <span style={{ color: "#E01E42" }}>
        {a.label} · {a.pct}%
        {a.count !== undefined && <span className="text-slate-400 font-normal"> ({a.count.toLocaleString()})</span>}
      </span>
      <span className="text-slate-500 dark:text-slate-400">
        {b.label} · {b.pct}%
        {b.count !== undefined && <span className="text-slate-400 font-normal"> ({b.count.toLocaleString()})</span>}
      </span>
    </div>
  </div>
);

const ChipsBlock: React.FC<{ title?: string; items: string[] }> = ({ title, items }) => (
  <div>
    {title && <SectionTitle>{title}</SectionTitle>}
    <div className="flex flex-wrap gap-1.5">
      {items.map((c, i) => (
        <span
          key={i}
          className="px-2 py-0.5 rounded-full text-[11px] font-bold"
          style={{ background: "rgba(224,30,66,0.10)", color: "#E01E42" }}
        >
          {c}
        </span>
      ))}
    </div>
  </div>
);

const ParkingInsightCard: React.FC<{
  card: InsightCard;
  onSelectOption?: (value: string, action?: ChatUiAction) => void;
}> = ({ card, onSelectOption }) => {
  const tone = card.status ? TONES[card.status.tone] : null;
  return (
    <div className="flex flex-col gap-3 w-full" style={{ minWidth: 250 }}>
      <div>
        <div className="flex items-center gap-1.5 text-[14px] font-extrabold text-slate-900 dark:text-slate-100">
          <ParkingSquare className="w-4 h-4 text-[#E01E42] shrink-0" aria-hidden="true" />
          <span>{card.title}</span>
        </div>
        {card.subtitle && (
          <div className="text-[12.5px] font-medium text-slate-700 dark:text-slate-300 mt-1 leading-snug">
            {formatAiMarkdown(card.subtitle)}
          </div>
        )}
      </div>

      {card.status && tone && (
        <div className="rounded-xl px-3 py-2.5" style={{ background: tone.bg }}>
          {card.status.label && (
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide" style={{ color: tone.fg }}>
              <span className="inline-block w-1.5 h-1.5 rounded-full" style={{ background: tone.dot }} />
              {card.status.label}
            </div>
          )}
          <div className="text-xl font-black leading-tight mt-0.5" style={{ color: tone.fg }}>
            {card.status.value}
          </div>
          {card.status.sub && <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{card.status.sub}</div>}
        </div>
      )}

      {card.type === "vehicle_availability_card" && !card.categories?.length && card.total_slots !== undefined && (
        <StatsBlock
          items={[
            { label: "Total", value: String(card.total_slots) },
            { label: "Occupied", value: String(card.occupied_slots ?? 0) },
            {
              label: "Available",
              value: String(card.available_slots ?? 0),
              tone: (card.available_slots ?? 0) > 0 ? "good" : "bad",
            },
          ]}
        />
      )}

      {card.type === "vehicle_availability_card" && card.categories && card.categories.length > 0 && (
        <div className="flex flex-col gap-1.5">
          {card.categories.map((cat) => (
            <div
              key={cat.vehicle_type}
              className="flex items-center justify-between rounded-xl px-2.5 py-2 bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-700 text-[11px]"
            >
              <span className="font-bold text-slate-700 dark:text-slate-200">
                {cat.vehicle_label} ({cat.vehicle_code})
              </span>
              <span
                className="font-extrabold"
                style={{ color: cat.available_slots > 0 ? TONES.good.fg : TONES.bad.fg }}
              >
                {cat.available_slots} / {cat.total_slots} free
              </span>
            </div>
          ))}
        </div>
      )}

      {card.type === "parking_search_results_card" && (
        <div className="flex flex-col gap-2">
          {!card.results || card.results.length === 0 ? (
            <div className="rounded-xl px-3 py-2.5 bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-700 text-[11px] text-slate-500">
              No active venues matched this filter right now.
            </div>
          ) : (
            card.results.map((item) => (
              <div
                key={item.mongo_id}
                className="rounded-xl px-3 py-2.5 bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-700 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-[12px] font-bold text-slate-800 dark:text-slate-100 truncate">
                    {item.parking_name}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    {[
                      item.city,
                      item.hourly_rate != null ? `₹${item.hourly_rate}/hr` : null,
                      item.pink_parking ? "Pink Parking" : null,
                      item.amenities?.includes("charging") ? "EV Charging" : null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || item.parking_id}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className="px-2 py-0.5 rounded-full text-[10px] font-extrabold"
                    style={{ background: TONES.good.bg, color: TONES.good.fg }}
                  >
                    {item.available_slots}/{item.total_slots} free
                  </span>
                  <a
                    href={
                      item.vehicle_type
                        ? `/parking-details/${item.mongo_id}?vehicleType=${encodeURIComponent(item.vehicle_type)}`
                        : `/parking-details/${item.mongo_id}`
                    }
                    className="px-2 py-1 rounded-lg bg-[#E01E42] hover:bg-[#c8193a] text-white text-[10px] font-bold transition whitespace-nowrap"
                  >
                    View & Book
                  </a>
                </div>
              </div>
            ))
          )}
          {card.follow_up_prompt && card.results && card.results.length > 0 && (
            <div className="rounded-xl px-3 py-2 bg-rose-50/70 dark:bg-rose-950/20 border border-rose-200/70 dark:border-rose-900/40 text-[11px] font-medium text-slate-700 dark:text-slate-200">
              {card.follow_up_prompt}
            </div>
          )}
        </div>
      )}

      {card.type === "vehicle_choice_card" && card.options && card.options.length > 0 && (
        <div className="grid grid-cols-2 gap-2">
          {card.options.map((opt) => {
            const is2W = opt.vehicle_type === "twoWheeler" || /2|two/i.test(opt.value);
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  const actionPayload: ChatUiAction = {
                    action: card.intent === "future_prediction" ? "select_vehicle_for_prediction" : "select_vehicle_for_search",
                    vehicleType: opt.vehicle_type || (is2W ? "twoWheeler" : "fourWheeler"),
                    searchType: card.intent === "future_prediction" ? "future_prediction" : "parking_recommendations",
                    ...(card.search_id ? { searchId: card.search_id } : {}),
                  };
                  onSelectOption?.(opt.value, actionPayload);
                }}
                className="px-3 py-2.5 rounded-xl bg-rose-50 hover:bg-[#E01E42] text-[#E01E42] hover:text-white border border-rose-200 hover:border-[#E01E42] text-[12px] font-extrabold transition cursor-pointer text-center shadow-xs active:scale-95 inline-flex items-center justify-center gap-1.5"
              >
                {is2W ? <Bike className="w-4 h-4 shrink-0" aria-hidden="true" /> : <Car className="w-4 h-4 shrink-0" aria-hidden="true" />}
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {card.type === "venue_choice_card" && card.options && card.options.length > 0 && (
        <div className="flex flex-col gap-2">
          {card.options.map((opt) => (
            <button
              key={opt.parking_id || opt.value}
              type="button"
              onClick={() => {
                const actionPayload: ChatUiAction = {
                  action: "select_venue_for_prediction",
                  parkingId: opt.parking_id,
                  parkingName: opt.parking_name || opt.label,
                  searchType: "future_prediction",
                  ...(card.search_id ? { searchId: card.search_id } : {}),
                };
                onSelectOption?.(opt.label, actionPayload);
              }}
              className="w-full px-3 py-2.5 rounded-xl bg-rose-50 hover:bg-[#E01E42] text-slate-800 hover:text-white border border-rose-200 hover:border-[#E01E42] text-left transition cursor-pointer shadow-xs active:scale-99 flex items-center justify-between gap-2 group"
            >
              <div className="flex items-center gap-2 min-w-0">
                <MapPin className="w-4 h-4 text-[#E01E42] group-hover:text-white shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-[12px] font-extrabold truncate">{opt.label}</div>
                  {opt.sub && (
                    <div className="text-[10px] text-slate-500 group-hover:text-rose-100 truncate">{opt.sub}</div>
                  )}
                </div>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-[#E01E42] group-hover:text-white shrink-0" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}

      {card.type === "venue_information_card" && card.venue_info && (
        <div className="flex flex-col gap-2.5 text-[11px]">
          <div className="rounded-xl px-3 py-2 bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-700 space-y-1">
            <div><span className="font-bold text-slate-600 dark:text-slate-300">Address:</span> {card.venue_info.address}</div>
            <div><span className="font-bold text-slate-600 dark:text-slate-300">Hours:</span> {card.venue_info.operating_hours}</div>
          </div>
          {card.venue_info.supported_categories.length > 0 && (
            <div className="flex flex-col gap-1.5">
              {card.venue_info.supported_categories.map((c) => (
                <div
                  key={c.vehicle_type}
                  className="flex items-center justify-between rounded-xl px-2.5 py-2 bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-700"
                >
                  <span className="font-bold text-slate-700 dark:text-slate-200">
                    {c.vehicle_label} ({c.vehicle_code}) · {c.capacity} spots
                  </span>
                  <span className="font-extrabold text-[#E01E42]">
                    {c.hourly_rate || "Rate N/A"}
                  </span>
                </div>
              ))}
            </div>
          )}
          {card.venue_info.amenities.length > 0 && (
            <ChipsBlock title="Amenities" items={card.venue_info.amenities} />
          )}
          {card.venue_info.restrictions.length > 0 && (
            <div className="text-[10px] text-slate-500 dark:text-slate-400">
              {card.venue_info.restrictions.join(" · ")}
            </div>
          )}
        </div>
      )}

      {card.type === "parking_comparison_card" && card.comparison && (
        <div className="flex flex-col gap-2">
          {card.comparison.map((item, idx) => {
            const pct = item.total_slots > 0 ? Math.min(100, Math.round((item.occupied_slots / item.total_slots) * 100)) : 0;
            const amenList = item.amenity_labels && item.amenity_labels.length > 0
              ? item.amenity_labels
              : [
                  ...(item.pink_parking ? ["Pink Parking"] : []),
                  ...((item.amenities || []).map((a) => a.replace(/_/g, " "))),
                ];
            return (
              <div
                key={item.mongo_id}
                className={`rounded-xl px-3 py-2.5 border space-y-1.5 ${
                  item.is_best_overall
                    ? "bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/50"
                    : "bg-slate-50 dark:bg-slate-900/60 border-slate-100 dark:border-slate-700"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[12px] font-bold text-slate-800 dark:text-slate-100 truncate">
                      {idx + 1}. {item.parking_name}
                    </span>
                    {item.is_best_overall && (
                      <span
                        className="px-1.5 py-0.5 rounded-full text-[9px] font-extrabold shrink-0"
                        style={{ background: TONES.good.bg, color: TONES.good.fg }}
                      >
                        Best Overall
                      </span>
                    )}
                  </div>
                  <span
                    className="text-[11px] font-extrabold shrink-0"
                    style={{ color: item.available_slots > 0 ? TONES.good.fg : TONES.bad.fg }}
                  >
                    {item.available_slots}/{item.total_slots} free
                  </span>
                </div>
                <div
                  className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden"
                  role="progressbar"
                  aria-valuenow={pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`${item.parking_name} occupancy ${pct}%`}
                >
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${pct}%`, background: pct >= 85 ? "#ef4444" : "#E01E42" }}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] text-slate-600 dark:text-slate-300">
                  <span>
                    <strong>Price:</strong> {item.hourly_rate || "Not listed"}
                  </span>
                  <span>
                    <strong>Amenities:</strong> {amenList.length > 0 ? amenList.join(", ") : "None listed"}
                  </span>
                </div>
              </div>
            );
          })}
          {card.recommendation && (
            <div className="rounded-xl px-3 py-2 bg-rose-50/70 dark:bg-rose-950/20 border border-rose-200/70 dark:border-rose-900/40 text-[11px] font-medium text-slate-700 dark:text-slate-200">
              <strong>Summary:</strong> {card.recommendation}
            </div>
          )}
        </div>
      )}

      {card.type === "vehicle_availability_card" && card.mongo_id && (card.available_slots ?? 0) > 0 && (
        <a
          href={
            card.vehicle_type
              ? `/parking-details/${card.mongo_id}?vehicleType=${encodeURIComponent(card.vehicle_type)}`
              : `/parking-details/${card.mongo_id}`
          }
          className="w-full py-2 px-3 rounded-xl bg-[#E01E42] hover:bg-[#c8193a] text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition"
        >
          <span>Book Now</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </a>
      )}

      {card.type === "booking_guidance_card" && card.steps && (
        <div className="flex flex-col gap-2.5">
          <ol className="list-decimal list-inside space-y-1.5 text-[11.5px] text-slate-700 dark:text-slate-200 leading-relaxed">
            {card.steps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
          {card.handoff_url && (
            <a
              href={card.handoff_url}
              className="w-full py-2 px-3 rounded-xl bg-[#E01E42] hover:bg-[#c8193a] text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition"
            >
              <span>{card.cta_label || "Continue to Booking"}</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          )}
        </div>
      )}

      {card.type === "booking_handoff_card" && card.handoff_url && (
        <div className="flex flex-col gap-2">
          <div className="rounded-xl px-3 py-2 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-700 text-[11px] text-emerald-800 dark:text-emerald-300 font-medium">
            {card.available_slots} of {card.total_slots} slots currently free. Select your date, start time, and duration on the booking page.
          </div>
          <a
            href={card.handoff_url}
            className="w-full py-2 px-3 rounded-xl bg-[#E01E42] hover:bg-[#c8193a] text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition"
          >
            <span>Continue to Booking</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </div>
      )}

      {card.type === "future_prediction_card" && card.summary && (
        <div className="flex flex-col gap-2 text-[12.5px]">
          {card.forecast_for && !card.status?.sub && (
            <div className="text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
              Forecast window: {card.forecast_for}
            </div>
          )}
          <div className="rounded-xl px-3.5 py-3 bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-700 text-slate-800 dark:text-slate-100 leading-relaxed space-y-2">
            {card.summary
              .split(/\r?\n/)
              .map((line) => line.trim())
              .filter(Boolean)
              .map((line, idx) => {
                const isLocation = /nearest parking/i.test(line);
                const isForecast = /expected demand|expected occupancy/i.test(line);
                const isTimeOrPeak = /exact time|rush \/ peak hours/i.test(line);
                const IconComp = isLocation ? MapPin : isForecast ? BarChart3 : isTimeOrPeak ? Clock : null;
                return (
                  <div key={idx} className="flex items-start gap-2">
                    {IconComp && <IconComp className="w-4 h-4 text-[#E01E42] shrink-0 mt-0.5" aria-hidden="true" />}
                    <div className="min-w-0 flex-1">{formatAiMarkdown(line)}</div>
                  </div>
                );
              })}
          </div>
          {card.limitation && (
            <div className="rounded-xl px-3 py-2 bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 text-[11px] font-medium flex items-start gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{card.limitation}</span>
            </div>
          )}
        </div>
      )}

      {(card.blocks || []).map((b, i) => {
        switch (b.kind) {
          case "stats": return <StatsBlock key={i} items={b.items} />;
          case "bars": return <BarsBlock key={i} title={b.title} unit={b.unit} items={b.items} />;
          case "split": return <SplitBlock key={i} title={b.title} a={b.a} b={b.b} />;
          case "chips": return <ChipsBlock key={i} title={b.title} items={b.items} />;
          case "tip":
            return (
              <div key={i} className="rounded-xl px-3 py-2 text-[12px] font-medium bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 flex items-start gap-1.5">
                <Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{b.text}</span>
              </div>
            );
          default: return null;
        }
      })}

      {card.footer && <div className="text-[10px] text-slate-400 leading-snug">{card.footer}</div>}
    </div>
  );
};

export default ParkingInsightCard;
