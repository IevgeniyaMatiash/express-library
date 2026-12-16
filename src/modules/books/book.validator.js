'use strict';

const { TargetAudience, TARGET_AUDIENCES } = require('../../constants/targetAudience');
const { ValidationError } = require('../../errors');

const STRING_FIELDS = Object.freeze(['name', 'author', 'genre']);
const ALLOWED_FIELDS = Object.freeze([...STRING_FIELDS, 'targetAudience', 'recommendedAge']);
const MAX_STRING_LENGTH = 255;
const MIN_RECOMMENDED_AGE = 0;
const MAX_RECOMMENDED_AGE = 18;

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validateStringField(field, value, errors) {
  if (typeof value !== 'string' || value.trim() === '') {
    errors.push(`"${field}" must be a non-empty string`);
  } else if (value.trim().length > MAX_STRING_LENGTH) {
    errors.push(`"${field}" must be at most ${MAX_STRING_LENGTH} characters`);
  }
}

/**
 * Validates a complete book payload and returns a normalised copy.
 * Throws ValidationError listing every problem found.
 *
 * @param {unknown} payload
 * @returns {{name: string, author: string, genre: string, targetAudience: string, recommendedAge?: number}}
 */
function validateBook(payload) {
  if (!isPlainObject(payload)) {
    throw new ValidationError(['Request body must be a JSON object']);
  }

  const errors = [];

  const unknownFields = Object.keys(payload).filter((key) => !ALLOWED_FIELDS.includes(key));
  if (unknownFields.length > 0) {
    errors.push(`Unknown field(s): ${unknownFields.join(', ')}`);
  }

  for (const field of STRING_FIELDS) {
    validateStringField(field, payload[field], errors);
  }

  const { targetAudience, recommendedAge } = payload;

  if (!TARGET_AUDIENCES.includes(targetAudience)) {
    errors.push(`"targetAudience" must be one of: ${TARGET_AUDIENCES.join(', ')}`);
  }

  const isChildBook = targetAudience === TargetAudience.CHILD;
  const hasRecommendedAge = recommendedAge !== undefined;

  if (isChildBook && !hasRecommendedAge) {
    errors.push('"recommendedAge" is required for child books');
  } else if (isChildBook) {
    const isValidAge = Number.isInteger(recommendedAge)
      && recommendedAge >= MIN_RECOMMENDED_AGE
      && recommendedAge <= MAX_RECOMMENDED_AGE;
    if (!isValidAge) {
      errors.push(`"recommendedAge" must be an integer between ${MIN_RECOMMENDED_AGE} and ${MAX_RECOMMENDED_AGE}`);
    }
  } else if (hasRecommendedAge) {
    errors.push('"recommendedAge" is allowed only for child books');
  }

  if (errors.length > 0) {
    throw new ValidationError(errors);
  }

  return {
    name: payload.name.trim(),
    author: payload.author.trim(),
    genre: payload.genre.trim(),
    targetAudience,
    ...(isChildBook && { recommendedAge }),
  };
}

module.exports = { validateBook, isPlainObject };
