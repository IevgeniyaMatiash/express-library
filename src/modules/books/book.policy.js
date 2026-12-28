import { UserRole } from '../../constants/userRole.js';
import { ForbiddenError } from '../../errors/index.js';

/** @typedef {import('../auth/auth.types.js').Actor} Actor */

/**
 * @param {Actor} actor
 * @throws {ForbiddenError} if the actor may only view books
 */
function assertCanWrite(actor) {
  // Lists the roles that may write, so a role added later cannot until it is listed here.
  if (actor.role !== UserRole.MEMBER && actor.role !== UserRole.ADMIN) {
    throw new ForbiddenError(`The role "${actor.role}" can only view books`);
  }
}

/**
 * Members may change their own books, admins every book.
 * @param {Actor} actor
 * @param {{ ownerId: string | null }[]} books
 * @throws {ForbiddenError}
 */
function assertCanModify(actor, books) {
  assertCanWrite(actor);
  if (actor.role !== UserRole.ADMIN && books.some(({ ownerId }) => ownerId !== actor.id)) {
    throw new ForbiddenError(books.length > 1
      ? 'Some of the matching books belong to someone else; nothing was changed'
      : 'This book belongs to someone else');
  }
}

export { assertCanModify, assertCanWrite };
