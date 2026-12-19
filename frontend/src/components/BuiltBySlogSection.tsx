import { useTranslation } from "react-i18next";
import {
  ArrowUpRight,
  BusFront,
  ScanLine,
  ShieldCheck,
  MapPin,
  Award,
  Cpu,
  Sparkles,
} from "lucide-react";
import slogLogo from "../assest/slog_logo.png";

const SLOG_URL = "https://www.slogsolutions.com/";

/**
 * "Built by Slog Solutions" — tells visitors who designs, builds and operates
 * ParkYourVehicles. Uses the same visual language as PublicLanding (crimson
 * #E01E42 accents, heavy type, 2px borders, large radii) on a dark card so it
 * reads as a distinct "about the makers" moment on the page.
 */
export default function BuiltBySlogSection() {
  const { t } = useTranslation();

  const stats = [
    { value: "50+", label: t("publicHome.slogStatProjects", "Platforms delivered") },
    { value: "ISO", label: t("publicHome.slogStatIso", "Certified company") },
    { value: "15k+", label: t("publicHome.slogStatLearners", "People trained") },
  ];

  const mobilityWork = [
    {
      icon: BusFront,
      title: t("publicHome.slogWork1Title", "Smart transit"),
      desc: t(
        "publicHome.slogWork1Desc",
        "Real-time bus tracking and fleet management for Uttarakhand (UBTMS)."
      ),
    },
    {
      icon: ScanLine,
      title: t("publicHome.slogWork2Title", "AI vehicle recognition"),
      desc: t(
        "publicHome.slogWork2Desc",
        "Number-plate recognition and automated gate access for secure campuses (VAMS)."
      ),
    },
    {
      icon: ShieldCheck,
      title: t("publicHome.slogWork3Title", "Security-first engineering"),
      desc: t(
        "publicHome.slogWork3Desc",
        "Systems built for government and defence, with responsible data handling."
      ),
    },
  ];

  const pillars = [
    t("publicHome.slogPillarTech", "Technology"),
    t("publicHome.slogPillarAi", "AI & Vision"),
    t("publicHome.slogPillarMobility", "Smart Mobility"),
    t("publicHome.slogPillarDefence", "Defence"),
  ];

  return (
    <section
      id="built-by-slog"
      className="w-full py-24 sm:py-28 lg:py-32 px-6 sm:px-10 lg:px-16 xl:px-20 border-t border-[#E5E5E7]/80 dark:border-slate-800"
    >
      <div className="relative max-w-[1360px] mx-auto rounded-[32px] bg-[#111215] dark:bg-slate-900 border-2 border-[#111215] dark:border-slate-800 overflow-hidden shadow-xl shadow-black/10">
        {/* Ambient glows: crimson (ParkYourVehicles) meets blue (Slog) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-40 -left-32 w-[520px] h-[520px] rounded-full bg-[#E01E42]/25 blur-[120px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-48 -right-24 w-[560px] h-[560px] rounded-full bg-[#2B73BA]/25 blur-[130px]"
        />
        {/* Faint parking-bay grid texture */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              "linear-gradient(to right, #fff 2px, transparent 2px), linear-gradient(to bottom, #fff 2px, transparent 2px)",
            backgroundSize: "88px 140px",
          }}
        />

        <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 p-6 sm:p-14 lg:p-[72px]">
          {/* ── Left: story ── */}
          <div className="lg:col-span-7 flex flex-col gap-8">
            <div className="flex flex-col gap-4">
              <span className="inline-flex items-center gap-2 self-start text-[13px] font-black tracking-[0.2em] text-[#FF4D6A] uppercase">
                <Sparkles className="w-4 h-4 stroke-[2.5]" />
                {t("publicHome.slogEyebrow", "THE TEAM BEHIND THE WHEEL")}
              </span>
              <h2 className="text-3xl sm:text-5xl lg:text-[56px] font-black text-white leading-[1.06] tracking-tight">
                {t("publicHome.slogTitleLine1", "Built and operated by")}
                <br />
                <span className="bg-gradient-to-r from-[#FF4D6A] via-[#FF7A8E] to-[#6FA8DC] bg-clip-text text-transparent">
                  {t("publicHome.slogTitleLine2", "Slog Solutions.")}
                </span>
              </h2>
              <p className="text-[16px] sm:text-[18px] font-medium text-white/75 leading-relaxed max-w-[620px]">
                {t(
                  "publicHome.slogSubtitle",
                  "ParkYourVehicles is designed, engineered and run by Slog Solutions Pvt. Ltd., a technology company from Dehradun that builds digital platforms, AI systems and smart-transit solutions for institutions, government and defence."
                )}
              </p>
            </div>

            {/* Pillars */}
            <div className="flex flex-wrap gap-2.5">
              {pillars.map((p) => (
                <span
                  key={p}
                  className="h-9 px-4 rounded-full bg-white/[0.06] border border-white/15 text-[13px] font-black text-white/90 inline-flex items-center tracking-wide"
                >
                  {p}
                </span>
              ))}
            </div>

            {/* Stats */}
            <div className="grid grid-cols-3 gap-3 sm:gap-5 pt-8 border-t border-white/10">
              {stats.map((s) => (
                <div key={s.label} className="flex flex-col gap-1.5">
                  <span className="text-[30px] sm:text-[44px] font-black text-white leading-none tracking-tight">
                    {s.value}
                  </span>
                  <span className="text-[12px] sm:text-[14px] font-bold text-white/60 leading-snug">
                    {s.label}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <a
                href={SLOG_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="h-[58px] px-8 rounded-[14px] bg-[#E01E42] hover:bg-[#c91839] active:scale-[0.99] text-white font-black text-[16px] tracking-wide inline-flex items-center gap-3 transition-all shadow-lg shadow-[#E01E42]/30"
              >
                <span>{t("publicHome.slogCta", "Meet Slog Solutions")}</span>
                <ArrowUpRight className="w-5 h-5 stroke-[2.5]" />
              </a>
              <span className="inline-flex items-center gap-2 text-[14px] font-bold text-white/60">
                <MapPin className="w-4 h-4 text-[#FF4D6A] stroke-[2.5]" />
                {t("publicHome.slogHq", "Headquartered in Dehradun, Uttarakhand")}
              </span>
            </div>
          </div>

          {/* ── Right: "operated by" identity card ── */}
          <div className="lg:col-span-5 flex">
            <div className="w-full rounded-[26px] bg-white dark:bg-slate-950 border-2 border-white dark:border-slate-800 p-6 sm:p-9 flex flex-col gap-7 shadow-2xl shadow-black/30">
              {/* Header: logos joined */}
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex-shrink-0 h-[46px] w-[42px] rounded-[12px] bg-[#E01E42] flex items-center justify-center text-white text-[26px] font-black shadow-sm">
                    P
                  </div>
                  <span className="text-[20px] font-black text-[#C4C7C5] dark:text-slate-600">×</span>
                  <img
                    src={slogLogo}
                    alt="Slog Solutions"
                    className="h-[26px] sm:h-[30px] w-auto flex-shrink-0 object-contain select-none"
                    loading="lazy"
                  />
                </div>
                <span className="hidden sm:inline-flex flex-shrink-0 items-center gap-1.5 h-8 px-3 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-[11px] font-black text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">
                  <Award className="w-3.5 h-3.5 stroke-[2.5]" />
                  {t("publicHome.slogVerified", "Official")}
                </span>
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-[11px] font-black text-[#64666C] dark:text-slate-400 uppercase tracking-[0.18em]">
                  {t("publicHome.slogOperatedBy", "A product of")}
                </span>
                <span className="text-[22px] sm:text-[24px] font-black text-[#111215] dark:text-white tracking-tight">
                  {t("publicHome.footerCompanyName", "Slog Solutions Pvt. Ltd.")}
                </span>
              </div>

              <div className="flex flex-col gap-3">
                <span className="inline-flex items-center gap-2 text-[12px] font-black text-[#E01E42] uppercase tracking-[0.16em]">
                  <Cpu className="w-4 h-4 stroke-[2.5]" />
                  {t("publicHome.slogMobilityHeading", "Mobility experience we bring")}
                </span>
                {mobilityWork.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.title}
                      className="flex items-start gap-4 p-4 rounded-2xl bg-[#F8F9FA] dark:bg-slate-900 border-2 border-[#E5E5E7] dark:border-slate-800 hover:border-[#E01E42]/40 hover:bg-[#FFF8F9] dark:hover:bg-slate-800/60 transition-colors"
                    >
                      <div className="w-11 h-11 rounded-xl bg-white dark:bg-slate-800 border border-[#E01E42]/20 dark:border-rose-900/40 flex items-center justify-center text-[#E01E42] flex-shrink-0 shadow-sm">
                        <Icon className="w-5 h-5 stroke-[2.3]" />
                      </div>
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <h3 className="text-[16px] font-black text-[#111215] dark:text-white tracking-tight">
                          {item.title}
                        </h3>
                        <p className="text-[13px] font-medium text-[#575D64] dark:text-slate-400 leading-relaxed">
                          {item.desc}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
