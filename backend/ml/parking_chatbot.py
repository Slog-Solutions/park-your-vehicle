"""
parking_chatbot.py
==================
FastAPI micro-service + shared inference module for answering natural-language
questions about trained parking spaces using Scikit-Learn ML models & stats.

Start: uvicorn parking_chatbot:app --port 5050
"""

from __future__ import annotations

import json
import math
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

import joblib
import numpy as np
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

BASE_DIR = Path(__file__).parent
MODELS_DIR = BASE_DIR / "models"
IST_TZ = timezone(timedelta(hours=5, minutes=30))

HOUR_LABELS = [
    "12 AM", "1 AM", "2 AM", "3 AM", "4 AM", "5 AM", "6 AM", "7 AM",
    "8 AM", "9 AM", "10 AM", "11 AM", "12 PM", "1 PM", "2 PM", "3 PM",
    "4 PM", "5 PM", "6 PM", "7 PM", "8 PM", "9 PM", "10 PM", "11 PM",
]
DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]

# Generic words ignored during fuzzy parking name matching
STOPWORDS = {
    "parking", "paid", "space", "hub", "center", "centre", "the", "and",
    "for", "in", "at", "of", "on", "is", "are", "how", "what", "when",
    "where", "which", "slots", "slot", "full", "rush", "hours", "hour",
    "peak", "occupancy", "check", "checkin", "checkins", "weekday",
    "weekdays", "weekend", "weekends", "early", "got", "get", "more",
    "no", "number", "2w", "4w", "bike", "car", "two", "four", "wheeler",
}

MODEL_STATS: dict[str, dict] = {}
ML_BUNDLES: dict[str, dict] = {}


def load_all_stats() -> dict[str, dict]:
    stats: dict[str, dict] = {}
    if not MODELS_DIR.exists():
        return stats
    for f in sorted(MODELS_DIR.glob("*_stats.json")):
        try:
            with open(f, encoding="utf-8") as fh:
                s = json.load(fh)
            pid = s["parking_id"]
            stats[pid] = s
        except Exception:
            continue
    return stats


def load_all_ml_bundles() -> dict[str, dict]:
    bundles: dict[str, dict] = {}
    if not MODELS_DIR.exists():
        return bundles
    for f in sorted(MODELS_DIR.glob("*_ml.joblib")):
        pid = f.name.replace("_ml.joblib", "")
        try:
            bundles[pid] = joblib.load(f)
        except Exception:
            continue
    return bundles


def ensure_loaded(force: bool = False):
    global MODEL_STATS, ML_BUNDLES
    if force or not MODEL_STATS:
        MODEL_STATS = load_all_stats()
        if force:
            ML_BUNDLES = {}


def get_ml_bundle(pid: str) -> dict | None:
    """Lazy-load a parking's Scikit-Learn .joblib bundle on first prediction."""
    if pid in ML_BUNDLES:
        return ML_BUNDLES[pid]
    ml_path = MODELS_DIR / f"{pid}_ml.joblib"
    if ml_path.exists():
        try:
            ML_BUNDLES[pid] = joblib.load(ml_path)
            return ML_BUNDLES[pid]
        except Exception:
            return None
    return None


