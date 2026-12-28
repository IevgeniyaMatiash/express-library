import { randomUUID } from 'node:crypto';

/**
 * Logs every request once its response ends. Attribute names follow Datadog's
 * standard attributes. Headers and bodies are never logged: they hold tokens and passwords.
 *
 * @param {import('../logging/index.js').Logger} logger
 * @returns {import('express').RequestHandler}
 */
function createRequestLogger(logger) {
  return (req, res, next) => {
    const startedAt = process.hrtime.bigint();
    const { method, originalUrl: url, ip } = req;
    // Links the request to its error log entries and to the response the client got.
    const requestId = randomUUID();
    res.locals.requestId = requestId;
    res.set('X-Request-Id', requestId);

    res.once('close', () => {
      const duration = Number(process.hrtime.bigint() - startedAt); // nanoseconds, as Datadog expects
      const completed = res.writableFinished;
      const status = completed ? res.statusCode : undefined;
      const level = !completed || status >= 400 ? 'warn' : 'info';
      logger.log(
        status >= 500 ? 'error' : level,
        `${method} ${url} ${status ?? 'aborted by the client'} ${Math.round(duration / 1e6)}ms`,
        {
          http: { method, url, status_code: status, request_id: requestId },
          duration,
          network: { client: { ip } },
          ...(res.locals.actor && { usr: { id: res.locals.actor.id } }),
        },
      );
    });
    next();
  };
}

export default createRequestLogger;
