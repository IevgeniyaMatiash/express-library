/**
 * Base class for expected (operational) errors that map to an HTTP status.
 */
class AppError extends Error {
  /**
   * @param {string} message
   * @param {number} [statusCode]
   * @param {string[]} [details]
   * @param {ErrorOptions} [options]
   */
  constructor(message, statusCode = 500, details = undefined, options = undefined) {
    super(message, options);
    this.name = this.constructor.name;
    /** @type {number} */
    this.statusCode = statusCode;
    /** @type {string[] | undefined} */
    this.details = details;
  }
}

export default AppError;