# ── Intent, Day, and Hour Extraction ──────────────────────────────────────────
INTENT_PATTERNS: list[tuple[str, str]] = [
    ("compare_parkings", r"compare (all|every|the|popular)?\s*parkings?\b|comparison.*parkings?\b|\bcompare all\b|all 4|all four|all parking|which parking|sabhi parking|sabse zyada.*parking|busiest parking|list parking"),
    ("slots_full_time",  r"how (early|soon|fast|quickly).*(full|fill)|what (time|hour).*(full|fill|run out|capacity)|by what time.*(full|fill)|when (do|does|will).*(fill up|get full|become full|reach full|full)|reach full capacity|kab (bhar|tak bhar|full)|kitne baje.*full|how early"),
    ("slots_full_check", r"are slots.*full|all (slots|bays|spots) (taken|occupied)|completely booked|zero free spots?|packed right now|poora bhara|filled up right now|is .* full (on|right now|now|currently|abhi)|is it full|slots? (usually |get )?full|will.*full|full right now|full now|full currently|abhi full|available right now|kya slots full|seat full|jagah milegi|full on |full hoga|get 100% full|ever.*full"),
    ("availability",     r"availab|vacan|(free|empty|open|left|remaining) (slot|spot|space|bay)s?|(slot|spot|space|bay)s? (left|free|open|remaining)|how many (slot|spot|space)s?|can i park|get space|space (hai|milega|at|in|to park)|jagah (khali|hai|milegi)|kitni jagah|slots? khali|seats? khali|kitni seats"),
    ("vehicle_split",    r"2\s*w|4\s*w|2.?wheel|4.?wheel|two.?wheel|four.?wheel|\bbikes?\b|scooter|\bcars?\b|vehicle\s*(mix|split|type|ratio|distribut\w*|breakdown|share|percent\w*)|percent\w*\s*(of\s*)?vehicles?|more (2|two|4|four)|zyada (bike|car|2\s*w|4\s*w|2.?wheel|4.?wheel)"),
    ("off_peak",         r"off.?peak|quiet(est)?\s*(hours?|time)|least (busy|crowded|crowd)|almost empty|slow hour|best (time|hour)|avoid rush|\bempty (time|hour)s?|less crowd|khali kab|sabse kam (bheed|rush)"),
    ("busiest_day",      r"busiest day|most crowd.*day|which day.*(rush|crowd|busy|busiest)|highest (booking|check.?in).*day|top booking day|sabse busy (din|day)"),
    ("rush_hours",       r"rush|peak (hour|traffic|rush)|busy hour|busiest hours?|hours.*busiest|pea hour|most crowd|(most|maximum|max|highest) traffic|when.*(busy|busiest|rush)|bheed kab|sabse zyada bheed"),
    ("occupancy",        r"occupan|occupied|\bfilled\b|how busy is\b|is .* busy\b|how crowded|percent.*(full|occupied)|kitna bhara|kitni bheed|bheed kitni|capacity.*used|crowd level"),
    ("weekend_checkins", r"weekend|saturday|sunday|holiday|sat.?sun"),
    ("weekday_checkins", r"weekday|working day|office day|monday|tuesday|wednesday|thursday|friday|mon to fri|daily check.?in|kitne check.?in|how many check.?in"),
    ("avg_duration",     r"how long|how many hours|hours on average|(average|avg).*(stay|hours?|time)|\bstay\b|duration|hours? parked|parking (time|duration)|kitni der|kitne ghante"),
    ("cancellation",     r"cancel|refund rate|how many cancel"),
    ("payment_method",   r"\b(cash|online|upi)\b|payment.*(mode|method)|pay (by|via)|how do.*pay|people pay"),
    ("model_info",       r"ml model|accuracy|trained|retrain|dataset|kitna data|how many rows"),
    ("general_stats",    r"\bstats?\b|overview|summary|tell me about|\binfo\b|\bdetails?\b|\babout\b"),
]


def detect_intent(q: str) -> str:
    ql = q.lower()
    for intent, pattern in INTENT_PATTERNS:
        if re.search(pattern, ql):
            return intent
    return "general_stats"


def extract_target_dow_and_hour(q: str) -> tuple[int | None, int | None, str | None]:
    """Extract optional day-of-week (0..6) and hour (0..23) mentioned in the question."""
    ql = q.lower()
    now_ist = datetime.now(IST_TZ)

    day_label = None
    target_dow = None
    day_map = {
        "monday": 0, "mon": 0,
        "tuesday": 1, "tue": 1, "tues": 1,
        "wednesday": 2, "wed": 2,
        "thursday": 3, "thu": 3, "thurs": 3,
        "friday": 4, "fri": 4,
        "saturday": 5, "sat": 5,
        "sunday": 6, "sun": 6,
    }
    for word, dow in day_map.items():
        if re.search(rf"\b{word}\b", ql):
            target_dow = dow
            day_label = DAY_NAMES[dow]
            break

    if target_dow is None:
        if re.search(r"\b(right now|now|rn|current|currently|today|abhi|aaj)\b", ql):
            target_dow = now_ist.weekday()
            day_label = f"Today ({DAY_NAMES[target_dow]})"
        elif re.search(r"\b(tomorrow|kal)\b", ql):
            target_dow = (now_ist.weekday() + 1) % 7
            day_label = f"Tomorrow ({DAY_NAMES[target_dow]})"
        elif "weekend" in ql:
            target_dow = 5  # Saturday representative
            day_label = "Weekend (Sat–Sun)"
        elif "weekday" in ql:
            target_dow = 2  # Wednesday representative
            day_label = "Weekdays (Mon–Fri)"

    target_hour = None
    m_ampm = re.search(r"\b(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(am|pm)\b", ql)
    if m_ampm:
        hr = int(m_ampm.group(1))
        ampm = m_ampm.group(3)
        if ampm == "pm" and hr != 12:
            hr += 12
        elif ampm == "am" and hr == 12:
            hr = 0
        target_hour = hr
    else:
        m_24 = re.search(r"\b([01]?\d|2[0-3]):([0-5]\d)\b", ql)
        if m_24:
            target_hour = int(m_24.group(1))
        elif re.search(r"\b(right now|now|rn|current|currently|abhi)\b", ql):
            target_hour = now_ist.hour
        elif "morning" in ql or "subah" in ql:
            target_hour = 9
        elif "afternoon" in ql or "dopahar" in ql:
            target_hour = 14
        elif "evening" in ql or "shaam" in ql:
            target_hour = 18
        elif "night" in ql or "raat" in ql:
            target_hour = 21

    return target_dow, target_hour, day_label


