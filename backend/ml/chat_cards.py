"""
chat_cards.py
=============
Turns trained parking stats + live ML predictions into a *structured* card
payload that the chat widget renders as a proper UI (headline, stat tiles,
hourly chart, split bar, tip) instead of a wall of bullet text.

Card schema (all fields optional except title/blocks):
{
  "type": "parking_insight", "intent": str,
  "title": str, "subtitle": str,
  "status": {"tone": "good|warn|bad|info", "label": str, "value": str, "sub": str},
  "blocks": [
    {"kind": "stats",  "items": [{"label","value","sub"?,"tone"?}]},
    {"kind": "bars",   "title", "unit", "items": [{"label","value","highlight"?}]},
    {"kind": "split",  "title", "a": {"label","pct","count"?}, "b": {...}},
    {"kind": "chips",  "title", "items": [str]},
    {"kind": "tip",    "text": str}
  ],
  "footer": str
}
"""

from __future__ import annotations

from datetime import datetime


def _tone_for_occ(occ: float) -> tuple[str, str]:
    if occ >= 90:
        return "bad", "Almost full"
    if occ >= 75:
        return "warn", "Filling fast"
    if occ >= 50:
        return "info", "Moderate"
    return "good", "Easy availability"


def _hourly_bars(s: dict, hl_hours: set[int], series: str = "avg_occupancy_pct_by_hour") -> dict:
    data = s["hourly"][series]
    items = []
    for hr in range(6, 24):
        items.append({
            "label": _short_hour(hr),
            "value": round(float(data.get(str(hr), 0)), 1),
            "highlight": hr in hl_hours,
        })
    return {"kind": "bars", "title": "Typical occupancy by hour", "unit": "%", "items": items}


def _short_hour(hr: int) -> str:
    h12 = hr % 12 or 12
    return f"{h12}{'a' if hr < 12 else 'p'}"


def _footer(s: dict) -> str:
    return f"Based on {s['data_rows']:,} bookings · updated {s['trained_at'][:10]}"


def _base(intent: str, s: dict, pid: str, title: str) -> dict:
    return {
        "type": "parking_insight",
        "intent": intent,
        "title": title,
        "subtitle": f"{s['parking_name']} · {pid}",
        "blocks": [],
        "footer": _footer(s),
    }


