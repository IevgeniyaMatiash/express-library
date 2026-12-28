import AppError from './AppError.js';

/** A dependency (the database) cannot be reached right now; retrying later may work. */
class ServiceUnavailableError extends AppError {
  /**
   * @param {string} [message]
   * @param {ErrorOptions} [options] - pass `cause` to keep the original error for the logs
   */
  constructor(message = 'Service temporarily unavailable', options = undefined) {
    super(message, 503, undefined, options);
  }
}

export default ServiceUnavailableError;
