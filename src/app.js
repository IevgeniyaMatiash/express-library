import express from 'express';
import config from './config/index.js';
import { createAuthRouter, createUserRouter } from './modules/auth/index.js';
import { createBookRouter } from './modules/books/index.js';
import createAuthenticate from './middleware/authenticate.js';
import createErrorHandler from './middleware/errorHandler.js';
import notFoundHandler from './middleware/notFoundHandler.js';
import createRequestLogger from './middleware/requestLogger.js';

/**
 * Builds the Express app from injected dependencies (no side effects, easy to test).
 *
 * @param {Pick<import('./container.js').Container, 'authController' | 'userController' | 'bookController'
 *   | 'authService' | 'logger'>} deps
 * @returns {import('express').Express}
 */
function createApp({
  authController, userController, bookController, authService, logger,
}) {
  const app = express();
  const authenticate = createAuthenticate(authService);

  app.use(createRequestLogger(logger));

  app.get('/health', (req, res) => {
    res.json({ status: 'ok' });
  });
  app.use(`${config.apiPrefix}/auth`, express.json(), createAuthRouter(authController));
  // Authentication comes first, so bodies of anonymous requests are not even read.
  app.use(`${config.apiPrefix}/books`, authenticate, express.json(), createBookRouter(bookController));
  app.use(`${config.apiPrefix}/users`, authenticate, express.json(), createUserRouter(userController));

  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));

  return app;
}

export default createApp;