def detect_parking(q: str, override: str | None = None, context_pid: str | None = None) -> tuple[str | None, dict | None]:
    """
    Dynamically match any parking in MODEL_STATS (supports the 4 popular parkings
    plus any future parking automatically added by auto_retrain).
    """
    ensure_loaded()
    ql = re.sub(r"[^a-z0-9\s]", " ", q.lower())
    q_tokens = [t for t in ql.split() if t not in STOPWORDS and len(t) >= 3]

    def match_text(text: str) -> tuple[str | None, dict | None]:
        tl = text.lower().strip()
        tl_clean = re.sub(r"\s+", " ", re.sub(r"[^a-z0-9\s]", " ", tl)).strip()
        # 1. Exact parking_id or mongo_id match
        for pid, s in MODEL_STATS.items():
            if pid.lower() in tl or (s.get("mongo_id") and s["mongo_id"].lower() in tl):
                return pid, s

        # 2. Longest alias match across all registered parkings (tie-break by data_rows!)
        best_score = (0, -1)
        best_pid = None
        for pid, s in MODEL_STATS.items():
            candidates = list(s.get("aliases", [])) + [s.get("parking_name", "").lower()]
            data_rows = int(s.get("data_rows", 0))
            for alias in candidates:
                a_clean = re.sub(r"\s+", " ", re.sub(r"[^a-z0-9\s]", " ", alias)).strip()
                if not a_clean:
                    continue
                if re.search(rf"\b{re.escape(a_clean)}\b", tl_clean):
                    score = (len(a_clean) + 50, data_rows)
                    if score > best_score:
                        best_score = score
                        best_pid = pid
                elif len(a_clean) >= 4 and a_clean in tl_clean:
                    score = (len(a_clean) + 20, data_rows)
                    if score > best_score:
                        best_score = score
                        best_pid = pid

        if best_pid:
            return best_pid, MODEL_STATS[best_pid]

        # 3. Token overlap on parking names (tie-break by data_rows)
        best_overlap = (0, -1)
        for pid, s in MODEL_STATS.items():
            name_clean = re.sub(r"[^a-z0-9\s]", " ", s.get("parking_name", "").lower())
            name_tokens = {t for t in name_clean.split() if t not in STOPWORDS and len(t) >= 3}
            if not name_tokens or not q_tokens:
                continue
            overlap = (len(name_tokens.intersection(q_tokens)), int(s.get("data_rows", 0)))
            if overlap[0] > 0 and overlap > best_overlap:
                best_overlap = overlap
                best_pid = pid

        if best_overlap[0] > 0 and best_pid:
            return best_pid, MODEL_STATS[best_pid]

        return None, None

    # Prefer explicit parking in the user's question first
    pid, stats = match_text(q)
    if stats:
        return pid, stats

    # Fallback to explicit override or conversation context
    for candidate in (override, context_pid):
        if candidate:
            if candidate in MODEL_STATS:
                return candidate, MODEL_STATS[candidate]
            pid, stats = match_text(candidate)
            if stats:
                return pid, stats

    return None, None


# ── Live Scikit-Learn Model Inference ─────────────────────────────────────────
def predict_slot_ml(pid: str, stats: dict, dow: int, hour: int) -> dict:
    """Run live Scikit-Learn RandomForest prediction (or fallback to precomputed matrix)."""
    bundle = get_ml_bundle(pid)
    month = datetime.now(IST_TZ).month
    is_wk = 1 if dow >= 5 else 0

    if bundle is not None:
        X = np.array([[
            hour, dow, is_wk, month,
            math.sin(2.0 * math.pi * hour / 24.0),
            math.cos(2.0 * math.pi * hour / 24.0),
        ]])
        occ_pct = float(np.clip(bundle["occ_model"].predict(X)[0], 0, 100))
        exp_chk = float(max(0.0, bundle["chk_model"].predict(X)[0]))
        if bundle["full_model"] is not None:
            full_prob = float(bundle["full_model"].predict_proba(X)[0, 1])
        else:
            full_prob = float(bundle.get("full_constant") or 0)

        Xv = np.array([[hour, dow, is_wk, math.sin(2.0 * math.pi * hour / 24.0), math.cos(2.0 * math.pi * hour / 24.0)]])
        if bundle["veh_model"] is not None:
            prob_2w = float(bundle["veh_model"].predict_proba(Xv)[0, 1])
        else:
            prob_2w = float(bundle.get("veh_constant") or 0.5)

        return {
            "occupancy_pct": round(occ_pct, 1),
            "expected_checkins": round(exp_chk, 1),
            "slot_full_prob_pct": round(full_prob * 100.0, 1),
            "two_wheeler_prob_pct": round(prob_2w * 100.0, 1),
            "source": "sklearn_random_forest",
        }

    cell = stats.get("ml_predictions_matrix", {}).get(str(dow), {}).get(str(hour), {})
    return {
        "occupancy_pct": cell.get("occupancy_pct", 0.0),
        "expected_checkins": cell.get("expected_checkins", 0.0),
        "slot_full_prob_pct": round(cell.get("slot_full_prob", 0.0) * 100.0, 1),
        "two_wheeler_prob_pct": stats["vehicle_split"]["two_wheeler_pct"],
        "source": "empirical_stats",
    }


