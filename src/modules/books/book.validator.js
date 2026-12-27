import { TargetAudience, TARGET_AUDIENCES, isTargetAudience } from '../../constants/targetAudience.js';
import { ValidationError } from '../../errors/index.js';

/** @typedef {import('./book.types.js').BookData} BookData */
/** @typedef {import('./book.types.js').BookFilter} BookFilter */

const REQUIRED_STRING_FIELDS = (['name', 'genre']);
const OPTIONAL_STRING_FIELDS = (['author']);
const BOOLEAN_FIELDS = (['isInLibrary', 'isRead']);
const ALLOWED_FIELDS = Object.freeze([
  ...REQUIRED_STRING_FIELDS, ...OPTIONAL_STRING_FIELDS, ...BOOLEAN_FIELDS, 'targetAudience', 'recommendedAge',
]);

/** @type {ReadonlyArray<'name' | 'author' | 'genre'>} */
const STRING_FILTER_FIELDS = Object.freeze(['name', 'author', 'genre']);
/** @type {ReadonlyArray<'isRead' | 'isInLibrary'>} */
const BOOLEAN_FILTER_FIELDS = Object.freeze(['isRead', 'isInLibrary']);
/** @type {readonly string[]} */
const FILTER_FIELDS = Object.freeze([...STRING_FILTER_FIELDS, ...BOOLEAN_FILTER_FIELDS]);

const MAX_STRING_LENGTH = 255;
const MIN_RECOMMENDED_AGE = 0;
const MAX_RECOMMENDED_AGE = 18;

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * @param {unknown} value
 * @returns {value is string}
 */
function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim() !== '';
}

/**
 * @param {string} field
 * @param {unknown} value
 * @param {string[]} errors - collected error messages (mutated)
 */
function validateStringField(field, value, errors) {
  if (!isNonEmptyString(value)) {
    errors.push(`"${field}" must be a non-empty string`);
  } else if (value.trim().length > MAX_STRING_LENGTH) {
    errors.push(`"${field}" must be at most ${MAX_STRING_LENGTH} characters`);
  }
}

/**
 * @param {unknown} value
 * @returns {value is number}
 */
function isValidRecommendedAge(value) {
  return Number.isInteger(value)
    && /** @type {number} */ (value) >= MIN_RECOMMENDED_AGE
    && /** @type {number} */ (value) <= MAX_RECOMMENDED_AGE;
}

/**
 * @param {unknown} targetAudience
 * @param {unknown} recommendedAge
 * @param {string[]} errors - collected error messages (mutated)
 */
function validateRecommendedAge(targetAudience, recommendedAge, errors) {
  if (recommendedAge === undefined) {
    return;
  }
  if (targetAudience !== TargetAudience.CHILD) {
    errors.push('"recommendedAge" is allowed only for child books');
  } else if (!isValidRecommendedAge(recommendedAge)) {
    errors.push(`"recommendedAge" must be an integer between ${MIN_RECOMMENDED_AGE} and ${MAX_RECOMMENDED_AGE}`);
  }
}

/**
 * Validates a complete book payload and returns a normalised copy.
 * Required: name, genre, targetAudience, isInLibrary, isRead.
 * Optional: author, recommendedAge (child books only).
 * Throws ValidationError listing every problem found.
 *
 * @param {unknown} payload
 * @returns {BookData}
 * @throws {ValidationError}
 */
