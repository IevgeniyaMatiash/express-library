import AppError from './AppError.js';

/** The caller has not proved who they are: no token, a bad token or wrong credentials. */
class UnauthorizedError extends AppError {
  /** @param {string} [message] */
  constructor(message = 'Authentication required') {
    super(message, 401);
  }
}

export default UnauthorizedError;
