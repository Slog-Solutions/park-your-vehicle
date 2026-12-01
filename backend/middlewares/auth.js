// backend/middlewares/auth.js
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { handleOperatorRequest } from './operatorAccess.js';
import { getRedisClient } from '../config/redis.js';
import { logger } from '../utils/logger.js';

export const invalidateUserSession = async (userId) => {
  try {
    const redis = getRedisClient();
    if (redis && redis.status === 'ready') {
      await redis.del(`session:user:${userId}`);
    }
  } catch {}
};

export const protect = async (req, res, next) => {
  let token;
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    const rawToken = req.headers.authorization.split(' ')[1]?.trim();
    if (rawToken && rawToken !== 'null' && rawToken !== 'undefined') {
      token = rawToken;
    }
  }
  if (!token && req.cookies && req.cookies.accessToken) {
    token = req.cookies.accessToken;
  }
  // NOTE: req.query.token fallback is intentionally REMOVED (H1) to prevent token leaks in server logs & Referer headers

  if (token) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      let user = null;
      const redis = getRedisClient();
      const sessionKey = `session:user:${decoded.id}`;

      // ── Step 1: Check Redis Session Cache (< 0.5ms) ───────────────────
      if (redis && redis.status === 'ready') {
        try {
          const cachedUser = await redis.get(sessionKey);
          if (cachedUser) {
            const parsedUser = JSON.parse(cachedUser);
            if (parsedUser && parsedUser._id) {
              user = parsedUser;
            }
          }
        } catch {}
      }

      // ── Step 2: Fall back to MongoDB if not cached ────────────────────
      if (!user) {
        user = await User.findById(decoded.id).select('-password').lean();
        if (!user) return res.status(401).json({ message: 'Not authorized, user not found' });

        // Save session to Redis for 30 seconds
        if (redis && redis.status === 'ready') {
          redis.setex(sessionKey, 30, JSON.stringify(user)).catch(() => {});
        }
      }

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
  let token;
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    const rawToken = req.headers.authorization.split(' ')[1]?.trim();
    if (rawToken && rawToken !== 'null' && rawToken !== 'undefined') {
      token = rawToken;
    }
  }
  if (!token && req.cookies && req.cookies.accessToken) {
    token = req.cookies.accessToken;
  }

  if (token) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      let user = null;
      const redis = getRedisClient();
      const sessionKey = `session:user:${decoded.id}`;

      if (redis && redis.status === 'ready') {
        try {
          const cached = await redis.get(sessionKey);
          if (cached) user = JSON.parse(cached);
        } catch {}
      }

      if (!user) {
        user = await User.findById(decoded.id).select('-password').lean();
        if (user && redis && redis.status === 'ready') {
          redis.setex(sessionKey, 30, JSON.stringify(user)).catch(() => {});
        }
      }

      if (user && user.role !== 'operator' && (decoded.tv === undefined || decoded.tv === (user.tokenVersion || 0))) {
        req.user = user;
      }
    } catch (err) {
      // Ignore token errors for optional auth
    }
  }
  return next();
};
