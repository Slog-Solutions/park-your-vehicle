// backend/middlewares/auth.js
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { handleOperatorRequest } from './operatorAccess.js';

export const protect = async (req, res, next) => {
  let token;
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  } else if (req.query.token) {
    token = req.query.token;
  }

  if (token) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('-password');
      if (!user) return res.status(401).json({ message: 'Not authorized, user not found' });
      if (user.role === 'operator') {
        return await handleOperatorRequest(req, res, next, user, decoded);
      }
      req.user = user;
      return next();
    } catch (err) {
      console.error('Auth error:', err);
      return res.status(401).json({ message: 'Not authorized, token failed' });
    }
  }
  return res.status(401).json({ message: 'Not authorized, no token' });
};

// Seller-only (never an operator acting for a seller). Used by operator management.
export const sellerOnly = (req, res, next) => {
  if (req.user && req.user.role === 'seller' && !req.operator) {
    return next();
  }
  return res.status(403).json({ success: false, message: 'Access denied, seller only' });
};

export const captainOnly = (req, res, next) => {
  if (req.user && req.user.isCaptain) {
    return next();
  }
  return res.status(403).json({ message: 'Access denied, captain only' });
};

// Customer Care is a support-only role. Prohibits customer or seller business operations.
export const blockCustomerCare = (req, res, next) => {
  const isCC =
    req.user &&
    (req.user.role === 'customer_care' ||
      req.user.role === 'customercare' ||
      req.user.role === 'customer');

  if (isCC && !req.user.isAdmin && !req.user.isSuperAdmin) {
    return res.status(403).json({
      success: false,
      message: 'Access denied. Customer Care role is restricted to support operations only.',
    });
  }
  return next();
};


export const adminOnly = (req, res, next) => {
  if (req.user && req.user.isAdmin) {
    return next();
  }
  return res.status(403).json({ message: 'Access denied, admin only' });
};

export const adminOrHiredCaptain = (req, res, next) => {
  if (
    req.user &&
    (
      req.user.isAdmin || 
      (req.user.isCaptain && req.user.isCaptainHired)
    )
  ) {
    return next();
  }

  return res.status(403).json({
    message: "Access denied, admin or hired captain only",
  });
};


export const superAdminOnly = (req, res, next) => {
  const isSuper =
    req.user &&
    (req.user.isSuperAdmin === true ||
      req.user.role === "superadmin" ||
      req.user.role === "super_admin");
  if (!isSuper) {
    return res.status(403).json({ message: "Only super admin allowed" });
  }
  next();
};

export const policeOnly = (req, res, next) => {
  if (req.user && req.user.isPolice) {
    return next();
  }
  return res.status(403).json({ message: 'Access denied, police only' });
};

export const optionalAuth = async (req, res, next) => {
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    try {
      const token = req.headers.authorization.split(' ')[1];
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('-password');
      if (user && user.role !== 'operator') req.user = user; // operators are treated as anonymous on public routes
    } catch (err) {
      // Ignore token errors for optional auth
    }
  }
  return next();
};
