import mongoose from 'mongoose';

const systemConfigSchema = new mongoose.Schema({
  globalWalkInReservePercent: {
    type: Number,
    default: 10,
    min: 0,
    max: 100
  },
  globalWalkInReserveMinSlots: {
    type: Number,
    default: 1,
    min: 0
  },
  // Set once by scripts/migrateLegacySettlements.js the first time it runs
  // (see that script's header). Guards the Payout Settlement go-live
  // migration so it fires exactly once, not on every boot — after go-live,
  // newly completed+paid bookings must stay 'unsettled' so the real payout
  // flow can claim them; re-running the migration would wrongly mark those
  // as already settled too.
  legacySettlementMigrationDoneAt: {
    type: Date,
    default: null
  }
}, { timestamps: true });

export default mongoose.models.SystemConfig || mongoose.model('SystemConfig', systemConfigSchema);
