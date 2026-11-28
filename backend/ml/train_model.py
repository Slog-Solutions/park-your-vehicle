"""
train_model.py
==============
Trains Scikit-Learn ML models + exact occupancy/demand analytics for each parking
using combined booking data:
  1. data/bookings_synthetic.csv (synthetic baseline for the 4 popular parkings)
  2. data/bookings_mongo.csv     (real historical MongoDB bookings across all parkings)
  3. data/bookings_realtime.csv  (incremental real-time bookings appended on every booking)

Outputs in models/ directory:
  - <parking_id>_ml.joblib      (RandomForestRegressor & Classifier models)
  - <parking_id>_stats.json     (ML model metrics, hourly/daily predicted matrices & summary stats)
  - parking_registry.json       (master registry of all trained parkings + aliases for chatbot)
  - training_log.json           (last trained timestamp per parking)

Run:
  python train_model.py                        # train all parkings present in data
  python train_model.py --parking PYV-YDWLV3   # retrain a single parking quickly
"""

import argparse
import json
import math
import os
from datetime import datetime, timezone

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
from sklearn.metrics import accuracy_score, mean_absolute_error, r2_score
from sklearn.model_selection import train_test_split

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BASE_DIR, "data")
MODELS_DIR = os.path.join(BASE_DIR, "models")

SYNTHETIC_CSV = os.path.join(DATA_DIR, "bookings_synthetic.csv")
MONGO_CSV = os.path.join(DATA_DIR, "bookings_mongo.csv")
REALTIME_CSV = os.path.join(DATA_DIR, "bookings_realtime.csv")

REGISTRY_PATH = os.path.join(MODELS_DIR, "parking_registry.json")
LOG_PATH = os.path.join(MODELS_DIR, "training_log.json")

DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
HOUR_LABELS = [
    "12 AM", "1 AM", "2 AM", "3 AM", "4 AM", "5 AM", "6 AM", "7 AM",
    "8 AM", "9 AM", "10 AM", "11 AM", "12 PM", "1 PM", "2 PM", "3 PM",
    "4 PM", "5 PM", "6 PM", "7 PM", "8 PM", "9 PM", "10 PM", "11 PM",
]

KNOWN_ALIASES = {
    "PYV-APG9YB": [
        "tapkeshwar", "tapkeshwar parking", "tapkeshwar mandir",
        "tepkeshver", "shri tepkeshver", "shri tepkeshver mahadev mandir",
    ],
    "PYV-LWNKZK": [
        "walia", "walia parking", "walia paid", "walia paid parking",
    ],
    "PYV-J4CLNR": [
        "aakash", "akash", "aakash parking", "akash parking",
    ],
    "PYV-YDWLV3": [
        "slog", "slog parking",
    ],
}


def load_combined_dataframe(parking_id: str | None = None) -> pd.DataFrame:
    """Load and deduplicate bookings across synthetic, mongo, and realtime CSVs."""
    frames = []
    for source_tag, path in [
        ("synthetic", SYNTHETIC_CSV),
        ("mongo", MONGO_CSV),
        ("realtime", REALTIME_CSV),
    ]:
        if not os.path.exists(path):
            continue
        try:
            df = pd.read_csv(path, dtype={"parking_id": str, "mongo_id": str, "booking_id": str})
        except Exception:
            continue
        if df.empty:
            continue
        if parking_id:
            df = df[df["parking_id"] == parking_id]
        if df.empty:
            continue
        df["_source"] = source_tag
        frames.append(df)

    if not frames:
        return pd.DataFrame()

    combined = pd.concat(frames, ignore_index=True)

    if "booking_id" in combined.columns:
        has_id = combined["booking_id"].notna() & (combined["booking_id"].astype(str).str.strip() != "")
        with_id = combined[has_id].drop_duplicates(subset=["booking_id"], keep="last")
        without_id = combined[~has_id]
        combined = pd.concat([with_id, without_id], ignore_index=True)

    for col, default in [
        ("day_of_week", 0),
        ("checkin_hour", 9),
        ("checkin_minute", 0),
        ("duration_minutes", 60),
        ("is_weekend", 0),
        ("total_2w_capacity", 15),
        ("total_4w_capacity", 15),
        ("total_capacity", 30),
        ("total_price", 0.0),
    ]:
        if col not in combined.columns:
            combined[col] = default
        combined[col] = pd.to_numeric(combined[col], errors="coerce").fillna(default)

    combined["day_of_week"] = combined["day_of_week"].astype(int).clip(0, 6)
    combined["checkin_hour"] = combined["checkin_hour"].astype(int).clip(0, 23)
    combined["duration_minutes"] = combined["duration_minutes"].astype(int).clip(15, 1440)
    combined["is_weekend"] = combined["day_of_week"].isin([5, 6]).astype(int)
    combined["vehicle_type"] = combined["vehicle_type"].astype(str).str.upper().apply(
        lambda v: "2W" if "2" in v or "BIKE" in v else "4W"
    )
    combined["status"] = combined["status"].astype(str).str.lower()
    combined["payment_method"] = combined["payment_method"].astype(str).str.lower()
    return combined