function validateBook(payload) {
  if (!isPlainObject(payload)) {
    throw new ValidationError(['Request body must be a JSON object']);
  }

  /** @type {string[]} */
  const errors = [];

  const unknownFields = Object.keys(payload).filter((key) => !ALLOWED_FIELDS.includes(key));
  if (unknownFields.length > 0) {
    errors.push(`Unknown field(s): ${unknownFields.join(', ')}`);
  }

  for (const field of REQUIRED_STRING_FIELDS) {
    validateStringField(field, payload[field], errors);
  }

  for (const field of OPTIONAL_STRING_FIELDS) {
    if (payload[field] !== undefined) {
      validateStringField(field, payload[field], errors);
    }
  }

  for (const field of BOOLEAN_FIELDS) {
    if (typeof payload[field] !== 'boolean') {
      errors.push(`"${field}" must be a boolean`);
    }
  }

  const { targetAudience, recommendedAge, author } = payload;

  if (!isTargetAudience(targetAudience)) {
    errors.push(`"targetAudience" must be one of: ${TARGET_AUDIENCES.join(', ')}`);
  }

  validateRecommendedAge(targetAudience, recommendedAge, errors);

  if (errors.length > 0) {
    throw new ValidationError(errors);
  }

  // All fields are validated above; the casts only inform the type checker.
  return {
    name: /** @type {string} */ (payload.name).trim(),
    ...(author !== undefined && { author: /** @type {string} */ (author).trim() }),
    genre: /** @type {string} */ (payload.genre).trim(),
    targetAudience: /** @type {BookData['targetAudience']} */ (targetAudience),
    ...(recommendedAge !== undefined && { recommendedAge: /** @type {number} */ (recommendedAge) }),
    isInLibrary: /** @type {boolean} */ (payload.isInLibrary),
    isRead: /** @type {boolean} */ (payload.isRead),
  };
}

/**
 * Parses a boolean query parameter: only the exact strings "true" and "false".
 * @param {unknown} value
 * @returns {boolean | undefined} undefined if the value is not a valid boolean
 */
function parseBooleanQuery(value) {
  if (value === 'true') {
    return true;
  }
  if (value === 'false') {
    return false;
  }
  return undefined;
}

/**
 * Validates list filters from the query string, e.g. ?genre=Fantasy&isRead=false.
 * Supported: name, author, genre (text) and isRead, isInLibrary ("true"/"false").
 * Unrelated query parameters are ignored.
 *
 * @param {Record<string, unknown>} [query]
 * @returns {BookFilter}
 * @throws {ValidationError}
 */
function validateBookFilter(query = {}) {
  /** @type {BookFilter} */
  const filter = {};
  /** @type {string[]} */
  const errors = [];

  for (const field of STRING_FILTER_FIELDS) {
    const value = query[field];
    if (value === undefined) {
      continue;
    }
    if (isNonEmptyString(value)) {
      filter[field] = value;
    } else {
      errors.push(`Query parameter "${field}" must be a single non-empty string`);
    }
  }

  for (const field of BOOLEAN_FILTER_FIELDS) {
    if (query[field] === undefined) {
      continue;
    }
    const value = parseBooleanQuery(query[field]);
    if (value === undefined) {
      errors.push(`Query parameter "${field}" must be "true" or "false"`);
    } else {
      filter[field] = value;
    }
  }

  if (errors.length > 0) {
    throw new ValidationError(errors);
  }
  return filter;
}

/**
 * Like validateBookFilter, but "name" is mandatory (e.g. for DELETE ?name=),
 * so a request without it can never affect every book. Unknown parameters are
 * rejected: ignoring a mistyped filter would match more books than intended.
 *
 * @param {Record<string, unknown>} [query]
 * @returns {BookFilter & { name: string }}
 * @throws {ValidationError}
 */
function validateRequiredNameFilter(query = {}) {
  /** @type {string[]} */
  const errors = [];

  const unknownParams = Object.keys(query).filter((key) => !FILTER_FIELDS.includes(key));
  if (unknownParams.length > 0) {
    errors.push(`Unknown query parameter(s): ${unknownParams.join(', ')}`);
  }
  if (query.name === undefined) {
    errors.push('Query parameter "name" is required');
  }
  if (errors.length > 0) {
    throw new ValidationError(errors);
  }
  return /** @type {BookFilter & { name: string }} */ (validateBookFilter(query));
}

export {
  validateBook, validateBookFilter, validateRequiredNameFilter, isPlainObject,
};