def _fmt_hour(h: int | None) -> str:
    if h is None:
        return "Rarely fills up"
    return HOUR_LABELS[h] if 0 <= h < 24 else str(h)


def _occupancy_badge(occ_pct: float) -> str:
    if occ_pct >= 90:
        return "🔴 Almost Full / Full"
    if occ_pct >= 75:
        return "🟠 Very Busy (Filling Fast)"
    if occ_pct >= 50:
        return "🟡 Moderate Traffic"
    return "🟢 Easy Availability"


# ── Answer Builders ───────────────────────────────────────────────────────────
def answer_rush_hours(pid: str, s: dict, q: str) -> str:
    h = s["hourly"]
    occ = s["occupancy"]
    bh = h["busiest_hour_label"]
    bh_chk = h["avg_checkins_by_hour"].get(str(h["busiest_hour"]), 0)
    bh_occ = h["avg_occupancy_pct_by_hour"].get(str(h["busiest_hour"]), 0)
    return (
        f"🕐 **Rush & Peak Hours — {s['parking_name']}:**\n"
        f"• **Peak Rush Windows:** {', '.join(h['peak_hours_labels'])}\n"
        f"• **Single Busiest Hour:** **{bh}** (avg **{bh_chk:.1f} check-ins/hr**, ~**{bh_occ}%** occupancy)\n"
        f"• **Busiest Day:** **{s['daily']['busiest_day']}** (avg **{s['daily']['busiest_day_avg']:.0f} check-ins/day**)\n"
        f"• **Slots Fill Up By:** **{occ['slots_full_label']}** on peak days"
    )


def answer_off_peak(pid: str, s: dict, q: str) -> str:
    h = s["hourly"]
    qh = h["quietest_hour_label"]
    qh_occ = h["avg_occupancy_pct_by_hour"].get(str(h["quietest_hour"]), 0)
    # Find best daytime off-peak hours (8 AM - 9 PM with lowest occupancy)
    day_hrs = sorted(range(7, 22), key=lambda hr: h["avg_occupancy_pct_by_hour"].get(str(hr), 0))[:3]
    best_day_labels = [HOUR_LABELS[hr] for hr in sorted(day_hrs)]
    return (
        f"🌙 **Off-Peak / Best Time to Park — {s['parking_name']}:**\n"
        f"• **Quietest Hour Overall:** **{qh}** (~**{qh_occ}%** occupancy)\n"
        f"• **Best Daytime Low-Crowd Hours:** {', '.join(best_day_labels)}\n"
        f"• **Quietest Day:** **{s['daily']['quietest_day']}** (avg **{s['daily']['quietest_day_avg']:.0f} bookings/day**)"
    )


def answer_vehicle_split(pid: str, s: dict, q: str) -> str:
    vs = s["vehicle_split"]
    cap = s["capacity"]
    obs_days = max(1, int(s.get("observed_days", 1)))
    avg_2w_day = vs["two_wheeler_count"] / obs_days
    avg_4w_day = vs["four_wheeler_count"] / obs_days
    more_msg = (
        f"**2-Wheelers (Bikes/Scooters)** come more (**{vs['two_wheeler_pct']}%** vs **{vs['four_wheeler_pct']}%**)"
        if vs["two_wheeler_count"] >= vs["four_wheeler_count"]
        else f"**4-Wheelers (Cars)** come more (**{vs['four_wheeler_pct']}%** vs **{vs['two_wheeler_pct']}%**)"
    )
    return (
        f"🏍️🚗 **Vehicle Distribution — {s['parking_name']}:**\n"
        f"• {more_msg}\n"
        f"• **2-Wheelers (2W):** **{vs['two_wheeler_pct']}%** (~**{avg_2w_day:.0f}/day**, {vs['two_wheeler_count']:,} total)\n"
        f"• **4-Wheelers (4W):** **{vs['four_wheeler_pct']}%** (~**{avg_4w_day:.0f}/day**, {vs['four_wheeler_count']:,} total)\n"
        f"• **Bay Capacity:** {cap['total_2w']} 2W spots & {cap['total_4w']} 4W spots ({cap['total']} total)"
    )


