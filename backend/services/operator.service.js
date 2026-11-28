// backend/services/operator.service.js
// Seller-managed operator accounts. Every query is scoped to the calling
// seller via operatorOf, so another seller's operator is simply "not found".
import crypto from 'crypto';
import User from '../models/User.js';
import { AuditLog } from '../models/AuditLog.js';
import {
  DEFAULT_OPERATOR_PERMISSIONS,
  OPERATOR_PERMISSIONS,
} from '../constants/operatorPermissions.js';
import { toOperatorDTO } from '../utils/operatorDto.js';
import { logger } from '../utils/logger.js';

const fail = (status, message, code) => {
  const e = new Error(message);
  e.status = status;
  if (code) e.code = code;
  return e;
};

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const generatePassword = () => {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const all = letters + digits;
  const pick = (set) => set[crypto.randomInt(set.length)];
  const chars = [pick(letters), pick(digits)];
  while (chars.length < 12) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
};

const audit = (sellerId, operatorId, action, previousState, newState, ip) =>
  AuditLog.create({
    entityType: 'operator',
    entityId: operatorId,
    action,
    previousState,
    newState,
    performedBy: sellerId,
    source: 'api',
    ip: ip || null,
  }).catch((err) => logger.warn('[operator] audit failed:', err.message));

const findOwned = async (sellerId, id) => {
  const op = await User.findOne({
    _id: id,
    role: 'operator',
    operatorOf: sellerId,
    isDeletedAccount: { $ne: true },
  });
  if (!op) throw fail(404, 'Operator not found');
  return op;
};

export const getPermissionCatalog = () => OPERATOR_PERMISSIONS;

export const createOperator = async ({ seller, body, ip }) => {
  const password = body.password || generatePassword();
  const permissions = body.permissions || [...DEFAULT_OPERATOR_PERMISSIONS];

  if (await User.exists({ username: body.username })) {
    throw fail(409, 'This username is already taken', 'USERNAME_TAKEN');
  }

  const operator = new User({
    name: body.name,
    username: body.username,
    password,
    role: 'operator',
    operatorOf: seller._id,
    operatorPermissions: permissions,
    isActive: body.isActive !== false,
    isVerified: true,
    mustChangePassword: true,
    operatorProfile: {
      contactEmail: body.contactEmail || null,
      contactPhone: body.contactPhone || null,
      createdBy: seller._id,
    },
  });

  try {
    await operator.save();
  } catch (err) {
    if (err?.code === 11000) throw fail(409, 'This username is already taken', 'USERNAME_TAKEN');
    throw err;
  }

  await audit(seller._id, operator._id, 'operator_created', null, {
    username: operator.username,
    permissions,
    isActive: operator.isActive,
  }, ip);

  return {
    operator: toOperatorDTO(operator),
    credentials: { username: operator.username, temporaryPassword: password },
  };
};

export const listOperators = async ({ seller, query }) => {
  const { page, limit, status, search } = query;
  const filter = { role: 'operator', operatorOf: seller._id, isDeletedAccount: { $ne: true } };
  if (status === 'active') filter.isActive = true;
  if (status === 'inactive') filter.isActive = false;
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: rx }, { username: rx }];
  }

  const [items, total, counts] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    User.countDocuments(filter),
    User.aggregate([
      { $match: { role: 'operator', operatorOf: seller._id, isDeletedAccount: { $ne: true } } },
      { $group: { _id: '$isActive', n: { $sum: 1 } } },
    ]),
  ]);
  const summary = { active: 0, inactive: 0 };
  counts.forEach((c) => { summary[c._id ? 'active' : 'inactive'] = c.n; });

  return {
    items: items.map(toOperatorDTO),
    summary,
    pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
  };
};

export const getOperator = async ({ seller, id }) => toOperatorDTO(await findOwned(seller._id, id));

export const updateOperator = async ({ seller, id, body, ip }) => {
  const op = await findOwned(seller._id, id);
  const before = { name: op.name, contactEmail: op.operatorProfile?.contactEmail, contactPhone: op.operatorProfile?.contactPhone };
  if (body.name !== undefined) op.name = body.name;
  if (body.contactEmail !== undefined) op.operatorProfile.contactEmail = body.contactEmail;
  if (body.contactPhone !== undefined) op.operatorProfile.contactPhone = body.contactPhone;
  op.operatorProfile.updatedAt = new Date();
  await op.save();
  await audit(seller._id, op._id, 'operator_updated', before, body, ip);
  return toOperatorDTO(op);
};

export const setPermissions = async ({ seller, id, permissions, ip }) => {
  const op = await findOwned(seller._id, id);
  const before = [...(op.operatorPermissions || [])];
  op.operatorPermissions = permissions;
  op.operatorProfile.updatedAt = new Date();
  await op.save();
  await audit(seller._id, op._id, 'operator_permissions_changed', { permissions: before }, { permissions }, ip);
  return { permissions: op.operatorPermissions };
};

export const setStatus = async ({ seller, id, isActive, reason, ip }) => {
  const op = await findOwned(seller._id, id);
  const before = { isActive: op.isActive };
  op.isActive = isActive;
  if (isActive) {
    op.operatorProfile.deactivatedAt = null;
    op.operatorProfile.deactivatedBy = null;
    op.operatorProfile.deactivationReason = null;
  } else {
    op.operatorProfile.deactivatedAt = new Date();
    op.operatorProfile.deactivatedBy = seller._id;
    op.operatorProfile.deactivationReason = reason || null;
    op.tokenVersion = (op.tokenVersion || 0) + 1; // revoke existing sessions
  }
  op.operatorProfile.updatedAt = new Date();
  await op.save();
  await audit(seller._id, op._id, isActive ? 'operator_activated' : 'operator_deactivated', before, { isActive, reason: reason || null }, ip);
  return toOperatorDTO(op);
};

export const resetPassword = async ({ seller, id, password, ip }) => {
  const op = await findOwned(seller._id, id);
  const temporaryPassword = password || generatePassword();
  op.password = temporaryPassword;
  op.mustChangePassword = true;
  op.tokenVersion = (op.tokenVersion || 0) + 1;
  op.operatorProfile.updatedAt = new Date();
  await op.save();
  await audit(seller._id, op._id, 'operator_password_reset', null, null, ip); // never log the password
  return { temporaryPassword, username: op.username };
};

export const deleteOperator = async ({ seller, id, ip }) => {
  const op = await findOwned(seller._id, id);
  const oldUsername = op.username;
  op.isDeletedAccount = true;
  op.deletedAt = new Date();
  op.isActive = false;
  op.tokenVersion = (op.tokenVersion || 0) + 1;
  op.username = `deleted.${op._id}`; // frees the username; history keeps the reference
  op.operatorProfile.updatedAt = new Date();
  await op.save();
  await audit(seller._id, op._id, 'operator_deleted', { username: oldUsername }, null, ip);
  return { message: 'Operator deleted' };
};

export const getActivity = async ({ seller, id, query }) => {
  const op = await findOwned(seller._id, id);
  const { page, limit } = query;
  const filter = { $or: [{ entityType: 'operator', entityId: op._id }, { 'actor.operatorId': op._id }] };
  const [items, total] = await Promise.all([
    AuditLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit)
      .select('entityType entityId action createdAt').lean(),
    AuditLog.countDocuments(filter),
  ]);
  return { items, pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) } };
};
