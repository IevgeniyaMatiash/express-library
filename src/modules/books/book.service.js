'use strict';

const { NotFoundError } = require('../../errors');
const BookBuilder = require('./book.builder');

/**
 * Business logic for books. Storage-agnostic: works with any BookRepository.
 */
class BookService {
  /** @param {{ bookRepository: import('./repositories/BookRepository') }} deps */
  constructor({ bookRepository }) {
    this.bookRepository = bookRepository;
  }

  async getAll() {
    return this.bookRepository.findAll();
  }

  async getByName(name) {
    const book = await this.bookRepository.findByName(name);
    if (!book) {
      throw new NotFoundError(`Book with name "${name}" not found`);
    }
    return book;
  }

  async create(payload) {
    const data = new BookBuilder().apply(payload).build();
    return this.bookRepository.create(data);
  }

  /** Full replacement (PUT): payload must be a complete, valid book. */
  async replace(id, payload) {
    await this.#getExistingById(id);
    const data = new BookBuilder().apply(payload).build();
    return this.bookRepository.replace(id, data);
  }

  /** Partial update (PATCH): payload is applied on top of the existing book, then validated as a whole. */
  async update(id, patch) {
    const existing = await this.#getExistingById(id);
    const data = BookBuilder.from(existing).apply(patch).build();
    return this.bookRepository.replace(id, data);
  }

  /** Deletes the book matching the name (case-insensitive, see getByName). */
  async deleteByName(name) {
    const book = await this.getByName(name);
    await this.bookRepository.delete(book.id);
  }

  /** Internal existence check for update/replace, which still address books by id. */
  async #getExistingById(id) {
    const book = await this.bookRepository.findById(id);
    if (!book) {
      throw new NotFoundError(`Book with id "${id}" not found`);
    }
    return book;
  }
}

module.exports = BookService;