def build_hourly_panel(df_active: pd.DataFrame, total_capacity: int) -> pd.DataFrame:
    """
    Simulate exact hourly occupancy across every observed (booking_date, hour)
    from check-in hour and stay duration.
    """
    if df_active.empty:
        return pd.DataFrame()

    dates = sorted(df_active["booking_date"].dropna().unique())
    date_index = {d: idx for idx, d in enumerate(dates)}
    n_days = len(dates)

    checkins_grid = np.zeros((n_days, 24), dtype=np.float32)
    occupied_grid = np.zeros((n_days, 24), dtype=np.float32)
    occupied_2w_grid = np.zeros((n_days, 24), dtype=np.float32)
    occupied_4w_grid = np.zeros((n_days, 24), dtype=np.float32)

    for row in df_active.itertuples(index=False):
        d_idx = date_index.get(row.booking_date)
        if d_idx is None:
            continue
        start_h = int(row.checkin_hour)
        checkins_grid[d_idx, start_h] += 1.0

        span_hours = max(1, math.ceil((int(row.checkin_minute) + int(row.duration_minutes)) / 60.0))
        span_hours = min(span_hours, 24)

        is_2w = row.vehicle_type == "2W"
        for offset in range(span_hours):
            cur_day = d_idx + (start_h + offset) // 24
            cur_hr = (start_h + offset) % 24
            if cur_day < n_days:
                occupied_grid[cur_day, cur_hr] += 1.0
                if is_2w:
                    occupied_2w_grid[cur_day, cur_hr] += 1.0
                else:
                    occupied_4w_grid[cur_day, cur_hr] += 1.0

    records = []
    cap = max(1, int(total_capacity))
    for d_idx, d_str in enumerate(dates):
        try:
            dt = datetime.strptime(d_str, "%Y-%m-%d")
            dow = dt.weekday()
            month = dt.month
        except Exception:
            dow = 0
            month = 1
        is_wk = 1 if dow >= 5 else 0

        for h in range(24):
            occ_count = float(occupied_grid[d_idx, h])
            occ_pct = min(100.0, round((occ_count / cap) * 100.0, 2))
            is_full = 1 if occ_pct >= 85.0 else 0
            records.append({
                "date": d_str,
                "day_of_week": dow,
                "is_weekend": is_wk,
                "month": month,
                "hour": h,
                "sin_hour": math.sin(2.0 * math.pi * h / 24.0),
                "cos_hour": math.cos(2.0 * math.pi * h / 24.0),
                "checkins": float(checkins_grid[d_idx, h]),
                "active_vehicles": occ_count,
                "active_2w": float(occupied_2w_grid[d_idx, h]),
                "active_4w": float(occupied_4w_grid[d_idx, h]),
                "occupancy_pct": occ_pct,
                "is_full": is_full,
            })

    return pd.DataFrame(records)


