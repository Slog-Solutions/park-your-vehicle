import mongoose from 'mongoose';
import { getRequestContext } from '../utils/requestContext.js';

const auditLogSchema = new mongoose.Schema({
  entityType: {
    type: String,
    enum: ['booking', 'payment', 'reservation', 'parking', 'operator'],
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
  // Set when an operator acted on behalf of a seller (performedBy is then the seller).
  actor: {
    operatorId: { type: mongoose.Schema.Types.ObjectId, default: null },
    sellerId: { type: mongoose.Schema.Types.ObjectId, default: null },
  },
}, { timestamps: true });

auditLogSchema.index({ entityType: 1, entityId: 1, createdAt: -1 });
auditLogSchema.index({ 'actor.operatorId': 1, createdAt: -1 });

// Stamp the acting operator on every entry written during an operator request.
auditLogSchema.pre('validate', function (next) {
  const ctx = getRequestContext();
  if (ctx?.operatorId && !this.actor?.operatorId) {
    this.actor = { operatorId: ctx.operatorId, sellerId: ctx.sellerId };
  }
  next();
});

export const AuditLog = mongoose.models.AuditLog || mongoose.model('AuditLog', auditLogSchema);
