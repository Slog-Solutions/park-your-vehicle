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
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    mean_absolute_error,
    precision_recall_fscore_support,
    root_mean_squared_error,
)
from sklearn.model_selection import train_test_split

MIN_HOURLY_OBSERVATIONS = 168  # 7 continuous days
MIN_ACTIVE_BOOKINGS = 50
MIN_FULL_CLASS_SAMPLES = 10

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BASE_DIR, "data")
MODELS_DIR = os.path.join(BASE_DIR, "models")

SYNTHETIC_CSV = os.path.join(DATA_DIR, "bookings_synthetic.csv")
MONGO_CSV = os.path.join(DATA_DIR, "bookings_mongo.csv")
REALTIME_CSV = os.path.join(DATA_DIR, "bookings_realtime.csv")
HOURLY_OCCUPANCY_CSV = os.path.join(DATA_DIR, "dehradun_4venues_60days_24hour_hourly_occupancy.csv")

# Active Indian / Uttarakhand holiday calendar (YYYY-MM-DD -> holiday name)
HOLIDAY_CALENDAR: dict[str, str] = {
    "2026-01-01": "New Year's Day",
    "2026-01-14": "Makar Sankranti",
    "2026-01-26": "Republic Day",
    "2026-02-15": "Maha Shivaratri",
    "2026-03-04": "Holi",
    "2026-03-21": "Eid-ul-Fitr",
    "2026-03-26": "Ram Navami",
    "2026-04-03": "Good Friday",
    "2026-04-14": "Ambedkar Jayanti",
    "2026-05-01": "Buddha Purnima",
    "2026-05-27": "Eid-ul-Adha",
    "2026-08-15": "Independence Day",
    "2026-08-28": "Raksha Bandhan",
    "2026-09-04": "Janmashtami",
    "2026-10-02": "Gandhi Jayanti",
    "2026-10-12": "Maharaja Agrasen Jayanti",
    "2026-10-20": "Dussehra (Vijayadashami)",
    "2026-10-26": "Maharishi Valmiki Jayanti",
    "2026-10-29": "Karwa Chauth",
    "2026-11-08": "Narak Chaturdashi",
    "2026-11-09": "Deepawali (Diwali)",
    "2026-11-10": "Govardhan Puja",
    "2026-11-11": "Bhai Dooj",
    "2026-11-15": "Chhath Puja",
    "2026-11-20": "Igas-Bagwal",
    "2026-11-24": "Guru Nanak Jayanti",
    "2026-12-25": "Christmas Day",
    "2027-01-01": "New Year's Day",
    "2027-01-26": "Republic Day",
}


def get_holiday_info(date_str: str) -> tuple[int, str | None]:
    name = HOLIDAY_CALENDAR.get(date_str)
    return (1, name) if name else (0, None)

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


def normalize_vehicle_category(raw_val) -> str:
    """Map raw vehicle strings explicitly to 2W, 4W, HEAVY, or UNKNOWN (never silently defaulting to 4W)."""
    if raw_val is None or (isinstance(raw_val, float) and math.isnan(raw_val)):
        return "UNKNOWN"
    v = str(raw_val).strip().upper()
    if not v or v in ("NAN", "NONE", "NULL", "UNKNOWN"):
        return "UNKNOWN"
    if any(tok in v for tok in ("HEAVY", "TRUCK", "BUS", "LORRY", "TEMPO", "TRAILER")):
        return "HEAVY"
    if any(tok in v for tok in ("2W", "2_W", "2 W", "TWO", "BIKE", "SCOOT", "MOTOR")):
        return "2W"
    if any(tok in v for tok in ("4W", "4_W", "4 W", "FOUR", "CAR", "SEDAN", "SUV", "JEEP")):
        return "4W"
    return "UNKNOWN"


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
    combined["vehicle_type"] = combined["vehicle_type"].apply(normalize_vehicle_category)
    combined["status"] = combined["status"].astype(str).str.lower()
    combined["payment_method"] = combined["payment_method"].astype(str).str.lower()
    return combined


