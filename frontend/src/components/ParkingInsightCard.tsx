import React from "react";
import { useNavigate } from "react-router-dom";

type Tone = "good" | "warn" | "bad" | "info";

interface StatItem { label: string; value: string; sub?: string; tone?: Tone }
interface BarItem { label: string; value: number; highlight?: boolean }
interface SplitSide { label: string; pct: number; count?: number }
export interface ParkingListItem {
  id: string;
  title: string;
  address?: string;
  free: number;
  capacity: number;
  vehicleText?: string;
  tone?: Tone;
  viewPath?: string;
  routeUrl?: string;
}

type Block =
  | { kind: "stats"; items: StatItem[] }
  | { kind: "bars"; title?: string; unit?: string; items: BarItem[] }
  | { kind: "split"; title?: string; a: SplitSide; b: SplitSide }
  | { kind: "chips"; title?: string; items: string[] }
  | { kind: "parkings"; title?: string; items: ParkingListItem[] }
  | { kind: "tip"; text: string };

export interface InsightCard {
  type: "parking_insight";
  intent: string;
  title: string;
  subtitle?: string;
  status?: { tone: Tone; label: string; value: string; sub?: string };
  blocks: Block[];
  actions?: { viewPath?: string; routeUrl?: string };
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

const ParkingsBlock: React.FC<{
  title?: string;
  items: ParkingListItem[];
  onNavigate: (path: string) => void;
}> = ({ title, items, onNavigate }) => (
  <div className="flex flex-col gap-2 w-full min-w-0">
    {title && <SectionTitle>{title}</SectionTitle>}
    {items.map((p) => {
      const t = TONES[p.tone || (p.free > 0 ? "good" : "bad")];
      return (
        <div
          key={p.id}
          className="rounded-xl p-2.5 bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-700 flex flex-col gap-1.5 w-full min-w-0 overflow-hidden"
        >
          <div className="flex items-start justify-between gap-2 w-full min-w-0">
            <div className="min-w-0 flex-1">
              <div className="text-[12.5px] font-bold text-slate-800 dark:text-slate-100 leading-snug break-words">
                {p.title}
              </div>
              {p.address && (
                <div className="text-[10.5px] text-slate-500 dark:text-slate-400 leading-snug break-words line-clamp-2 mt-0.5">
                  📍 {p.address}
                </div>
              )}
            </div>
            <span
              className="shrink-0 px-2 py-0.5 rounded-full text-[10.5px] font-bold whitespace-nowrap"
              style={{ background: t.bg, color: t.fg }}
            >
              {p.free > 0 ? `${p.free} free` : "Full"}
            </span>
          </div>

          {p.vehicleText && (
            <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300 break-words">
              {p.vehicleText}
            </div>
          )}

          {(p.viewPath || p.routeUrl) && (
            <div className="flex items-center gap-1.5 pt-0.5 w-full min-w-0">
              {p.viewPath && (
                <button
                  type="button"
                  onClick={() => onNavigate(p.viewPath!)}
                  className="flex-1 min-w-0 py-1.5 px-2 rounded-lg text-[11px] font-bold text-white cursor-pointer transition-opacity hover:opacity-90 whitespace-nowrap"
                  style={{ background: "#E01E42", border: "none" }}
                >
                  View &amp; Book
                </button>
              )}
              {p.routeUrl && (
                <a
                  href={p.routeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 py-1.5 px-2.5 rounded-lg text-[11px] font-bold border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 no-underline text-center whitespace-nowrap"
                >
                  🧭 Route
                </a>
              )}
            </div>
          )}
        </div>
      );
    })}
  </div>
);

const ParkingInsightCard: React.FC<{ card: InsightCard }> = ({ card }) => {
  const tone = card.status ? TONES[card.status.tone] : null;
  let navFn: ((path: string) => void) | null = null;
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    const navigate = useNavigate();
    navFn = (path: string) => navigate(path);
  } catch {
    navFn = (path: string) => {
      if (typeof window !== "undefined") window.location.href = path;
    };
  }

  return (
    <div className="flex flex-col gap-2.5 w-full max-w-full min-w-0 overflow-hidden">
      <div>
        <div className="text-[13px] font-extrabold text-slate-800 dark:text-slate-100">🅿️ {card.title}</div>
        {card.subtitle && <div className="text-[11px] text-slate-400 mt-0.5">{card.subtitle}</div>}
      </div>

      {card.status && tone && (
        <div className="rounded-xl px-3 py-2.5" style={{ background: tone.bg }}>
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide" style={{ color: tone.fg }}>
            <span className="inline-block w-1.5 h-1.5 rounded-full" style={{ background: tone.dot }} />
            {card.status.label}
          </div>
          <div className="text-xl font-black leading-tight mt-0.5" style={{ color: tone.fg }}>
            {card.status.value}
          </div>
          {card.status.sub && <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{card.status.sub}</div>}
        </div>
      )}

      {card.blocks.map((b, i) => {
        switch (b.kind) {
          case "stats": return <StatsBlock key={i} items={b.items} />;
          case "bars": return <BarsBlock key={i} title={b.title} unit={b.unit} items={b.items} />;
          case "split": return <SplitBlock key={i} title={b.title} a={b.a} b={b.b} />;
          case "chips": return <ChipsBlock key={i} title={b.title} items={b.items} />;
          case "parkings": return <ParkingsBlock key={i} title={b.title} items={b.items} onNavigate={navFn!} />;
          case "tip":
            return (
              <div key={i} className="rounded-xl px-3 py-2 text-[12px] font-medium bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300">
                💡 {b.text}
              </div>
            );
          default: return null;
        }
      })}

      {card.actions && (card.actions.viewPath || card.actions.routeUrl) && (
        <div className="flex items-center gap-2 pt-0.5">
          {card.actions.viewPath && (
            <button
              type="button"
              onClick={() => navFn!(card.actions!.viewPath!)}
              className="flex-1 py-1.5 px-3 rounded-xl text-[11.5px] font-bold text-white cursor-pointer transition-opacity hover:opacity-90"
              style={{ background: "#E01E42", border: "none" }}
            >
              View &amp; Book
            </button>
          )}
          {card.actions.routeUrl && (
            <a
              href={card.actions.routeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="py-1.5 px-3 rounded-xl text-[11.5px] font-bold border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 no-underline text-center"
            >
              🧭 Get Route
            </a>
          )}
        </div>
      )}

      {card.footer && <div className="text-[10px] text-slate-400 leading-snug">{card.footer}</div>}
    </div>
  );
};

export default ParkingInsightCard;
