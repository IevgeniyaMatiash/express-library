import { TargetAudience, TARGET_AUDIENCES, isTargetAudience } from '../../constants/targetAudience.js';
import { READING_STATUSES, isReadingStatus } from '../../constants/readingStatus.js';
import { ValidationError } from '../../errors/index.js';

/** @typedef {import('./book.types.js').BookData} BookData */
/** @typedef {import('./book.types.js').BookFilter} BookFilter */
/** @typedef {import('./book.types.js').BookAuthor} BookAuthor */

const ALLOWED_FIELDS = Object.freeze([
  'title', 'authors', 'genres', 'readingStatus', 'targetAudience', 'recommendedAge', 'isInLibrary',
]);
const AUTHOR_FIELDS = Object.freeze(['firstName', 'lastName']);

/** @type {ReadonlyArray<'title' | 'author' | 'genre'>} */
const STRING_FILTER_FIELDS = Object.freeze(['title', 'author', 'genre']);
/** @type {readonly string[]} */
const FILTER_FIELDS = Object.freeze([...STRING_FILTER_FIELDS, 'readingStatus', 'isInLibrary']);

/** Upper limit for the authors and genres of one book. */
const MAX_LIST_LENGTH = 20;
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
  } else if (value.includes('\0')) {
    errors.push(`"${field}" must not contain null characters`);
  } else if (value.trim().length > MAX_STRING_LENGTH) {
    errors.push(`"${field}" must be at most ${MAX_STRING_LENGTH} characters`);
  }
}

/**
 * @param {string} field
 * @param {string[]} texts - comparable text of each item
 * @param {string[]} errors - collected error messages (mutated)
 */
function validateNoDuplicates(field, texts, errors) {
  if (new Set(texts.map((text) => text.toLowerCase())).size < texts.length) {
    errors.push(`"${field}" must not contain duplicates`);
  }
}

/**
 * @param {string} field
 * @param {unknown} value
 * @param {number} minLength
 * @param {string[]} errors - collected error messages (mutated)
 * @returns {value is unknown[]}
 */
function validateList(field, value, minLength, errors) {
  if (Array.isArray(value) && value.length >= minLength && value.length <= MAX_LIST_LENGTH) {
    return true;
  }
  errors.push(`"${field}" must be an array of ${minLength} to ${MAX_LIST_LENGTH} items`);
  return false;
}

/**
 * @param {unknown} authors
 * @param {string[]} errors - collected error messages (mutated)
 */
function validateAuthors(authors, errors) {
  if (!validateList('authors', authors, 0, errors)) {
    return;
  }
  const errorsBefore = errors.length;
  authors.forEach((author, index) => {
    const path = `authors[${index}]`;
    if (!isPlainObject(author)) {
      errors.push(`"${path}" must be an object with "lastName" and optional "firstName"`);
      return;
    }
    const unknownFields = Object.keys(author).filter((key) => !AUTHOR_FIELDS.includes(key));
    if (unknownFields.length > 0) {
      errors.push(`Unknown field(s) in "${path}": ${unknownFields.join(', ')}`);
    }
    validateStringField(`${path}.lastName`, author.lastName, errors);
    if (author.firstName !== undefined) {
      validateStringField(`${path}.firstName`, author.firstName, errors);
    }
  });
  if (errors.length === errorsBefore) {
    const names = normalizeAuthors(authors).map(({ firstName, lastName }) => JSON.stringify([firstName, lastName]));
    validateNoDuplicates('authors', names, errors);
  }
}

/**
 * @param {unknown} genres
 * @param {string[]} errors - collected error messages (mutated)
 */
function validateGenres(genres, errors) {
  if (!validateList('genres', genres, 1, errors)) {
    return;
  }
  const errorsBefore = errors.length;
  genres.forEach((genre, index) => validateStringField(`genres[${index}]`, genre, errors));
  if (errors.length === errorsBefore) {
    validateNoDuplicates('genres', normalizeGenres(genres), errors);
  }
}

/**
 * @param {unknown} authors - already validated
 * @returns {BookAuthor[]} trimmed copies
 */
