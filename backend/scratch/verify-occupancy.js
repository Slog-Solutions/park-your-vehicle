import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load env relative to backend
dotenv.config({ path: path.join(__dirname, '../.env') });

const PARKING_SPACE_ID = '6a5e1370369c3a2fb6cb426f';

async function verify() {
  try {
    if (!process.env.MONGODB_URI) {
      throw new Error("MONGODB_URI is not set in environment.");
    }
    console.log("Connecting to MongoDB...");
    await mongoose.connect(process.env.MONGODB_URI);
    console.log("Connected to MongoDB.");

    // Import models dynamically to avoid order issues or schema compile issues
    const User = (await import('../models/User.js')).default;
    const ParkingSpace = (await import('../models/ParkingSpace.js')).default;
    const Booking = (await import('../models/Booking.js')).default;
    const { Reservation } = await import('../models/Reservation.js');
    const SystemConfig = (await import('../models/SystemConfig.js')).default;

    // Fetch system config
    const systemConfig = await SystemConfig.findOne();
    console.log(`System Config:`, JSON.stringify(systemConfig) || "Using defaults (10% reserve, min 1 slot)");

    // Fetch the target ParkingSpace
    const parkingSpace = await ParkingSpace.findById(PARKING_SPACE_ID);
    if (!parkingSpace) {
      console.log(`❌ Parking Space with ID ${PARKING_SPACE_ID} not found.`);
      return;
    }

    console.log(`\n================ PARKING SPACE INFO ================`);
    console.log(`ID:                     ${parkingSpace._id}`);
    console.log(`Title:                  ${parkingSpace.title}`);
    console.log(`Total Spots:            ${parkingSpace.totalSpots}`);
    console.log(`Vehicle Spots:          `, JSON.stringify(parkingSpace.vehicleSpots));
    console.log(`Walkin Reserve %:       ${parkingSpace.walkInReservePercent !== undefined ? parkingSpace.walkInReservePercent : "Default"}`);
    console.log(`====================================================\n`);

    const now = new Date();
    console.log(`Current Time (UTC):   ${now.toISOString()}`);
    console.log(`Current Time (Local): ${now.toLocaleString()}`);

    // Occupied query from availabilityService.js
    const occupiedQuery = {
      parkingSpace: parkingSpace._id,
      $or: [
        { status: 'overdue' },
        { bookingType: 'walkin', paymentMode: 'pay_out', status: 'active' },
        {
          status: { $in: ['accepted', 'active'] },
          paymentStatus: { $in: ['paid', 'pending'] },
          startTime: { $lt: now },
          endTime: { $gt: now },
        },
      ],
    };

    const occupiedBookings = await Booking.find(occupiedQuery).populate('user');
    const heldReservations = await Reservation.find({
      parkingSpace: parkingSpace._id,
      status: { $in: ['held_soft', 'held_hard'] },
      expiresAt: { $gt: now },
      startTime: { $lt: now },
      endTime: { $gt: now },
    }).populate('user');

    console.log(`Found ${occupiedBookings.length} occupied bookings and ${heldReservations.length} held reservations.\n`);

    // Let's group and detail them by vehicleType
    const VEHICLE_TYPES = ['twoWheeler', 'fourWheeler', 'heavyWheeler'];
    
    // Resolve reserve helper logic
    function calculateReserve(capacity) {
      if (capacity <= 1) return 0;
      let reservePercent = parkingSpace.walkInReservePercent;
      let minSlots = 1;
      if (reservePercent === null || reservePercent === undefined) {
        reservePercent = systemConfig ? systemConfig.globalWalkInReservePercent : 10;
        minSlots = systemConfig ? systemConfig.globalWalkInReserveMinSlots : 1;
      }
      if (reservePercent > 0) {
        return Math.max(minSlots, Math.round(capacity * (reservePercent / 100)));
      }
      return 0;
    }

    for (const vt of VEHICLE_TYPES) {
      const vtBookings = occupiedBookings.filter(b => b.vehicleType === vt);
      const vtReservations = heldReservations.filter(r => r.vehicleType === vt);
      const occupied = vtBookings.length + vtReservations.length;
      
      const capacity = (parkingSpace.vehicleSpots && parkingSpace.vehicleSpots[vt] !== undefined)
        ? parkingSpace.vehicleSpots[vt]
        : parkingSpace.totalSpots;

      const reserved = calculateReserve(capacity);
      const available = Math.max(0, capacity - occupied - reserved);

      console.log(`\n================ ${vt.toUpperCase()} SUMMARY ================`);
      console.log(`Capacity (Total):      ${capacity}`);
      console.log(`Occupied (Booked/Held): ${occupied}`);
      console.log(`Reserved (Walk-In):    ${reserved}`);
      console.log(`Available (UI Display): ${available}`);
      console.log(`UI Display Format:      ${available} / ${capacity}`);
      console.log(`====================================================`);
      
      if (vtBookings.length === 0 && vtReservations.length === 0) {
        console.log("No occupied slots.");
        continue;
      }

      if (vtBookings.length > 0) {
        console.log(`\n  Bookings (${vtBookings.length}):`);
        vtBookings.forEach((b, idx) => {
          const userName = b.customerName || (b.user ? `${b.user.name || b.user.firstName || ''} ${b.user.lastName || ''}`.trim() : 'Unknown');
          const userPhone = b.contactNumber || (b.user ? b.user.phone || b.user.phoneNumber || '' : 'N/A');
          
          let overdueText = "";
          if (b.status === 'overdue') {
            const overMillis = now - new Date(b.endTime || b.sessionEndAt || b.createdAt);
            const overHrs = (overMillis / (1000 * 60 * 60)).toFixed(2);
            overdueText = `⚠️ OVERDUE by ${overHrs} hours`;
          }

          console.log(`    ${idx + 1}. [BookingId: ${b._id}]`);
          console.log(`       User: ${userName} (Phone: ${userPhone})`);
          console.log(`       Vehicle: ${b.vehicleNumber || 'N/A'} (${b.vehicleModel || 'N/A'})`);
          console.log(`       Slot Timing: ${b.startTime.toLocaleString()} -> ${b.endTime ? b.endTime.toLocaleString() : 'N/A'}`);
          console.log(`       Status: ${b.status} | Payment: ${b.paymentStatus} (${b.paymentMethod || 'N/A'}) | Type: ${b.bookingType || 'buyer'}`);
          if (overdueText) console.log(`       ${overdueText}`);
        });
      }

      if (vtReservations.length > 0) {
        console.log(`\n  Held Reservations (${vtReservations.length}):`);
        vtReservations.forEach((r, idx) => {
          const userName = r.user ? `${r.user.name || r.user.firstName || ''} ${r.user.lastName || ''}`.trim() : 'Unknown';
          console.log(`    ${idx + 1}. [ReservationId: ${r._id}]`);
          console.log(`       User: ${userName}`);
          console.log(`       Slot Timing: ${r.startTime.toLocaleString()} -> ${r.endTime.toLocaleString()}`);
          console.log(`       Expires At: ${r.expiresAt.toLocaleString()} | Status: ${r.status}`);
        });
      }
    }

    console.log(`\n=================== ALL OVERDUE BOOKINGS ON THIS PARKING SPACE ===================`);
    const allOverdue = await Booking.find({
      parkingSpace: parkingSpace._id,
      status: 'overdue'
    }).populate('user');

    if (allOverdue.length === 0) {
      console.log("No overdue bookings found at all for this parking space.");
    } else {
      console.log(`Total Overdue Bookings: ${allOverdue.length}`);
      allOverdue.forEach((b, idx) => {
        const userName = b.customerName || (b.user ? `${b.user.name || b.user.firstName || ''} ${b.user.lastName || ''}`.trim() : 'Unknown');
        const userPhone = b.contactNumber || (b.user ? b.user.phone || b.user.phoneNumber || '' : 'N/A');
        const overMillis = now - new Date(b.endTime || b.sessionEndAt || b.createdAt);
        const overHrs = (overMillis / (1000 * 60 * 60)).toFixed(2);
        
        console.log(`  ${idx + 1}. [${b.vehicleType}] Booking: ${b._id}`);
        console.log(`     User: ${userName} (${userPhone})`);
        console.log(`     Vehicle: ${b.vehicleNumber || 'N/A'}`);
        console.log(`     Timing: ${b.startTime.toLocaleString()} -> ${b.endTime ? b.endTime.toLocaleString() : 'N/A'}`);
        console.log(`     Overdue by: ${overHrs} hours`);
      });
    }
    console.log(`=================================================================================\n`);

  } catch (err) {
    console.error("Verification Error:", err);
  } finally {
    await mongoose.connection.close();
    console.log("Disconnected from MongoDB.");
    process.exit(0);
  }
}

verify();
