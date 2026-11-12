import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { logger } from '../utils/logger.js';
dotenv.config();

mongoose.connect(process.env.MONGODB_URI)
  .then(() => logger.info('Connected to MongoDB'))
  .catch(err => { logger.error('MongoDB connection error:', err); process.exit(1); });

const fix = async () => {
  try {
    const ParkingSpace = (await import('../models/ParkingSpace.js')).default;

    // Fix any parking where some vehicleSpots are 0 but totalSpots > 0
    // (seller set up a parking but didn't configure per-vehicle-type slots)
    const parkings = await ParkingSpace.find({});
    let fixed = 0;

    for (const p of parkings) {
      const vs = p.vehicleSpots || {};
      const total = p.totalSpots || 1;

      // If ANY vehicle type is 0 but the parking has real total spots,
      // distribute totalSpots evenly across all vehicle types
      const anyZero = vs.twoWheeler === 0 || vs.fourWheeler === 0 || vs.heavyWheeler === 0;
      const allZero = vs.twoWheeler === 0 && vs.fourWheeler === 0 && vs.heavyWheeler === 0;

      if (anyZero) {
        // Give each type that is 0 the full totalSpots as capacity
        // (parking owner can restrict later by setting specific counts)
        const newVS = {
          twoWheeler:   vs.twoWheeler   > 0 ? vs.twoWheeler   : total,
          fourWheeler:  vs.fourWheeler  > 0 ? vs.fourWheeler  : total,
          heavyWheeler: vs.heavyWheeler > 0 ? vs.heavyWheeler : total,
        };
        p.vehicleSpots = newVS;
        p.availableVehicleSpots = { ...newVS };
        await p.save();
        logger.info(`Fixed "${p.title}" (${p._id}): vehicleSpots →`, JSON.stringify(newVS));
        fixed++;
      }
    }

    logger.info(`\nDone! Fixed ${fixed} parking(s).`);
  } catch (err) {
    logger.error('Error:', err.message);
  } finally {
    await mongoose.connection.close();
    process.exit(0);
  }
};

fix();