def build_hourly_panel(df_active: pd.DataFrame, total_capacity: int) -> pd.DataFrame:
    """
    Simulate hourly occupancy across a CONTINUOUS calendar grid from min(booking_date)
    to max(booking_date), preserving zero-booking days and midnight-crossing stays.
    """
    if df_active.empty:
        return pd.DataFrame()

    parsed_dates = pd.to_datetime(df_active["booking_date"], format="%Y-%m-%d", errors="coerce").dropna()
    if parsed_dates.empty:
        return pd.DataFrame()

    cal_range = pd.date_range(start=parsed_dates.min(), end=parsed_dates.max(), freq="D")
    dates = [d.strftime("%Y-%m-%d") for d in cal_range]
    date_index = {d: idx for idx, d in enumerate(dates)}
    n_days = len(dates)

    checkins_grid = np.zeros((n_days, 24), dtype=np.float32)
    occupied_grid = np.zeros((n_days, 24), dtype=np.float32)
    occupied_2w_grid = np.zeros((n_days, 24), dtype=np.float32)
    occupied_4w_grid = np.zeros((n_days, 24), dtype=np.float32)
    occupied_heavy_grid = np.zeros((n_days, 24), dtype=np.float32)
    occupied_unknown_grid = np.zeros((n_days, 24), dtype=np.float32)

    for row in df_active.itertuples(index=False):
        d_idx = date_index.get(row.booking_date)
        if d_idx is None:
            continue
        start_h = int(row.checkin_hour)
        checkins_grid[d_idx, start_h] += 1.0

        span_hours = max(1, math.ceil((int(row.checkin_minute) + int(row.duration_minutes)) / 60.0))
        span_hours = min(span_hours, 24)

        vt = row.vehicle_type
        for offset in range(span_hours):
            cur_day = d_idx + (start_h + offset) // 24
            cur_hr = (start_h + offset) % 24
            if cur_day < n_days:
                occupied_grid[cur_day, cur_hr] += 1.0
                if vt == "2W":
                    occupied_2w_grid[cur_day, cur_hr] += 1.0
                elif vt == "4W":
                    occupied_4w_grid[cur_day, cur_hr] += 1.0
                elif vt == "HEAVY":
                    occupied_heavy_grid[cur_day, cur_hr] += 1.0
                else:
                    occupied_unknown_grid[cur_day, cur_hr] += 1.0

    records = []
    cap = max(1, int(total_capacity))
    for d_idx, d_str in enumerate(dates):
        dt = cal_range[d_idx]
        dow = dt.weekday()
        month = dt.month
        is_wk = 1 if dow >= 5 else 0

        for h in range(24):
            occ_count = float(occupied_grid[d_idx, h])
            occ_pct = min(100.0, round((occ_count / cap) * 100.0, 2))
            is_full = 1 if occ_pct >= 85.0 else 0
            is_hol, _ = get_holiday_info(d_str)
            records.append({
                "date": d_str,
                "day_of_week": dow,
                "is_weekend": is_wk,
                "is_holiday": is_hol,
                "month": month,
                "hour": h,
                "sin_hour": math.sin(2.0 * math.pi * h / 24.0),
                "cos_hour": math.cos(2.0 * math.pi * h / 24.0),
                "checkins": float(checkins_grid[d_idx, h]),
                "active_vehicles": occ_count,
                "active_2w": float(occupied_2w_grid[d_idx, h]),
                "active_4w": float(occupied_4w_grid[d_idx, h]),
                "active_heavy": float(occupied_heavy_grid[d_idx, h]),
                "active_unknown": float(occupied_unknown_grid[d_idx, h]),
                "occupancy_pct": occ_pct,
                "is_full": is_full,
                "sample_weight": 1.5,
                "panel_source": "bookings",
            })

    return pd.DataFrame(records)


