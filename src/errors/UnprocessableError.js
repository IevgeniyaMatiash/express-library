import AppError from './AppError.js';

/** The request is well-formed, but the storage cannot accept its values. */
class UnprocessableError extends AppError {
  /**
   * @param {string} [message]
   * @param {ErrorOptions} [options] - pass `cause` to keep the original error for the logs
   */
  constructor(message = 'Data rejected by the database', options = undefined) {
    super(message, 422, undefined, options);
  }
}

export default UnprocessableError;