def train_ml_models(df_all: pd.DataFrame, df_active: pd.DataFrame, panel: pd.DataFrame) -> tuple[dict | None, dict]:
    """Train Scikit-Learn models for occupancy, demand, slot-full, vehicle split, and duration."""
    if len(panel) < 48 or len(df_active) < 20:
        return None, {
            "trained_with_sklearn": False,
            "reason": "insufficient_samples_using_empirical_stats",
            "samples": int(len(df_all)),
        }

    feature_cols = ["hour", "day_of_week", "is_weekend", "month", "sin_hour", "cos_hour"]
    X = panel[feature_cols].values
    y_occ = panel["occupancy_pct"].values
    y_chk = panel["checkins"].values
    y_full = panel["is_full"].values

    X_train, X_test, y_occ_tr, y_occ_te, y_chk_tr, y_chk_te, y_full_tr, y_full_te = train_test_split(
        X, y_occ, y_chk, y_full, test_size=0.2, random_state=42
    )

    occ_model = RandomForestRegressor(n_estimators=40, max_depth=10, random_state=42, n_jobs=-1)
    occ_model.fit(X_train, y_occ_tr)
    occ_pred = occ_model.predict(X_test)
    occ_mae = round(float(mean_absolute_error(y_occ_te, occ_pred)), 2)
    occ_r2 = round(float(r2_score(y_occ_te, occ_pred)), 3) if np.std(y_occ_te) > 0 else 1.0

    chk_model = RandomForestRegressor(n_estimators=40, max_depth=10, random_state=42, n_jobs=-1)
    chk_model.fit(X_train, y_chk_tr)
    chk_pred = chk_model.predict(X_test)
    chk_mae = round(float(mean_absolute_error(y_chk_te, chk_pred)), 2)

    unique_classes = np.unique(y_full)
    full_model = None
    full_acc = 1.0
    if len(unique_classes) > 1:
        full_model = RandomForestClassifier(n_estimators=40, max_depth=8, random_state=42, n_jobs=-1)
        full_model.fit(X_train, y_full_tr)
        full_pred = full_model.predict(X_test)
        full_acc = round(float(accuracy_score(y_full_te, full_pred)), 3)

    sample_df = df_active.tail(15000).copy()
    sample_df["sin_hour"] = np.sin(2.0 * np.pi * sample_df["checkin_hour"] / 24.0)
    sample_df["cos_hour"] = np.cos(2.0 * np.pi * sample_df["checkin_hour"] / 24.0)
    sample_df["is_2w"] = (sample_df["vehicle_type"] == "2W").astype(int)

    v_cols = ["checkin_hour", "day_of_week", "is_weekend", "sin_hour", "cos_hour"]
    Xv = sample_df[v_cols].values
    yv_type = sample_df["is_2w"].values

    veh_model = None
    if len(np.unique(yv_type)) > 1:
        veh_model = RandomForestClassifier(n_estimators=25, max_depth=6, random_state=42, n_jobs=-1)
        veh_model.fit(Xv, yv_type)

    dur_cols = ["checkin_hour", "day_of_week", "is_weekend", "is_2w"]
    Xd = sample_df[dur_cols].values
    yd = sample_df["duration_minutes"].values
    dur_model = RandomForestRegressor(n_estimators=25, max_depth=6, random_state=42, n_jobs=-1)
    dur_model.fit(Xd, yd)

    bundle = {
        "occ_model": occ_model,
        "chk_model": chk_model,
        "full_model": full_model,
        "full_constant": int(unique_classes[0]) if len(unique_classes) == 1 else None,
        "veh_model": veh_model,
        "veh_constant": int(yv_type[0]) if len(np.unique(yv_type)) == 1 else None,
        "dur_model": dur_model,
        "feature_cols": feature_cols,
    }

    metrics = {
        "trained_with_sklearn": True,
        "algorithm": "RandomForest (Occupancy, Demand, Slot-Full, Vehicle-Mix, Duration)",
        "booking_samples": int(len(df_all)),
        "hourly_observations": int(len(panel)),
        "occupancy_mae_pct": occ_mae,
        "occupancy_r2": occ_r2,
        "checkins_mae": chk_mae,
        "slot_full_accuracy": full_acc,
    }
    return bundle, metrics


