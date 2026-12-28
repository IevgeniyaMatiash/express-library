import {
  BookService, BookController, SequelizeBookRepository,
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
 * are used. Pass bookRepository to use another storage (e.g. in tests).
 *
 * @param {{ sequelize: import('sequelize').Sequelize } | { bookRepository: BookRepository }} deps
 * @returns {Container}
 */
function createContainer(deps) {
  const bookRepository = 'bookRepository' in deps
    ? deps.bookRepository
    : new SequelizeBookRepository(deps.sequelize);
  const bookService = new BookService({ bookRepository });
  const bookController = new BookController({ bookService });

  return { bookRepository, bookService, bookController };
}

export default createContainer;
