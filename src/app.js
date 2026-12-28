import express from 'express';
import config from './config/index.js';
import { createAuthRouter } from './modules/auth/index.js';
import { createBookRouter } from './modules/books/index.js';
import createAuthenticate from './middleware/authenticate.js';
import createErrorHandler from './middleware/errorHandler.js';
import notFoundHandler from './middleware/notFoundHandler.js';
import createRequestLogger from './middleware/requestLogger.js';

/**
 * Builds the Express app from injected dependencies (no side effects, easy to test).
 *
 * @param {Pick<import('./container.js').Container, 'authController' | 'bookController' | 'tokenService' | 'logger'>} deps
 * @returns {import('express').Express}
 */
function createApp({ authController, bookController, tokenService, logger }) {
  const app = express();

  app.use(createRequestLogger(logger));

  app.get('/health', (req, res) => {
    res.json({ status: 'ok' });
  });
  app.use(`${config.apiPrefix}/auth`, express.json(), createAuthRouter(authController));
  // Authentication comes first, so bodies of anonymous requests are not even read.
  app.use(`${config.apiPrefix}/books`, createAuthenticate(tokenService), express.json(), createBookRouter(bookController));

  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));

  return app;
}

export default createApp;
