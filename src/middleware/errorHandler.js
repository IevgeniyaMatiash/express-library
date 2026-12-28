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
 * Sends an error as problem details (RFC 9457). "about:blank" means the problem
 * has no type of its own, so the title is simply the name of the HTTP status.
 *
 * @param {import('express').Response} res
 * @param {number} status
 * @param {string} detail
 * @param {string[]} [errors] - individual validation messages
 */
function sendProblem(res, status, detail, errors = undefined) {
  res.status(status).type('application/problem+json').json({
    type: 'about:blank',
    title: STATUS_CODES[status] ?? 'Unknown Error',
    status,
    detail,
    ...(errors && { errors }),
  });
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
    return sendProblem(res, err.statusCode, err.message, err.details);
  }

  if (isHttpClientError(err)) {
    return sendProblem(res, err.status, clientErrorMessage(err));
  }

  console.error(err);
  return sendProblem(res, 500, 'An unexpected error occurred');
}

export default errorHandler;
