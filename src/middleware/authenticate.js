import { UnauthorizedError } from '../errors/index.js';

/**
 * Lets a request through only with a valid `Authorization: Bearer <JWT>` header.
 * The user's id and role become available as `res.locals.actor`.
 *
 * @param {import('../modules/auth/auth.service.js').default} authService
 * @returns {import('express').RequestHandler}
 */
function createAuthenticate(authService) {
  return async (req, res, next) => {
    const [, token] = /^Bearer +(\S+)$/i.exec(req.get('Authorization') ?? '') ?? [];
    if (!token) {
      throw new UnauthorizedError('A bearer token is required');
    }
    res.locals.actor = await authService.authenticate(token);
    next();
  };
}

export default createAuthenticate;