def load_external_hourly_panel(parking_id: str) -> pd.DataFrame:
    """Load pre-aggregated hourly occupancy snapshots (with holiday/weekend labels) for a parking."""
    if not os.path.exists(HOURLY_OCCUPANCY_CSV):
        return pd.DataFrame()
    try:
        df = pd.read_csv(HOURLY_OCCUPANCY_CSV, dtype={"venue_id": str})
    except Exception:
        return pd.DataFrame()
    if df.empty or "venue_id" not in df.columns:
        return pd.DataFrame()

    sub = df[df["venue_id"] == parking_id].copy()
    if sub.empty:
        return pd.DataFrame()

    records = []
    for row in sub.itertuples(index=False):
        d_str = str(getattr(row, "date", ""))
        if not d_str or len(d_str) < 10:
            continue
        try:
            month = int(d_str[5:7])
        except Exception:
            month = 1
        dow = int(getattr(row, "day_of_week_num", 0))
        is_wk = int(getattr(row, "is_weekend", 1 if dow >= 5 else 0))
        cal_hol, _ = get_holiday_info(d_str)
        is_hol = 1 if (int(getattr(row, "is_holiday", 0)) == 1 or cal_hol == 1) else 0
        h = int(getattr(row, "hour", 0))
        occ_rate = float(getattr(row, "occupancy_rate", 0.0))
        occ_pct = min(100.0, max(0.0, round(occ_rate * 100.0, 2)))
        zone = str(getattr(row, "parking_occupancy_zone", "")).strip().lower()
        is_full = 1 if (zone == "red" or occ_pct >= 85.0) else 0
        is_orig = int(getattr(row, "is_original_snapshot", 0)) == 1
        is_extrap = int(getattr(row, "is_boundary_extrapolated", 0)) == 1
        weight = 1.0 if is_orig else (0.15 if is_extrap else 0.25)

        records.append({
            "date": d_str,
            "day_of_week": dow,
            "is_weekend": is_wk,
            "is_holiday": is_hol,
            "month": month,
            "hour": h,
            "sin_hour": math.sin(2.0 * math.pi * h / 24.0),
            "cos_hour": math.cos(2.0 * math.pi * h / 24.0),
            "checkins": 0.0,
            "active_vehicles": float(getattr(row, "occupied_slots", 0.0)),
            "active_2w": 0.0,
            "active_4w": 0.0,
            "active_heavy": 0.0,
            "active_unknown": 0.0,
            "occupancy_pct": occ_pct,
            "is_full": is_full,
            "sample_weight": weight,
            "panel_source": "hourly_snapshot" if is_orig else "hourly_interpolated",
        })

    return pd.DataFrame(records)


def _hourly_baseline_predict(train_df: pd.DataFrame, test_df: pd.DataFrame, target_col: str) -> np.ndarray:
    """Hour-of-day historical mean baseline (fallback to global train mean)."""
    global_mean = float(train_df[target_col].mean()) if not train_df.empty else 0.0
    hour_means = train_df.groupby("hour")[target_col].mean().to_dict()
    return np.array([float(hour_means.get(int(h), global_mean)) for h in test_df["hour"].values])


def _classification_metrics(y_true: np.ndarray, y_pred: np.ndarray, labels: list[int]) -> dict:
    unique_true = np.unique(y_true)
    if len(unique_true) < 2:
        return {
            "single_class_in_holdout": True,
            "present_classes": [int(c) for c in unique_true],
            "precision": None,
            "recall": None,
            "f1": None,
            "confusion_matrix": confusion_matrix(y_true, y_pred, labels=labels).tolist(),
        }
    prec, rec, f1, _ = precision_recall_fscore_support(y_true, y_pred, average="binary" if len(labels) == 2 else "weighted", zero_division=0)
    return {
        "single_class_in_holdout": False,
        "accuracy": round(float(accuracy_score(y_true, y_pred)), 3),
        "precision": round(float(prec), 3),
        "recall": round(float(rec), 3),
        "f1": round(float(f1), 3),
        "confusion_matrix": confusion_matrix(y_true, y_pred, labels=labels).tolist(),
    }


