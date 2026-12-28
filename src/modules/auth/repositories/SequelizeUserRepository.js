import { DataTypes } from 'sequelize';
import translateErrors from '../../../database/translateErrors.js';
import UserRepository from './UserRepository.js';

/** @typedef {import('../auth.types.js').User} User */

/**
 * @param {import('sequelize').Model} row
 * @returns {User}
 */
const toUser = (row) => {
  const { id, username, passwordHash } = row.get({ plain: true });
  return { id, username, passwordHash };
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
    }, { tableName: 'users', underscored: true });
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
}

export default SequelizeUserRepository;
