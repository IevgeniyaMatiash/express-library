import {
  ConnectionError, ExclusionConstraintError, ForeignKeyConstraintError, UniqueConstraintError,
  ValidationError as SequelizeValidationError,
} from 'sequelize';
import { ConflictError, ServiceUnavailableError, UnprocessableError } from '../errors/index.js';

// PostgreSQL error codes (SQLSTATE): https://www.postgresql.org/docs/current/errcodes-appendix.html
const CONCURRENCY_CODES = new Set([
  '40001', // serialization_failure
  '40P01', // deadlock_detected
  '55P03', // lock_not_available
]);
const REJECTED_DATA_CODES = new Set([
  '23502', // not_null_violation
  '23514', // check_violation
]);
const UNAVAILABLE_CODES = new Set([
  '57014', // query_canceled (statement timeout)
  '57P01', // admin_shutdown
  '57P02', // crash_shutdown
  '57P03', // cannot_connect_now (starting up)
  'ECONNREFUSED', 'ECONNRESET', 'EPIPE', 'ETIMEDOUT',
]);
/** The pg driver reports a connection lost during a query without any code. */
const LOST_CONNECTION_MESSAGE = /^(Connection terminated|Client has encountered a connection error)/;

/**
 * @param {any} err - error thrown by Sequelize or the pg driver
 * @returns {unknown} the matching AppError, or the same error if it is not an expected
 *   database failure (e.g. a missing table or invalid SQL is a bug and must stay a 500)
 */
function toAppError(err) {
  const driverError = err?.parent ?? err;
  const code = String(driverError?.code ?? '');

  if (err instanceof UniqueConstraintError || err instanceof ForeignKeyConstraintError
    || err instanceof ExclusionConstraintError) {
    return new ConflictError(undefined, { cause: err });
  }
  if (CONCURRENCY_CODES.has(code)) {
    return new ConflictError('Conflict with a concurrent request, please try again', { cause: err });
  }
  // Class 22: data exceptions (value too long, out of range, ...).
  if (err instanceof SequelizeValidationError || REJECTED_DATA_CODES.has(code) || /^22\w{3}$/.test(code)) {
    return new UnprocessableError(undefined, { cause: err });
  }
  // Class 08: connection exceptions; class 53: insufficient resources (too many connections, disk full).
  if (err instanceof ConnectionError || UNAVAILABLE_CODES.has(code) || /^(08|53)\w{3}$/.test(code)
    || LOST_CONNECTION_MESSAGE.test(driverError?.message)) {
    return new ServiceUnavailableError(undefined, { cause: err });
  }
  return err;
}

/**
 * Runs a database operation, turning expected database failures into AppErrors (409, 422, 503).
 *
 * @template T
 * @param {() => Promise<T>} operation
 * @returns {Promise<T>}
 */
async function translateErrors(operation) {
  try {
    return await operation();
  } catch (err) {
    throw toAppError(err);
  }
}

export default translateErrors;
