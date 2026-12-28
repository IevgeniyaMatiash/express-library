import config from './config/index.js';
import createDatabase from './database/index.js';
import prepareSchema from './database/prepareSchema.js';
import createContainer from './container.js';
import createApp from './app.js';
import { ValidationError } from './errors/index.js';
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

/** @param {import('./modules/auth/auth.service.js').default} authService */
async function ensureAdmin(authService) {
  try {
    await authService.ensureAdmin(config.admin);
  } catch (err) {
    if (err instanceof ValidationError) {
      throw new Error(`ADMIN_USERNAME or ADMIN_PASSWORD is invalid: ${err.details.join('; ')}`, { cause: err });
    }
    throw err;
  }
}

async function start() {
  if (!config.databaseUrl) {
    throw new Error('DATABASE_URL is not set (see .env.example)');
  }
  const sequelize = createDatabase(config.databaseUrl);
  const container = createContainer({ sequelize, jwt: config.jwt, logger });
  const app = createApp(container);

  await prepareSchema(sequelize);
  if (config.admin.username || config.admin.password) {
    await ensureAdmin(container.authService);
  }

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
