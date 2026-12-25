import express from 'express';
import config from './config/index.js';
import { createBookRouter } from './modules/books/index.js';
import notFoundHandler from './middleware/notFoundHandler.js';
import errorHandler from './middleware/errorHandler.js';

/**
 * Builds the Express app from injected dependencies (no side effects, easy to test).
 *
 * @param {Pick<import('./container.js').Container, 'bookController'>} deps
 * @returns {import('express').Express}
 */
function createApp({ bookController }) {
  const app = express();

  app.use(express.json());

  app.get('/health', (req, res) => {
    res.json({ status: 'ok' });
  });
  app.use(`${config.apiPrefix}/books`, createBookRouter(bookController));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export default createApp;
