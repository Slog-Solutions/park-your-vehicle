// backend/middlewares/auth.js
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { handleOperatorRequest } from './operatorAccess.js';
import { logger } from '../utils/logger.js';

export const protect = async (req, res, next) => {
  let token;
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  } else if (req.cookies && req.cookies.accessToken) {
    token = req.cookies.accessToken;
  }
  // NOTE: req.query.token fallback is intentionally REMOVED (H1) to prevent token leaks in server logs & Referer headers

  if (token) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('-password').lean();
      if (!user) return res.status(401).json({ message: 'Not authorized, user not found' });

      // Token revocation / version check for all users (H1)
      if (decoded.tv !== undefined && decoded.tv !== (user.tokenVersion || 0)) {
        return res.status(401).json({ message: 'Session has been revoked or expired. Please log in again.' });
      }

      if (user.role === 'operator') {
        return await handleOperatorRequest(req, res, next, user, decoded);
      }
      user.id = user._id.toString();
      req.user = user;
      return next();
    } catch (err) {
      logger.error('Auth error:', err.message);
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
  if (!req.user.isSuperAdmin) {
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
  let token;
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  } else if (req.cookies && req.cookies.accessToken) {
    token = req.cookies.accessToken;
  }

  if (token) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('-password').lean();
      if (user && user.role !== 'operator' && (decoded.tv === undefined || decoded.tv === (user.tokenVersion || 0))) {
        req.user = user;
      }
    } catch (err) {
      // Ignore token errors for optional auth
    }
  }
  return next();
};
