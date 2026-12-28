import { UnauthorizedError } from '../errors/index.js';

/**
 * Lets a request through only with a valid `Authorization: Bearer <JWT>` header.
 * The id of the user becomes available as `res.locals.userId`.
 *
 * @param {import('../modules/auth/token.service.js').default} tokenService
 * @returns {import('express').RequestHandler}
 */
function createAuthenticate(tokenService) {
  return async (req, res, next) => {
    const [, token] = /^Bearer +(\S+)$/i.exec(req.get('Authorization') ?? '') ?? [];
    if (!token) {
      throw new UnauthorizedError('A bearer token is required');
    }
    res.locals.userId = await tokenService.verify(token);
    next();
  };
}

export default createAuthenticate;
