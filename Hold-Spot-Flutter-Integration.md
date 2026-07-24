# Hold-Spot (1:30 Slot Hold) — Flutter Integration Guide

Status: backend already implements this feature. This document is the client
integration contract for wiring the Flutter app to the existing
`hold-slot` → `create booking` flow so a parking spot is soft-locked for
**90 seconds (1:30)** while the user finishes checkout.

Source of truth on the backend (do not duplicate the 90s constant anywhere
else in the client — always trust the server's `expiresAt`):

- [backend/controllers/booking.js](backend/controllers/booking.js) — `holdSlot`, `releaseSlot`, `createBooking`
- [backend/routes/booking.js](backend/routes/booking.js) — route mounting
- [backend/models/Reservation.js](backend/models/Reservation.js) — hold schema/state machine
- [backend/services/lockService.js](backend/services/lockService.js) — Redis distributed lock
- [backend/services/inventoryService.js](backend/services/inventoryService.js) — capacity resolution

---

## 1. Why a hold exists

Without a hold, two users can both open the booking screen for the last
available spot, both pass the "is it available" check, and both pay —
causing an overbooked slot. The hold reserves the slot the instant the user
picks a time window, for just long enough (90s) to fill in vehicle details
and pay. If they don't finish in time, the hold expires and the slot goes
back into the pool automatically.

---

## 2. Architecture

```mermaid
flowchart LR
    subgraph Flutter App
        UI[Slot Selection / Checkout UI]
        Timer[90s Countdown Controller]
    end

    subgraph Backend [Node.js / Express]
        HoldAPI[POST /api/booking/hold-slot]
        ReleaseAPI[DELETE /api/booking/hold-slot/:id]
        BookAPI[POST /api/booking]
        Lock[Redis distributed lock]
        Socket[Socket.IO]
    end

    Mongo[(MongoDB\nReservation + Booking)]

    UI -->|1. pick spot + time| HoldAPI
    HoldAPI --> Lock
    HoldAPI --> Mongo
    HoldAPI -->|reservationId, expiresAt| Timer
    Timer -->|countdown shown in UI| UI
    UI -->|2. submit within 90s| BookAPI
    BookAPI -->|atomic held->confirmed| Mongo
    UI -.->|cancel / back nav| ReleaseAPI
    ReleaseAPI --> Mongo
    Backend -. slot-held / slot-released / booking-created .-> Socket
    Socket -. optional live refresh .-> UI
```

### Sequence — happy path

```mermaid
sequenceDiagram
    participant App as Flutter App
    participant API as Express API
    participant Redis
    participant Mongo as MongoDB

    App->>API: POST /api/booking/hold-slot
    API->>Redis: acquire lock:parking:{id}:{vehicleType}
    API->>Mongo: count overlapping bookings + active reservations
    API->>Mongo: create Reservation(status=held_soft, expiresAt=now+90s)
    API-->>App: 200 { reservationId, expiresAt }
    App->>App: start countdown from expiresAt (server time, not local +90s)
    Note over App: user fills vehicle details / payment
    App->>API: POST /api/booking { reservationId, ... }
    API->>Mongo: findOneAndUpdate(held_soft/held_hard -> confirmed, expiresAt>now)
    API->>Mongo: create Booking (status=accepted, paymentStatus=pending)
    API-->>App: 201 { booking }
```

### Sequence — hold expires before submit

```mermaid
sequenceDiagram
    participant App as Flutter App
    participant API as Express API

    App->>API: POST /api/booking/hold-slot
    API-->>App: 200 { reservationId, expiresAt }
    Note over App: 90s pass, user hasn't submitted
    App->>App: local countdown hits 0 -> disable "Confirm" button
    App->>API: POST /api/booking { reservationId, ... } (late submit)
    API-->>App: 400 "Your slot hold has expired. Please reserve the slot again."
    App->>App: show "Hold expired" dialog -> re-run hold-slot
```

---

## 3. Backend API reference

Base URL: `{{BASE_URL}}/api` (mounted at `app.use('/api/booking', bookingRoutes)`
in [backend/index.js](backend/index.js)). All endpoints below require auth.

Auth header on every call:

```
Authorization: Bearer <jwt access token>
```

### 3.1 `POST /api/booking/hold-slot`

Creates a 90-second soft hold on a spot for a given vehicle type + time
window.

**Request body**

| field | type | required | notes |
|---|---|---|---|
| `parkingSpaceId` | string (ObjectId) | yes | |
| `vehicleType` | `"twoWheeler" \| "fourWheeler" \| "heavyWheeler"` | yes | |
| `startTime` | ISO 8601 string | yes | |
| `endTime` | ISO 8601 string | yes, must be after `startTime` | |

```json
{
  "parkingSpaceId": "665f1c2b9a1e4a0012ab34cd",
  "vehicleType": "fourWheeler",
  "startTime": "2026-07-24T10:00:00.000Z",
  "endTime": "2026-07-24T12:00:00.000Z"
}
```

**Success — 200**

```json
{
  "success": true,
  "reservationId": "66a0f5...e2",
  "expiresAt": "2026-07-24T09:31:30.000Z"
}
```

`expiresAt` is the field the client must use to drive the countdown — it is
`now + 90s` computed on the server.

**Errors**

| status | body.message | meaning | client action |
|---|---|---|---|
| 400 | `Missing required fields` | one of the 4 fields absent | fix request, don't retry blindly |
| 400 | `Invalid times` | bad/unparseable dates or `endTime <= startTime` | fix request |
| 400 | `No slots available for the selected time interval` | capacity exhausted (existing bookings + other active holds) | show "slot just taken", let user pick another slot/time |
| 401 | `Not authorized...` | missing/invalid/expired token | re-auth |
| 409 | `Server busy, please try again` | Redis lock contention/timeout (5s) after 3 internal retries | client may auto-retry once after ~600ms, otherwise show a lightweight "try again" toast |
| 500 | `Server error` | unexpected | show generic error |

### 3.2 `DELETE /api/booking/hold-slot/:id`

Releases a hold early (user cancels checkout, navigates away, or picks a
different slot). `:id` is the `reservationId` from 3.1.

- Idempotent and ownership-scoped: it only updates a reservation owned by
  the current user; calling it twice, or after it already expired, is safe
  and always returns `200 { success: true }`.
- **Best-effort by design.** If the app is offline or the request fails,
  do not block navigation on it — the hold self-expires at `expiresAt`
  server-side regardless, so there's no orphaned lock to worry about.

**Success — 200**

```json
{ "success": true }
```

### 3.3 `POST /api/booking` (consumes the hold)

Creates the real booking. Pass the `reservationId` from step 3.1 so the
server can atomically flip the hold `held_soft`/`held_hard` → `confirmed`
instead of re-checking capacity from scratch.

**Request body** (fields relevant to the hold flow; see
[backend/controllers/booking.js](backend/controllers/booking.js) for the
full set used by pricing/pass logic)

| field | type | required | notes |
|---|---|---|---|
| `reservationId` | string | **yes, for the held flow** | omit only for legacy/non-hold callers — don't do this from the app |
| `parkingSpaceId` | string | yes | |
| `startTime` / `endTime` | ISO 8601 | yes | should match the hold |
| `vehicleType` | string | yes | should match the hold |
| `vehicleNumber` | string | yes | |
| `vehicleModel` | string | no | |
| `contactNumber` | string | yes | |
| `chassisNumber` | string | no | |
| `durationType` | `"hourly" \| "day" \| "pass"` | yes | |
| `passType` | `"weekly" \| "monthly"` | required if `durationType === "pass"` | |

**Success — 201**

```json
{
  "message": "Booking created",
  "booking": { "_id": "...", "status": "accepted", "paymentStatus": "pending", "...": "..." }
}
```

(Pass bookings return an additional `passCode`.)

**Hold-specific error responses**

| status | body.message | meaning | client action |
|---|---|---|---|
| 400 | `Your slot hold has expired. Please reserve the slot again.` | `expiresAt` passed, or hold was released/already consumed by something else | send user back to re-run `hold-slot` |
| 200 | `Booking already created` (with `booking`) | duplicate submit for the *same* `reservationId` (e.g. double-tap, retry after timeout) | treat as success, navigate to confirmation using the returned booking |
| 409 | `Booking is already being processed. Please wait a moment.` | a concurrent submit for the same hold is mid-flight | disable the submit button while in flight to avoid this; on receipt, just wait/poll `my-bookings` rather than resubmitting |

### 3.4 Socket.IO events (optional, for live UI refresh only)

The server broadcasts these globally (no room scoping) via `global.io.emit(...)`
in [backend/controllers/booking.js](backend/controllers/booking.js). They are
**not** required to drive the countdown — only useful if you want other
users' screens (e.g. a live map/list of a parking space) to refresh when a
spot becomes held/released without polling.

| event | payload | when |
|---|---|---|
| `slot-held` | `{ parkingSpaceId, vehicleType }` | a hold is created |
| `slot-released` | `{ parkingSpaceId, vehicleType }` | a hold is released (manual or... see §6 caveat) |
| `booking-created` | `{ booking }` | a booking is created from a consumed hold |

If wired, use `socket_io_client` and connect once app-wide; don't open a
socket per screen.

---

## 4. Reservation state machine

```mermaid
stateDiagram-v2
    [*] --> held_soft: POST /hold-slot
    held_soft --> confirmed: POST /api/booking (reservationId)
    held_soft --> released: DELETE /hold-slot/:id
    held_soft --> [*]: expiresAt passes (excluded from future capacity checks)
    held_hard --> confirmed
    confirmed --> [*]
```

Notes for the Flutter team:

- `held_hard` exists in the schema enum but nothing currently transitions a
  reservation into it — treat it as reserved for future use, not something
  the client needs to branch on today.
- There is **no scheduled job that flips expired holds to an `expired`
  status** — expiry is enforced implicitly by every capacity/consumption
  query filtering on `expiresAt: { $gt: now }`. Functionally identical from
  the client's point of view (an expired hold behaves exactly like a
  released one), just don't expect to see `status: "expired"` come back
  from any endpoint.

