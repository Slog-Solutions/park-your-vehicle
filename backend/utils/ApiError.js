export class ApiError extends Error {
  constructor(status = 500, message = 'Server Error', errors = null) {
    super(message);
    this.status = status;
    this.name = 'ApiError';
    if (errors) {
      this.errors = errors;
    }
    Error.captureStackTrace(this, this.constructor);
  }
}

export default ApiError;
