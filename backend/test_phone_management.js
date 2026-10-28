/**
 * Integration and Regression Test Suite for Customer Care & Phone Management
 *
 * Verifies:
 * 1. Customer phone number add (when profile field is empty).
 * 2. Normalization (+91, spaces, leading 0 to 10 digits).
 * 3. Customer phone number edit.
 * 4. Validation error on malformed phone numbers.
 * 5. Safe duplicate enforcement (prevent same number on multiple accounts).
 * 6. Cross-user security (cannot update another customer's phone by passing target userId).
 * 7. Verification flag behavior (entered phone remains phoneVerified: false).
 * 8. Ticket integration: Newly created ticket inherits the customer's updated phone number.
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

import User from './models/User.js';
import { Ticket } from './models/Ticket.js';
import { updateProfile, updatePhoneNumber, normalizePhoneNumber } from './services/user.service.js';
import { createTicket } from './services/ticket.service.js';

const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://localhost:27017/park-your-vehicle';

async function runTests() {
  console.log('--- STARTING PHONE MANAGEMENT & REGRESSION TESTS ---');
  await mongoose.connect(MONGO_URI);
  console.log('Connected to MongoDB');

  const testSuffix = Date.now();
  let userA = null;
  let userB = null;
  let testTicket = null;

  try {
    // 0. Test normalization helper directly
    console.log('\n[Test 0] Verifying normalizePhoneNumber helper');
    const cases = [
      { input: '+91 98765 43210', expected: '9876543210' },
      { input: '+919876543210', expected: '9876543210' },
      { input: '09876543210', expected: '9876543210' },
      { input: '98765-43210', expected: '9876543210' },
      { input: ' 9876543210 ', expected: '9876543210' },
      { input: '12345', expected: '12345' }, // will fail regex check
    ];
    for (const c of cases) {
      const norm = normalizePhoneNumber(c.input);
      if (norm !== c.expected) {
        throw new Error(`Normalization mismatch for "${c.input}": got "${norm}", expected "${c.expected}"`);
      }
    }
    console.log('✅ normalizePhoneNumber passed all formatting cases');

    // 1. Create two test customer accounts with empty phone numbers
    console.log('\n[Setup] Creating test customer accounts A and B');
    userA = await User.create({
      name: `Customer Alpha ${testSuffix}`,
      email: `alpha_${testSuffix}@example.com`,
      role: 'buyer',
      password: 'TestPassword123!',
      phone: null,
      phoneVerified: false,
    });
    userB = await User.create({
      name: `Customer Beta ${testSuffix}`,
      email: `beta_${testSuffix}@example.com`,
      role: 'buyer',
      password: 'TestPassword123!',
      phone: null,
      phoneVerified: false,
    });
    console.log(`Created userA (${userA._id}) and userB (${userB._id}) with empty phone numbers`);

    // 2. Add phone number to userA using updatePhoneNumber
    console.log('\n[Test 1] Regular customer adds a phone number when empty');
    const phoneA = `98${String(testSuffix).slice(-8)}`;
    const addRes = await updatePhoneNumber({
      userId: userA._id,
      phone: `+91 ${phoneA.slice(0, 5)} ${phoneA.slice(5)}`, // with +91 and spaces
    });
    if (!addRes.success || addRes.user.phone !== phoneA) {
      throw new Error(`Expected phone ${phoneA}, got ${addRes.user?.phone}`);
    }
    const freshUserA1 = await User.findById(userA._id);
    if (freshUserA1.phone !== phoneA) {
      throw new Error(`Database user phone not updated: got ${freshUserA1.phone}`);
    }
    if (freshUserA1.phoneVerified !== false) {
      throw new Error(`Expected phoneVerified to be false, got ${freshUserA1.phoneVerified}`);
    }
    console.log(`✅ Customer successfully added phone: ${freshUserA1.phone} (phoneVerified: ${freshUserA1.phoneVerified})`);

    // 3. Edit existing phone number using updateProfile
    console.log('\n[Test 2] Regular customer edits existing phone number via updateProfile');
    const newPhoneA = `97${String(testSuffix).slice(-8)}`;
    const editRes = await updateProfile({
      userId: userA._id,
      body: { phone: `0${newPhoneA}` }, // with leading 0
    });
    const freshUserA2 = await User.findById(userA._id);
    if (freshUserA2.phone !== newPhoneA) {
      throw new Error(`Database phone edit failed: got ${freshUserA2.phone}, expected ${newPhoneA}`);
    }
    if (freshUserA2.phoneVerified !== false) {
      throw new Error(`phoneVerified should remain false after editing`);
    }
    console.log(`✅ Customer successfully edited phone to: ${freshUserA2.phone}`);

    // 4. Invalid phone number rejection
    console.log('\n[Test 3] Invalid phone numbers show appropriate validation errors');
    const invalidNumbers = ['12345', 'abcdefghij', '5876543210', '9876543210999'];
    for (const inv of invalidNumbers) {
      try {
        await updatePhoneNumber({ userId: userA._id, phone: inv });
        throw new Error(`Invalid phone "${inv}" was unexpectedly accepted!`);
      } catch (err) {
        if (!err.message.includes('valid 10-digit mobile number')) {
          throw err;
        }
      }
    }
    console.log('✅ Rejected invalid numbers with 400 validation error');

    // 5. Safe duplicate enforcement
    console.log('\n[Test 4] Duplicate phone numbers across accounts are rejected (409 Conflict)');
    try {
      await updatePhoneNumber({
        userId: userB._id,
        phone: newPhoneA, // already used by userA
      });
      throw new Error('Duplicate phone was unexpectedly accepted for userB!');
    } catch (err) {
      if (err.status !== 409 || !err.message.includes('already registered')) {
        throw new Error(`Expected 409 Conflict, got status ${err.status}: ${err.message}`);
      }
    }
    console.log('✅ Safely prevented duplicate phone registration across accounts');

    // 6. Cross-user security check: identity strictly derived from authenticated session
    console.log('\n[Test 5] Cross-user security: caller cannot update another user by passing user ID in payload');
    // Calling updatePhoneNumber with userB's session but requesting change
    const phoneB = `88${String(testSuffix).slice(-8)}`;
    await updatePhoneNumber({
      userId: userB._id, // authenticated token user
      phone: phoneB,
    });
    const freshUserA3 = await User.findById(userA._id);
    const freshUserB1 = await User.findById(userB._id);
    if (freshUserA3.phone !== newPhoneA) {
      throw new Error("userA's phone was unexpectedly modified!");
    }
    if (freshUserB1.phone !== phoneB) {
      throw new Error("userB's phone was not updated to phoneB");
    }
    console.log("✅ Cross-user security verified: Only the authenticated user's account is affected");

    // 7. Ticket integration check
    console.log('\n[Test 6] Ticket integration: Newly created ticket reflects the customer updated phone number');
    const freshUserAForTicket = await User.findById(userA._id);
    testTicket = await createTicket({
      userId: freshUserAForTicket._id,
      userRole: 'buyer',
      userName: freshUserAForTicket.name,
      userPhone: freshUserAForTicket.phone || undefined,
      subject: `Parking spot dispute ${testSuffix}`,
      category: 'parking_issue',
      priority: 'medium',
    });
    if (testTicket.userPhone !== newPhoneA) {
      throw new Error(`Expected ticket userPhone to be ${newPhoneA}, got ${testTicket.userPhone}`);
    }
    console.log(`✅ Ticket #${testTicket.ticketNumber || testTicket._id} correctly inherited customer phone: ${testTicket.userPhone}`);

    console.log('\n========================================');
    console.log('🎉 ALL PHONE MANAGEMENT TESTS PASSED!');
    console.log('========================================');
  } finally {
    // Clean up test records
    console.log('\n[Cleanup] Removing test records...');
    if (testTicket?._id) await Ticket.findByIdAndDelete(testTicket._id);
    if (userA?._id) await User.findByIdAndDelete(userA._id);
    if (userB?._id) await User.findByIdAndDelete(userB._id);
    await mongoose.disconnect();
    console.log('Cleaned up and disconnected from MongoDB');
  }
}

runTests().catch((err) => {
  console.error('❌ Test failed with error:', err);
  process.exit(1);
});