def answer_occupancy(pid: str, s: dict, q: str) -> str:
    dow, hour, day_label = extract_target_dow_and_hour(q)
    occ = s["occupancy"]
    h = s["hourly"]
    cap_total = max(1, int(s["capacity"]["total"]))
    now_ist = datetime.now(IST_TZ)

    # Default to right now (current IST day & hour) when no specific time/day is given
    if hour is None and dow is None:
        d_use = now_ist.weekday()
        h_use = now_ist.hour
        d_txt = f"Right Now ({DAY_NAMES[d_use]})"
    elif hour is not None:
        d_use = dow if dow is not None else now_ist.weekday()
        h_use = hour
        d_txt = day_label or DAY_NAMES[d_use]
    else:
        # Day specified without hour -> show current hour if Today, else that day's peak hour
        d_use = dow
        h_use = now_ist.hour if (day_label and day_label.startswith("Today")) else max(
            range(24), key=lambda hr: s["ml_predictions_matrix"][str(dow)][str(hr)]["occupancy_pct"]
        )
        d_txt = day_label or DAY_NAMES[d_use]

    pred = predict_slot_ml(pid, s, d_use, h_use)
    occ_spots = min(cap_total, round(cap_total * pred["occupancy_pct"] / 100.0))
    free_spots = max(0, cap_total - occ_spots)

    lines = [
        f"📊 **Slots Occupied — {s['parking_name']}:**",
        f"• **{d_txt} at {HOUR_LABELS[h_use]}:** **~{occ_spots} / {cap_total} spots occupied** (**~{free_spots} free**, **{pred['occupancy_pct']}%**) — {_occupancy_badge(pred['occupancy_pct'])}",
    ]
    if re.search(r"\b(peak|typical|average|avg|range)\b", q.lower()):
        lines.append(
            f"• **Typical Range:** Avg **{occ['avg_occupancy_pct']}%** | Weekday Peak **~{occ['peak_weekday_occupancy_pct']}%** | Weekend Peak **~{occ['peak_weekend_occupancy_pct']}%**"
        )
    return "\n".join(lines)


def answer_slots_full_check(pid: str, s: dict, q: str) -> str:
    dow, hour, day_label = extract_target_dow_and_hour(q)
    occ = s["occupancy"]
    now_ist = datetime.now(IST_TZ)

    d_use = dow if dow is not None else now_ist.weekday()
    h_use = hour if hour is not None else now_ist.hour
    pred = predict_slot_ml(pid, s, d_use, h_use)
    time_txt = f"{day_label or DAY_NAMES[d_use]} at {HOUR_LABELS[h_use]}"

    if pred["occupancy_pct"] >= 85 or pred["slot_full_prob_pct"] >= 50:
        status_line = f"⚠️ **Yes — slots are likely FULL or nearly full** at **{time_txt}** (~**{pred['occupancy_pct']}%** occupancy, **{pred['slot_full_prob_pct']}%** chance full)."
    elif pred["occupancy_pct"] >= 65:
        status_line = f"🟡 **Filling fast, limited slots left** at **{time_txt}** (~**{pred['occupancy_pct']}%** occupancy)."
    else:
        status_line = f"✅ **No, slots are usually available** at **{time_txt}** (~**{pred['occupancy_pct']}%** occupancy)."

    wkday_txt = (
        f"Usually fills up by **{occ['slots_full_label_weekday']}**"
        if occ["slots_full_by_hour_weekday"] is not None
        else "Rarely gets 100% full"
    )
    wkend_txt = (
        f"Usually fills up by **{occ['slots_full_label_weekend']}**"
        if occ["slots_full_by_hour_weekend"] is not None
        else "Rarely gets 100% full"
    )

    return (
        f"🅿️ **Slot Availability — {s['parking_name']}:**\n"
        f"{status_line}\n"
        f"• **Weekdays:** {wkday_txt} (peak ~{occ['peak_weekday_occupancy_pct']}%)\n"
        f"• **Weekends:** {wkend_txt} (peak ~{occ['peak_weekend_occupancy_pct']}%)\n"
        f"• **Total Capacity:** {s['capacity']['total']} spots ({s['capacity']['total_2w']} 2W + {s['capacity']['total_4w']} 4W)"
    )


