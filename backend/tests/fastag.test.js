import test from 'node:test';
import assert from 'node:assert';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import FastagSettings from '../models/FastagSettings.js';
import FastagDevice from '../models/FastagDevice.js';
import ParkingFastagConfig from '../models/ParkingFastagConfig.js';
import FastagSecurityEvent from '../models/FastagSecurityEvent.js';

dotenv.config();

test('FASTag Database Models Integration Tests', async (t) => {
  // Connect to the DB
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(process.env.MONGODB_URI);
  }

  await t.test('Should retrieve FastagSettings defaults cleanly', async () => {
    // Temporarily clear config
    await FastagSettings.deleteMany({});
    const settings = await FastagSettings.create({});

    assert.strictEqual(settings.enableAutoEntry, true);
    assert.strictEqual(settings.featureFlags.fastag, true);
    assert.strictEqual(settings.featureFlags.barrier, true);
    assert.strictEqual(settings.gracePeriod, 15);
    assert.strictEqual(settings.duplicateScanWindow, 60);

    // Clean up
    await FastagSettings.deleteMany({});
  });

  await t.test('Should register and query a new FastagDevice', async () => {
    const customId = `TEST-DEV-${Date.now()}`;
    const device = await FastagDevice.create({
      deviceId: customId,
      deviceName: 'Lane 2 RFID Test Reader',
      deviceType: 'RFID_READER',
      lane: 'Entry',
      lotName: 'Test Mall Lot',
      ipAddress: '192.168.10.20'
    });

    assert.strictEqual(device.deviceId, customId);
    assert.strictEqual(device.status, 'ONLINE');
    assert.strictEqual(device.firmwareVersion, 'v1.0.0');

    const queried = await FastagDevice.findOne({ deviceId: customId });
    assert.ok(queried);
    assert.strictEqual(queried.deviceName, 'Lane 2 RFID Test Reader');

    // Clean up
    await FastagDevice.deleteOne({ _id: device._id });
  });

  await t.test('Should configure and persist ParkingFastagConfig', async () => {
    const mockSpaceId = new mongoose.Types.ObjectId();
    const config = await ParkingFastagConfig.create({
      parkingSpaceId: mockSpaceId,
      parkingSpaceName: 'Dehradun Staging Area',
      fastagEnabled: true,
      boomBarrier: true
    });

    assert.strictEqual(config.fastagEnabled, true);
    assert.strictEqual(config.boomBarrier, true);
    assert.strictEqual(config.pricingRule, 'Standard');

    const queried = await ParkingFastagConfig.findOne({ parkingSpaceId: mockSpaceId });
    assert.ok(queried);

    // Clean up
    await ParkingFastagConfig.deleteOne({ _id: config._id });
  });

  await t.test('Should log and acknowledge FastagSecurityEvent warnings', async () => {
    const mockEventId = `ANOM-TEST-${Date.now()}`;
    const event = await FastagSecurityEvent.create({
      eventId: mockEventId,
      type: 'VRN_MISMATCH',
      message: 'Blacklisted or unauthorized RFID scan detected',
      vehicleNumber: 'DL04CA2020'
    });

    assert.strictEqual(event.resolved, false);
    assert.strictEqual(event.vehicleNumber, 'DL04CA2020');

    // Dismiss anomaly check
    event.resolved = true;
    await event.save();

    const updated = await FastagSecurityEvent.findOne({ eventId: mockEventId });
    assert.strictEqual(updated?.resolved, true);

    // Clean up
    await FastagSecurityEvent.deleteOne({ _id: event._id });
  });

  // Close connection
  await mongoose.connection.close();
});
