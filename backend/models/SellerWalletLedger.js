// backend/models/SellerWalletLedger.js
// ────────────────────────────────────────────────────────────────────
// Immutable double-entry audit log for seller wallets.
//
// Every financial event (booking credit, commission deduction,
// withdrawal, refund adjustment) is recorded as a single ledger
// entry with the resulting `balanceAfter`. This guarantees a fully
// auditable trail and allows the seller's current balance to be
// reconstructed from ledger entries alone if needed.
//
// Entries are append-only — they are never updated or deleted.
// ────────────────────────────────────────────────────────────────────
import mongoose from 'mongoose';

const sellerWalletLedgerSchema = new mongoose.Schema({
  seller: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ParkFinderSecondUser',
    required: true,
    index: true,
  },
  booking: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'parkfindersecondBooking',
    default: null,
  },
  settlement: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'PayoutSettlement',
    default: null,
  },
  type: {
    type: String,
    enum: [
      'CREDIT_BOOKING',           // Seller earns vendorNetEarning after booking completion
      'DEBIT_COMMISSION',         // Platform commission deducted (informational — already netted)
      'DEBIT_WITHDRAWAL',         // Seller withdraws / Super Admin settles funds
      'CREDIT_REFUND_ADJUSTMENT', // Re-credit after a refund reversal
      'DEBIT_REFUND_CLAWBACK',    // Debit when a refund is issued post-settlement
    ],
    required: true,
  },
  // Always stored as a positive number. The `type` indicates direction.
  amount: {
    type: Number,
    required: true,
    min: 0,
  },
  // Running balance after this entry was applied.
  balanceAfter: {
    type: Number,
    required: true,
  },
  description: {
    type: String,
    default: null,
  },
  // Metadata for audit trail
  performedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ParkFinderSecondUser',
    default: null,
  },
}, { timestamps: true });

sellerWalletLedgerSchema.index({ seller: 1, createdAt: -1 });
sellerWalletLedgerSchema.index({ booking: 1 });

export default mongoose.models.SellerWalletLedger ||
  mongoose.model('SellerWalletLedger', sellerWalletLedgerSchema);
