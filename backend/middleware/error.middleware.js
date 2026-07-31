import { asyncHandler } from '../utils/asyncHandler.js';
import { logger } from '../utils/logger.js';

/**
 * Re-export asyncHandler for 100% backward compatibility with existing controller imports.
 */
export { asyncHandler };

/**
 * 404 Not Found handler.
 * Preserves 100% backward compatibility with index.js root HTML response and 404 JSON schema.
 */
export const notFoundHandler = (req, res, next) => {
  if (req.path === '/' || req.path === '') {
    return res.status(200).send(
      `<div style="font-family: system-ui, Arial; padding: 24px">
        <h2>ParkYourVehicle backend is running ✅</h2>
        <p>Open <a href="/api-docs">/api-docs</a> for Swagger UI.</p>
      </div>`
    );
  }
  return res.status(404).json({ message: 'Not Found', path: req.path });
};

/**
 * Centralized error handler middleware.
 * Preserves 100% backward compatibility with existing status codes, response payloads, and error messages:
 * { message: err.message || 'Server Error', status }
 */
// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, next) => {
  logger.error('[Error Handler]', err.message || err);
  const status = err.status || 500;
  res.status(status).json({
    message: err.message || 'Server Error',
    status,
  });
};

export default {
  asyncHandler,
  notFoundHandler,
  errorHandler,
};
