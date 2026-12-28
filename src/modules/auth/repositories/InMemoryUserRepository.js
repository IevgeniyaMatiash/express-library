import { randomUUID } from 'node:crypto';
import { ConflictError } from '../../../errors/index.js';
import UserRepository from './UserRepository.js';

/** @typedef {import('../auth.types.js').User} User */

/**
 * Non-persistent storage, used by tests.
 * @extends UserRepository
 */
class InMemoryUserRepository extends UserRepository {
  /** @type {Map<string, User>} */
  #users = new Map();

  /** @override @param {string} id @returns {Promise<User | null>} */
  async findById(id) {
    return [...this.#users.values()].find((user) => user.id === id) ?? null;
  }

  /** @override @param {string} username @returns {Promise<User | null>} */
  async findByUsername(username) {
    return this.#users.get(username) ?? null;
  }

  /** @override @param {import('../auth.types.js').UserData} data @returns {Promise<User>} */
  async create(data) {
    if (this.#users.has(data.username)) {
      throw new ConflictError();
    }
    const user = { id: randomUUID(), ...data };
    this.#users.set(user.username, user);
    return user;
  }

  /**
   * @override
   * @param {string} id
   * @param {import('../auth.types.js').UserRoleValue} role
   * @returns {Promise<User>}
   */
  async updateRole(id, role) {
    const user = { ...(await this.findById(id)), role };
    this.#users.set(user.username, user);
    return user;
  }
}

export default InMemoryUserRepository;
