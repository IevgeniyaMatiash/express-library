'use strict';

const express = require('express');
const config = require('./config');
const { createBookRouter } = require('./modules/books');
const notFoundHandler = require('./middleware/notFoundHandler');
const errorHandler = require('./middleware/errorHandler');

/**
 * Builds the Express app from injected dependencies (no side effects, easy to test).
 *
 * @param {Pick<import('./container').Container, 'bookController'>} deps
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

module.exports = createApp;
