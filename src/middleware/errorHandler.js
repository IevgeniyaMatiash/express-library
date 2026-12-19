'use strict';

const { AppError } = require('../errors');

/**
 * Central error handler. Express recognises error handlers by their 4-argument signature.
 * @type {import('express').ErrorRequestHandler}
 */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: { message: err.message, ...(err.details && { details: err.details }) },
    });
  }

  // Malformed JSON body (thrown by express.json()).
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { message: 'Malformed JSON body' } });
  }

  console.error(err);
  return res.status(500).json({ error: { message: 'Internal server error' } });
}

module.exports = errorHandler;
