// backend/tests/integration/parking.integration.test.js
// Integration tests for /api/parking routes
import { describe, it, expect, vi, beforeAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/testApp.js';
import { createBuyer, createSeller, createParkingSpace, generateAccessToken } from '../helpers/testFactory.js';

// Mock external services to keep integration tests fast and isolated
vi.mock('../../services/parkingCache.service.js', () => ({
  bustParkingSearchCache: vi.fn().mockResolvedValue(true),
  getParkingSpacesCached: vi.fn(async ({ query }) => {
    const ParkingSpace = (await import('../../models/ParkingSpace.js')).default;
    const spaces = await ParkingSpace.find({ isDeleted: { $ne: true } }).lean();
    return spaces;
  }),
}));
vi.mock('../../middlewares/cache.js', () => ({
  clearCachePattern: vi.fn().mockResolvedValue(true),
  cacheMiddleware: () => (req, res, next) => next(),
}));
vi.mock('../../services/parkingMedia.service.js', () => ({
  processUploadedPhotos: vi.fn().mockResolvedValue([]),
  normalizePhotoUrls: vi.fn((photos) => photos || []),
}));

let app;

beforeAll(() => {
  app = createTestApp();
});

// ─── GET /api/parking ─────────────────────────────────────────────────────────

describe('GET /api/parking', () => {
  it('should return a list of active parking spaces', async () => {
    const seller = await createSeller();
    await createParkingSpace(seller);

    const res = await request(app).get('/api/parking');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThanOrEqual(1);
  });
});

// ─── GET /api/parking/:id ─────────────────────────────────────────────────────

describe('GET /api/parking/:id', () => {
  it('should return 200 and parking details for existing space', async () => {
    const seller = await createSeller();
    const space = await createParkingSpace(seller);

    const res = await request(app).get(`/api/parking/${space._id}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('_id', space._id.toString());
    expect(res.body).toHaveProperty('title', 'Test Parking Space');
  });

  it('should return 404 or 500 for non-existent space ID', async () => {
    const fakeId = '64f1234567890abcdef12345';
    const res = await request(app).get(`/api/parking/${fakeId}`);
    expect([404, 500]).toContain(res.status);
  });
});

// ─── GET /api/parking/my-spaces ───────────────────────────────────────────────

describe('GET /api/parking/my-spaces', () => {
  it('should return 401 when not authenticated', async () => {
    const res = await request(app).get('/api/parking/my-spaces');
    expect(res.status).toBe(401);
  });

  it('should return spaces owned by the authenticated seller', async () => {
    const seller = await createSeller();
    const space = await createParkingSpace(seller);
    const token = generateAccessToken(seller);

    const res = await request(app)
      .get('/api/parking/my-spaces')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    // Should return seller's space
    const ids = Array.isArray(res.body)
      ? res.body.map((s) => s._id)
      : (res.body.spaces || []).map((s) => s._id);
    expect(ids).toContain(space._id.toString());
  });
});

// ─── DELETE /api/parking/:id ──────────────────────────────────────────────────

describe('DELETE /api/parking/:id', () => {
  it('should return 401 when deleting without auth', async () => {
    const seller = await createSeller();
    const space = await createParkingSpace(seller);

    const res = await request(app).delete(`/api/parking/${space._id}`);
    expect(res.status).toBe(401);
  });

  it('should allow the owner to delete their parking space', async () => {
    const seller = await createSeller();
    const space = await createParkingSpace(seller);
    const token = generateAccessToken(seller);

    const res = await request(app)
      .delete(`/api/parking/${space._id}`)
      .set('Authorization', `Bearer ${token}`);

    expect([200, 204]).toContain(res.status);
  });
});