---

## 5. Flutter implementation

### 5.1 Layering

```
lib/
  core/
    api/
      api_client.dart          // Dio instance + auth interceptor
  features/
    booking/
      data/
        hold_slot_api.dart      // holdSlot(), releaseSlot(), createBooking()
        hold_slot_models.dart   // HoldSlotResult, HoldSlotException
      controller/
        hold_timer_controller.dart // countdown + lifecycle-safe expiry
      presentation/
        slot_hold_banner.dart      // mm:ss countdown UI
        booking_checkout_screen.dart
```

The example code below uses `ChangeNotifier` + `Timer` so it drops into any
state-management setup (Provider, Riverpod's `ChangeNotifierProvider`,
plain `StatefulWidget`, etc.) — swap the base class if your app already
standardizes on Riverpod/Bloc.

### 5.2 Golden rule: derive the countdown from `expiresAt`, never from a local `+90s`

Do **not** do `Future.delayed(Duration(seconds: 90))`. That timer keeps
running (or gets suspended, depending on platform) independent of the
server's actual clock, and it does not survive the app being backgrounded
and killed by the OS then relaunched into the same screen. Always compute:

```dart
Duration remaining = expiresAt.toUtc().difference(DateTime.now().toUtc());
```

recomputed every tick and every time the app resumes from background. This
makes the client resilient to backgrounding, clock drift, and screen
rebuilds.

