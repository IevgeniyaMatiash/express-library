import {
  AuthController, AuthService, SequelizeUserRepository, TokenService, UserController,
} from './modules/auth/index.js';
import {
  BookService, BookController, SequelizeBookRepository,
} from './modules/books/index.js';

/** @typedef {import('./modules/books/repositories/BookRepository.js').default} BookRepository */
/** @typedef {import('./modules/auth/repositories/UserRepository.js').default} UserRepository */
/** @typedef {import('./logging/index.js').Logger} Logger */
/** @typedef {{ bookRepository: BookRepository, userRepository: UserRepository }} Repositories */

/**
 * @typedef {object} Container
 * @property {import('./modules/auth/auth.controller.js').default} authController
 * @property {import('./modules/books/book.controller.js').default} bookController
 * @property {UserController} userController
 * @property {AuthService} authService
 * @property {TokenService} tokenService
 * @property {Logger} logger
 */

/**
 * Composition root: the only place that knows which concrete implementations
 * are used. Pass repositories to use another storage (e.g. in tests).
 *
 * @param {({ sequelize: import('sequelize').Sequelize } | Repositories)
 *   & { jwt: { secret: string, expiresIn: number }, logger: Logger }} deps
 * @returns {Container}
 */
function createContainer(deps) {
  const { bookRepository, userRepository } = 'sequelize' in deps
    ? {
      bookRepository: new SequelizeBookRepository(deps.sequelize),
      userRepository: new SequelizeUserRepository(deps.sequelize),
    }
    : deps;
  const tokenService = new TokenService(deps.jwt);
  const authService = new AuthService({ userRepository, tokenService });
  const bookService = new BookService({ bookRepository });

  return {
    authController: new AuthController({ authService }),
    userController: new UserController({ authService }),
    bookController: new BookController({ bookService }),
    authService,
    tokenService,
    logger: deps.logger,
  };
}

export default createContainer;
