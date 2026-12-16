'use strict';

const {
  BookService, BookController, InMemoryBookRepository,
} = require('./modules/books');

/**
 * Composition root: the only place that knows which concrete implementations
 * are used. Swap InMemoryBookRepository for a MongoBookRepository here later.
 */
function createContainer({ bookRepository = new InMemoryBookRepository() } = {}) {
  const bookService = new BookService({ bookRepository });
  const bookController = new BookController({ bookService });

  return { bookRepository, bookService, bookController };
}

module.exports = createContainer;