### 5.3 Data models

```dart
// hold_slot_models.dart

class HoldSlotResult {
  final String reservationId;
  final DateTime expiresAt; // always UTC

  HoldSlotResult({required this.reservationId, required this.expiresAt});

  factory HoldSlotResult.fromJson(Map<String, dynamic> json) {
    return HoldSlotResult(
      reservationId: json['reservationId'] as String,
      expiresAt: DateTime.parse(json['expiresAt'] as String).toUtc(),
    );
  }
}

/// Thrown for the specific, user-facing hold-flow failures.
class HoldSlotException implements Exception {
  final String message;
  final HoldSlotErrorType type;
  HoldSlotException(this.message, this.type);
}

enum HoldSlotErrorType {
  noSlotsAvailable, // 400 "No slots available..."
  holdExpired,       // 400 "Your slot hold has expired..."
  serverBusy,        // 409 lock contention on hold-slot
  bookingInFlight,    // 409 on create booking (duplicate concurrent submit)
  unauthorized,       // 401
  validation,         // other 400s
  unknown,            // 500 / network
}
```

### 5.4 API calls

```dart
// hold_slot_api.dart
import 'package:dio/dio.dart';

class HoldSlotApi {
  final Dio _dio; // configured with baseUrl + Authorization interceptor
  HoldSlotApi(this._dio);

  Future<HoldSlotResult> holdSlot({
    required String parkingSpaceId,
    required String vehicleType, // twoWheeler | fourWheeler | heavyWheeler
    required DateTime startTime,
    required DateTime endTime,
  }) async {
    try {
      final res = await _dio.post('/booking/hold-slot', data: {
        'parkingSpaceId': parkingSpaceId,
        'vehicleType': vehicleType,
        'startTime': startTime.toUtc().toIso8601String(),
        'endTime': endTime.toUtc().toIso8601String(),
      });
      return HoldSlotResult.fromJson(res.data as Map<String, dynamic>);
    } on DioException catch (e) {
      throw _mapHoldError(e);
    }
  }

  /// Best-effort release. Never let a failure here block navigation —
  /// the hold self-expires server-side even if this call never lands.
  Future<void> releaseSlot(String reservationId) async {
    try {
      await _dio.delete('/booking/hold-slot/$reservationId');
    } catch (_) {
      // swallow: fire-and-forget by design, see §3.2
    }
  }

  Future<Map<String, dynamic>> createBooking({
    required String reservationId,
    required String parkingSpaceId,
    required DateTime startTime,
    required DateTime endTime,
    required String vehicleType,
    required String vehicleNumber,
    String? vehicleModel,
    required String contactNumber,
    String? chassisNumber,
    required String durationType, // hourly | day | pass
    String? passType,             // weekly | monthly (durationType == pass)
  }) async {
    try {
      final res = await _dio.post('/booking', data: {
        'reservationId': reservationId,
        'parkingSpaceId': parkingSpaceId,
        'startTime': startTime.toUtc().toIso8601String(),
        'endTime': endTime.toUtc().toIso8601String(),
        'vehicleType': vehicleType,
        'vehicleNumber': vehicleNumber,
        if (vehicleModel != null) 'vehicleModel': vehicleModel,
        'contactNumber': contactNumber,
        if (chassisNumber != null) 'chassisNumber': chassisNumber,
        'durationType': durationType,
        if (passType != null) 'passType': passType,
      });
      return res.data as Map<String, dynamic>;
    } on DioException catch (e) {
      throw _mapBookingError(e);
    }
  }

  HoldSlotException _mapHoldError(DioException e) {
    final status = e.response?.statusCode;
    final msg = (e.response?.data is Map)
        ? (e.response!.data['message'] as String? ?? 'Unknown error')
        : 'Network error';
    if (status == 400 && msg.contains('No slots available')) {
      return HoldSlotException(msg, HoldSlotErrorType.noSlotsAvailable);
    }
    if (status == 401) return HoldSlotException(msg, HoldSlotErrorType.unauthorized);
    if (status == 409) return HoldSlotException(msg, HoldSlotErrorType.serverBusy);
    if (status == 400) return HoldSlotException(msg, HoldSlotErrorType.validation);
    return HoldSlotException(msg, HoldSlotErrorType.unknown);
  }

  HoldSlotException _mapBookingError(DioException e) {
    final status = e.response?.statusCode;
    final msg = (e.response?.data is Map)
        ? (e.response!.data['message'] as String? ?? 'Unknown error')
        : 'Network error';
    if (status == 400 && msg.contains('hold has expired')) {
      return HoldSlotException(msg, HoldSlotErrorType.holdExpired);
    }
    if (status == 409) return HoldSlotException(msg, HoldSlotErrorType.bookingInFlight);
    if (status == 401) return HoldSlotException(msg, HoldSlotErrorType.unauthorized);
    if (status == 400) return HoldSlotException(msg, HoldSlotErrorType.validation);
    return HoldSlotException(msg, HoldSlotErrorType.unknown);
  }
}
```

