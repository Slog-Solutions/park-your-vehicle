import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log('Connected to MongoDB'))
  .catch(err => { console.error('DB error:', err); process.exit(1); });

const inspect = async () => {
  const ParkingSpace = (await import('../models/ParkingSpace.js')).default;

  const space = await ParkingSpace.findById('6a5e17c9369c3a2fb6cb4c11');
  if (!space) { console.log('NOT FOUND'); process.exit(1); }

  console.log('\n=== test 123 pricing ===');
  console.log(JSON.stringify(space.pricing, null, 2));
  console.log('\n=== vehicleSpots ===');
  console.log(JSON.stringify(space.vehicleSpots, null, 2));
  console.log('\n=== pricingOverrides ===');
  console.log(JSON.stringify(space.pricingOverrides, null, 2));
  console.log('\n=== totalSpots, pricePerHour, priceParking ===');
  console.log({ totalSpots: space.totalSpots, pricePerHour: space.pricePerHour, priceParking: space.priceParking, discount: space.discount });

  await mongoose.connection.close();
  process.exit(0);
};

inspect();