def build_predictions_matrix(ml_bundle: dict | None, panel: pd.DataFrame) -> dict:
    """Precompute ML-predicted occupancy %, check-ins, and slot-full probability for every (dow, hour)."""
    matrix = {}
    ref_month = int(panel["month"].mode().iloc[0]) if not panel.empty else datetime.now().month

    if ml_bundle is not None:
        grid = []
        for dow in range(7):
            is_wk = 1 if dow >= 5 else 0
            for h in range(24):
                grid.append([
                    h, dow, is_wk, ref_month,
                    math.sin(2.0 * math.pi * h / 24.0),
                    math.cos(2.0 * math.pi * h / 24.0),
                ])
        X_grid = np.array(grid)
        occ_preds = np.clip(ml_bundle["occ_model"].predict(X_grid), 0, 100)
        chk_preds = np.clip(ml_bundle["chk_model"].predict(X_grid), 0, None)

        if ml_bundle["full_model"] is not None:
            full_probs = ml_bundle["full_model"].predict_proba(X_grid)[:, 1]
        else:
            const_val = float(ml_bundle["full_constant"] or 0)
            full_probs = np.full(len(grid), const_val)

        idx = 0
        for dow in range(7):
            dow_key = str(dow)
            matrix[dow_key] = {}
            for h in range(24):
                matrix[dow_key][str(h)] = {
                    "occupancy_pct": round(float(occ_preds[idx]), 1),
                    "expected_checkins": round(float(chk_preds[idx]), 2),
                    "slot_full_prob": round(float(full_probs[idx]), 3),
                }
                idx += 1
    else:
        for dow in range(7):
            matrix[str(dow)] = {}
            sub_dow = panel[panel["day_of_week"] == dow] if not panel.empty else pd.DataFrame()
            for h in range(24):
                sub_h = sub_dow[sub_dow["hour"] == h] if not sub_dow.empty else pd.DataFrame()
                occ = round(float(sub_h["occupancy_pct"].mean()), 1) if not sub_h.empty else 0.0
                chk = round(float(sub_h["checkins"].mean()), 2) if not sub_h.empty else 0.0
                prob = round(float(sub_h["is_full"].mean()), 3) if not sub_h.empty else 0.0
                matrix[str(dow)][str(h)] = {
                    "occupancy_pct": occ,
                    "expected_checkins": chk,
                    "slot_full_prob": prob,
                }
    return matrix