### 5.5 Countdown controller (lifecycle-safe)

```dart
// hold_timer_controller.dart
import 'dart:async';
import 'package:flutter/widgets.dart';

class HoldTimerController extends ChangeNotifier with WidgetsBindingObserver {
  final String reservationId;
  final DateTime expiresAt; // UTC
  Timer? _ticker;
  Duration remaining = Duration.zero;
  bool expired = false;

  HoldTimerController({required this.reservationId, required this.expiresAt}) {
    WidgetsBinding.instance.addObserver(this);
    _tick(); // compute immediately, don't wait a full second
    _ticker = Timer.periodic(const Duration(seconds: 1), (_) => _tick());
  }

  void _tick() {
    final now = DateTime.now().toUtc();
    final left = expiresAt.difference(now);
    remaining = left.isNegative ? Duration.zero : left;
    if (remaining == Duration.zero && !expired) {
      expired = true;
      _ticker?.cancel();
    }
    notifyListeners();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // Recompute the instant we come back to foreground — don't rely on
    // the periodic timer having "caught up" after being suspended by iOS/Android.
    if (state == AppLifecycleState.resumed) _tick();
  }

  String get mmss {
    final s = remaining.inSeconds;
    final m = (s ~/ 60).toString().padLeft(2, '0');
    final ss = (s % 60).toString().padLeft(2, '0');
    return '$m:$ss';
  }

  @override
  void dispose() {
    _ticker?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }
}
```

