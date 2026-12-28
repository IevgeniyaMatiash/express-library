/** @typedef {import('./book.types.js').Book} Book */
/** @typedef {import('./book.types.js').BookResponse} BookResponse */

/**
 * @param {import('./book.types.js').BookAuthor} author
 * @returns {string}
 */
const sortKey = ({ firstName = '', lastName }) => `${lastName} ${firstName}`;

/**
 * Maps a stored book to its public API representation, so storage details
 * never leak into responses. Authors and genres are sorted: their links have no order.
 *
 * @param {Book} book
 * @returns {BookResponse}
 */
function toBookResponse(book) {
  return {
    id: book.id,
    ownerId: book.ownerId,
    title: book.title,
    authors: book.authors.toSorted((a, b) => sortKey(a).localeCompare(sortKey(b))),
    genres: book.genres.toSorted((a, b) => a.localeCompare(b)),
    readingStatus: book.readingStatus,
    targetAudience: book.targetAudience,
    ...(book.recommendedAge !== undefined && { recommendedAge: book.recommendedAge }),
    isInLibrary: book.isInLibrary,
    createdAt: book.createdAt,
    updatedAt: book.updatedAt,
  };
}

export { toBookResponse };
