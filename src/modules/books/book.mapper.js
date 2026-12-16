'use strict';

/**
 * Maps a stored book to its public API representation, so storage details
 * (e.g. MongoDB's _id / __v later) never leak into responses.
 */
function toBookResponse(book) {
  return {
    id: book.id,
    name: book.name,
    author: book.author,
    genre: book.genre,
    targetAudience: book.targetAudience,
    ...(book.recommendedAge !== undefined && { recommendedAge: book.recommendedAge }),
    createdAt: book.createdAt,
    updatedAt: book.updatedAt,
  };
}

module.exports = { toBookResponse };
