import { UserRole } from '../../constants/userRole.js';
import {
  ConflictError, ForbiddenError, NotFoundError, UnauthorizedError,
} from '../../errors/index.js';
import { validateCredentials, validateRoleChange } from './auth.validator.js';
import { hashPassword, verifyPassword } from './password.js';

/** @typedef {import('./auth.types.js').Actor} Actor */
/** @typedef {import('./auth.types.js').User} User */
/** @typedef {import('./repositories/UserRepository.js').default} UserRepository */
/** @typedef {import('./token.service.js').default} TokenService */

/** Registers users, exchanges their credentials for tokens and manages their roles. */
class AuthService {
  /** @type {UserRepository} */
  #userRepository;

  /** @type {TokenService} */
  #tokenService;

  /** @param {{ userRepository: UserRepository, tokenService: TokenService }} deps */
  constructor({ userRepository, tokenService }) {
    this.#userRepository = userRepository;
    this.#tokenService = tokenService;
  }

  /**
   * @param {unknown} payload - raw request body
   * @returns {Promise<User>}
   * @throws {import('../../errors/index.js').ValidationError}
   * @throws {ConflictError} if the username is taken
   */
  async register(payload) {
    const { username, password } = validateCredentials(payload);
    if (await this.#userRepository.findByUsername(username)) {
      throw new ConflictError(`Username "${username}" is already taken`);
    }
    // Two simultaneous registrations can both get here; the repository then rejects one of them.
    return this.#userRepository.create({
      username, passwordHash: await hashPassword(password), role: UserRole.MEMBER,
    });
  }

  /**
   * @param {unknown} payload - raw request body
   * @returns {Promise<{ accessToken: string, expiresIn: number }>}
   * @throws {import('../../errors/index.js').ValidationError}
   * @throws {UnauthorizedError} without saying whether the username or the password is wrong
   */
  async login(payload) {
    const { username, password } = validateCredentials(payload);
    const user = await this.#userRepository.findByUsername(username);
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      throw new UnauthorizedError('Wrong username or password');
    }
    return { accessToken: await this.#tokenService.issue(user.id), expiresIn: this.#tokenService.expiresIn };
  }

  /**
   * The role is read from the storage, not from the token, so a change of role applies at once.
   * @param {string} token
   * @returns {Promise<Actor>}
   * @throws {UnauthorizedError}
   */
  async authenticate(token) {
    const user = await this.#userRepository.findById(await this.#tokenService.verify(token));
    if (!user) {
      throw new UnauthorizedError('The user no longer exists');
    }
    return { id: user.id, role: user.role };
  }

  /**
   * @param {string} username
   * @param {unknown} payload - raw request body
   * @param {Actor} actor
   * @returns {Promise<User>}
   * @throws {ForbiddenError} if the actor is not an admin, or changes their own role
   * @throws {import('../../errors/index.js').ValidationError}
   * @throws {NotFoundError}
   */
  async changeRole(username, payload, actor) {
    if (actor.role !== UserRole.ADMIN) {
      throw new ForbiddenError('Only admins can change roles');
    }
    const role = validateRoleChange(payload);
    const user = await this.#userRepository.findByUsername(username.toLowerCase());
    if (!user) {
      throw new NotFoundError(`User "${username}" not found`);
    }
    if (user.id === actor.id) {
      throw new ForbiddenError('You cannot change your own role'); // so an admin always remains
    }
    return this.#userRepository.updateRole(user.id, role);
  }

  /**
   * Makes sure the configured admin exists, since only an admin can appoint others.
   * @param {{ username: string, password: string }} credentials
   * @returns {Promise<void>}
   * @throws {Error} if the username belongs to a non-admin with another password:
   *   anyone may have registered it, so it must not be promoted
   */
  async ensureAdmin(credentials) {
    const { username, password } = validateCredentials(credentials);
    const user = await this.#userRepository.findByUsername(username);
    if (!user) {
      await this.#userRepository.create({
        username, passwordHash: await hashPassword(password), role: UserRole.ADMIN,
      });
    } else if (user.role !== UserRole.ADMIN) {
      if (!(await verifyPassword(password, user.passwordHash))) {
        throw new Error(`ADMIN_USERNAME "${username}" is already registered with a password other than ADMIN_PASSWORD`);
      }
      await this.#userRepository.updateRole(user.id, UserRole.ADMIN);
    }
  }
}

export default AuthService;
