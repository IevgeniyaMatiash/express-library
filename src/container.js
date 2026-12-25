import {
  BookService, BookController, InMemoryBookRepository,
} from './modules/books/index.js';

/** @typedef {import('./modules/books/repositories/BookRepository.js').default} BookRepository */

/**
 * @typedef {object} Container
 * @property {BookRepository} bookRepository
 * @property {import('./modules/books/book.service.js').default} bookService
 * @property {import('./modules/books/book.controller.js').default} bookController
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

export default createContainer;
