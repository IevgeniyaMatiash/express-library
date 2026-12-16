'use strict';

const { randomUUID } = require('node:crypto');
const BookRepository = require('./BookRepository');

const normalizeName = (name) => name.trim().toLowerCase();

/**
 * Temporary storage until a database is introduced. Returns copies so callers
 * can never mutate stored state by reference.
 */
class InMemoryBookRepository extends BookRepository {
  #books = new Map();

  async findAll() {
    return [...this.#books.values()].map((book) => structuredClone(book));
  }

  async findById(id) {
    const book = this.#books.get(id);
    return book ? structuredClone(book) : null;
  }

  async findByName(name) {
    const normalizedName = normalizeName(name);
    const book = [...this.#books.values()].find((b) => normalizeName(b.name) === normalizedName);
    return book ? structuredClone(book) : null;
  }

  async create(data) {
    const now = new Date();
    const book = { id: randomUUID(), ...data, createdAt: now, updatedAt: now };
    this.#books.set(book.id, book);
    return structuredClone(book);
  }

  async replace(id, data) {
    const existing = this.#books.get(id);
    if (!existing) {
      return null;
    }
    const updated = { id, ...data, createdAt: existing.createdAt, updatedAt: new Date() };
    this.#books.set(id, updated);
    return structuredClone(updated);
  }

  async delete(id) {
    return this.#books.delete(id);
  }
}

module.exports = InMemoryBookRepository;
