import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import ParkingSpace from '../models/ParkingSpace.js';
import { updateReservePercent } from './parking.service.js';

test('updateReservePercent validates minimum 10% reserve', async () => {
  const fakeId = new mongoose.Types.ObjectId().toString();
  const ownerId = new mongoose.Types.ObjectId();
  const fakeUser = { _id: ownerId, role: 'seller' };

  mock.method(ParkingSpace, 'findById', async () => ({
    _id: fakeId,
    owner: ownerId,
    isDeleted: false,
    walkInReservePercent: 10,
    save: async () => {},
    toObject: function() { return { ...this }; }
  }));

  // Rejects < 10
  await assert.rejects(
    async () => {
      await updateReservePercent({
        id: fakeId,
        user: fakeUser,
        walkInReservePercent: 5,
        protocol: 'http',
        host: 'localhost'
      });
    },
    (err) => {
      assert.match(err.message, /Reserve percentage must be between 10% and 100%/);
      assert.equal(err.status, 400);
      return true;
    }
  );

  // Rejects > 100
  await assert.rejects(
    async () => {
      await updateReservePercent({
        id: fakeId,
        user: fakeUser,
        walkInReservePercent: 105,
        protocol: 'http',
        host: 'localhost'
      });
    },
    (err) => {
      assert.match(err.message, /Reserve percentage must be between 10% and 100%/);
      assert.equal(err.status, 400);
      return true;
    }
  );

  // Rejects unauthorized user (different owner and not admin)
  const strangerUser = { _id: new mongoose.Types.ObjectId(), role: 'buyer' };
  await assert.rejects(
    async () => {
      await updateReservePercent({
        id: fakeId,
        user: strangerUser,
        walkInReservePercent: 15,
        protocol: 'http',
        host: 'localhost'
      });
    },
    (err) => {
      assert.equal(err.status, 403);
      return true;
    }
  );

  // Succeeds for owner with valid percentage >= 10
  let saved = false;
  mock.method(ParkingSpace, 'findById', async () => ({
    _id: fakeId,
    owner: ownerId,
    isDeleted: false,
    walkInReservePercent: 10,
    save: async function() { saved = true; },
    toObject: function() { return { _id: this._id, walkInReservePercent: this.walkInReservePercent }; }
  }));

  const res = await updateReservePercent({
    id: fakeId,
    user: fakeUser,
    walkInReservePercent: 15,
    protocol: 'http',
    host: 'localhost'
  });

  assert.equal(saved, true);
  assert.equal(res.parkingSpace.walkInReservePercent, 15);

  // Succeeds for superAdmin / admin
  const adminUser = { _id: new mongoose.Types.ObjectId(), role: 'superAdmin' };
  const adminRes = await updateReservePercent({
    id: fakeId,
    user: adminUser,
    walkInReservePercent: 20,
    protocol: 'http',
    host: 'localhost'
  });
  assert.equal(adminRes.parkingSpace.walkInReservePercent, 20);
});