### 5.6 Screen wiring (checkout flow)

```dart
// booking_checkout_screen.dart (essential wiring only)

class BookingCheckoutScreen extends StatefulWidget {
  final String parkingSpaceId;
  final String vehicleType;
  final DateTime startTime;
  final DateTime endTime;
  const BookingCheckoutScreen({super.key, required this.parkingSpaceId,
      required this.vehicleType, required this.startTime, required this.endTime});

  @override
  State<BookingCheckoutScreen> createState() => _BookingCheckoutScreenState();
}

class _BookingCheckoutScreenState extends State<BookingCheckoutScreen> {
  final _api = HoldSlotApi(dio); // inject via DI in real app
  HoldTimerController? _timer;
  bool _holding = true;
  bool _submitting = false;
  String? _holdError;

  @override
  void initState() {
    super.initState();
    _startHold();
  }

  Future<void> _startHold() async {
    setState(() { _holding = true; _holdError = null; });
    try {
      final hold = await _api.holdSlot(
        parkingSpaceId: widget.parkingSpaceId,
        vehicleType: widget.vehicleType,
        startTime: widget.startTime,
        endTime: widget.endTime,
      );
      _timer?.dispose();
      _timer = HoldTimerController(reservationId: hold.reservationId, expiresAt: hold.expiresAt)
        ..addListener(() => setState(() {}));
    } on HoldSlotException catch (e) {
      setState(() => _holdError = e.message); // e.g. "slot just taken" -> prompt pick another
    } finally {
      setState(() => _holding = false);
    }
  }

  Future<void> _releaseAndPop() async {
    final id = _timer?.reservationId;
    if (id != null) unawaited(_api.releaseSlot(id)); // fire-and-forget, see §3.2
    if (mounted) Navigator.of(context).pop();
  }

  Future<void> _submit() async {
    final timer = _timer;
    if (timer == null || timer.expired) return; // guard: button should already be disabled
    setState(() => _submitting = true);
    try {
      final result = await _api.createBooking(
        reservationId: timer.reservationId,
        parkingSpaceId: widget.parkingSpaceId,
        startTime: widget.startTime,
        endTime: widget.endTime,
        vehicleType: widget.vehicleType,
        vehicleNumber: /* from form */ '',
        contactNumber: /* from form */ '',
        durationType: 'hourly',
      );
      // navigate to confirmation with result['booking']
    } on HoldSlotException catch (e) {
      if (e.type == HoldSlotErrorType.holdExpired) {
        _showExpiredDialog();
      } else if (e.type == HoldSlotErrorType.bookingInFlight) {
        // a submit is already mid-flight for this hold — do not resubmit;
        // surface a "processing..." state and check my-bookings instead
      } else {
        // show e.message
      }
    } finally {
      setState(() => _submitting = false);
    }
  }

  void _showExpiredDialog() {
    showDialog(
      context: context,
      builder: (_) => AlertDialog(
        title: const Text('Hold expired'),
        content: const Text('Your 90-second hold on this spot ran out. Reserve it again?'),
        actions: [
          TextButton(onPressed: () { Navigator.pop(context); _startHold(); }, child: const Text('Try again')),
          TextButton(onPressed: () => Navigator.of(context)..pop()..pop(), child: const Text('Cancel')),
        ],
      ),
    );
  }

  @override
  void dispose() {
    // Back button / OS back-swipe / programmatic pop: release best-effort.
    final id = _timer?.reservationId;
    if (id != null) unawaited(_api.releaseSlot(id));
    _timer?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: false,
      onPopInvokedWithPop: (didPop, _) { if (!didPop) _releaseAndPop(); },
      child: Scaffold(
        appBar: AppBar(title: const Text('Confirm booking')),
        body: Column(children: [
          if (_timer != null) SlotHoldBanner(controller: _timer!),
          if (_holdError != null) Text(_holdError!),
          // ...vehicle/contact form fields...
          FilledButton(
            onPressed: (_timer?.expired ?? true) || _submitting ? null : _submit,
            child: Text(_submitting ? 'Booking...' : 'Confirm booking'),
          ),
        ]),
      ),
    );
  }
}
```

