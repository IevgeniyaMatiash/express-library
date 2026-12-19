'use strict';

/**
 * Base class for expected (operational) errors that map to an HTTP status.
 */
class AppError extends Error {
  /**
   * @param {string} message
   * @param {number} [statusCode]
   * @param {string[]} [details]
   */
  constructor(message, statusCode = 500, details = undefined) {
    super(message);
    this.name = this.constructor.name;
    /** @type {number} */
    this.statusCode = statusCode;
    /** @type {string[] | undefined} */
    this.details = details;
  }
}

module.exports = AppError;
