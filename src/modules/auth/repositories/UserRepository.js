/** @typedef {import('../auth.types.js').User} User */
/** @typedef {import('../auth.types.js').UserData} UserData */

/**
 * Storage contract for users.
 * @abstract
 */
class UserRepository {
  /**
   * @param {string} _id
   * @returns {Promise<User | null>}
   */
  async findById(_id) {
    throw new Error('Not implemented');
  }

  /**
   * @param {string} _username - lower case
   * @returns {Promise<User | null>}
   */
  async findByUsername(_username) {
    throw new Error('Not implemented');
  }

  /**
   * @param {UserData} _data
   * @returns {Promise<User>}
   * @throws {import('../../../errors/index.js').ConflictError} if the username is taken
   */
  async create(_data) {
    throw new Error('Not implemented');
  }

  /**
   * @param {string} _id - of an existing user
   * @param {import('../auth.types.js').UserRoleValue} _role
   * @returns {Promise<User>}
   */
  async updateRole(_id, _role) {
    throw new Error('Not implemented');
  }
}

export default UserRepository;