### 5.7 Countdown banner

```dart
// slot_hold_banner.dart
class SlotHoldBanner extends StatelessWidget {
  final HoldTimerController controller;
  const SlotHoldBanner({super.key, required this.controller});

  @override
  Widget build(BuildContext context) {
    final urgent = controller.remaining.inSeconds <= 15 && !controller.expired;
    return AnimatedBuilder(
      animation: controller,
      builder: (_, __) => Container(
        color: controller.expired ? Colors.grey.shade300 : (urgent ? Colors.red.shade50 : Colors.amber.shade50),
        padding: const EdgeInsets.all(12),
        child: Text(
          controller.expired
              ? 'Hold expired'
              : 'Spot held for ${controller.mmss}',
          style: TextStyle(
            color: controller.expired ? Colors.grey.shade700 : (urgent ? Colors.red : Colors.orange.shade900),
            fontWeight: FontWeight.bold,
          ),
        ),
      ),
    );
  }
}
```

---

## 6. Error handling matrix (client-facing copy suggestions)

| Scenario | Source | Suggested UX |
|---|---|---|
| `No slots available for the selected time interval` | `hold-slot` 400 | "That slot was just taken. Try another time or spot." → back to slot picker |
| `Server busy, please try again` | `hold-slot` 409 | Auto-retry once (~600ms), then "Having trouble reserving — tap to retry" |
| `Your slot hold has expired...` | `POST /booking` 400 | Modal: "Hold expired" → re-run `hold-slot` on "Try again" |
| `Booking is already being processed...` | `POST /booking` 409 | Disable submit while a request is in flight so this shouldn't normally surface; if seen, show a spinner and poll `GET /api/booking/my-bookings` rather than resubmitting |
| `Booking already created` (200, duplicate submit) | `POST /booking` 200 | Treat as success — navigate to confirmation with the returned `booking` |
| Network/timeout on `hold-slot` | client | Show retry; no state was created server-side if the request never landed |
| Network/timeout on `releaseSlot` | client | Ignore — best-effort by design, see §3.2 |
| Network/timeout on `createBooking` after hold likely succeeded | client | **Don't blindly retry with a new hold.** Retry the same `POST /booking` call with the same `reservationId` — it's idempotent (§3.3 duplicate-submit case) and will either return the existing booking or a clean expired/in-flight error. |

