'use strict';

/** @typedef {import('./book.types').Book} Book */
/** @typedef {import('./book.types').BookResponse} BookResponse */

/**
 * Maps a stored book to its public API representation, so storage details
 * (e.g. MongoDB's _id / __v later) never leak into responses.
 *
 * @param {Book} book
 * @returns {BookResponse}
 */
function toBookResponse(book) {
  return {
    id: book.id,
    name: book.name,
    ...(book.author !== undefined && { author: book.author }),
    genre: book.genre,
    targetAudience: book.targetAudience,
    ...(book.recommendedAge !== undefined && { recommendedAge: book.recommendedAge }),
    isInLibrary: book.isInLibrary,
    isRead: book.isRead,
    createdAt: book.createdAt,
    updatedAt: book.updatedAt,
  };
}

module.exports = { toBookResponse };
