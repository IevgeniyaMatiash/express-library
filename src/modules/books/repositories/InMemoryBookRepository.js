'use strict';

const { randomUUID } = require('node:crypto');
const BookRepository = require('./BookRepository');

/** @typedef {import('../book.types').Book} Book */
/** @typedef {import('../book.types').BookData} BookData */
/** @typedef {import('../book.types').BookFilter} BookFilter */

/**
 * @param {string} value
 * @returns {string}
 */
const normalize = (value) => value.trim().toLowerCase();

/**
 * @param {unknown} actual - the book's value
 * @param {string | boolean} expected - the filter's value
 * @returns {boolean} text compares case-insensitively; anything else strictly
 */
const valueMatches = (actual, expected) => (typeof expected === 'string'
  ? typeof actual === 'string' && normalize(actual) === normalize(expected)
  : actual === expected);

/**
 * Builds a predicate for a filter: every given field must match.
 * @param {BookFilter} filter
 * @returns {(book: Book) => boolean}
 */
const matchesFilter = (filter) => {
  /** @type {Array<[keyof BookFilter, string | boolean]>} */
  const criteria = Object.entries(filter)
    .filter(([, value]) => value !== undefined)
    .map(([field, value]) => [/** @type {keyof BookFilter} */ (field), value]);
  return (book) => criteria.every(([field, expected]) => valueMatches(book[field], expected));
};

/**
 * Temporary storage until a database is introduced. Returns copies so callers
 * can never mutate stored state by reference.
 *
 * @extends BookRepository
 */
class InMemoryBookRepository extends BookRepository {
  /** @type {Map<string, Book>} */
  #books = new Map();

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

  /** @override @param {BookData} data @returns {Promise<Book>} */
  async create(data) {
    const now = new Date();
    /** @type {Book} */
    const book = { id: randomUUID(), ...data, createdAt: now, updatedAt: now };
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
    const updated = { id, ...data, createdAt: existing.createdAt, updatedAt: new Date() };
    this.#books.set(id, updated);
    return structuredClone(updated);
  }

  /** @override @param {string} id @returns {Promise<boolean>} */
  async delete(id) {
    return this.#books.delete(id);
  }

  /** @override @param {BookFilter} filter @returns {Promise<number>} */
  async deleteMany(filter) {
    const matching = [...this.#books.values()].filter(matchesFilter(filter));
    for (const book of matching) {
      this.#books.delete(book.id);
    }
    return matching.length;
  }
}

module.exports = InMemoryBookRepository;
