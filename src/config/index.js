import fs from 'node:fs';

// Optional .env in the working directory; variables that are already set win.
if (fs.existsSync('.env')) {
  process.loadEnvFile('.env');
}

const config = Object.freeze({
  port: Number(process.env.PORT) || 3000,
  apiPrefix: '/api/v1',
  databaseUrl: process.env.DATABASE_URL,
});

export default config;
