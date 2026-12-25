import AppError from './AppError.js';

class ValidationError extends AppError {
  /**
   * @param {string[]} details - list of human-readable validation messages
   */
  constructor(details) {
    super('Validation failed', 400, details);
  }
}

export default ValidationError;