---

## 7. Edge cases the client must handle

- **App backgrounded past 90s, then resumed**: `didChangeAppLifecycleState`
  recomputes `remaining` from `expiresAt` on resume — the UI must show
  "expired" immediately, not a stale countdown that still had time left
  when the app was backgrounded.
- **User double-taps "Confirm booking"**: disable the button on first tap
  (`_submitting` guard above); if a duplicate somehow reaches the server,
  §3.3's idempotent handling covers it server-side too.
- **User picks a different time/spot mid-hold**: release the old
  `reservationId` (fire-and-forget) before starting a new `hold-slot` call
  for the new selection — don't hold two slots for one user at once.
- **Offline when leaving the checkout screen**: `releaseSlot` fails
  silently; no cleanup needed client-side, the hold expires on its own.
- **Clock skew on device**: irrelevant — `remaining` is computed from the
  server's `expiresAt` vs. `DateTime.now()`; only device clock drift
  (not server drift) affects display, and by nature self-corrects every
  tick rather than accumulating error.

---

## 8. Testing checklist

- [ ] Hold a slot, submit within 90s → booking succeeds, reservation status `confirmed`
- [ ] Hold a slot, wait 91s, then submit → 400 `hold has expired`, UI shows "Try again" modal
- [ ] Hold a slot, background the app for >90s, resume → banner shows "expired" immediately, not a live countdown
- [ ] Hold a slot, navigate back before submitting → `DELETE /hold-slot/:id` fired; immediately re-holding the same slot from a second test account succeeds (proves release worked)
- [ ] Two accounts hold the last available slot for overlapping windows concurrently → second `hold-slot` call gets 400 `No slots available`
- [ ] Kill network mid-`hold-slot` → client shows retry, no orphaned UI state
- [ ] Kill network mid-`createBooking` (after hold succeeded) → retry same request with same `reservationId` → resolves cleanly (either booking returned or expired message), no duplicate booking created
- [ ] Double-tap "Confirm booking" rapidly → only one booking created
- [ ] Pass-type booking (`durationType: "pass"`) through the same hold flow → `passCode` returned

---

## 9. Config reference

| Constant | Value | Where enforced |
|---|---|---|
| Hold duration | 90 seconds | Server-only, in `holdSlot` ([backend/controllers/booking.js:143](backend/controllers/booking.js#L143)). Client must read `expiresAt` from the response, never hardcode `+90s` locally. |
| Redis lock TTL / retries | 5000ms, 3 attempts, 500ms backoff | [backend/services/lockService.js](backend/services/lockService.js) — informs why a 409 is transient and worth one client-side retry |
| Vehicle types | `twoWheeler`, `fourWheeler`, `heavyWheeler` | Must match exactly (case-sensitive) across `hold-slot` and `booking` calls |
