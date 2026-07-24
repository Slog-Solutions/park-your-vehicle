// backend/middleware/auth.js
import jwt from 'jsonwebtoken';
import User from '../models/User.js';

export const protect = async (req, res, next) => {
  let token;
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    try {
      token = req.headers.authorization.split(' ')[1];
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('-password');
      if (!user) return res.status(401).json({ message: 'Not authorized, user not found' });
      req.user = user;
      return next();
    } catch (err) {
      console.error('Auth error:', err);
      return res.status(401).json({ message: 'Not authorized, token failed' });
    }
  }
  return res.status(401).json({ message: 'Not authorized, no token' });
};

export const captainOnly = (req, res, next) => {
  if (req.user && (req.user.isCaptain || req.user.role === 'captain' || req.user.role === 'agent' || req.user.isAdmin)) {
    return next();
  }
  return res.status(403).json({ message: 'Access denied, captain only' });
};

export const sellerOnly = (req, res, next) => {
  if (req.user && (req.user.role === 'seller' || req.user.role === 'host' || req.user.isAdmin)) {
    return next();
  }
  return res.status(403).json({ message: 'Access denied, seller only' });
};

export const buyerOnly = (req, res, next) => {
  if (req.user && (req.user.role === 'buyer' || !req.user.role || req.user.role === 'none')) {
    return next();
  }
  return res.status(403).json({ message: 'Access denied, buyer only' });
};

export const adminOnly = (req, res, next) => {
  if (req.user && (req.user.isAdmin || req.user.isSuperAdmin || req.user.role === 'admin' || req.user.role === 'superadmin')) {
    return next();
  }
  return res.status(403).json({ message: 'Access denied, admin only' });
};

export const adminOrHiredCaptain = (req, res, next) => {
  if (
    req.user &&
    (
      req.user.isAdmin || 
      req.user.isSuperAdmin ||
      req.user.role === 'admin' ||
      req.user.role === 'superadmin' ||
      req.user.role === 'captain' ||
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
  if (!req.user) {
    return res.status(401).json({ message: 'Not authorized, no user' });
  }
  if (!req.user.isSuperAdmin && req.user.role !== 'superadmin') {
    return res.status(403).json({ message: "Only super admin allowed" });
  }
  next();
};