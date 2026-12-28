import pg from 'pg';
import { Sequelize } from 'sequelize';

/**
 * Creates the PostgreSQL connection pool. Connects lazily, on the first query.
 *
 * @param {string} databaseUrl - postgres://user:password@host:port/database
 * @param {import('sequelize').PoolOptions} [pool]
 * @returns {Sequelize}
 */
function createDatabase(databaseUrl, pool = undefined) {
  return new Sequelize(databaseUrl, {
    dialect: 'postgres',
    // Passed explicitly so the bundler can see it (needed by the macOS executable).
    dialectModule: pg,
    logging: false,
    // Fail fast when the database does not answer, instead of leaving requests hanging.
    dialectOptions: { connectionTimeoutMillis: 5000 },
    pool: { acquire: 10000, ...pool },
  });
}

export default createDatabase;
