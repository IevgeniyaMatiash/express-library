import config from './config/index.js';
import createDatabase from './database/index.js';
import createContainer from './container.js';
import createApp from './app.js';

async function start() {
  if (!config.databaseUrl) {
    throw new Error('DATABASE_URL is not set (see .env.example)');
  }
  const sequelize = createDatabase(config.databaseUrl);
  const app = createApp(createContainer({ sequelize }));

  // Creates missing tables; never changes or drops existing ones.
  await sequelize.sync();

  const server = app.listen(config.port, (err) => {
    if (err) {
      console.error(`Failed to start: ${err.message}`);
      process.exit(1);
    }
    console.log(`Library API listening on http://localhost:${config.port}${config.apiPrefix}`);
  });

  const shutdown = () => {
    server.close(() => sequelize.close());
    server.closeIdleConnections();
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

start().catch((err) => {
  // Sequelize connection errors can have an empty message; the cause is in `parent`.
  console.error(`Failed to start: ${err.message || err.parent?.code || err.name}`);
  process.exit(1);
});