def answer_slots_full_time(pid: str, s: dict, q: str) -> str:
    occ = s["occupancy"]
    wkday = occ["slots_full_label_weekday"]
    wkend = occ["slots_full_label_weekend"]
    peak_label = occ["slots_full_label"]
    tip_hour = occ["slots_full_by_hour_on_peak_day"]

    if tip_hour is not None:
        arrive_before = HOUR_LABELS[max(0, tip_hour - 1)]
        tip_line = f"💡 **Tip:** Book or arrive before **{arrive_before}** on **{s['daily']['busiest_day']}s** to easily get a spot."
    else:
        tip_line = f"💡 **Tip:** Slots rarely hit 100% full here (max peak ~{occ['max_observed_occupancy_pct']}%), though booking before rush hours ({', '.join(s['hourly']['peak_hours_labels'][:2])}) is recommended."

    return (
        f"⏰ **How Early Do Slots Get Full — {s['parking_name']}:**\n"
        f"• **On Peak Days ({s['daily']['busiest_day']}):** Slots cross 85–90%+ full by **{peak_label}**\n"
        f"• **Weekdays (Mon–Fri):** **{wkday}** (peak ~{occ['peak_weekday_occupancy_pct']}%)\n"
        f"• **Weekends (Sat–Sun):** **{wkend}** (peak ~{occ['peak_weekend_occupancy_pct']}%)\n"
        f"• **Days Reaching Full Capacity:** ~**{occ['pct_days_reaching_full']}%** of days\n"
        f"{tip_line}"
    )


def answer_weekday(pid: str, s: dict, q: str) -> str:
    d = s["daily"]
    dow, _, day_label = extract_target_dow_and_hour(q)
    specific_line = ""
    if dow is not None and dow < 5 and day_label and not day_label.startswith("Weekdays"):
        avg_d = d["avg_checkins_by_dow"].get(str(dow), 0)
        specific_line = f"• **{DAY_NAMES[dow]} Average:** **{avg_d:.0f} check-ins/day**\n"

    lines = [
        f"📅 **Weekday Check-ins — {s['parking_name']}:**",
        f"• **Average Weekday Traffic (Mon–Fri):** **{d['weekday_avg']:.0f} check-ins/day** ({d['weekday_total_checkins']:,} total)",
    ]
    if specific_line:
        lines.append(specific_line.rstrip())
    lines.append(
        f"• **Peak Weekday Occupancy:** **~{s['occupancy']['peak_weekday_occupancy_pct']}%** (fills by **{s['occupancy']['slots_full_label_weekday']}**)"
    )
    if re.search(r"\b(weekend|vs|compare)\b", q.lower()):
        lines.append(f"• **Weekend Comparison:** **{d['weekend_avg']:.0f} check-ins/day** (Sat–Sun)")
    return "\n".join(lines)


def answer_weekend(pid: str, s: dict, q: str) -> str:
    d = s["daily"]
    lines = [
        f"🎉 **Weekend Check-ins — {s['parking_name']}:**",
        f"• **Weekend Average (Sat–Sun):** **{d['weekend_avg']:.0f} check-ins/day** ({d['weekend_total_checkins']:,} total)",
        f"• **Peak Weekend Occupancy:** **~{s['occupancy']['peak_weekend_occupancy_pct']}%** (fills by **{s['occupancy']['slots_full_label_weekend']}**)",
    ]
    if re.search(r"\b(weekday|vs|compare)\b", q.lower()):
        lines.append(f"• **Weekday Comparison:** **{d['weekday_avg']:.0f} check-ins/day** (Mon–Fri)")
    return "\n".join(lines)


def answer_busiest_day(pid: str, s: dict, q: str) -> str:
    d = s["daily"]
    return (
        f"📆 **Busiest & Quietest Days — {s['parking_name']}:**\n"
        f"• **Busiest Day:** **{d['busiest_day']}** (avg **{d['busiest_day_avg']:.0f} check-ins/day**)\n"
        f"• **Quietest Day:** **{d['quietest_day']}** (avg **{d['quietest_day_avg']:.0f} check-ins/day**)\n"
        f"• **Weekday vs Weekend:** {d['weekday_avg']:.0f}/day (Mon–Fri) vs {d['weekend_avg']:.0f}/day (Sat–Sun)"
    )


def answer_duration(pid: str, s: dict, q: str) -> str:
    dur = s["duration"]
    return (
        f"⏱️ **Average Stay Duration — {s['parking_name']}:**\n"
        f"• **2-Wheelers:** ~**{dur['avg_2w_minutes']:.0f} min** ({dur['avg_2w_minutes'] / 60:.1f} hrs)\n"
        f"• **4-Wheelers:** ~**{dur['avg_4w_minutes']:.0f} min** ({dur['avg_4w_minutes'] / 60:.1f} hrs)\n"
        f"• **Overall Average:** ~**{dur['avg_overall_minutes']:.0f} min** ({dur['avg_overall_minutes'] / 60:.1f} hrs)"
    )


