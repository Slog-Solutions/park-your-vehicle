"""
seed_data.py
============
Generates realistic synthetic booking data for the 4 popular Dehradun parkings
matching their real MongoDB ParkingSpace records:
  1. PYV-APG9YB — Tapkeshwar Parking (Shri Tepkeshver Mahadev Mandir)
  2. PYV-LWNKZK — Walia Parking (walia paid parking)
  3. PYV-J4CLNR — Aakash Parking
  4. PYV-YDWLV3 — Slog Parking

Outputs: data/bookings_synthetic.csv
Run: python seed_data.py
"""

import csv
import os
import random
from datetime import datetime, timedelta

RANDOM_SEED = 42
random.seed(RANDOM_SEED)

PARKINGS = [
    {
        "parking_id": "PYV-APG9YB",
        "mongo_id": "69df7b342d001553d9bb878a",
        "parking_name": "Shri Tepkeshver Mahadev Mandir (Tapkeshwar Parking)",
        "total_2w": 500,
        "total_4w": 500,
        "total_capacity": 1500,
        # Temple darshan peaks: morning 7-11 AM and evening aarti 5-8 PM
        "peak_hours": [7, 8, 9, 10, 17, 18, 19],
        "off_peak_hours": [0, 1, 2, 3, 4, 13, 14, 22, 23],
        # Mondays (0) and Weekends (5=Sat, 6=Sun) are heavily visited at Tapkeshwar temple
        "heavy_days": [0, 5, 6],
        "avg_duration_2w": 115,
        "avg_duration_4w": 150,
        "2w_ratio": 0.68,                  # More 2-wheelers (~68% 2W vs ~32% 4W)
        "daily_bookings_normal": 620,
        "daily_bookings_heavy": 3850,      # Fills up by ~9-10 AM on Mon & weekends
    },
    {
        "parking_id": "PYV-LWNKZK",
        "mongo_id": "6a0bf1c379ca4be9e126ba74",
        "parking_name": "Walia Paid Parking",
        "total_2w": 35,
        "total_4w": 15,
        "total_capacity": 50,
        # Commercial + transit crowd: 9 AM-12 PM and 5-8 PM
        "peak_hours": [9, 10, 11, 17, 18, 19],
        "off_peak_hours": [0, 1, 2, 3, 4, 5, 22, 23],
        "heavy_days": [4, 5, 6],           # Fri, Sat, Sun busiest
        "avg_duration_2w": 125,
        "avg_duration_4w": 155,
        "2w_ratio": 0.64,                  # More 2-wheelers (~64% 2W vs ~36% 4W)
        "daily_bookings_normal": 115,
        "daily_bookings_heavy": 225,       # Fills 50 spots early (~10 AM)
    },
    {
        "parking_id": "PYV-J4CLNR",
        "mongo_id": "6ac878d5647b9ff0e6022e7c",
        "parking_name": "Aakash Parking",
        "total_2w": 100,
        "total_4w": 50,
        "total_capacity": 170,
        # ISBT Flyover hub: strong morning 8-11 AM & evening 6-9 PM surge
        "peak_hours": [8, 9, 10, 18, 19, 20, 21],
        "off_peak_hours": [1, 2, 3, 4, 14, 15],
        "heavy_days": [4, 5, 6],           # Fri-Sun travel surge
        "avg_duration_2w": 150,
        "avg_duration_4w": 210,
        "2w_ratio": 0.41,                  # More 4-wheelers (~59% 4W vs ~41% 2W) at ISBT hub
        "daily_bookings_normal": 210,
        "daily_bookings_heavy": 490,       # Reaches 85%+ full around 10 AM on heavy days
    },
    {
        "parking_id": "PYV-YDWLV3",
        "mongo_id": "6a5e1370369c3a2fb6cb426f",
        "parking_name": "Slog Parking",
        "total_2w": 16,
        "total_4w": 15,
        "total_capacity": 31,
        # Office / tech institute crowd: heavy Mon-Fri morning arrivals, lighter weekends
        "peak_hours": [8, 9, 10, 11, 16, 17, 18],
        "off_peak_hours": [0, 1, 2, 3, 4, 5, 21, 22, 23],
        "heavy_days": [0, 1, 2, 3, 4],     # Mon-Fri weekdays busiest
        "avg_duration_2w": 320,            # ~5.3 hr office/student stay
        "avg_duration_4w": 280,            # ~4.7 hr stay
        "2w_ratio": 0.62,                  # More 2-wheelers (~62% 2W vs ~38% 4W)
        "daily_bookings_normal": 28,       # Lighter weekend traffic
        "daily_bookings_heavy": 62,        # Weekday rush fills 31 spots early (~9 AM)
    },
]

