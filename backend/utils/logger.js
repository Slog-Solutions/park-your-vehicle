// backend/utils/logger.js
// Production-grade environment-aware structured logger

const isProd = process.env.NODE_ENV === 'production';

export const logger = {
  info: (message, meta = {}) => {
    if (isProd) {
      console.log(JSON.stringify({ level: 'info', timestamp: new Date().toISOString(), message, ...meta }));
    } else {
      console.log(`[INFO] ${message}`, Object.keys(meta).length ? meta : '');
    }
  },

  warn: (message, meta = {}) => {
    if (isProd) {
      console.warn(JSON.stringify({ level: 'warn', timestamp: new Date().toISOString(), message, ...meta }));
    } else {
      console.warn(`[WARN] ${message}`, Object.keys(meta).length ? meta : '');
    }
  },

  error: (message, error = {}) => {
    const errorDetails = error instanceof Error ? { message: error.message, stack: error.stack } : error;
    if (isProd) {
      console.error(JSON.stringify({ level: 'error', timestamp: new Date().toISOString(), message, ...errorDetails }));
    } else {
      console.error(`[ERROR] ${message}`, errorDetails);
    }
  },

  debug: (message, meta = {}) => {
    if (!isProd) {
      console.log(`[DEBUG] ${message}`, Object.keys(meta).length ? meta : '');
    }
  },
};

export default logger;
