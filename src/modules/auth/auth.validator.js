import { USER_ROLES, isUserRole } from '../../constants/userRole.js';
import { ValidationError } from '../../errors/index.js';
import isPlainObject from '../../utils/isPlainObject.js';

const FIELDS = Object.freeze(['username', 'password']);
const USERNAME_PATTERN = /^[a-z0-9._-]{3,50}$/i;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;

/**
 * @param {unknown} payload - raw request body
 * @returns {import('./auth.types.js').Credentials} with the username in lower case
 * @throws {ValidationError}
 */
function validateCredentials(payload) {
  if (!isPlainObject(payload)) {
    throw new ValidationError(['Request body must be a JSON object']);
  }
  /** @type {string[]} */
  const errors = [];
  const unknownFields = Object.keys(payload).filter((key) => !FIELDS.includes(key));
  if (unknownFields.length > 0) {
    errors.push(`Unknown field(s): ${unknownFields.join(', ')}`);
  }
  const { username, password } = payload;
  if (typeof username !== 'string' || !USERNAME_PATTERN.test(username)) {
    errors.push('"username" must be 3 to 50 Latin letters, digits, dots, hyphens or underscores');
  }
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
    errors.push(`"password" must be a string of ${MIN_PASSWORD_LENGTH} to ${MAX_PASSWORD_LENGTH} characters`);
  }
  if (errors.length > 0) {
    throw new ValidationError(errors);
  }
  return {
    username: /** @type {string} */ (username).toLowerCase(),
    password: /** @type {string} */ (password),
  };
}

/**
 * @param {unknown} payload - raw request body
 * @returns {import('./auth.types.js').UserRoleValue}
 * @throws {ValidationError}
 */
function validateRoleChange(payload) {
  if (!isPlainObject(payload) || Object.keys(payload).join() !== 'role' || !isUserRole(payload.role)) {
    throw new ValidationError([`Request body must be { "role": ... } with one of: ${USER_ROLES.join(', ')}`]);
  }
  return payload.role;
}

export { validateCredentials, validateRoleChange };
