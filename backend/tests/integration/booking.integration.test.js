// backend/tests/integration/booking.integration.test.js
// Integration tests for /api/booking routes
import { describe, it, expect, vi, beforeAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/testApp.js';
import {
  createBuyer,
  createSeller,
  createParkingSpace,
  createBooking,
  generateAccessToken,
} from '../helpers/testFactory.js';

// Mock external services to prevent real external side-effects
vi.mock('../../utils/sendBulkSms.js', () => ({
  sendBulkSms: vi.fn().mockResolvedValue({ success: true }),
}));
vi.mock('../../services/NotificationService.js', () => ({
  default: { sendNotification: vi.fn().mockResolvedValue(true) },
  saveDeviceToken: vi.fn((req, res) => res.json({ success: true })),
}));
vi.mock('../../cronjob.js', () => ({
  sendNotificationToUser: vi.fn().mockResolvedValue(true),
}));
vi.mock('../../services/lockService.js', () => ({
  withLock: vi.fn(async (key, ttl, fn) => fn()),
}));

let app;

beforeAll(() => {
  app = createTestApp();
});

// ─── GET /api/booking/my-bookings ─────────────────────────────────────────────

describe('GET /api/booking/my-bookings', () => {
  it('should return 401 if unauthenticated', async () => {
    const res = await request(app).get('/api/booking/my-bookings');
    expect(res.status).toBe(401);
  });

  it("should return the authenticated user's bookings", async () => {
    const buyer = await createBuyer();
    const seller = await createSeller();
    const space = await createParkingSpace(seller);
    const booking = await createBooking(buyer, space);
    const token = generateAccessToken(buyer);

    const res = await request(app)
      .get('/api/booking/my-bookings')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    // Result should contain the user's booking
    const bookings = Array.isArray(res.body)
      ? res.body
      : res.body.bookings || res.body.data || [];
    const ids = bookings.map((b) => b._id.toString());
    expect(ids).toContain(booking._id.toString());
  });

  it('should NOT return another user bookings', async () => {
    const buyer1 = await createBuyer();
    const buyer2 = await createBuyer();
    const seller = await createSeller();
    const space = await createParkingSpace(seller);
    const booking1 = await createBooking(buyer1, space);
    const token2 = generateAccessToken(buyer2);

    const res = await request(app)
      .get('/api/booking/my-bookings')
      .set('Authorization', `Bearer ${token2}`);

    expect(res.status).toBe(200);
    const bookings = Array.isArray(res.body)
      ? res.body
      : res.body.bookings || res.body.data || [];
    const ids = bookings.map((b) => b._id.toString());
    expect(ids).not.toContain(booking1._id.toString());
  });
});

// ─── GET /api/booking/:id ─────────────────────────────────────────────────────

describe('GET /api/booking/:id', () => {
  it('should return 401 if unauthenticated', async () => {
    const res = await request(app).get('/api/booking/64f1234567890abcdef12345');
    expect(res.status).toBe(401);
  });

  it('should return booking details for the owner', async () => {
    const buyer = await createBuyer();
    const seller = await createSeller();
    const space = await createParkingSpace(seller);
    const booking = await createBooking(buyer, space);
    const token = generateAccessToken(buyer);

    const res = await request(app)
      .get(`/api/booking/${booking._id}`)
      .set('Authorization', `Bearer ${token}`);

    expect([200, 304]).toContain(res.status);
    if (res.status === 200) {
      const data = res.body.booking || res.body;
      expect(data._id.toString()).toBe(booking._id.toString());
    }
  });

  it('should return 404 or 500 for non-existent booking ID', async () => {
    const buyer = await createBuyer();
    const token = generateAccessToken(buyer);
    const fakeId = '64f1234567890abcdef12345';

    const res = await request(app)
      .get(`/api/booking/${fakeId}`)
      .set('Authorization', `Bearer ${token}`);

    expect([404, 500]).toContain(res.status);
  });
});

// ─── POST /api/booking ────────────────────────────────────────────────────────

describe('POST /api/booking validation', () => {
  it('should return 401 if unauthenticated', async () => {
    const res = await request(app).post('/api/booking').send({});
    expect(res.status).toBe(401);
  });

  it('should return 400 when missing required booking fields', async () => {
    const buyer = await createBuyer();
    const token = generateAccessToken(buyer);

    const res = await request(app)
      .post('/api/booking')
      .set('Authorization', `Bearer ${token}`)
      .send({ vehicleType: 'car' }); // missing parkingSpace, startTime, etc.

    expect([400, 422]).toContain(res.status);
  });
});

// ─── DELETE /api/booking/:bookingId ───────────────────────────────────────────

describe('DELETE /api/booking/:bookingId', () => {
  it('should return 401 if unauthenticated', async () => {
    const res = await request(app).delete('/api/booking/64f1234567890abcdef12345');
    expect(res.status).toBe(401);
  });

  it('should allow user to cancel their booking', async () => {
    const buyer = await createBuyer();
    const seller = await createSeller();
    const space = await createParkingSpace(seller);
    const booking = await createBooking(buyer, space, { status: 'confirmed' });
    const token = generateAccessToken(buyer);

    const res = await request(app)
      .delete(`/api/booking/${booking._id}`)
      .set('Authorization', `Bearer ${token}`);

    expect([200, 204]).toContain(res.status);
  });
});

// ─── VEHICLE ROUTES ───────────────────────────────────────────────────────────

describe('Vehicle Routes (/api/booking/add-vehicle & /api/booking/data/vehicles)', () => {
  it('should return 401 for add-vehicle if unauthenticated', async () => {
    const res = await request(app).post('/api/booking/add-vehicle').send({
      make: 'Maruti',
      model: 'Swift',
      vehicleType: 'fourWheeler',
      licensePlate: 'DL01AB1234',
    });
    expect(res.status).toBe(401);
  });

  it('should return 400 if required fields are missing', async () => {
    const buyer = await createBuyer();
    const token = generateAccessToken(buyer);

    const res = await request(app)
      .post('/api/booking/add-vehicle')
      .set('Authorization', `Bearer ${token}`)
      .send({ make: 'Maruti' });

    expect(res.status).toBe(400);
  });

  it('should successfully add a vehicle and retrieve it via /api/booking/data/vehicles', async () => {
    const buyer = await createBuyer();
    const token = generateAccessToken(buyer);

    // 1. Add vehicle
    const addRes = await request(app)
      .post('/api/booking/add-vehicle')
      .set('Authorization', `Bearer ${token}`)
      .send({
        make: 'Hyundai',
        model: 'Creta',
        vehicleType: 'fourWheeler',
        licensePlate: 'MH 12 AB 9999',
        year: 2023,
      });

    expect(addRes.status).toBe(200);
    expect(addRes.body.message).toMatch(/Vehicle added successfully/i);
    expect(addRes.body.vehicles).toBeInstanceOf(Array);
    expect(addRes.body.vehicles.length).toBeGreaterThanOrEqual(1);

    // 2. Fetch vehicles
    const getRes = await request(app)
      .get('/api/booking/data/vehicles')
      .set('Authorization', `Bearer ${token}`);

    expect(getRes.status).toBe(200);
    expect(getRes.body).toBeInstanceOf(Array);
    const added = getRes.body.find((v) => v.licensePlate === 'MH12AB9999');
    expect(added).toBeDefined();
    expect(added.make).toBe('Hyundai');
    expect(added.model).toBe('Creta');
    expect(added.vehicleType).toBe('fourWheeler');

    // 3. Prevent duplicate vehicle plate
    const dupRes = await request(app)
      .post('/api/booking/add-vehicle')
      .set('Authorization', `Bearer ${token}`)
      .send({
        make: 'Hyundai',
        model: 'Creta New',
        vehicleType: 'fourWheeler',
        licensePlate: 'mh12ab9999',
      });
    expect(dupRes.status).toBe(400);
    expect(dupRes.body.message).toMatch(/already exists/i);

    // 4. Delete vehicle
    const delRes = await request(app)
      .delete(`/api/booking/data/vehicles/${added._id}`)
      .set('Authorization', `Bearer ${token}`);

    expect(delRes.status).toBe(200);

    // 5. Verify deletion
    const getAfterDel = await request(app)
      .get('/api/booking/data/vehicles')
      .set('Authorization', `Bearer ${token}`);

    const foundAfterDel = getAfterDel.body.find((v) => v._id.toString() === added._id.toString());
    expect(foundAfterDel).toBeUndefined();
  });
});


