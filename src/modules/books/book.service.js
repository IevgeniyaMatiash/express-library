import { NotFoundError, ValidationError } from '../../errors/index.js';
import BookBuilder from './book.builder.js';
import { validateBookFilter, validateRequiredTitleFilter } from './book.validator.js';

/** @typedef {import('./book.types.js').Book} Book */
/** @typedef {import('./repositories/BookRepository.js').default} BookRepository */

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
   * Lists books; supports ?title=, ?author=, ?genre= (case-insensitive),
   * ?readingStatus= and ?isInLibrary= (true/false), all combinable; returns every match.
   * @param {Record<string, unknown>} [query] - raw query string parameters
   * @returns {Promise<Book[]>}
   * @throws {ValidationError}
   */
  async getAll(query) {
    return this.#bookRepository.findAll(validateBookFilter(query));
  }

  /**
   * @param {string} id
   * @returns {Promise<Book>}
   * @throws {ValidationError} if the id format is invalid
   * @throws {NotFoundError}
   */
  async getById(id) {
    this.#assertValidId(id);
    const book = await this.#bookRepository.findById(id);
    if (!book) {
      throw new NotFoundError(`Book with id "${id}" not found`);
    }
    return book;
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
   * @throws {ValidationError}
   * @throws {NotFoundError}
   */
  async replace(id, payload) {
    await this.getById(id);
    const data = new BookBuilder().apply(payload).build();
    return this.#replaceExisting(id, data);
  }

  /**
   * Partial update (PATCH): payload is applied on top of the existing book, then validated as a whole.
   * @param {string} id
   * @param {unknown} patch - raw request body
   * @returns {Promise<Book>}
   * @throws {ValidationError}
   * @throws {NotFoundError}
   */
  async update(id, patch) {
    const existing = await this.getById(id);
    const data = BookBuilder.from(existing).apply(patch).build();
    return this.#replaceExisting(id, data);
  }

  /**
   * Deletes a single book by id.
   * @param {string} id
   * @returns {Promise<void>}
   * @throws {ValidationError}
   * @throws {NotFoundError}
   */
  async deleteById(id) {
    this.#assertValidId(id);
    const deleted = await this.#bookRepository.delete(id);
    if (!deleted) {
      throw new NotFoundError(`Book with id "${id}" not found`);
    }
  }

  /**
   * Deletes every book matching ?title= (case-insensitive), narrowed further by
   * any other list filter given — exactly the books GET with the same query
   * returns. The title parameter is mandatory.
   * @param {Record<string, unknown>} [query] - raw query string parameters
   * @returns {Promise<number>} how many books were deleted
   * @throws {ValidationError} if "title" is missing, or any parameter is invalid or unknown
   * @throws {NotFoundError} if no book matches
   */
  async deleteByTitle(query) {
    const filter = validateRequiredTitleFilter(query);
    const deletedCount = await this.#bookRepository.deleteMany(filter);
    if (deletedCount === 0) {
      throw new NotFoundError(`No book matches title "${filter.title}"${Object.keys(filter).length > 1 ? ' and the given filters' : ''}`);
    }
    return deletedCount;
  }

  /**
   * @param {string} id
   * @throws {ValidationError} if the storage could never have issued this id
   */
  #assertValidId(id) {
    if (!this.#bookRepository.isValidId(id)) {
      throw new ValidationError(['"id" has an invalid format']);
    }
  }

  /**
   * @param {string} id
   * @param {import('./book.types.js').BookData} data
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

export default BookService;
