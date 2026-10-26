// Field-by-field response shapes for operators. Never spread the document.
const idOf = (v) => (v && v._id ? v._id : v) || null;

export const toOperatorDTO = (op) => ({
  id: op._id,
  name: op.name,
  username: op.username,
  contactEmail: op.operatorProfile?.contactEmail || null,
  contactPhone: op.operatorProfile?.contactPhone || null,
  permissions: op.operatorPermissions || [],
  isActive: !!op.isActive,
  mustChangePassword: !!op.mustChangePassword,
  lastLoginAt: op.operatorProfile?.lastLoginAt || null,
  createdAt: op.createdAt || null,
  updatedAt: op.operatorProfile?.updatedAt || null,
  deactivatedAt: op.operatorProfile?.deactivatedAt || null,
  deactivationReason: op.operatorProfile?.deactivationReason || null,
});

export const toOperatorSelfDTO = (op, seller) => ({
  id: op._id,
  _id: op._id,
  name: op.name,
  username: op.username,
  role: 'operator',
  isActive: !!op.isActive,
  mustChangePassword: !!op.mustChangePassword,
  permissions: op.operatorPermissions || [],
  seller: seller ? { id: idOf(seller), name: seller.name || null } : null,
});
