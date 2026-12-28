import { ConflictError, UnauthorizedError } from '../../errors/index.js';
import validateCredentials from './auth.validator.js';
import { hashPassword, verifyPassword } from './password.js';

/** @typedef {import('./auth.types.js').User} User */
/** @typedef {import('./repositories/UserRepository.js').default} UserRepository */
/** @typedef {import('./token.service.js').default} TokenService */

/** Registers users and exchanges their credentials for tokens. */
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
    return this.#userRepository.create({ username, passwordHash: await hashPassword(password) });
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
}

export default AuthService;