def train_ml_models(df_all: pd.DataFrame, df_active: pd.DataFrame, panel: pd.DataFrame) -> tuple[dict | None, dict]:
    """Train Scikit-Learn models with chronological validation, baseline comparison, and reliability gates."""
    source_counts = df_all["_source"].value_counts().to_dict() if "_source" in df_all.columns else {}
    real_rows = int(source_counts.get("mongo", 0) + source_counts.get("realtime", 0))
    syn_rows = int(source_counts.get("synthetic", 0))
    total_rows = max(1, int(len(df_all)))
    source_audit = {
        "synthetic_rows": syn_rows,
        "mongo_rows": int(source_counts.get("mongo", 0)),
        "realtime_rows": int(source_counts.get("realtime", 0)),
        "real_data_pct": round((real_rows / total_rows) * 100.0, 1),
        "synthetic_data_pct": round((syn_rows / total_rows) * 100.0, 1),
    }

    if len(panel) < MIN_HOURLY_OBSERVATIONS or len(df_active) < MIN_ACTIVE_BOOKINGS:
        return None, {
            "trained_with_sklearn": False,
            "model_status": "insufficient_data",
            "reason": f"requires>={MIN_HOURLY_OBSERVATIONS}_hourly_obs_and_{MIN_ACTIVE_BOOKINGS}_active_bookings",
            "samples": int(len(df_all)),
            "active_bookings": int(len(df_active)),
            "hourly_observations": int(len(panel)),
            "source_audit": source_audit,
        }

    feature_cols = ["hour", "day_of_week", "is_weekend", "is_holiday", "month", "sin_hour", "cos_hour"]
    panel_sorted = panel.sort_values(["date", "hour"]).reset_index(drop=True)
    split_idx = int(len(panel_sorted) * 0.8)
    train_panel = panel_sorted.iloc[:split_idx]
    test_panel = panel_sorted.iloc[split_idx:]

    X_train = train_panel[feature_cols].values
    X_test = test_panel[feature_cols].values
    w_train = train_panel["sample_weight"].values if "sample_weight" in train_panel.columns else None
    y_occ_tr, y_occ_te = train_panel["occupancy_pct"].values, test_panel["occupancy_pct"].values
    y_chk_tr, y_chk_te = train_panel["checkins"].values, test_panel["checkins"].values
    y_full_tr, y_full_te = train_panel["is_full"].values, test_panel["is_full"].values

    occ_model = RandomForestRegressor(n_estimators=40, max_depth=10, random_state=42, n_jobs=-1)
    occ_model.fit(X_train, y_occ_tr, sample_weight=w_train)
    occ_pred = occ_model.predict(X_test)
    occ_mae = round(float(mean_absolute_error(y_occ_te, occ_pred)), 2)
    occ_rmse = round(float(root_mean_squared_error(y_occ_te, occ_pred)), 2)

    occ_base_pred = _hourly_baseline_predict(train_panel, test_panel, "occupancy_pct")
    occ_base_mae = round(float(mean_absolute_error(y_occ_te, occ_base_pred)), 2)
    occ_base_rmse = round(float(root_mean_squared_error(y_occ_te, occ_base_pred)), 2)

    chk_model = RandomForestRegressor(n_estimators=40, max_depth=10, random_state=42, n_jobs=-1)
    chk_model.fit(X_train, y_chk_tr)
    chk_pred = chk_model.predict(X_test)
    chk_mae = round(float(mean_absolute_error(y_chk_te, chk_pred)), 2)
    chk_rmse = round(float(root_mean_squared_error(y_chk_te, chk_pred)), 2)

    chk_base_pred = _hourly_baseline_predict(train_panel, test_panel, "checkins")
    chk_base_mae = round(float(mean_absolute_error(y_chk_te, chk_base_pred)), 2)
    chk_base_rmse = round(float(root_mean_squared_error(y_chk_te, chk_base_pred)), 2)

    # Full-capacity classification reliability gate (requires >= MIN_FULL_CLASS_SAMPLES of both classes)
    full_pos_tr = int((y_full_tr == 1).sum())
    full_neg_tr = int((y_full_tr == 0).sum())
    full_model = None
    full_model_reliable = False
    full_eval = {"reliable": False, "reason": "insufficient_full_capacity_examples", "train_positive_count": full_pos_tr}
    if full_pos_tr >= MIN_FULL_CLASS_SAMPLES and full_neg_tr >= MIN_FULL_CLASS_SAMPLES:
        full_model = RandomForestClassifier(n_estimators=40, max_depth=8, random_state=42, n_jobs=-1)
        full_model.fit(X_train, y_full_tr, sample_weight=w_train)
        full_pred = full_model.predict(X_test)
        full_eval = _classification_metrics(y_full_te, full_pred, labels=[0, 1])
        full_model_reliable = not full_eval.get("single_class_in_holdout", True)
        full_eval["reliable"] = full_model_reliable
        full_eval["train_positive_count"] = full_pos_tr

    # Vehicle-mix classifier (only on known 2W/4W/HEAVY categories, chronological 80/20)
    known_df = df_active[df_active["vehicle_type"].isin(["2W", "4W", "HEAVY"])].tail(15000).copy()
    veh_model = None
    veh_eval = {"reliable": False, "note": "Predicts historical vehicle-category mix only; not future free-slot counts."}
    if len(known_df) >= MIN_ACTIVE_BOOKINGS:
        known_df["sin_hour"] = np.sin(2.0 * np.pi * known_df["checkin_hour"] / 24.0)
        known_df["cos_hour"] = np.cos(2.0 * np.pi * known_df["checkin_hour"] / 24.0)
        known_df["is_2w"] = (known_df["vehicle_type"] == "2W").astype(int)
        v_cols = ["checkin_hour", "day_of_week", "is_weekend", "sin_hour", "cos_hour"]
        v_split = int(len(known_df) * 0.8)
        Xv_tr, Xv_te = known_df[v_cols].iloc[:v_split].values, known_df[v_cols].iloc[v_split:].values
        yv_tr, yv_te = known_df["is_2w"].iloc[:v_split].values, known_df["is_2w"].iloc[v_split:].values
        if len(np.unique(yv_tr)) > 1:
            veh_model = RandomForestClassifier(n_estimators=25, max_depth=6, random_state=42, n_jobs=-1)
            veh_model.fit(Xv_tr, yv_tr)
            yv_pred = veh_model.predict(Xv_te)
            veh_eval = {
                **_classification_metrics(yv_te, yv_pred, labels=[0, 1]),
                "reliable": len(np.unique(yv_te)) > 1,
                "note": "Predicts historical vehicle-category mix only; not future free-slot counts.",
            }

    # Duration regression (chronological 80/20 + mean baseline)
    dur_df = df_active.tail(15000).copy()
    dur_df["is_2w"] = (dur_df["vehicle_type"] == "2W").astype(int)
    dur_cols = ["checkin_hour", "day_of_week", "is_weekend", "is_2w"]
    d_split = int(len(dur_df) * 0.8)
    Xd_tr, Xd_te = dur_df[dur_cols].iloc[:d_split].values, dur_df[dur_cols].iloc[d_split:].values
    yd_tr, yd_te = dur_df["duration_minutes"].iloc[:d_split].values, dur_df["duration_minutes"].iloc[d_split:].values
    dur_model = RandomForestRegressor(n_estimators=25, max_depth=6, random_state=42, n_jobs=-1)
    dur_model.fit(Xd_tr, yd_tr)
    dur_pred = dur_model.predict(Xd_te)
    dur_base_pred = np.full(len(yd_te), float(np.mean(yd_tr)))
    dur_mae = round(float(mean_absolute_error(yd_te, dur_pred)), 2)
    dur_rmse = round(float(root_mean_squared_error(yd_te, dur_pred)), 2)
    dur_base_mae = round(float(mean_absolute_error(yd_te, dur_base_pred)), 2)

    bundle = {
        "occ_model": occ_model,
        "chk_model": chk_model,
        "full_model": full_model,
        "full_model_reliable": full_model_reliable,
        "full_constant": None,
        "veh_model": veh_model,
        "veh_constant": None,
        "dur_model": dur_model,
        "feature_cols": feature_cols,
        "sklearn_version": __import__("sklearn").__version__,
    }

    metrics = {
        "trained_with_sklearn": True,
        "model_status": "validated" if occ_mae <= occ_base_mae else "baseline_preferred",
        "algorithm": "RandomForest (Occupancy, Demand, Slot-Full, Vehicle-Mix, Duration)",
        "split_strategy": "chronological_80_20",
        "booking_samples": int(len(df_all)),
        "active_bookings": int(len(df_active)),
        "hourly_observations": int(len(panel)),
        "source_audit": source_audit,
        "occupancy_mae_pct": occ_mae,
        "occupancy_rmse_pct": occ_rmse,
        "baseline_occupancy_mae_pct": occ_base_mae,
        "baseline_occupancy_rmse_pct": occ_base_rmse,
        "occupancy_beats_baseline": bool(occ_mae <= occ_base_mae),
        "checkins_mae": chk_mae,
        "checkins_rmse": chk_rmse,
        "baseline_checkins_mae": chk_base_mae,
        "baseline_checkins_rmse": chk_base_rmse,
        "duration_mae_min": dur_mae,
        "duration_rmse_min": dur_rmse,
        "baseline_duration_mae_min": dur_base_mae,
        "full_capacity_classification": full_eval,
        "vehicle_classification": veh_eval,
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
                    h, dow, is_wk, 0, ref_month,
                    math.sin(2.0 * math.pi * h / 24.0),
                    math.cos(2.0 * math.pi * h / 24.0),
                ])
        X_grid = np.array(grid)
        occ_preds = np.clip(ml_bundle["occ_model"].predict(X_grid), 0, 100)
        chk_preds = np.clip(ml_bundle["chk_model"].predict(X_grid), 0, None)

        if ml_bundle["full_model"] is not None:
            full_probs = ml_bundle["full_model"].predict_proba(X_grid)[:, 1]
        else:
            full_probs = np.full(len(grid), np.nan)

        idx = 0
        for dow in range(7):
            dow_key = str(dow)
            matrix[dow_key] = {}
            for h in range(24):
                matrix[dow_key][str(h)] = {
                    "occupancy_pct": round(float(occ_preds[idx]), 1),
                    "expected_checkins": round(float(chk_preds[idx]), 2),
                    "slot_full_prob": None if np.isnan(full_probs[idx]) else round(float(full_probs[idx]), 3),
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

    booking_panel = build_hourly_panel(df_active, cap_total)
    ext_panel = load_external_hourly_panel(parking_id)
    if not ext_panel.empty and not booking_panel.empty:
        panel = pd.concat([booking_panel, ext_panel], ignore_index=True)
    elif not ext_panel.empty:
        panel = ext_panel
    else:
        panel = booking_panel
    ml_bundle, ml_metrics = train_ml_models(df_all, df_active, panel)
    ml_matrix = build_predictions_matrix(ml_bundle, panel)

    total_bookings = int(len(df_all))
    completed = int((df_all["status"] == "completed").sum())
    cancelled = int((df_all["status"] == "cancelled").sum())
    active_cnt = int((df_all["status"] == "active").sum())

    total_2w = int((df_active["vehicle_type"] == "2W").sum())
    total_4w = int((df_active["vehicle_type"] == "4W").sum())
    total_heavy = int((df_active["vehicle_type"] == "HEAVY").sum())
    total_unknown = int((df_active["vehicle_type"] == "UNKNOWN").sum())
    known_total = max(1, total_2w + total_4w + total_heavy)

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
        sum((ml_matrix[str(d)][str(h)]["slot_full_prob"] or 0.0) for d in range(5)) / 5.0 >= 0.50
    ]
    weekend_full_hours = [
        h for h in range(5, 24)
        if hourly_occ_weekend[str(h)] >= 85.0 or
        sum((ml_matrix[str(d)][str(h)]["slot_full_prob"] or 0.0) for d in [5, 6]) / 2.0 >= 0.50
    ]
    busiest_day_full_hours = [
        h for h in range(5, 24)
        if ml_matrix[str(busiest_dow)][str(h)]["occupancy_pct"] >= 85.0 or
        (ml_matrix[str(busiest_dow)][str(h)]["slot_full_prob"] or 0.0) >= 0.50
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
            "heavy_wheeler_count": total_heavy,
            "unknown_vehicle_count": total_unknown,
            "two_wheeler_pct": round(total_2w / known_total * 100.0, 1),
            "four_wheeler_pct": round(total_4w / known_total * 100.0, 1),
            "heavy_wheeler_pct": round(total_heavy / known_total * 100.0, 1),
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
    eval_report = {}

    for pid in ids:
        sub = df[df["parking_id"] == pid].copy()
        if sub.empty:
            continue
        print(f"Training ML model for {pid} ({len(sub):,} rows)...")
        stats, ml_bundle = compute_stats_and_train(pid, sub)
        eval_report[pid] = {
            "parking_name": stats["parking_name"],
            "ml_metrics": stats["ml_metrics"],
        }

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

    report_path = os.path.join(MODELS_DIR, "evaluation_report.json")
    with open(report_path, "w", encoding="utf-8") as f:
        json.dump(eval_report, f, indent=2, ensure_ascii=False)

    rebuild_registry()
    print(f"\nTraining complete. Registry & models saved in {MODELS_DIR}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--parking", default=None, help="Specific parking_id to retrain")
    args = parser.parse_args()
    train(args.parking)
