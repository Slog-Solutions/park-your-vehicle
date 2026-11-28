import { logger } from '../utils/logger.js';
import { z } from 'zod';
import { setRequestQuery } from './expressCompat.js';

export const validate = (schemas = {}) => (req, res, next) => {
  const errors = [];

  // 1. Validate req.params
  if (schemas.params) {
    const result = schemas.params.safeParse(req.params);
    if (!result.success) {
      errors.push(...result.error.issues.map(issue => ({
        field: `params.${issue.path.join('.')}`,
        message: issue.message
      })));
    } else {
      req.params = result.data;
    }
  }

  // 2. Validate req.query
  if (schemas.query) {
    const result = schemas.query.safeParse(req.query);
    if (!result.success) {
      errors.push(...result.error.issues.map(issue => ({
        field: `query.${issue.path.join('.')}`,
        message: issue.message
      })));
    } else {
      // Express 5: `req.query` is getter-only, so pin the validated value as an own property.
      setRequestQuery(req, result.data);
    }
  }

  // 3. Validate req.body
  if (schemas.body) {
    const result = schemas.body.safeParse(req.body);
    if (!result.success) {
      errors.push(...result.error.issues.map(issue => ({
        field: issue.path.join('.'),
        message: issue.message
      })));
    } else {
      req.body = result.data;
    }
  }

  // 4. Handle errors
  if (errors.length > 0) {
    // Audit log validation failures with metadata (no passwords or credentials logged)
    const logMetadata = {
      route: req.baseUrl + req.path,
      method: req.method,
      requestId: req.id || req.headers?.['x-request-id'] || 'N/A',
      userId: req.user?._id || 'Unauthenticated',
      timestamp: new Date().toISOString()
    };
    logger.warn(`[VALIDATION_FAILURE] Validation failed for route ${logMetadata.method} ${logMetadata.route}:`, JSON.stringify(logMetadata), JSON.stringify(errors));

    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        fields: errors
      }
    });
  }

  return next();
};
