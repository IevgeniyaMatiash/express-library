'use strict';

const { NotFoundError } = require('../../errors');
const BookBuilder = require('./book.builder');
const { validateBookFilter, validateRequiredNameFilter } = require('./book.validator');

/** @typedef {import('./book.types').Book} Book */
/** @typedef {import('./repositories/BookRepository')} BookRepository */

/**
 * Business logic for books. Storage-agnostic: works with any BookRepository.
 */
class BookService {
  /** @type {BookRepository} */
  #bookRepository;

  /** @param {{ bookRepository: BookRepository }} deps */
  constructor({ bookRepository }) {
    this.#bookRepository = bookRepository;
  }

  /**
   * Lists books; supports ?name=, ?author=, ?genre= (case-insensitive) and
   * ?isRead=, ?isInLibrary= (true/false), all combinable; returns every match.
   * @param {Record<string, unknown>} [query] - raw query string parameters
   * @returns {Promise<Book[]>}
   * @throws {import('../../errors/ValidationError')}
   */
  async getAll(query) {
    return this.#bookRepository.findAll(validateBookFilter(query));
  }

  /**
   * @param {unknown} payload - raw request body
   * @returns {Promise<Book>}
   */
  async create(payload) {
    const data = new BookBuilder().apply(payload).build();
    return this.#bookRepository.create(data);
  }

  /**
   * Full replacement (PUT): payload must be a complete, valid book.
   * @param {string} id
   * @param {unknown} payload - raw request body
   * @returns {Promise<Book>}
   * @throws {NotFoundError}
   */
  async replace(id, payload) {
    await this.#getExistingById(id);
    const data = new BookBuilder().apply(payload).build();
    return this.#replaceExisting(id, data);
  }

  /**
   * Partial update (PATCH): payload is applied on top of the existing book, then validated as a whole.
   * @param {string} id
   * @param {unknown} patch - raw request body
   * @returns {Promise<Book>}
   * @throws {NotFoundError}
   */
  async update(id, patch) {
    const existing = await this.#getExistingById(id);
    const data = BookBuilder.from(existing).apply(patch).build();
    return this.#replaceExisting(id, data);
  }

  /**
   * Deletes a single book by id.
   * @param {string} id
   * @returns {Promise<void>}
   * @throws {NotFoundError}
   */
  async deleteById(id) {
    const deleted = await this.#bookRepository.delete(id);
    if (!deleted) {
      throw new NotFoundError(`Book with id "${id}" not found`);
    }
  }

  /**
   * Deletes every book matching ?name= (case-insensitive), narrowed further by
   * any other list filter given — exactly the books GET with the same query
   * returns. The name parameter is mandatory.
   * @param {Record<string, unknown>} [query] - raw query string parameters
   * @returns {Promise<number>} how many books were deleted
   * @throws {import('../../errors/ValidationError')} if "name" is missing or invalid
   * @throws {NotFoundError} if no book matches
   */
  async deleteByName(query) {
    const filter = validateRequiredNameFilter(query);
    const deletedCount = await this.#bookRepository.deleteMany(filter);
    if (deletedCount === 0) {
      throw new NotFoundError(`No book matches name "${filter.name}"${Object.keys(filter).length > 1 ? ' and the given filters' : ''}`);
    }
    return deletedCount;
  }

  /**
   * Internal existence check for update/replace, which still address books by id.
   * @param {string} id
   * @returns {Promise<Book>}
   * @throws {NotFoundError}
   */
  async #getExistingById(id) {
    const book = await this.#bookRepository.findById(id);
    if (!book) {
      throw new NotFoundError(`Book with id "${id}" not found`);
    }
    return book;
  }

  /**
   * @param {string} id
   * @param {import('./book.types').BookData} data
   * @returns {Promise<Book>}
   * @throws {NotFoundError} if the book was removed in the meantime
   */
  async #replaceExisting(id, data) {
    const book = await this.#bookRepository.replace(id, data);
    if (!book) {
      throw new NotFoundError(`Book with id "${id}" not found`);
    }
    return book;
  }
}

module.exports = BookService;
