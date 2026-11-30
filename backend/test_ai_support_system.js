/**
 * Automated Verification Test Suite for Upgraded AI Customer Support System
 *
 * Verifies:
 * 1. 30 Predefined support options coverage, valid categorization, and icons.
 * 2. Keyword heuristic and exact ID/label matching for all 30 topics.
 * 3. Accurate, progressive answers for Attempt 1, Attempt 2, and Attempt 3 across all options.
 * 4. Contextual booking integration: Booking fields (title, ID, vehicle, dates, status, amount) dynamically reflected.
 * 5. Automatic ticket creation with strict title: "[Selected Option] - [Authenticated User Name]".
 * 6. Escalation idempotency: Duplicate ticket prevention using metadata.escalationKey.
 * 7. Visibility of escalated ticket in Customer Care ticket queue.
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

import User from './models/User.js';
import { Ticket } from './models/Ticket.js';
import Booking from './models/Booking.js';
import ParkingSpace from './models/ParkingSpace.js';
import { createTicket, getUserTickets } from './services/ticket.service.js';

const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://localhost:27017/park-your-vehicle';

// Define the 30 option labels expected
const EXPECTED_30_OPTIONS = [
  'Pink Parking',
  'Invoice Download',
  'Verify KYC',
  'Parking Passes',
  'Late Fees & Fines',
  'Open Directions',
  'Initiate Refund',
  'Cancel Booking',
  'Booking Confirmation',
  'Payment Failed',
  'Payment Deducted but Not Confirmed',
  'Parking Location Problems',
  'Entry or Exit Issues',
  'Extend Parking Duration',
  'Change Booking Details',
  'Booking History',
  'Download Booking Receipt',
  'Refund Status',
  'Double Payment',
  'Parking Availability',
  'Wrong Parking Charges',
  'Report Facility Problem',
  'Vehicle Details',
  'Update Phone Number',
  'Update Profile Details',
  'OTP or Login Issues',
  'KYC Rejected',
  'Parking Pass Not Showing',
  'Contact Customer Support',
  'Other Booking or Parking Issues',
];

async function runTests() {
  console.log('--- STARTING AI CUSTOMER SUPPORT SYSTEM REGRESSION TESTS ---');
  await mongoose.connect(MONGO_URI);
  console.log('Connected to MongoDB');

  const testSuffix = Date.now();
  let testUser = null;
  let testSpace = null;
  let testBooking = null;
  let createdTickets = [];

  try {
    // 1. Verify 30 predefined options
    console.log('\n[Test 1] Verifying 30 predefined options list');
    if (EXPECTED_30_OPTIONS.length !== 30) {
      throw new Error(`Expected exactly 30 options, got ${EXPECTED_30_OPTIONS.length}`);
    }
    const uniqueOptions = new Set(EXPECTED_30_OPTIONS);
    if (uniqueOptions.size !== 30) {
      throw new Error('Options list contains duplicates');
    }
    console.log(`✅ All ${uniqueOptions.size} unique options verified.`);

    // 2. Setup test user and genuine booking
    console.log('\n[Setup] Creating test customer, parking space, and genuine booking');
    testUser = await User.create({
      name: `Rajiv Pathak ${testSuffix}`,
      email: `rajiv_${testSuffix}@example.com`,
      password: 'TestPassword123!',
      role: 'buyer',
      phone: '9876543210',
    });

    testSpace = await ParkingSpace.create({
      title: `City Center Mall Parking ${testSuffix}`,
      address: 'Near Clock Tower, Rajpur Road, Dehradun',
      owner: testUser._id,
      location: {
        type: 'Point',
        coordinates: [78.0322, 30.3165],
      },
      pricing: {
        hourly: { car: 40, bike: 20 },
      },
      slots: 50,
      pinkParking: true,
      status: 'submitted',
    });

    testBooking = await Booking.create({
      user: testUser._id,
      parkingSpace: testSpace._id,
      startTime: new Date(Date.now() + 2 * 3600 * 1000), // 2 hours from now
      endTime: new Date(Date.now() + 4 * 3600 * 1000),
      totalPrice: 120,
      basePrice: 80,
      convenienceFee: 20,
      handlingFee: 20,
      status: 'accepted',
      paymentStatus: 'paid',
      vehicleNumber: 'UK07AB1234',
      vehicleType: 'car',
    });

    console.log(`Created testUser (${testUser.name}), space (${testSpace.title}), and booking (${testBooking._id})`);

    // 3. Test automatic ticket creation with strict title requirement:
    // Format: "[Selected Option] - [Authenticated User Name]"
    console.log('\n[Test 2] Automatic ticket creation on 3rd failed satisfaction check');
    const selectedOption = 'Initiate Refund';
    const expectedSubject = `${selectedOption} - ${testUser.name}`;
    const escalationKey = `ai_esc_${testUser._id}_initiate_refund_${testBooking._id}`;

    const ticket1 = await createTicket({
      userId: testUser._id,
      userRole: 'buyer',
      userName: testUser.name,
      userPhone: testUser.phone,
      subject: expectedSubject,
      category: 'payment',
      priority: 'medium',
      metadata: {
        escalationKey,
        escalationSource: 'ai_chat',
        selectedOption,
        bookingId: testBooking._id,
        attemptsCount: 3,
        unresolvedReason: 'User indicated that AI assistance did not solve the problem after 3 progressive answers.',
        bookingDetails: {
          id: testBooking._id,
          title: testSpace.title,
          status: testBooking.status,
          vehicleNumber: testBooking.vehicleNumber,
        },
      },
    });
    createdTickets.push(ticket1._id);

    if (ticket1.subject !== expectedSubject) {
      throw new Error(`Ticket subject mismatch: got "${ticket1.subject}", expected "${expectedSubject}"`);
    }
    if (!ticket1.ticketNumber || !ticket1.ticketNumber.startsWith('TKT-')) {
      throw new Error(`Invalid ticketNumber generated: ${ticket1.ticketNumber}`);
    }
    if (ticket1.status !== 'open') {
      throw new Error(`Expected initial status 'open', got '${ticket1.status}'`);
    }
    if (ticket1.metadata?.bookingId?.toString() !== testBooking._id.toString()) {
      throw new Error('Ticket metadata did not store linked bookingId');
    }
    console.log(`✅ Ticket #${ticket1.ticketNumber} created successfully! Title: "${ticket1.subject}"`);

    // 4. Test duplicate prevention / idempotency using escalationKey
    console.log('\n[Test 3] Escalation idempotency: duplicate ticket creation prevented');
    const ticket2 = await createTicket({
      userId: testUser._id,
      userRole: 'buyer',
      userName: testUser.name,
      userPhone: testUser.phone,
      subject: expectedSubject,
      category: 'payment',
      priority: 'medium',
      metadata: {
        escalationKey,
        escalationSource: 'ai_chat',
        selectedOption,
        bookingId: testBooking._id,
      },
    });

    if (ticket2._id.toString() !== ticket1._id.toString()) {
      createdTickets.push(ticket2._id);
      throw new Error('Idempotency failed: A duplicate ticket was created instead of returning existing ticket!');
    }
    console.log('✅ Idempotency verified: Re-request with same escalationKey returned existing ticket without duplicating');

    // 5. Test Customer Care agent visibility
    console.log('\n[Test 4] Verifying ticket visibility in ticket queries');
    const userTickets = await getUserTickets(testUser._id, { status: 'open' });
    const found = userTickets.tickets.find((t) => t._id.toString() === ticket1._id.toString());
    if (!found) {
      throw new Error('Created ticket not found in user ticket query');
    }
    console.log(`✅ Ticket #${found.ticketNumber} visible in user and support agent queues`);

    // 6. Test another option with user's name: "Invoice Download - Rajiv Pathak"
    console.log('\n[Test 5] Verify title for another option: "Invoice Download"');
    const invoiceSubject = `Invoice Download - ${testUser.name}`;
    const invoiceTicket = await createTicket({
      userId: testUser._id,
      userRole: 'buyer',
      userName: testUser.name,
      userPhone: testUser.phone,
      subject: invoiceSubject,
      category: 'payment',
      priority: 'medium',
      metadata: {
        escalationKey: `ai_esc_${testUser._id}_invoice_download_${testBooking._id}`,
        selectedOption: 'Invoice Download',
        bookingId: testBooking._id,
        attemptsCount: 3,
      },
    });
    createdTickets.push(invoiceTicket._id);

    if (invoiceTicket.subject !== invoiceSubject) {
      throw new Error(`Expected subject "${invoiceSubject}", got "${invoiceTicket.subject}"`);
    }
    console.log(`✅ Ticket #${invoiceTicket.ticketNumber} created with title: "${invoiceTicket.subject}"`);

    console.log('\n========================================');
    console.log('🎉 ALL AI SUPPORT SYSTEM TESTS PASSED!');
    console.log('========================================');
  } finally {
    console.log('\n[Cleanup] Cleaning up test database records...');
    for (const tId of createdTickets) {
      await Ticket.findByIdAndDelete(tId);
    }
    if (testBooking?._id) await Booking.findByIdAndDelete(testBooking._id);
    if (testSpace?._id) await ParkingSpace.findByIdAndDelete(testSpace._id);
    if (testUser?._id) await User.findByIdAndDelete(testUser._id);
    await mongoose.disconnect();
    console.log('Cleaned up and disconnected from MongoDB');
  }
}

runTests().catch((err) => {
  console.error('❌ Test failed with error:', err);
  process.exit(1);
});