function normalizeAuthors(authors) {
  return /** @type {BookAuthor[]} */ (authors).map(({ firstName, lastName }) => ({
    ...(firstName !== undefined && { firstName: firstName.trim() }),
    lastName: lastName.trim(),
  }));
}

/**
 * @param {unknown} genres - already validated
 * @returns {string[]} trimmed copy
 */
function normalizeGenres(genres) {
  return /** @type {string[]} */ (genres).map((genre) => genre.trim());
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
 * Required: title, authors (may be empty), genres, readingStatus, targetAudience, isInLibrary.
 * Optional: recommendedAge (child books only).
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

  const { title, authors, genres, readingStatus, targetAudience, recommendedAge, isInLibrary } = payload;

  validateStringField('title', title, errors);
  validateAuthors(authors, errors);
  validateGenres(genres, errors);
  if (!isReadingStatus(readingStatus)) {
    errors.push(`"readingStatus" must be one of: ${READING_STATUSES.join(', ')}`);
  }
  if (typeof isInLibrary !== 'boolean') {
    errors.push('"isInLibrary" must be a boolean');
  }
  if (!isTargetAudience(targetAudience)) {
    errors.push(`"targetAudience" must be one of: ${TARGET_AUDIENCES.join(', ')}`);
  }

  validateRecommendedAge(targetAudience, recommendedAge, errors);

  if (errors.length > 0) {
    throw new ValidationError(errors);
  }

  // All fields are validated above; the casts only inform the type checker.
  return {
    title: /** @type {string} */ (title).trim(),
    authors: normalizeAuthors(authors),
    genres: normalizeGenres(genres),
    readingStatus: /** @type {BookData['readingStatus']} */ (readingStatus),
    targetAudience: /** @type {BookData['targetAudience']} */ (targetAudience),
    ...(recommendedAge !== undefined && { recommendedAge: /** @type {number} */ (recommendedAge) }),
    isInLibrary: /** @type {boolean} */ (isInLibrary),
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
 * Validates list filters from the query string, e.g. ?genre=Fantasy&readingStatus=read.
 * Supported: title, author, genre (text), readingStatus and isInLibrary ("true"/"false").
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
    // PostgreSQL text cannot hold null characters.
    if (isNonEmptyString(value) && !value.includes('\0')) {
      filter[field] = value;
    } else {
      errors.push(`Query parameter "${field}" must be a single non-empty string`);
    }
  }

  const { readingStatus, isInLibrary } = query;
  if (isReadingStatus(readingStatus)) {
    filter.readingStatus = readingStatus;
  } else if (readingStatus !== undefined) {
    errors.push(`Query parameter "readingStatus" must be one of: ${READING_STATUSES.join(', ')}`);
  }
  if (isInLibrary !== undefined) {
    filter.isInLibrary = parseBooleanQuery(isInLibrary);
    if (filter.isInLibrary === undefined) {
      errors.push('Query parameter "isInLibrary" must be "true" or "false"');
    }
  }

  if (errors.length > 0) {
    throw new ValidationError(errors);
  }
  return filter;
}

/**
 * Like validateBookFilter, but "title" is mandatory (e.g. for DELETE ?title=),
 * so a request without it can never affect every book. Unknown parameters are
 * rejected: ignoring a mistyped filter would match more books than intended.
 *
 * @param {Record<string, unknown>} [query]
 * @returns {BookFilter & { title: string }}
 * @throws {ValidationError}
 */
function validateRequiredTitleFilter(query = {}) {
  /** @type {string[]} */
  const errors = [];

  const unknownParams = Object.keys(query).filter((key) => !FILTER_FIELDS.includes(key));
  if (unknownParams.length > 0) {
    errors.push(`Unknown query parameter(s): ${unknownParams.join(', ')}`);
  }
  if (query.title === undefined) {
    errors.push('Query parameter "title" is required');
  }
  if (errors.length > 0) {
    throw new ValidationError(errors);
  }
  return /** @type {BookFilter & { title: string }} */ (validateBookFilter(query));
}

export {
  validateBook, validateBookFilter, validateRequiredTitleFilter, isPlainObject,
};