VEHICLE_MODELS_2W = [
    "Honda Activa", "TVS Jupiter", "Royal Enfield Classic",
    "Bajaj Pulsar", "Hero Splendor", "Yamaha FZ",
]
VEHICLE_MODELS_4W = [
    "Maruti Swift", "Hyundai Creta", "Tata Nexon",
    "Honda City", "Toyota Innova", "Mahindra XUV300",
]
STATUS_WEIGHTS = [("completed", 0.87), ("cancelled", 0.09), ("active", 0.04)]
PAYMENT_WEIGHTS = [("online", 0.72), ("cash", 0.28)]


def _hour_weight(hour: int, parking: dict, is_heavy: bool) -> float:
    if hour in parking["peak_hours"]:
        return 5.0 if (is_heavy and hour <= 11) else 4.0
    if hour in parking["off_peak_hours"]:
        return 0.15
    return 1.1


def _pick_weighted(choices: list[tuple[str, float]]) -> str:
    items, weights = zip(*choices)
    return random.choices(items, weights=weights, k=1)[0]


def generate_bookings(parking: dict, start_date: datetime, days: int) -> list[dict]:
    rows = []
    hours = list(range(24))
    pid = parking["parking_id"]
    seq = 1

    for d in range(days):
        current_date = start_date + timedelta(days=d)
        dow = current_date.weekday()
        is_weekend = dow in (5, 6)
        is_heavy = dow in parking["heavy_days"]

        base_n = parking["daily_bookings_heavy"] if is_heavy else parking["daily_bookings_normal"]
        n = max(5, int(base_n * random.uniform(0.88, 1.12)))
        weights = [_hour_weight(h, parking, is_heavy) for h in hours]

        for _ in range(n):
            hour = random.choices(hours, weights=weights, k=1)[0]
            minute = random.randint(0, 59)
            checkin = current_date.replace(hour=hour, minute=minute, second=0)

            is_2w = random.random() < parking["2w_ratio"]
            vehicle_type = "2W" if is_2w else "4W"
            avg_dur = parking["avg_duration_2w"] if is_2w else parking["avg_duration_4w"]
            dur_minutes = max(30, min(600, int(random.gauss(avg_dur, avg_dur * 0.25))))
            checkout = checkin + timedelta(minutes=dur_minutes)

            status = _pick_weighted(STATUS_WEIGHTS)
            payment = _pick_weighted(PAYMENT_WEIGHTS)
            rate = random.choice([20, 25, 30]) if is_2w else random.choice([40, 50, 60])
            total_price = round(max(rate, rate * dur_minutes / 60.0), 2)

            rows.append({
                "booking_id": f"syn_{pid}_{seq}",
                "parking_id": pid,
                "mongo_id": parking["mongo_id"],
                "parking_name": parking["parking_name"],
                "booking_date": current_date.strftime("%Y-%m-%d"),
                "day_of_week": dow,
                "day_name": current_date.strftime("%A"),
                "checkin_hour": hour,
                "checkin_minute": minute,
                "checkin_time": checkin.strftime("%Y-%m-%d %H:%M"),
                "checkout_time": checkout.strftime("%Y-%m-%d %H:%M"),
                "duration_minutes": dur_minutes,
                "vehicle_type": vehicle_type,
                "vehicle_model": random.choice(VEHICLE_MODELS_2W if is_2w else VEHICLE_MODELS_4W),
                "status": status,
                "payment_method": payment,
                "total_price": total_price,
                "is_weekend": int(is_weekend),
                "is_peak_hour": int(hour in parking["peak_hours"]),
                "total_2w_capacity": parking["total_2w"],
                "total_4w_capacity": parking["total_4w"],
                "total_capacity": parking["total_capacity"],
            })
            seq += 1

    return rows


def main():
    base_dir = os.path.dirname(os.path.abspath(__file__))
    data_dir = os.path.join(base_dir, "data")
    os.makedirs(data_dir, exist_ok=True)
    out_path = os.path.join(data_dir, "bookings_synthetic.csv")

    days = 60
    start = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(days=days)

    all_rows = []
    for p in PARKINGS:
        print(f"  Generating {days}-day synthetic data for {p['parking_name']} ({p['parking_id']})...")
        rows = generate_bookings(p, start, days)
        print(f"    -> {len(rows):,} bookings generated")
        all_rows.extend(rows)

    fieldnames = list(all_rows[0].keys())
    with open(out_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(all_rows)

    print(f"\nWrote {len(all_rows):,} rows -> {out_path}")


if __name__ == "__main__":
    main()
