import { randomUUID } from 'node:crypto';
import BookRepository from './BookRepository.js';

/** @typedef {import('../book.types.js').Book} Book */
/** @typedef {import('../book.types.js').BookData} BookData */
/** @typedef {import('../book.types.js').BookFilter} BookFilter */

const UUID_PATTERN = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * @param {string} actual
 * @param {string} expected
 * @returns {boolean} case-insensitive, ignoring surrounding whitespace
 */
const sameText = (actual, expected) => actual.trim().toLowerCase() === expected.trim().toLowerCase();

/**
 * Builds a predicate for a filter: every given field must match.
 * @param {BookFilter} filter
 * @returns {(book: Book) => boolean}
 */
const matchesFilter = ({ title, author, genre, readingStatus, isInLibrary }) => (book) => (
  (title === undefined || sameText(book.title, title))
  && (author === undefined
    || book.authors.some(({ firstName = '', lastName }) => sameText(`${firstName} ${lastName}`, author)))
  && (genre === undefined || book.genres.some((name) => sameText(name, genre)))
  && (readingStatus === undefined || book.readingStatus === readingStatus)
  && (isInLibrary === undefined || book.isInLibrary === isInLibrary)
);

/**
 * Non-persistent storage, used by tests. Returns copies so callers
 * can never mutate stored state by reference.
 *
 * @extends BookRepository
 */
class InMemoryBookRepository extends BookRepository {
  /** @type {Map<string, Book>} */
  #books = new Map();

  /** @override @param {string} id @returns {boolean} */
  isValidId(id) {
    return UUID_PATTERN.test(id);
  }

  /** @override @param {BookFilter} [filter] @returns {Promise<Book[]>} */
  async findAll(filter = {}) {
    return [...this.#books.values()]
      .filter(matchesFilter(filter))
      .map((book) => structuredClone(book));
  }

  /** @override @param {string} id @returns {Promise<Book | null>} */
  async findById(id) {
    const book = this.#books.get(id);
    return book ? structuredClone(book) : null;
  }

  /** @override @param {BookData} data @param {string} ownerId @returns {Promise<Book>} */
  async create(data, ownerId) {
    const now = new Date();
    /** @type {Book} */
    const book = { id: randomUUID(), ownerId, ...data, createdAt: now, updatedAt: now };
    this.#books.set(book.id, book);
    return structuredClone(book);
  }

  /** @override @param {string} id @param {BookData} data @returns {Promise<Book | null>} */
  async replace(id, data) {
    const existing = this.#books.get(id);
    if (!existing) {
      return null;
    }
    /** @type {Book} */
    const updated = { id, ownerId: existing.ownerId, ...data, createdAt: existing.createdAt, updatedAt: new Date() };
    this.#books.set(id, updated);
    return structuredClone(updated);
  }

  /** @override @param {string} id @returns {Promise<boolean>} */
  async delete(id) {
    return this.#books.delete(id);
  }

  /**
   * @override
   * @param {BookFilter} filter
   * @param {(books: Pick<Book, 'ownerId'>[]) => void} authorize
   * @returns {Promise<number>}
   */
  async deleteMany(filter, authorize) {
    const matching = [...this.#books.values()].filter(matchesFilter(filter));
    authorize(matching);
    for (const book of matching) {
      this.#books.delete(book.id);
    }
    return matching.length;
  }
}

export default InMemoryBookRepository;
