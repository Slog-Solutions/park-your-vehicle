/**
 * sync_mongo_bookings.mjs
 * =======================
 * Exports real bookings from MongoDB into backend/ml/data/bookings_mongo.csv
 * so that the ML training pipeline learns from ALL real historical user bookings
 * across every parking space (not only the 4 seeded ones).
 *
 * Run: node backend/ml/sync_mongo_bookings.mjs
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendDir = path.resolve(__dirname, '..');

dotenv.config({ path: path.join(backendDir, '.env') });

import ParkingSpace from '../models/ParkingSpace.js';
import Booking from '../models/Booking.js';

const FIELDNAMES = [
  'booking_id',
  'parking_id',
  'mongo_id',
  'parking_name',
  'booking_date',
  'day_of_week',
  'day_name',
  'checkin_hour',
  'checkin_minute',
  'checkin_time',
  'checkout_time',
  'duration_minutes',
  'vehicle_type',
  'vehicle_model',
  'status',
  'payment_method',
  'total_price',
  'is_weekend',
  'is_peak_hour',
  'total_2w_capacity',
  'total_4w_capacity',
  'total_capacity',
];

const DAY_NAMES_IST = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** Format a UTC Date into IST (Asia/Kolkata, +05:30) components */
function toIstParts(dateInput) {
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return null;
  // Add +5h30m to read UTC getters as IST wall-clock time
  const ist = new Date(d.getTime() + 5.5 * 60 * 60 * 1000);
  const year = ist.getUTCFullYear();
  const month = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const day = String(ist.getUTCDate()).padStart(2, '0');
  const hour = ist.getUTCHours();
  const minute = ist.getUTCMinutes();
  // JS getUTCDay(): 0=Sun..6=Sat -> Python weekday: 0=Mon..6=Sun
  const jsDow = ist.getUTCDay();
  const pyDow = jsDow === 0 ? 6 : jsDow - 1;
  return {
    dateStr: `${year}-${month}-${day}`,
    dateTimeStr: `${year}-${month}-${day} ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    hour,
    minute,
    dow: pyDow,
    dayName: DAY_NAMES_IST[pyDow],
    isWeekend: pyDow >= 5 ? 1 : 0,
  };
}

function normalizeVehicleType(rawType) {
  const s = String(rawType || '').toLowerCase();
  if (s.includes('2') || s.includes('two') || s.includes('bike') || s.includes('scooter') || s.includes('motor')) {
    return '2W';
  }
  return '4W';
}

function csvEscape(val) {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

async function main() {
  if (!process.env.MONGODB_URI) {
    console.error('MONGODB_URI is not set in backend/.env');
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });

  const spaces = await ParkingSpace.find({ isDeleted: { $ne: true } })
    .select('_id parkingId title totalSpots vehicleSpots')
    .lean();

  const spaceMap = new Map();
  for (const s of spaces) {
    spaceMap.set(s._id.toString(), s);
  }

  const bookings = await Booking.find({ startTime: { $ne: null } })
    .select('_id parkingSpace startTime endTime sessionEndAt vehicleType vehicleModel status paymentMethod totalPrice')
    .lean();

  const dataDir = path.join(__dirname, 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  const outPath = path.join(dataDir, 'bookings_mongo.csv');

  const lines = [FIELDNAMES.join(',')];
  let exportedCount = 0;

  for (const b of bookings) {
    const space = spaceMap.get(b.parkingSpace?.toString());
    if (!space) continue;

    const startIst = toIstParts(b.startTime);
    if (!startIst) continue;

    const endRaw = b.sessionEndAt || b.endTime;
    let endIst = endRaw ? toIstParts(endRaw) : null;
    let durMin = 60;
    if (endRaw && !Number.isNaN(new Date(endRaw).getTime())) {
      const diff = Math.round((new Date(endRaw).getTime() - new Date(b.startTime).getTime()) / 60000);
      durMin = Math.max(15, Math.min(1440, diff || 60));
    }
    if (!endIst) {
      endIst = toIstParts(new Date(new Date(b.startTime).getTime() + durMin * 60000));
    }

    const total2w = Number(space.vehicleSpots?.twoWheeler || 0);
    const total4w = Number(space.vehicleSpots?.fourWheeler || 0);
    const totalCap = Math.max(1, Number(space.totalSpots || total2w + total4w || 20));
    const pid = space.parkingId || space._id.toString();

    const row = {
      booking_id: `mongo_${b._id.toString()}`,
      parking_id: pid,
      mongo_id: space._id.toString(),
      parking_name: space.title || pid,
      booking_date: startIst.dateStr,
      day_of_week: startIst.dow,
      day_name: startIst.dayName,
      checkin_hour: startIst.hour,
      checkin_minute: startIst.minute,
      checkin_time: startIst.dateTimeStr,
      checkout_time: endIst.dateTimeStr,
      duration_minutes: durMin,
      vehicle_type: normalizeVehicleType(b.vehicleType),
      vehicle_model: b.vehicleModel || '',
      status: b.status || 'completed',
      payment_method: b.paymentMethod || 'online',
      total_price: Number(b.totalPrice || 0),
      is_weekend: startIst.isWeekend,
      is_peak_hour: 0,
      total_2w_capacity: total2w || Math.ceil(totalCap * 0.5),
      total_4w_capacity: total4w || Math.floor(totalCap * 0.5),
      total_capacity: totalCap,
    };

    lines.push(FIELDNAMES.map((k) => csvEscape(row[k])).join(','));
    exportedCount++;
  }

  fs.writeFileSync(outPath, lines.join('\n') + '\n', 'utf-8');
  console.log(`Exported ${exportedCount} real MongoDB bookings -> ${outPath}`);

  // Also export a catalog of all known ParkingSpaces so the chatbot knows about every parking
  const catalogPath = path.join(dataDir, 'parking_catalog.json');
  const catalog = spaces.map((s) => ({
    parking_id: s.parkingId || s._id.toString(),
    mongo_id: s._id.toString(),
    parking_name: s.title,
    total_capacity: Number(s.totalSpots || 20),
    total_2w: Number(s.vehicleSpots?.twoWheeler || 0),
    total_4w: Number(s.vehicleSpots?.fourWheeler || 0),
  }));
  fs.writeFileSync(catalogPath, JSON.stringify(catalog, null, 2), 'utf-8');
  console.log(`Exported ${catalog.length} parking spaces -> ${catalogPath}`);

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error('sync_mongo_bookings error:', err);
  process.exit(1);
});

