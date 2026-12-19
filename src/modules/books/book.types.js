'use strict';

/**
 * Shared type declarations for the books module (JSDoc only, no runtime code).
 * Reference them as: import('./book.types').Book
 */

/** @typedef {import('../../constants/targetAudience').TargetAudienceValue} TargetAudienceValue */

/**
 * Book fields a client can set.
 * @typedef {object} BookData
 * @property {string} name
 * @property {string} [author]
 * @property {string} genre
 * @property {TargetAudienceValue} targetAudience
 * @property {number} [recommendedAge] - only allowed for child books
 * @property {boolean} isInLibrary - whether the book is physically in the library (false if not sent)
 * @property {boolean} isRead - whether the book has been read (false if not sent)
 */

/**
 * A stored book.
 * @typedef {BookData & {id: string, createdAt: Date, updatedAt: Date}} Book
 */

/**
 * List filters. Every given field must match (AND). Text fields are compared
 * case-insensitively, ignoring surrounding whitespace.
 * @typedef {object} BookFilter
 * @property {string} [name]
 * @property {string} [author] - books without an author never match
 * @property {string} [genre]
 * @property {boolean} [isRead]
 * @property {boolean} [isInLibrary]
 */

/**
 * Public API representation of a book.
 * @typedef {object} BookResponse
 * @property {string} id
 * @property {string} name
 * @property {string} [author]
 * @property {string} genre
 * @property {TargetAudienceValue} targetAudience
 * @property {number} [recommendedAge]
 * @property {boolean} isInLibrary
 * @property {boolean} isRead
 * @property {Date} createdAt
 * @property {Date} updatedAt
 */

module.exports = {};
