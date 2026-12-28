import AppError from './AppError.js';

/** The request conflicts with data that is already stored, or with a concurrent request. */
class ConflictError extends AppError {
  /**
   * @param {string} [message]
   * @param {ErrorOptions} [options] - pass `cause` to keep the original error for the logs
   */
  constructor(message = 'Conflict with existing data', options = undefined) {
    super(message, 409, undefined, options);
  }
}

export default ConflictError;
