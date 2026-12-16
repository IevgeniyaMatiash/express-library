'use strict';

/**
 * Persistence contract for books. Concrete implementations (in-memory,
 * MongoDB, ...) must implement every method. The service layer depends only
 * on this contract, never on a concrete storage (Dependency Inversion).
 *
 * @typedef {object} BookData
 * @property {string} name
 * @property {string} author
 * @property {string} genre
 * @property {'adult'|'youngAdult'|'child'} targetAudience
 * @property {number} [recommendedAge]
 *
 * @typedef {BookData & {id: string, createdAt: Date, updatedAt: Date}} Book
 */
class BookRepository {
  /** @returns {Promise<Book[]>} */
  async findAll() {
    throw new Error('Not implemented');
  }

  /** @param {string} id @returns {Promise<Book|null>} */
  // eslint-disable-next-line no-unused-vars
  async findById(id) {
    throw new Error('Not implemented');
  }

  /**
   * Finds the first book whose name matches, ignoring case and surrounding whitespace.
   * @param {string} name @returns {Promise<Book|null>}
   */
  // eslint-disable-next-line no-unused-vars
  async findByName(name) {
    throw new Error('Not implemented');
  }

  /** @param {BookData} data @returns {Promise<Book>} */
  // eslint-disable-next-line no-unused-vars
  async create(data) {
    throw new Error('Not implemented');
  }

  /**
   * Replaces all book data fields. Returns null if the book does not exist.
   * @param {string} id @param {BookData} data @returns {Promise<Book|null>}
   */
  // eslint-disable-next-line no-unused-vars
  async replace(id, data) {
    throw new Error('Not implemented');
  }

  /** @param {string} id @returns {Promise<boolean>} true if a book was deleted */
  // eslint-disable-next-line no-unused-vars
  async delete(id) {
    throw new Error('Not implemented');
  }
}

module.exports = BookRepository;
