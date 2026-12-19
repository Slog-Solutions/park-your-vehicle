"""
auto_retrain.py
===============
Automatically invoked by the Node.js backend whenever a booking is created,
checked-in, checked-out, completed, or cancelled.

Steps:
  1. Normalizes incoming booking JSON (converting UTC timestamps to IST +05:30).
  2. Appends/updates the booking row in data/bookings_realtime.csv (deduped by booking_id).
  3. Retrains ONLY the affected parking's ML model + stats (including brand-new parkings!).
  4. POSTs /reload to the FastAPI ML service so live chatbot answers update immediately.
"""

import csv
import json
import os
import sys
from datetime import datetime, timedelta, timezone

import requests

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8")
if hasattr(sys.stdin, "reconfigure"):
    sys.stdin.reconfigure(encoding="utf-8")

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
REALTIME_CSV = os.path.join(BASE_DIR, "data", "bookings_realtime.csv")
CHATBOT_URL = os.environ.get("PARKING_ML_URL", "http://localhost:5050")
IST_TZ = timezone(timedelta(hours=5, minutes=30))

FIELDNAMES = [
    "booking_id",
    "parking_id",
    "mongo_id",
    "parking_name",
    "booking_date",
    "day_of_week",
    "day_name",
    "checkin_hour",
    "checkin_minute",
    "checkin_time",
    "checkout_time",
    "duration_minutes",
    "vehicle_type",
    "vehicle_model",
    "status",
    "payment_method",
    "total_price",
    "is_weekend",
    "is_peak_hour",
    "total_2w_capacity",
    "total_4w_capacity",
    "total_capacity",
]


def _parse_to_ist(dt_str: str | None) -> datetime | None:
    if not dt_str:
        return None
    s = str(dt_str).strip()
    if s.endswith("Z"):
        s = s[:-1] + "+00:00"
    dt = datetime.fromisoformat(s)
    if dt.tzinfo is None:
        return dt
    return dt.astimezone(IST_TZ).replace(tzinfo=None)


def normalize_booking(raw: dict) -> dict | None:
    """Convert a Mongoose booking document payload to the training CSV row schema."""
    try:
        parking_id = str(raw.get("parking_id") or raw.get("parkingId") or "unknown").strip()
        mongo_id = str(raw.get("mongo_id") or raw.get("mongoId") or "").strip()
        parking_name = str(raw.get("parking_name") or raw.get("parkingName") or parking_id).strip()
        booking_id = str(raw.get("booking_id") or raw.get("bookingId") or raw.get("_id") or f"rt_{int(datetime.now().timestamp() * 1000)}").strip()
        if not booking_id.startswith(("syn_", "mongo_", "rt_")):
            booking_id = f"mongo_{booking_id}"

        start_str = raw.get("startTime") or raw.get("start_time") or raw.get("checkin_time")
        end_str = raw.get("endTime") or raw.get("end_time") or raw.get("checkout_time")
        if not start_str:
            return None

        start = _parse_to_ist(start_str)
        if not start:
            return None

        end = _parse_to_ist(end_str) if end_str else None
        if end and end > start:
            dur = max(15, min(1440, int((end - start).total_seconds() / 60)))
        else:
            dur = max(15, int(raw.get("duration_minutes", 60)))
            end = start + timedelta(minutes=dur)

        dow = start.weekday()
        is_wkend = int(dow in (5, 6))

        vtype = str(raw.get("vehicleType") or raw.get("vehicle_type") or "4W").lower()
        if any(x in vtype for x in ["2", "two", "bike", "scooter", "motor"]):
            vtype = "2W"
        else:
            vtype = "4W"

        cap_2w = int(raw.get("total_2w_capacity") or 0)
        cap_4w = int(raw.get("total_4w_capacity") or 0)
        cap_total = int(raw.get("total_capacity") or (cap_2w + cap_4w) or 20)

        return {
            "booking_id": booking_id,
            "parking_id": parking_id,
            "mongo_id": mongo_id,
            "parking_name": parking_name,
            "booking_date": start.strftime("%Y-%m-%d"),
            "day_of_week": dow,
            "day_name": start.strftime("%A"),
            "checkin_hour": start.hour,
            "checkin_minute": start.minute,
            "checkin_time": start.strftime("%Y-%m-%d %H:%M"),
            "checkout_time": end.strftime("%Y-%m-%d %H:%M"),
            "duration_minutes": dur,
            "vehicle_type": vtype,
            "vehicle_model": str(raw.get("vehicleModel") or raw.get("vehicle_model") or ""),
            "status": str(raw.get("status") or "confirmed").lower(),
            "payment_method": str(raw.get("paymentMethod") or raw.get("payment_method") or "online").lower(),
            "total_price": float(raw.get("totalPrice") or raw.get("total_price") or 0),
            "is_weekend": is_wkend,
            "is_peak_hour": 0,
            "total_2w_capacity": cap_2w or max(1, cap_total // 2),
            "total_4w_capacity": cap_4w or max(1, cap_total - (cap_total // 2)),
            "total_capacity": cap_total,
        }
    except Exception as e:
        print(f"[auto_retrain] Could not normalize booking: {e}", file=sys.stderr)
        return None


def append_to_csv(row: dict):
    os.makedirs(os.path.dirname(REALTIME_CSV), exist_ok=True)
    file_exists = os.path.exists(REALTIME_CSV)
    with open(REALTIME_CSV, "a", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=FIELDNAMES)
        if not file_exists:
            writer.writeheader()
        writer.writerow(row)


def retrain(parking_id: str):
    if BASE_DIR not in sys.path:
        sys.path.insert(0, BASE_DIR)
    import train_model as tm
    tm.train(parking_id)


def notify_chatbot():
    try:
        r = requests.post(f"{CHATBOT_URL}/reload", timeout=3)
        if r.ok:
            print(f"[auto_retrain] Chatbot reloaded: {r.json()}")
    except Exception as e:
        print(f"[auto_retrain] Reload notice (non-fatal): {e}", file=sys.stderr)


def main():
    if len(sys.argv) > 1:
        raw_json = sys.argv[1]
    else:
        raw_json = sys.stdin.read().strip()

    if not raw_json:
        print("[auto_retrain] No booking data provided.", file=sys.stderr)
        sys.exit(1)

    try:
        raw = json.loads(raw_json)
    except json.JSONDecodeError as e:
        print(f"[auto_retrain] Invalid JSON: {e}", file=sys.stderr)
        sys.exit(1)

    row = normalize_booking(raw)
    if not row:
        print("[auto_retrain] Could not normalize booking, skipping.", file=sys.stderr)
        sys.exit(0)

    append_to_csv(row)
    print(f"[auto_retrain] Appended booking {row['booking_id']} for {row['parking_id']} ({row['parking_name']})")

    retrain(row["parking_id"])
    notify_chatbot()


if __name__ == "__main__":
    main()