def answer_cancellation(pid: str, s: dict, q: str) -> str:
    v = s["volume"]
    return (
        f"❌ **Cancellations — {s['parking_name']}:**\n"
        f"• Out of **{v['total_bookings']:,}** bookings, **{v['cancelled']:,}** were cancelled (**{v['cancellation_pct']}%**)\n"
        f"• **Successful Completion Rate:** **{100 - v['cancellation_pct']:.1f}%**"
    )


def answer_payment(pid: str, s: dict, q: str) -> str:
    p = s["payment"]
    return (
        f"💳 **Payment Preferences — {s['parking_name']}:**\n"
        f"• **Online (UPI/Card):** {p['online_count']:,} bookings (**{p['online_pct']}%**)\n"
        f"• **Cash:** {p['cash_count']:,} bookings (**{100 - p['online_pct']:.1f}%**)"
    )


def answer_model_info(pid: str, s: dict, q: str) -> str:
    m = s.get("ml_metrics", {})
    if m.get("trained_with_sklearn"):
        return (
            f"🤖 **ML Model Info — {s['parking_name']}:**\n"
            f"• **Algorithm:** {m['algorithm']}\n"
            f"• **Trained On:** **{s['data_rows']:,} bookings** ({s['observed_days']} days, {m['hourly_observations']:,} hourly slots)\n"
            f"• **Occupancy R² Score:** **{m['occupancy_r2']}** | **MAE:** ±**{m['occupancy_mae_pct']}%**\n"
            f"• **Slot-Full Classifier Accuracy:** **{m['slot_full_accuracy'] * 100:.1f}%**\n"
            f"• **Last Retrained:** {s['trained_at'][:19].replace('T', ' ')} UTC (auto-updates on every new booking)"
        )
    return (
        f"🤖 **Model Info — {s['parking_name']}:**\n"
        f"• **Trained On:** **{s['data_rows']:,} bookings** (empirical stats mode until ≥20 bookings accumulate)\n"
        f"• **Last Updated:** {s['trained_at'][:19].replace('T', ' ')} UTC"
    )


def answer_general(pid: str, s: dict, q: str) -> str:
    d = s["daily"]
    h = s["hourly"]
    vs = s["vehicle_split"]
    occ = s["occupancy"]
    return (
        f"🅿️ **Parking Intelligence — {s['parking_name']} (`{pid}`):**\n"
        f"• **Rush / Peak Hours:** {', '.join(h['peak_hours_labels'])} (busiest: **{h['busiest_hour_label']}**)\n"
        f"• **Occupancy:** avg **{occ['avg_occupancy_pct']}%**, peak weekday **~{occ['peak_weekday_occupancy_pct']}%**, peak weekend **~{occ['peak_weekend_occupancy_pct']}%**\n"
        f"• **Slots Full By:** **{occ['slots_full_label']}** (Weekdays: {occ['slots_full_label_weekday']} | Weekends: {occ['slots_full_label_weekend']})\n"
        f"• **Vehicle Mix:** **{vs['two_wheeler_pct']}% 2W** vs **{vs['four_wheeler_pct']}% 4W** ({vs['dominant_vehicle']} lead)\n"
        f"• **Check-ins:** **{d['weekday_avg']:.0f}/day** (weekdays) | **{d['weekend_avg']:.0f}/day** (weekends) | Busiest: **{d['busiest_day']}**\n"
        f"• **Based On:** {s['data_rows']:,} bookings (updated {s['trained_at'][:10]})"
    )


def answer_compare_all(q: str) -> str:
    """Compare the popular / trained parkings when user asks across parkings."""
    ensure_loaded()
    # Prioritize the 4 main parkings if present
    featured_ids = ["PYV-APG9YB", "PYV-LWNKZK", "PYV-J4CLNR", "PYV-YDWLV3"]
    selected = [MODEL_STATS[pid] for pid in featured_ids if pid in MODEL_STATS]
    if not selected:
        selected = sorted(MODEL_STATS.values(), key=lambda x: x["data_rows"], reverse=True)[:5]

    lines = ["📊 **Comparison Across Popular Parkings:**"]
    for s in selected:
        vs = s["vehicle_split"]
        occ = s["occupancy"]
        lines.append(
            f"• **{s['parking_name']}**: Rush **{', '.join(s['hourly']['peak_hours_labels'][:4])}** | "
            f"Fills by **{occ['slots_full_label']}** | "
            f"**{vs['two_wheeler_pct']}% 2W / {vs['four_wheeler_pct']}% 4W** | "
            f"Weekdays **{s['daily']['weekday_avg']:.0f}/day**"
        )
    lines.append("\nAsk me about any specific parking (e.g. *'rush hours for Slog Parking'* or *'are slots full at Walia Parking?'*)!")
    return "\n".join(lines)


