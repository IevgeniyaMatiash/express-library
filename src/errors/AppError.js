'use strict';

/**
 * Base class for expected (operational) errors that map to an HTTP status.
 */
class AppError extends Error {
  constructor(message, statusCode = 500, details = undefined) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.details = details;
  }
}

module.exports = AppError;