def compute_stats_and_train(parking_id: str, df_all: pd.DataFrame) -> tuple[dict, dict | None]:
    """Compute comprehensive stats and train ML bundle for a single parking."""
    # Prefer the descriptive/canonical parking name (prefer synthetic/updated title when present)
    parking_name = str(df_all["parking_name"].dropna().iloc[0])
    if parking_id in KNOWN_ALIASES:
        # Use clean display name if synthetic exists
        syn_rows = df_all[df_all.get("_source", "") == "synthetic"]
        if not syn_rows.empty:
            parking_name = str(syn_rows["parking_name"].iloc[0])

    mongo_id = ""
    if "mongo_id" in df_all.columns and df_all["mongo_id"].notna().any():
        mongo_id = str(df_all["mongo_id"].dropna().iloc[-1])

    cap_2w = int(df_all["total_2w_capacity"].iloc[-1])
    cap_4w = int(df_all["total_4w_capacity"].iloc[-1])
    cap_total = int(max(1, df_all["total_capacity"].iloc[-1], cap_2w + cap_4w))

    df_active = df_all[df_all["status"] != "cancelled"].copy()
    if df_active.empty:
        df_active = df_all.copy()

    panel = build_hourly_panel(df_active, cap_total)
    ml_bundle, ml_metrics = train_ml_models(df_all, df_active, panel)
    ml_matrix = build_predictions_matrix(ml_bundle, panel)

    total_bookings = int(len(df_all))
    completed = int((df_all["status"] == "completed").sum())
    cancelled = int((df_all["status"] == "cancelled").sum())
    active_cnt = int((df_all["status"] == "active").sum())

    total_2w = int((df_active["vehicle_type"] == "2W").sum())
    total_4w = int((df_active["vehicle_type"] == "4W").sum())
    active_total = max(1, total_2w + total_4w)

    n_days = max(1, int(df_active["booking_date"].nunique()))
    hourly_counts = df_active.groupby("checkin_hour").size().to_dict()
    hourly_avg = {str(h): round(float(hourly_counts.get(h, 0)) / n_days, 2) for h in range(24)}

    hourly_occ_avg = {}
    hourly_occ_weekday = {}
    hourly_occ_weekend = {}
    for h in range(24):
        hs = str(h)
        hourly_occ_avg[hs] = round(sum(ml_matrix[str(d)][hs]["occupancy_pct"] for d in range(7)) / 7.0, 1)
        hourly_occ_weekday[hs] = round(sum(ml_matrix[str(d)][hs]["occupancy_pct"] for d in range(5)) / 5.0, 1)
        hourly_occ_weekend[hs] = round(sum(ml_matrix[str(d)][hs]["occupancy_pct"] for d in [5, 6]) / 2.0, 1)

    max_chk = max(hourly_avg.values()) if hourly_avg else 1.0
    # Peak rush hours = hours with highest check-in arrivals (>= 55% of max hourly check-ins)
    peak_hours = sorted([
        h for h in range(24)
        if hourly_avg[str(h)] >= max_chk * 0.55
    ])
    if not peak_hours:
        peak_hours = [max(range(24), key=lambda h: hourly_avg[str(h)])]

    busiest_hour = max(range(24), key=lambda h: hourly_avg[str(h)])
    quietest_hour = min(range(24), key=lambda h: hourly_occ_avg[str(h)])

    day_avg = {}
    for d in range(7):
        sub_d = df_active[df_active["day_of_week"] == d]
        d_days = max(1, int(sub_d["booking_date"].nunique()))
        day_avg[str(d)] = round(float(len(sub_d)) / d_days, 2) if not sub_d.empty else 0.0

    busiest_dow = max(range(7), key=lambda d: day_avg[str(d)])
    quietest_dow = min(range(7), key=lambda d: day_avg[str(d)])

    weekday_df = df_active[df_active["is_weekend"] == 0]
    weekend_df = df_active[df_active["is_weekend"] == 1]
    weekday_total_checkins = int(len(weekday_df))
    weekend_total_checkins = int(len(weekend_df))
    weekday_avg = round(weekday_total_checkins / max(1, int(weekday_df["booking_date"].nunique())), 2) if not weekday_df.empty else 0.0
    weekend_avg = round(weekend_total_checkins / max(1, int(weekend_df["booking_date"].nunique())), 2) if not weekend_df.empty else 0.0

    weekday_full_hours = [
        h for h in range(5, 24)
        if hourly_occ_weekday[str(h)] >= 85.0 or
        sum(ml_matrix[str(d)][str(h)]["slot_full_prob"] for d in range(5)) / 5.0 >= 0.50
    ]
    weekend_full_hours = [
        h for h in range(5, 24)
        if hourly_occ_weekend[str(h)] >= 85.0 or
        sum(ml_matrix[str(d)][str(h)]["slot_full_prob"] for d in [5, 6]) / 2.0 >= 0.50
    ]
    busiest_day_full_hours = [
        h for h in range(5, 24)
        if ml_matrix[str(busiest_dow)][str(h)]["occupancy_pct"] >= 85.0 or
        ml_matrix[str(busiest_dow)][str(h)]["slot_full_prob"] >= 0.50
    ]

    earliest_full_weekday = min(weekday_full_hours) if weekday_full_hours else None
    earliest_full_weekend = min(weekend_full_hours) if weekend_full_hours else None
    earliest_full_peak = min(busiest_day_full_hours) if busiest_day_full_hours else (
        earliest_full_weekday if earliest_full_weekday is not None else earliest_full_weekend
    )

    peak_occ_overall = round(float(panel["occupancy_pct"].max()), 1) if not panel.empty else 0.0
    avg_occ_overall = round(float(panel["occupancy_pct"].mean()), 1) if not panel.empty else 0.0
    peak_occ_weekday = round(float(max(hourly_occ_weekday.values())), 1)
    peak_occ_weekend = round(float(max(hourly_occ_weekend.values())), 1)
    pct_days_reaching_full = round(
        float(panel.groupby("date")["is_full"].max().mean() * 100.0), 1
    ) if not panel.empty else 0.0

    dur_2w = df_active[df_active["vehicle_type"] == "2W"]["duration_minutes"]
    dur_4w = df_active[df_active["vehicle_type"] == "4W"]["duration_minutes"]

    online_count = int((df_all["payment_method"] != "cash").sum())
    cash_count = total_bookings - online_count

    aliases = list(dict.fromkeys([
        parking_id.lower(),
        parking_name.lower(),
        *KNOWN_ALIASES.get(parking_id, []),
    ]))

    stats = {
        "parking_id": parking_id,
        "mongo_id": mongo_id,
        "parking_name": parking_name,
        "aliases": aliases,
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "data_rows": total_bookings,
        "observed_days": n_days,
        "ml_metrics": ml_metrics,
        "capacity": {
            "total_2w": cap_2w,
            "total_4w": cap_4w,
            "total": cap_total,
        },
        "volume": {
            "total_bookings": total_bookings,
            "active_bookings": int(len(df_active)),
            "completed": completed,
            "active": active_cnt,
            "cancelled": cancelled,
            "cancellation_pct": round(cancelled / max(total_bookings, 1) * 100.0, 1),
        },
        "vehicle_split": {
            "two_wheeler_count": total_2w,
            "four_wheeler_count": total_4w,
            "two_wheeler_pct": round(total_2w / active_total * 100.0, 1),
            "four_wheeler_pct": round(total_4w / active_total * 100.0, 1),
            "dominant_vehicle": "2-Wheelers (Bikes/Scooters)" if total_2w >= total_4w else "4-Wheelers (Cars)",
        },
        "hourly": {
            "avg_checkins_by_hour": hourly_avg,
            "avg_occupancy_pct_by_hour": hourly_occ_avg,
            "weekday_occupancy_pct_by_hour": hourly_occ_weekday,
            "weekend_occupancy_pct_by_hour": hourly_occ_weekend,
            "peak_hours": peak_hours,
            "peak_hours_labels": [HOUR_LABELS[h] for h in peak_hours],
            "busiest_hour": busiest_hour,
            "busiest_hour_label": HOUR_LABELS[busiest_hour],
            "quietest_hour": quietest_hour,
            "quietest_hour_label": HOUR_LABELS[quietest_hour],
        },
        "daily": {
            "avg_checkins_by_dow": day_avg,
            "busiest_day": DAY_NAMES[busiest_dow],
            "busiest_day_dow": busiest_dow,
            "busiest_day_avg": day_avg[str(busiest_dow)],
            "quietest_day": DAY_NAMES[quietest_dow],
            "quietest_day_avg": day_avg[str(quietest_dow)],
            "weekday_avg": weekday_avg,
            "weekend_avg": weekend_avg,
            "weekday_total_checkins": weekday_total_checkins,
            "weekend_total_checkins": weekend_total_checkins,
        },
        "occupancy": {
            "avg_occupancy_pct": avg_occ_overall,
            "max_observed_occupancy_pct": peak_occ_overall,
            "peak_weekday_occupancy_pct": peak_occ_weekday,
            "peak_weekend_occupancy_pct": peak_occ_weekend,
            "pct_days_reaching_full": pct_days_reaching_full,
            "slots_full_by_hour_weekday": earliest_full_weekday,
            "slots_full_label_weekday": HOUR_LABELS[earliest_full_weekday] if earliest_full_weekday is not None else "Rarely fills up",
            "slots_full_by_hour_weekend": earliest_full_weekend,
            "slots_full_label_weekend": HOUR_LABELS[earliest_full_weekend] if earliest_full_weekend is not None else "Rarely fills up",
            "slots_full_by_hour_on_peak_day": earliest_full_peak,
            "slots_full_label": HOUR_LABELS[earliest_full_peak] if earliest_full_peak is not None else "Rarely fills up",
        },
        "duration": {
            "avg_2w_minutes": round(float(dur_2w.mean()), 1) if not dur_2w.empty else 0.0,
            "avg_4w_minutes": round(float(dur_4w.mean()), 1) if not dur_4w.empty else 0.0,
            "avg_overall_minutes": round(float(df_active["duration_minutes"].mean()), 1),
        },
        "payment": {
            "online_count": online_count,
            "cash_count": cash_count,
            "online_pct": round(online_count / max(total_bookings, 1) * 100.0, 1),
        },
        "ml_predictions_matrix": ml_matrix,
    }
    return stats, ml_bundle


