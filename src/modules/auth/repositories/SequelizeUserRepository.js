import { DataTypes } from 'sequelize';
import { UserRole, USER_ROLES } from '../../../constants/userRole.js';
import translateErrors from '../../../database/translateErrors.js';
import UserRepository from './UserRepository.js';

/** @typedef {import('../auth.types.js').User} User */

/**
 * @param {import('sequelize').Model} row
 * @returns {User}
 */
const toUser = (row) => {
  const { id, username, passwordHash, role } = row.get({ plain: true });
  return { id, username, passwordHash, role };
};

/**
 * Stores users in the PostgreSQL table `users`.
 * @extends UserRepository
 */
class SequelizeUserRepository extends UserRepository {
  /** @type {import('sequelize').ModelStatic<import('sequelize').Model>} */
  #User;

  /** @param {import('sequelize').Sequelize} sequelize */
  constructor(sequelize) {
    super();
    this.#User = sequelize.define('User', {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      username: { type: DataTypes.STRING(50), allowNull: false, unique: true },
      passwordHash: { type: DataTypes.STRING(255), allowNull: false },
      role: { type: DataTypes.ENUM(...USER_ROLES), allowNull: false, defaultValue: UserRole.MEMBER },
    }, { tableName: 'users', underscored: true });
  }

  /** @override @param {string} id @returns {Promise<User | null>} */
  async findById(id) {
    const row = await translateErrors(() => this.#User.findByPk(id));
    return row && toUser(row);
  }

  /** @override @param {string} username @returns {Promise<User | null>} */
  async findByUsername(username) {
    const row = await translateErrors(() => this.#User.findOne({ where: { username } }));
    return row && toUser(row);
  }

  /** @override @param {import('../auth.types.js').UserData} data @returns {Promise<User>} */
  async create(data) {
    return toUser(await translateErrors(() => this.#User.create({ ...data })));
  }

  /**
   * @override
   * @param {string} id
   * @param {import('../auth.types.js').UserRoleValue} role
   * @returns {Promise<User>}
   */
  async updateRole(id, role) {
    await translateErrors(() => this.#User.update({ role }, { where: { id } }));
    return this.findById(id);
  }
}

export default SequelizeUserRepository;