def build_card(intent: str, pid: str, s: dict, q: str) -> dict | None:
    from parking_chatbot import (  # lazy: avoids circular import at module load
        DAY_NAMES, HOUR_LABELS, extract_target_dow_and_hour, predict_slot_ml,
    )

    h, d, occ, vs, cap = s["hourly"], s["daily"], s["occupancy"], s["vehicle_split"], s["capacity"]
    peak_hours = set(h.get("peak_hours", []))
    now = datetime.now(__import__("parking_chatbot").IST_TZ)

    # ── Availability / slots full right now or at a given time ───────────────
    if intent in ("slots_full_check", "availability"):
        dow, hour, day_label = extract_target_dow_and_hour(q)
        d_use = dow if dow is not None else now.weekday()
        h_use = hour if hour is not None else now.hour
        pred = predict_slot_ml(pid, s, d_use, h_use)
        o = pred["occupancy_pct"]
        tone, label = _tone_for_occ(o)
        total = cap["total"] or 0
        free = max(0, round(total * (1 - o / 100.0))) if total else None
        when = f"{day_label or DAY_NAMES[d_use]}, {HOUR_LABELS[h_use]}"
        c = _base(intent, s, pid, "Slot availability")
        c["status"] = {
            "tone": tone, "label": label,
            "value": f"~{free} of {total} free" if free is not None else f"{o:.0f}% occupied",
            "sub": f"{when} · ML estimate",
        }
        c["blocks"] = [
            {"kind": "stats", "items": [
                {"label": "Occupancy", "value": f"{o:.0f}%", "tone": tone},
                {"label": "Chance full", "value": f"{pred['slot_full_prob_pct']:.0f}%"},
                {"label": "Check-ins/hr", "value": f"{pred['expected_checkins']:.0f}"},
            ]},
            {"kind": "stats", "items": [
                {"label": "Weekdays fill by", "value": occ["slots_full_label_weekday"] if occ["slots_full_by_hour_weekday"] is not None else "Rarely", "sub": f"peak ~{occ['peak_weekday_occupancy_pct']:.0f}%"},
                {"label": "Weekends fill by", "value": occ["slots_full_label_weekend"] if occ["slots_full_by_hour_weekend"] is not None else "Rarely", "sub": f"peak ~{occ['peak_weekend_occupancy_pct']:.0f}%"},
            ]},
            _hourly_bars(s, {h_use}),
            {"kind": "stats", "items": [
                {"label": "Capacity", "value": f"{cap['total']}", "sub": f"{cap['total_2w']} 2W · {cap['total_4w']} 4W"},
            ]},
        ]
        c["footer"] = "Estimate from the ML model, not a live sensor count · " + _footer(s)
        return c

    if intent == "rush_hours":
        c = _base(intent, s, pid, "Rush & peak hours")
        bh = h["busiest_hour"]
        c["status"] = {
            "tone": "warn", "label": "Busiest hour", "value": h["busiest_hour_label"],
            "sub": f"{h['avg_checkins_by_hour'].get(str(bh), 0):.1f} check-ins/hr · ~{h['avg_occupancy_pct_by_hour'].get(str(bh), 0):.0f}% occupied",
        }
        c["blocks"] = [
            {"kind": "chips", "title": "Peak windows", "items": h["peak_hours_labels"]},
            _hourly_bars(s, peak_hours),
            {"kind": "stats", "items": [
                {"label": "Busiest day", "value": d["busiest_day"], "sub": f"{d['busiest_day_avg']:.0f} check-ins/day"},
                {"label": "Fills by", "value": occ["slots_full_label"], "sub": "on peak days"},
            ]},
        ]
        return c

    if intent == "off_peak":
        qh = h["quietest_hour"]
        day_hrs = sorted(range(7, 22), key=lambda hr: h["avg_occupancy_pct_by_hour"].get(str(hr), 0))[:3]
        c = _base(intent, s, pid, "Best time to park")
        c["status"] = {
            "tone": "good", "label": "Quietest hour", "value": h["quietest_hour_label"],
            "sub": f"~{h['avg_occupancy_pct_by_hour'].get(str(qh), 0):.0f}% occupied",
        }
        c["blocks"] = [
            {"kind": "chips", "title": "Best daytime hours", "items": [HOUR_LABELS[x] for x in sorted(day_hrs)]},
            _hourly_bars(s, set(day_hrs)),
            {"kind": "stats", "items": [
                {"label": "Quietest day", "value": d["quietest_day"], "sub": f"{d['quietest_day_avg']:.0f} bookings/day"},
            ]},
        ]
        return c

    if intent == "vehicle_split":
        lead = "2-Wheelers" if vs["two_wheeler_count"] >= vs["four_wheeler_count"] else "4-Wheelers"
        c = _base(intent, s, pid, "2W vs 4W mix")
        c["status"] = {
            "tone": "info", "label": "Most common", "value": lead,
            "sub": f"{max(vs['two_wheeler_pct'], vs['four_wheeler_pct']):.1f}% of bookings",
        }
        c["blocks"] = [
            {"kind": "split", "title": "Share of bookings",
             "a": {"label": "2W", "pct": vs["two_wheeler_pct"], "count": vs["two_wheeler_count"]},
             "b": {"label": "4W", "pct": vs["four_wheeler_pct"], "count": vs["four_wheeler_count"]}},
            {"kind": "stats", "items": [
                {"label": "2W bays", "value": str(cap["total_2w"])},
                {"label": "4W bays", "value": str(cap["total_4w"])},
                {"label": "Total", "value": str(cap["total"])},
            ]},
        ]
        return c

    if intent == "occupancy":
        dow, hour, day_label = extract_target_dow_and_hour(q)
        c = _base(intent, s, pid, "Occupancy")
        if hour is not None:
            d_use = dow if dow is not None else now.weekday()
            pred = predict_slot_ml(pid, s, d_use, hour)
            tone, label = _tone_for_occ(pred["occupancy_pct"])
            c["status"] = {"tone": tone, "label": label, "value": f"{pred['occupancy_pct']:.0f}% occupied",
                           "sub": f"{day_label or DAY_NAMES[d_use]}, {HOUR_LABELS[hour]} · ML estimate"}
            hl = {hour}
        else:
            tone, label = _tone_for_occ(occ["avg_occupancy_pct"])
            c["status"] = {"tone": "info", "label": "Average occupancy", "value": f"{occ['avg_occupancy_pct']:.0f}%",
                           "sub": f"max observed {occ['max_observed_occupancy_pct']:.0f}%"}
            hl = peak_hours
        c["blocks"] = [
            {"kind": "stats", "items": [
                {"label": "Weekday peak", "value": f"{occ['peak_weekday_occupancy_pct']:.0f}%"},
                {"label": "Weekend peak", "value": f"{occ['peak_weekend_occupancy_pct']:.0f}%"},
                {"label": "Days hitting full", "value": f"{occ['pct_days_reaching_full']:.0f}%"},
            ]},
            _hourly_bars(s, hl),
        ]
        return c

    if intent == "slots_full_time":
        tip_hour = occ["slots_full_by_hour_on_peak_day"]
        c = _base(intent, s, pid, "How early slots fill")
        c["status"] = {
            "tone": "warn" if tip_hour is not None else "good",
            "label": f"Peak day ({d['busiest_day']})",
            "value": occ["slots_full_label"] if tip_hour is not None else "Rarely full",
            "sub": f"{occ['pct_days_reaching_full']:.0f}% of days reach full",
        }
        c["blocks"] = [
            {"kind": "stats", "items": [
                {"label": "Weekdays", "value": occ["slots_full_label_weekday"] if occ["slots_full_by_hour_weekday"] is not None else "Rarely", "sub": f"peak ~{occ['peak_weekday_occupancy_pct']:.0f}%"},
                {"label": "Weekends", "value": occ["slots_full_label_weekend"] if occ["slots_full_by_hour_weekend"] is not None else "Rarely", "sub": f"peak ~{occ['peak_weekend_occupancy_pct']:.0f}%"},
            ]},
            _hourly_bars(s, {tip_hour} if tip_hour is not None else peak_hours),
        ]
        if tip_hour is not None:
            c["blocks"].append({"kind": "tip", "text": f"Arrive before {HOUR_LABELS[max(0, tip_hour - 1)]} on {d['busiest_day']}s to be sure of a spot."})
        else:
            c["blocks"].append({"kind": "tip", "text": f"Book before {h['peak_hours_labels'][0] if h['peak_hours_labels'] else 'rush hours'} for the best choice of spots."})
        return c

    if intent in ("weekday_checkins", "weekend_checkins", "busiest_day"):
        dows = d["avg_checkins_by_dow"]
        items = [{"label": DAY_NAMES[i][:3], "value": round(float(dows.get(str(i), 0)), 0), "highlight": i == d["busiest_day_dow"]} for i in range(7)]
        c = _base(intent, s, pid, "Check-ins by day")
        if intent == "weekend_checkins":
            c["status"] = {"tone": "info", "label": "Weekend average", "value": f"{d['weekend_avg']:.0f}/day", "sub": f"{d['weekend_total_checkins']:,} total"}
        elif intent == "busiest_day":
            c["status"] = {"tone": "warn", "label": "Busiest day", "value": d["busiest_day"], "sub": f"{d['busiest_day_avg']:.0f} check-ins/day"}
        else:
            c["status"] = {"tone": "info", "label": "Weekday average", "value": f"{d['weekday_avg']:.0f}/day", "sub": f"{d['weekday_total_checkins']:,} total"}
        c["blocks"] = [
            {"kind": "stats", "items": [
                {"label": "Mon–Fri", "value": f"{d['weekday_avg']:.0f}", "sub": "per day"},
                {"label": "Sat–Sun", "value": f"{d['weekend_avg']:.0f}", "sub": "per day"},
                {"label": "Quietest", "value": d["quietest_day"][:3], "sub": f"{d['quietest_day_avg']:.0f}/day"},
            ]},
            {"kind": "bars", "title": "Average check-ins per day", "unit": "", "items": items},
        ]
        return c

    if intent == "avg_duration":
        dur = s["duration"]
        c = _base(intent, s, pid, "Average stay")
        c["status"] = {"tone": "info", "label": "Overall", "value": f"{dur['avg_overall_minutes'] / 60:.1f} hrs", "sub": f"{dur['avg_overall_minutes']:.0f} min"}
        c["blocks"] = [{"kind": "stats", "items": [
            {"label": "2-Wheelers", "value": f"{dur['avg_2w_minutes'] / 60:.1f} hrs", "sub": f"{dur['avg_2w_minutes']:.0f} min"},
            {"label": "4-Wheelers", "value": f"{dur['avg_4w_minutes'] / 60:.1f} hrs", "sub": f"{dur['avg_4w_minutes']:.0f} min"},
        ]}]
        return c

    if intent == "payment_method":
        p = s["payment"]
        c = _base(intent, s, pid, "Payment preferences")
        lead = "Online (UPI/Card)" if p["online_pct"] >= 50 else "Cash"
        c["status"] = {"tone": "info", "label": "Most used", "value": lead, "sub": f"{max(p['online_pct'], 100 - p['online_pct']):.1f}% of bookings"}
        c["blocks"] = [{"kind": "split", "title": "Share of bookings",
                        "a": {"label": "Online", "pct": p["online_pct"], "count": p["online_count"]},
                        "b": {"label": "Cash", "pct": round(100 - p["online_pct"], 1), "count": p["cash_count"]}}]
        return c

    if intent == "cancellation":
        v = s["volume"]
        c = _base(intent, s, pid, "Cancellations")
        tone = "good" if v["cancellation_pct"] < 10 else "warn"
        c["status"] = {"tone": tone, "label": "Cancellation rate", "value": f"{v['cancellation_pct']}%", "sub": f"{v['cancelled']:,} of {v['total_bookings']:,} bookings"}
        c["blocks"] = [{"kind": "stats", "items": [
            {"label": "Completed", "value": f"{100 - v['cancellation_pct']:.1f}%"},
            {"label": "Cancelled", "value": f"{v['cancelled']:,}"},
        ]}]
        return c

    if intent == "model_info":
        m = s.get("ml_metrics", {})
        c = _base(intent, s, pid, "ML model")
        c["status"] = {"tone": "info", "label": "Trained on", "value": f"{s['data_rows']:,} bookings", "sub": f"{s['observed_days']} days of data"}
        if m.get("trained_with_sklearn"):
            c["blocks"] = [{"kind": "stats", "items": [
                {"label": "Occupancy R²", "value": str(m["occupancy_r2"])},
                {"label": "Error (MAE)", "value": f"±{m['occupancy_mae_pct']}%"},
                {"label": "Full-slot accuracy", "value": f"{m['slot_full_accuracy'] * 100:.0f}%"},
            ]}, {"kind": "tip", "text": f"{m['algorithm']} · retrains automatically on every new booking."}]
        return c

    if intent == "general_stats":
        c = _base(intent, s, pid, "Parking overview")
        tone, label = _tone_for_occ(occ["avg_occupancy_pct"])
        c["status"] = {"tone": "info", "label": "Busiest hour", "value": h["busiest_hour_label"], "sub": f"busiest day {d['busiest_day']}"}
        c["blocks"] = [
            {"kind": "stats", "items": [
                {"label": "Avg occupancy", "value": f"{occ['avg_occupancy_pct']:.0f}%"},
                {"label": "Weekday peak", "value": f"{occ['peak_weekday_occupancy_pct']:.0f}%"},
                {"label": "Weekend peak", "value": f"{occ['peak_weekend_occupancy_pct']:.0f}%"},
            ]},
            {"kind": "stats", "items": [
                {"label": "Weekday check-ins", "value": f"{d['weekday_avg']:.0f}/day"},
                {"label": "Weekend check-ins", "value": f"{d['weekend_avg']:.0f}/day"},
            ]},
            {"kind": "split", "title": "Vehicle mix",
             "a": {"label": "2W", "pct": vs["two_wheeler_pct"], "count": vs["two_wheeler_count"]},
             "b": {"label": "4W", "pct": vs["four_wheeler_pct"], "count": vs["four_wheeler_count"]}},
            {"kind": "chips", "title": "Rush hours", "items": h["peak_hours_labels"]},
            _hourly_bars(s, peak_hours),
        ]
        return c

    return None  # cancellation / payment / model_info keep their text answer