def rebuild_registry():
    """Scan models/*_stats.json to build parking_registry.json."""
    registry = []
    for fn in sorted(os.listdir(MODELS_DIR)):
        if not fn.endswith("_stats.json"):
            continue
        with open(os.path.join(MODELS_DIR, fn), encoding="utf-8") as f:
            s = json.load(f)
        registry.append({
            "parking_id": s["parking_id"],
            "mongo_id": s.get("mongo_id", ""),
            "parking_name": s["parking_name"],
            "aliases": s.get("aliases", []),
            "data_rows": s.get("data_rows", 0),
            "trained_at": s.get("trained_at", ""),
        })

    with open(REGISTRY_PATH, "w", encoding="utf-8") as f:
        json.dump(registry, f, indent=2, ensure_ascii=False)


def update_log(parking_id: str, rows_count: int, ml_used: bool):
    log = {}
    if os.path.exists(LOG_PATH):
        try:
            with open(LOG_PATH, encoding="utf-8") as f:
                log = json.load(f)
        except Exception:
            log = {}
    log[parking_id] = {
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "rows": rows_count,
        "sklearn_model": ml_used,
    }
    with open(LOG_PATH, "w", encoding="utf-8") as f:
        json.dump(log, f, indent=2)


def train(parking_id: str | None = None):
    os.makedirs(MODELS_DIR, exist_ok=True)
    df = load_combined_dataframe(parking_id)
    if df.empty:
        print(f"No booking data found{' for ' + parking_id if parking_id else ''}.")
        return

    ids = [parking_id] if parking_id else sorted(df["parking_id"].dropna().unique().tolist())

    for pid in ids:
        sub = df[df["parking_id"] == pid].copy()
        if sub.empty:
            continue
        print(f"Training ML model for {pid} ({len(sub):,} rows)...")
        stats, ml_bundle = compute_stats_and_train(pid, sub)

        stats_path = os.path.join(MODELS_DIR, f"{pid}_stats.json")
        with open(stats_path, "w", encoding="utf-8") as f:
            json.dump(stats, f, indent=2, ensure_ascii=False)

        if ml_bundle is not None:
            ml_path = os.path.join(MODELS_DIR, f"{pid}_ml.joblib")
            joblib.dump(ml_bundle, ml_path, compress=3)

        update_log(pid, len(sub), ml_bundle is not None)
        print(
            f"  -> {stats['parking_name']}: peak={stats['hourly']['peak_hours_labels']}, "
            f"2W={stats['vehicle_split']['two_wheeler_pct']}%, "
            f"full_by={stats['occupancy']['slots_full_label']}, "
            f"sklearn={stats['ml_metrics']['trained_with_sklearn']}"
        )

    rebuild_registry()
    print(f"\nTraining complete. Registry & models saved in {MODELS_DIR}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--parking", default=None, help="Specific parking_id to retrain")
    args = parser.parse_args()
    train(args.parking)
