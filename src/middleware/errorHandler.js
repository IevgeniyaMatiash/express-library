import { STATUS_CODES } from 'node:http';
import { AppError } from '../errors/index.js';

/**
 * Client errors raised by Express and body-parser carry a 4xx `status`
 * (413 body too large, 415 unsupported encoding, 400 undecodable URL, ...).
 * @param {any} err
 * @returns {boolean}
 */
function isHttpClientError(err) {
  return Number.isInteger(err?.status) && err.status >= 400 && err.status < 500;
}

/**
 * @param {any} err - an error accepted by isHttpClientError
 * @returns {string}
 */
function clientErrorMessage(err) {
  if (err.type === 'entity.parse.failed') {
    return 'Malformed JSON body';
  }
  if (err instanceof URIError) {
    return 'Malformed URL';
  }
  // http-errors sets `expose` when the message is safe to show to clients.
  return err.expose ? err.message : (STATUS_CODES[err.status] ?? 'Bad Request');
}

/**
 * Central error handler. Express recognises error handlers by their 4-argument signature.
 * @type {import('express').ErrorRequestHandler}
 */
function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      console.error(err);
    }
    return res.status(err.statusCode).json({
      error: { message: err.message, ...(err.details && { details: err.details }) },
    });
  }

  if (isHttpClientError(err)) {
    return res.status(err.status).json({ error: { message: clientErrorMessage(err) } });
  }

  console.error(err);
  return res.status(500).json({ error: { message: 'Internal server error' } });
}

export default errorHandler;
