import AppError from './AppError.js';

/** The caller is known, but is not allowed to do this. */
class ForbiddenError extends AppError {
  /** @param {string} [message] */
  constructor(message = 'You are not allowed to do this') {
    super(message, 403);
  }
}

export default ForbiddenError;
