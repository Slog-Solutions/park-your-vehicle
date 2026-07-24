import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema({
  entityType: {
    type: String,
    enum: ['booking', 'payment', 'reservation', 'parking'],
    required: true,
  },
  entityId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
  },
  action: {
    type: String,
    required: true,
  },
  previousState: {
    type: mongoose.Schema.Types.Mixed,
    default: null,
  },
  newState: {
    type: mongoose.Schema.Types.Mixed,
    default: null,
  },
  performedBy: {
    type: mongoose.Schema.Types.ObjectId, // User or admin ID, null if system
    default: null,
  },
  source: {
    type: String,
    enum: ['api', 'webhook', 'cron', 'system'],
    default: 'system',
  },
  ip: {
    type: String,
    default: null,
  },
}, { timestamps: true });

export const AuditLog = mongoose.models.AuditLog || mongoose.model('AuditLog', auditLogSchema);
