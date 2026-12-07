# AI Parking Intelligence, Recommendation Scoring & UI Documentation

This document covers the AI occupancy prediction pipeline, safeguarded recommendation ranking, frontend UI updates, and API specifications added across the ML service, Node.js backend, and React frontend.

---

## 1. Summary of Features & Changes

### A. ML Training & Inference (`backend/ml/`)
* **`train_model.py`:**
  * Ingests `dehradun_4venues_60days_24hour_hourly_occupancy.csv` alongside `bookings_mongo.csv`, `bookings_synthetic.csv`, and `bookings_realtime.csv`.
  * Uses sample weighting (`bookings: 1.5`, `is_original_snapshot: 1.0`, `hourly_interpolated: 0.25`, `boundary_extrapolated: 0.15`) so real observations take precedence over interpolated overnight ramps.
  * Added active Indian/Uttarakhand holiday calendar (`HOLIDAY_CALENDAR`) and `is_holiday` to `feature_cols`:
    `["hour", "day_of_week", "is_weekend", "is_holiday", "month", "sin_hour", "cos_hour"]`.
* **`parking_chatbot.py`:**
  * Added `load_registry_map()` to map MongoDB `_id` strings to `PYV-*` model codes from `models/parking_registry.json`.
  * Added `POST /predict-batch` for fast, structured window predictions across multiple parking venues, returning `occupancy_pct`, `min_occupancy_pct`, `max_occupancy_pct`, `slot_full_prob_pct`, `demand_level`, `is_holiday`, `holiday_name`, `is_weekend`, `day_pattern`, and `validated`.

### B. Node Backend Intelligence & Safeguarded Ranking (`backend/services/`)
* **`parkingIntelligence.service.js` & `parkingSearch.service.js`:**
  * Enriches `GET /api/parking` results via `POST /predict-batch` (with a `1500ms` timeout and automatic fallback to local `*_stats.json` `ml_predictions_matrix` or live DB capacity if the ML service is offline).
  * **Three Recommendation Safeguards:**
    1. **Eligibility First (`isEligibleForRecommendation`):** Disqualifies offline, expired, deleted, zero-availability, or vehicle-incompatible venues before scoring.
    2. **Reliability First:** Unvalidated predictions (`!trained_with_sklearn` or `model_status !== 'validated'`) receive `reliability = 0` and cannot inflate `availability` or `fullLotRisk` scores (falling back to verified live capacity).
    3. **Intent-Aware Normalized Scoring (`0–1`, weights summing to `1.00`):**
       * **`balanced` (default):** `availability 0.28` · `fullLotRisk 0.22` · `distance 0.20` · `price 0.12` · `discount 0.08` · `reliability 0.10`
       * **`cheapest`:** `availability 0.18` · `fullLotRisk 0.12` · `distance 0.10` · `price 0.35` · `discount 0.15` · `reliability 0.10`
       * **`closest`:** `availability 0.20` · `fullLotRisk 0.15` · `distance 0.42` · `price 0.08` · `discount 0.05` · `reliability 0.10`
       * **`most_available`:** `availability 0.42` · `fullLotRisk 0.23` · `distance 0.15` · `price 0.05` · `discount 0.05` · `reliability 0.10`
  * Moves the highest-scoring eligible venue (`isAiRecommended: true`) to index `0` of the returned array.

