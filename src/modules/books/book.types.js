/**
 * Shared type declarations for the books module (JSDoc only, no runtime code).
 * Reference them as: import('./book.types.js').Book
 */

/** @typedef {import('../../constants/targetAudience.js').TargetAudienceValue} TargetAudienceValue */
/** @typedef {import('../../constants/readingStatus.js').ReadingStatusValue} ReadingStatusValue */

/**
 * @typedef {object} BookAuthor
 * @property {string} [firstName] - absent for single-name authors (e.g. Homer)
 * @property {string} lastName
 */

/**
 * Book fields a client can set.
 * @typedef {object} BookData
 * @property {string} title
 * @property {BookAuthor[]} authors - empty if unknown
 * @property {string[]} genres - at least one
 * @property {ReadingStatusValue} readingStatus - "wantToRead" if not sent
 * @property {TargetAudienceValue} targetAudience
 * @property {number} [recommendedAge] - only allowed for child books
 * @property {boolean} isInLibrary - whether the book is physically in the library (false if not sent)
 */

/**
 * A stored book. `ownerId` is the user who added it: null if that user is gone, or if
 * the book is older than ownership.
 * @typedef {BookData & {id: string, ownerId: string | null, createdAt: Date, updatedAt: Date}} Book
 */

/**
 * List filters. Every given field must match (AND). Text fields are compared
 * case-insensitively, ignoring surrounding whitespace.
 * @typedef {object} BookFilter
 * @property {string} [title]
 * @property {string} [author] - full name ("First Last") of any of the book's authors
 * @property {string} [genre] - any of the book's genres
 * @property {ReadingStatusValue} [readingStatus]
 * @property {boolean} [isInLibrary]
 */

/**
 * Public API representation of a book.
 * @typedef {object} BookResponse
 * @property {string} id
 * @property {string | null} ownerId
 * @property {string} title
 * @property {BookAuthor[]} authors
 * @property {string[]} genres
 * @property {ReadingStatusValue} readingStatus
 * @property {TargetAudienceValue} targetAudience
 * @property {number} [recommendedAge]
 * @property {boolean} isInLibrary
 * @property {Date} createdAt
 * @property {Date} updatedAt
 */

export {};
