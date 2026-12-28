/** @typedef {import('../book.types.js').Book} Book */
/** @typedef {import('../book.types.js').BookData} BookData */
/** @typedef {import('../book.types.js').BookFilter} BookFilter */

/**
 * Persistence contract for books. Concrete implementations (in-memory,
 * PostgreSQL, ...) must override every method. The service layer depends only
 * on this contract, never on a concrete storage (Dependency Inversion).
 *
 * @abstract
 */
class BookRepository {
  /**
   * Whether the string has the format of the ids this storage generates.
   * @param {string} id
   * @returns {boolean}
   */
  // eslint-disable-next-line no-unused-vars
  isValidId(id) {
    throw new Error('Not implemented');
  }

  /**
   * Returns all books, optionally filtered.
   * @param {BookFilter} [filter]
   * @returns {Promise<Book[]>}
   */
  // eslint-disable-next-line no-unused-vars
  async findAll(filter) {
    throw new Error('Not implemented');
  }

  /**
   * @param {string} id
   * @returns {Promise<Book | null>}
   */
  // eslint-disable-next-line no-unused-vars
  async findById(id) {
    throw new Error('Not implemented');
  }

  /**
   * @param {BookData} data
   * @param {string} ownerId
   * @returns {Promise<Book>}
   */
  // eslint-disable-next-line no-unused-vars
  async create(data, ownerId) {
    throw new Error('Not implemented');
  }

  /**
   * Replaces all book data fields; the owner stays the same.
   * @param {string} id
   * @param {BookData} data
   * @returns {Promise<Book | null>} null if the book does not exist
   */
  // eslint-disable-next-line no-unused-vars
  async replace(id, data) {
    throw new Error('Not implemented');
  }

  /**
   * @param {string} id
   * @returns {Promise<boolean>} true if a book was deleted
   */
  // eslint-disable-next-line no-unused-vars
  async delete(id) {
    throw new Error('Not implemented');
  }

  /**
   * Deletes every book matching the filter (same matching rules as findAll).
   * Callers must pass a non-empty filter.
   * @param {BookFilter} filter
   * @param {(books: Pick<Book, 'ownerId'>[]) => void} authorize - gets the matching books; nothing is deleted if it throws
   * @returns {Promise<number>} how many books were deleted
   */
  // eslint-disable-next-line no-unused-vars
  async deleteMany(filter, authorize) {
    throw new Error('Not implemented');
  }
}

export default BookRepository;