### C. Frontend (`frontend/src/`)
* **`PublicLanding.tsx`:** Passes `startTime` and `endTime` from `arrivalDate` and `departureDate` in `/search?...` URL parameters on "Find Parking" and "Near Me" navigation.
* **`FindParking.tsx`:**
  * Reads `startTime` and `endTime` from URL query parameters and passes them to `parkingService.getNearbySpaces(...)` / `getAllSpaces(...)`.
  * Always places the `AI Recommended` card at the top of the list with a floating `#E01E42` badge.
  * Renders a 2×2 card grid using **Lucide icons only (no emojis)**:
    1. **Parking Space Available:** ML-predicted free slot range scaled to the selected vehicle category (`Car`, `Bike`, `Heavy`, or `All`).
    2. **Distance:** Haversine distance from `userLocation` (`X m away` / `X.X km away`), or clickable `Use my location` button if GPS is not yet enabled.
    3. **Occupancy Status:** Color-coded explanatory sentence (`Low` → *"Parking is expected to be easily available."*, `Moderate` → *"Parking demand is increasing. Availability may become limited."*, `High` → *"Parking is expected to be very busy. Booking early is recommended."*).
    4. **Discount:** Venue `discount` (`{discount}% OFF` or `Standard rate`).
  * Displays window-duration pricing (`₹X / Y hrs`) when arrival & departure are set, and removes `total spots` from the card.
  * Color-codes map markers (`P ₹X`) and adds an `Easy · Filling · Busy` legend on the map.

---

## 2. API Specifications

### Endpoint 1: Search & Enriched Parking Spaces

* **Endpoint:** `/api/parking`
* **Request Type:** `GET`
* **Route Handler:** `backend/routes/parking.routes.js` → `backend/controllers/parking.controller.js` (`getParkingSpaces`)

#### Query Parameters

| Parameter | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `lat` | `number` | No | Latitude for geospatial search and internal `distanceScore`. |
| `lng` | `number` | No | Longitude for geospatial search and internal `distanceScore`. |
| `radius` | `number` | No | Search radius in meters (default: `5000`). |
| `startTime` | `string` (ISO 8601) | No | Arrival timestamp for booking availability and ML prediction window. |
| `endTime` | `string` (ISO 8601) | No | Departure timestamp for booking availability and ML prediction window. |
| `vehicleType` | `string` | No | `car` / `fourWheeler`, `bike` / `twoWheeler`, `heavy` / `heavyWheeler`, or `all`. |
| `onlyAvailable` | `'true' \| 'false'` | No | Excludes spaces with `availableSpots === 0` when time window is provided. |
| `intent` / `sortBy` | `string` | No | Ranking profile: `balanced` (default), `cheapest`, `closest`, or `most_available`. |
| `minDiscount` | `number` | No | Minimum venue discount percentage (`0–100`). |
| `hasOffer` | `'true' \| 'false'` | No | When `'true'`, filters to venues with `discount > 0`. |
| `minPrice`, `maxPrice` | `number` | No | Hourly base price range filter. |
| `rating` | `number` | No | Minimum venue rating filter. |
| `amenities` | `string` | No | Comma-separated list of required amenities. |
| `parkingType` | `string` | No | Venue type filter (`home`, `government`, `private`, etc.). |
| `pinkParkingOnly` | `'true' \| 'false'` | No | Filter for pink parking spaces. |
| `page` | `number` | No | Page number for pagination (default: `1`). |
| `limit` | `number` | No | Page size (default: `10`). |

#### Request Body
* None (`GET` request).

#### Success Response (`200 OK`)
```json
{
  "data": [
    {
      "_id": "6a5e1370369c3a2fb6cb426f",
      "title": "Slog Parking",
      "totalSpots": 170,
      "availableSpots": 80,
      "discount": 40,
      "vehicleSpots": {
        "twoWheeler": 60,
        "fourWheeler": 90,
        "heavyWheeler": 20
      },
      "vehicleAvailability": {
        "twoWheeler": 55,
        "fourWheeler": 80,
        "heavyWheeler": 20
      },
      "pricing": {
        "hourly": {
          "fourWheeler": {
            "slabs": [{ "fromHour": 0, "toHour": 1, "price": 50, "type": "fixed" }]
          }
        }
      },
      "intelligence": {
        "predictedMinSpots": 42,
        "predictedMaxSpots": 54,
        "demandLevel": "Moderate",
        "occupancyPct": 52.3,
        "slotFullProbPct": 12.0,
        "isHoliday": false,
        "holidayName": null,
        "isWeekend": false,
        "dayPattern": "Weekday Pattern",
        "isAiRecommended": true,
        "isMlBacked": true,
        "isValidated": true,
        "intentProfile": "balanced",
        "recommendationScore": 0.8369,
        "scoreBreakdown": {
          "availability": 1,
          "fullLotRisk": 0.477,
          "distance": 1,
          "price": 1,
          "discount": 0.4,
          "reliability": 1
        },
        "source": "sklearn_random_forest",
        "updatedAt": "2026-12-03T05:05:00.000Z"
      }
    }
  ],
  "total": 1,
  "page": 1,
  "limit": 10,
  "totalPages": 1
}
```

