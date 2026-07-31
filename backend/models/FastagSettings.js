import mongoose from 'mongoose';

const fastagSettingsSchema = new mongoose.Schema({
  // Feature Flags
  featureFlags: {
    fastag: { type: Boolean, default: true },
    anpr: { type: Boolean, default: true },
    rfid: { type: Boolean, default: true },
    barrier: { type: Boolean, default: true },
    settlement: { type: Boolean, default: true },
    notifications: { type: Boolean, default: true }
  },

  // General Settings
  enableAutoEntry: { type: Boolean, default: true },
  enableAutoExit: { type: Boolean, default: true },
  enableWalkInFastag: { type: Boolean, default: true },
  enableAdvanceBooking: { type: Boolean, default: true },

  // Transaction Rules
  gracePeriod: { type: Number, default: 15 },
  duplicateScanWindow: { type: Number, default: 60 },
  retryCount: { type: Number, default: 3 },
  retryDelay: { type: Number, default: 5 },
  maxParkingDuration: { type: Number, default: 72 },
  minParkingCharge: { type: Number, default: 10 },
  allowFallbackPayment: { type: Boolean, default: true },
  requireFallbackReason: { type: Boolean, default: true },

  // Security
  vrnMatchingRequired: { type: Boolean, default: true },
  tagSignatureValidation: { type: Boolean, default: true },
  webhookSignatureValidation: { type: Boolean, default: true },
  jwtBetweenServices: { type: Boolean, default: true },
  auditLogging: { type: Boolean, default: true },
  encryptionEnabled: { type: Boolean, default: true },

  // Acquirer Bank Configurations
  bankName: { type: String, default: 'ICICI Bank' },
  environment: { type: String, default: 'Sandbox' },
  merchantId: { type: String, default: 'MID_PARK_DEHRA_9981' },
  terminalId: { type: String, default: 'TID_MALL_DHRN_01' },
  apiEndpoint: { type: String, default: 'https://api.icicibank.com/netc/parking/v2' },
  apiKey: { type: String, default: '' },
  certKey: { type: String, default: '' },
  connectionStatus: { type: String, default: 'CONNECTED' },

  // Notifications
  entryNotification: { type: Boolean, default: true },
  exitNotification: { type: Boolean, default: true },
  paymentSuccessNotification: { type: Boolean, default: true },
  paymentFailureNotification: { type: Boolean, default: true },
  lowBalanceNotification: { type: Boolean, default: true },
  settlementFailureNotification: { type: Boolean, default: true },

  // Settlement
  settlementWindow: { type: String, default: 'T+1' },
  retrySchedule: { type: String, default: '0 0 * * *' },
  alertDelay: { type: Number, default: 60 },
  autoReconciliation: { type: Boolean, default: true }
}, { timestamps: true });

export default mongoose.models.FastagSettings || mongoose.model('FastagSettings', fastagSettingsSchema);
