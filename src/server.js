import config from './config/index.js';
import createDatabase from './database/index.js';
import createContainer from './container.js';
import createApp from './app.js';
import { createLogger } from './logging/index.js';

const logger = createLogger(config.datadog);

/** @param {unknown} err */
async function fail(err) {
  const { message, parent, name } = /** @type {any} */ (err);
  // Sequelize connection errors can have an empty message; the cause is in `parent`.
  logger.error(`Failed to start: ${message || parent?.code || name}`, err);
  await logger.close();
  process.exit(1);
}

async function start() {
  if (!config.databaseUrl) {
    throw new Error('DATABASE_URL is not set (see .env.example)');
  }
  const sequelize = createDatabase(config.databaseUrl);
  const app = createApp(createContainer({ sequelize, jwt: config.jwt, logger }));

  // Creates missing tables; never changes or drops existing ones.
  await sequelize.sync();

  const server = app.listen(config.port, (err) => {
    if (err) {
      fail(err);
      return;
    }
    logger.info(`Library API listening on http://localhost:${config.port}${config.apiPrefix}`);
  });

  const shutdown = () => {
    server.close(async () => {
      await sequelize.close();
      await logger.close();
    });
    server.closeIdleConnections();
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

start().catch(fail);