#### Error Responses
* **`4xx` (Custom domain/validation error via `err.status`):**
```json
{
  "message": "Invalid query parameter"
}
```
* **`500 Internal Server Error`:**
```json
{
  "message": "Failed to fetch parking spaces",
  "error": "<error message>"
}
```

---

### Endpoint 2: Batch ML Occupancy Prediction (FastAPI Service)

* **Endpoint:** `POST http://localhost:5050/predict-batch` *(configurable via `PARKING_ML_URL`)*
* **Request Type:** `POST`
* **Route Handler:** `backend/ml/parking_chatbot.py` (`predict_batch`)

#### Parameters
* None (all inputs are sent in the JSON request body).

#### Request Body (`application/json`)
```json
{
  "parking_ids": ["6ac878d5647b9ff0e6022e7c", "PYV-YDWLV3"],
  "arrival_iso": "2026-12-03T10:30:00+05:30",
  "departure_iso": "2026-12-03T12:30:00+05:30",
  "vehicle_type": "fourWheeler"
}
```

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `parking_ids` | `string[]` | Yes | List of MongoDB `_id` strings or `PYV-*` model codes. |
| `arrival_iso` | `string \| null` | No | Arrival ISO timestamp (defaults to current IST time). |
| `departure_iso` | `string \| null` | No | Departure ISO timestamp (defaults to `arrival + 1 hr`). |
| `vehicle_type` | `string \| null` | No | Optional vehicle category (`twoWheeler`, `fourWheeler`, `heavyWheeler`). |

#### Success Response (`200 OK`)
```json
{
  "arrival_ist": "2026-12-03T10:30:00+05:30",
  "departure_ist": "2026-12-03T12:30:00+05:30",
  "is_holiday": false,
  "holiday_name": null,
  "is_weekend": false,
  "day_pattern": "Weekday Pattern",
  "predictions": {
    "6ac878d5647b9ff0e6022e7c": {
      "parking_id": "6ac878d5647b9ff0e6022e7c",
      "ml_code": "PYV-J4CLNR",
      "ml_available": true,
      "occupancy_pct": 38.5,
      "min_occupancy_pct": 34.0,
      "max_occupancy_pct": 43.0,
      "slot_full_prob_pct": 5.0,
      "demand_level": "Low",
      "is_holiday": false,
      "holiday_name": null,
      "is_weekend": false,
      "day_pattern": "Weekday Pattern",
      "data_rows": 1440,
      "trained_with_sklearn": true,
      "model_status": "validated",
      "validated": true,
      "source": "sklearn_random_forest"
    }
  }
}
```

*When a venue ID is not present in `MODEL_STATS`:*
```json
{
  "parking_id": "unknown-id",
  "ml_available": false,
  "validated": false,
  "is_holiday": false,
  "holiday_name": null,
  "is_weekend": false,
  "day_pattern": "Weekday Pattern"
}
```

#### Error Response (`422 Unprocessable Entity` — FastAPI / Pydantic Validation Error)
```json
{
  "detail": [
    {
      "type": "missing",
      "loc": ["body", "parking_ids"],
      "msg": "Field required"
    }
  ]
}
```

> **Resilience Note:** If the Python FastAPI service is offline or times out after `1500ms`, `parkingIntelligence.service.js` catches the failure and automatically falls back to local `*_stats.json` `ml_predictions_matrix` or live DB capacity so `GET /api/parking` never fails.
