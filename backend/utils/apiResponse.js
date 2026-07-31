/**
 * Standardized response helper for API success responses.
 * Preserves existing payload structures for 100% backward compatibility.
 */
export const sendSuccess = (res, status = 200, payload = {}) => {
  return res.status(status).json(payload);
};

/**
 * Standardized response helper for API error responses.
 * Preserves existing { message, status } schema for 100% backward compatibility.
 */
export const sendError = (res, status = 500, message = 'Server Error', error = null) => {
  const payload = {
    message: message || 'Server Error',
    status,
  };
  if (error && process.env.NODE_ENV === 'development') {
    payload.error = error.message || error;
  }
  return res.status(status).json(payload);
};

export default {
  sendSuccess,
  sendError,
};
