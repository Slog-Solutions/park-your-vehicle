import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { logger } from '../utils/logger.js';

dotenv.config();

// Connect to DB directly for migration
mongoose.connect(process.env.MONGODB_URI)
  .then(() => logger.info('Connected to MongoDB for migration'))
  .catch(err => logger.error('MongoDB connection error:', err));

const migrateParkings = async () => {
  try {
    const ParkingSpace = (await import('../models/ParkingSpace.js')).default;
    
    logger.info("== Starting Parking Space Migration ==");
    const parkings = await ParkingSpace.find({});
    
    logger.info(`Found ${parkings.length} parking spaces to check.`);
    
    let updatedCount = 0;
    
    for (const parking of parkings) {
      let needsUpdate = false;
      
      // Check if vehicleSpots exist or are all 0
      const hasNoVehicleSpots = !parking.vehicleSpots || 
        (parking.vehicleSpots.twoWheeler === 0 && 
         parking.vehicleSpots.fourWheeler === 0 && 
         parking.vehicleSpots.heavyWheeler === 0);
         
      if (hasNoVehicleSpots) {
        // Fallback to totalSpots if it exists, or 10 as default
        const fallbackCount = parking.totalSpots ? Math.floor(parking.totalSpots / 3) : 10;
        parking.vehicleSpots = {
          twoWheeler: fallbackCount || 5,
          fourWheeler: fallbackCount || 5,
          heavyWheeler: fallbackCount || 2
        };
        needsUpdate = true;
      }
      
      const hasNoAvailableVehicleSpots = !parking.availableVehicleSpots || 
        (parking.availableVehicleSpots.twoWheeler === 0 && 
         parking.availableVehicleSpots.fourWheeler === 0 && 
         parking.availableVehicleSpots.heavyWheeler === 0);
         
      // Check if availableVehicleSpots exist or are all 0
      if (hasNoAvailableVehicleSpots) {
        parking.availableVehicleSpots = {
          twoWheeler: parking.vehicleSpots.twoWheeler,
          fourWheeler: parking.vehicleSpots.fourWheeler,
          heavyWheeler: parking.vehicleSpots.heavyWheeler
        };
        needsUpdate = true;
      }
      
      // Initialize pricing if missing
      if (!parking.pricing) {
        parking.pricing = {
           hourly: {
             twoWheeler: { slabs: [] },
             fourWheeler: { slabs: [] },
             heavyWheeler: { slabs: [] }
           },
           day: { twoWheeler: 0, fourWheeler: 0, heavyWheeler: 0 },
           pass: {}
        };
        needsUpdate = true;
      }
      
      if (needsUpdate) {
        await parking.save();
        updatedCount++;
        logger.info(`Updated parking: ${parking.title} (${parking._id})`);
      }
    }
    
    logger.info(`\nMigration complete! Updated ${updatedCount} old parking spaces.`);
  } catch (err) {
    logger.error("Migration Error:", err);
  } finally {
    mongoose.connection.close();
    process.exit(0);
  }
};

migrateParkings();
