'use strict';

const {
  BookService, BookController, InMemoryBookRepository,
} = require('./modules/books');

/** @typedef {import('./modules/books/repositories/BookRepository')} BookRepository */

/**
 * @typedef {object} Container
 * @property {BookRepository} bookRepository
 * @property {import('./modules/books/book.service')} bookService
 * @property {import('./modules/books/book.controller')} bookController
 */

/**
 * Composition root: the only place that knows which concrete implementations
 * are used. Swap InMemoryBookRepository for a MongoBookRepository here later.
 *
 * @param {{ bookRepository?: BookRepository }} [overrides]
 * @returns {Container}
 */
function createContainer({ bookRepository = new InMemoryBookRepository() } = {}) {
  const bookService = new BookService({ bookRepository });
  const bookController = new BookController({ bookService });

  return { bookRepository, bookService, bookController };
}

module.exports = createContainer;