INTENT_HANDLERS = {
    "rush_hours": answer_rush_hours,
    "off_peak": answer_off_peak,
    "vehicle_split": answer_vehicle_split,
    "occupancy": answer_occupancy,
    "slots_full_check": answer_slots_full_check,
    "availability": answer_slots_full_check,
    "slots_full_time": answer_slots_full_time,
    "weekday_checkins": answer_weekday,
    "weekend_checkins": answer_weekend,
    "busiest_day": answer_busiest_day,
    "avg_duration": answer_duration,
    "cancellation": answer_cancellation,
    "payment_method": answer_payment,
    "model_info": answer_model_info,
    "general_stats": answer_general,
}


def answer_question(question: str, parking_name: str | None = None, context_parking_id: str | None = None) -> dict:
    """Core Q&A entry point used by both FastAPI and CLI fallback."""
    ensure_loaded()
    intent = detect_intent(question)

    if intent == "compare_parkings":
        return {
            "answer": answer_compare_all(question),
            "parking_id": None,
            "intent": intent,
            "confidence": "high",
        }

    pid, stats = detect_parking(question, parking_name, context_parking_id)
    if not stats:
        featured = [
            MODEL_STATS[p]["parking_name"]
            for p in ["PYV-APG9YB", "PYV-LWNKZK", "PYV-J4CLNR", "PYV-YDWLV3"]
            if p in MODEL_STATS
        ]
        other_cnt = max(0, len(MODEL_STATS) - len(featured))
        names_list = featured if featured else [s["parking_name"] for s in list(MODEL_STATS.values())[:6]]
        extra = f"\n_(+ {other_cnt} more parkings tracked automatically as bookings arrive)_" if other_cnt > 0 else ""
        return {
            "answer": (
                "🅿️ I have parking insights for these popular parkings:\n"
                + "\n".join(f"• **{n}**" for n in names_list)
                + extra
                + "\n\nPlease mention which parking you're asking about (e.g., *Tapkeshwar*, *Walia*, *Aakash*, or *Slog Parking*)!"
            ),
            "parking_id": None,
            "intent": intent,
            "confidence": "medium",
        }

    handler = INTENT_HANDLERS.get(intent, answer_general)
    answer = handler(pid, stats, question)
    card = None
    try:
        from chat_cards import build_card
        card = build_card(intent, pid, stats, question)
    except Exception:
        card = None  # text answer is always the safe fallback
    return {
        "answer": answer,
        "parking_id": pid,
        "intent": intent,
        "confidence": "high",
        "card": card,
    }


# ── FastAPI App ───────────────────────────────────────────────────────────────
app = FastAPI(title="Parking ML Insights Chatbot", version="2.0")
app.add_middleware(
    CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"]
)


@app.on_event("startup")
async def startup():
    ensure_loaded(force=True)
    # Warm every ML bundle in the background so the first chat question is instant
    import threading
    threading.Thread(target=lambda: [get_ml_bundle(x) for x in list(MODEL_STATS)], daemon=True).start()
    print(f"Loaded ML stats for {len(MODEL_STATS)} parkings: {list(MODEL_STATS.keys())[:10]}")


class AskRequest(BaseModel):
    question: str
    parking_name: Optional[str] = None
    context_parking_id: Optional[str] = None


class AskResponse(BaseModel):
    answer: str
    parking_id: Optional[str]
    intent: str
    confidence: str
    card: Optional[dict] = None


@app.post("/ask", response_model=AskResponse)
async def ask(req: AskRequest):
    res = answer_question(req.question, req.parking_name, req.context_parking_id)
    return AskResponse(**res)


@app.get("/parkings")
async def list_parkings():
    ensure_loaded()
    return {
        "count": len(MODEL_STATS),
        "parkings": [
            {
                "parking_id": s["parking_id"],
                "parking_name": s["parking_name"],
                "data_rows": s["data_rows"],
                "trained_at": s["trained_at"],
                "sklearn": s.get("ml_metrics", {}).get("trained_with_sklearn", False),
            }
            for s in MODEL_STATS.values()
        ],
    }


@app.get("/health")
async def health():
    ensure_loaded()
    return {
        "status": "ok",
        "parkings_count": len(MODEL_STATS),
        "parkings_loaded": list(MODEL_STATS.keys()),
    }


@app.post("/reload")
async def reload_models():
    ensure_loaded(force=True)
    return {"reloaded_count": len(MODEL_STATS), "reloaded": list(MODEL_STATS.keys())}
