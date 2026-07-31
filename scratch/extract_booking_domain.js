// scratch/extract_booking_domain.js
import fs from 'fs';
import path from 'path';

const controllerPath = path.resolve('d:/Personal Use/Slog Solutions/ParkingVehicle/Latest/backend/controllers/booking.js');
const serviceOutputPath = path.resolve('d:/Personal Use/Slog Solutions/ParkingVehicle/Latest/backend/services/booking.service.js');

const content = fs.readFileSync(controllerPath, 'utf8');

// 1. We will replace the inline `const calculatePrice = ({ ... }) => { ... };` with import from helpers/pricing.helper.js
// Find where `const calculatePrice = ({` starts and where `/* -------------------- controllers -------------------- */` starts
const calcStart = content.indexOf('const calculatePrice = ({');
const controllersMarker = content.indexOf('/* -------------------- controllers -------------------- */');

if (calcStart === -1 || controllersMarker === -1) {
  console.error('Could not find calculatePrice or controllers marker');
  process.exit(1);
}

const headerPart = content.slice(0, calcStart);
const afterCalcPart = content.slice(controllersMarker);

const serviceHeader = headerPart +
`import { calculatePrice } from '../helpers/pricing.helper.js';

function createServiceRes() {
  let statusCode = 200;
  return {
    status(code) {
      statusCode = code;
      return this;
    },
    json(data) {
      return { statusCode, data };
    }
  };
}

` + afterCalcPart;

// Now let's transform all `export const <name> = async (req, res) => {` in serviceHeader
// into async functions that create `const res = createServiceRes();` and ensure standalone `res.status/json` return.
const handlerNames = [
  'holdSlot',
  'releaseSlot',
  'createBooking',
  'createSellerWalkInBooking',
  'sendSellerCheckinOtp',
  'sendSellerCheckoutOtp',
  'getSellerCheckoutReadiness',
  'getMyBookings',
  'getProviderBookings',
  'updateBookingStatus',
  'getBookingById',
  'deleteById',
  'generateOTP',
  'verifyOTP',
  'verifySecondOtp',
  'extendBooking',
  'getMyAllPasses',
  'getMyPassDetails',
  'getProviderPassBookings',
  'getPassHistory',
  'passCheckin',
  'passCheckOut'
];

let transformedServiceContent = serviceHeader;

for (const name of handlerNames) {
  const regex = new RegExp(`export const ${name} = async \\(req, res\\) => \\{`, 'g');
  transformedServiceContent = transformedServiceContent.replace(regex,
    `export const ${name} = async (req) => {\n  const res = createServiceRes();`
  );
}

// Now let's transform standalone lines at end of functions that start with `res.status` or `res.json` without return:
// Specifically: `res.status(`, `res.json(` that are preceded only by spaces on the line.
transformedServiceContent = transformedServiceContent.replace(/^(\s*)res\.(status|json)\(/gm, '$1return res.$2(');

// Save services/booking.service.js
fs.writeFileSync(serviceOutputPath, transformedServiceContent, 'utf8');
console.log('Successfully wrote services/booking.service.js (' + transformedServiceContent.split('\n').length + ' lines)');

// 2. Now let's generate the thinned controllers/booking.js
let newControllerContent = `/**
 * Booking Controller (Thinned in Phase 3A)
 * Delegates all booking domain operations to services/booking.service.js
 * Keeps 100% backward compatibility for routes and status codes.
 */
import * as bookingService from '../services/booking.service.js';

`;

for (const name of handlerNames) {
  newControllerContent += `export const ${name} = async (req, res) => {
  try {
    const result = await bookingService.${name}(req);
    if (!result) {
      return res.status(500).json({ success: false, message: 'No result returned from booking service' });
    }
    return res.status(result.statusCode || 200).json(result.data);
  } catch (error) {
    console.error('[Booking Controller] ${name} error:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Server error',
      error: error.message
    });
  }
};

`;
}

// Write the thinned controller back to controllers/booking.js
fs.writeFileSync(controllerPath, newControllerContent, 'utf8');
console.log('Successfully wrote controllers/booking.js (' + newControllerContent.split('\n').length + ' lines)');
