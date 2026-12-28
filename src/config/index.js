import fs from 'node:fs';

// Optional .env in the working directory; variables that are already set win.
if (fs.existsSync('.env')) {
  process.loadEnvFile('.env');
}

const config = Object.freeze({
  port: Number(process.env.PORT) || 3000,
  apiPrefix: '/api/v1',
  databaseUrl: process.env.DATABASE_URL,
  jwt: Object.freeze({
    secret: process.env.JWT_SECRET ?? '',
    expiresIn: Number(process.env.JWT_EXPIRES_IN || 3600),
  }),
  // The first admin, created on startup; only an admin can appoint others.
  admin: Object.freeze({
    username: process.env.ADMIN_USERNAME ?? '',
    password: process.env.ADMIN_PASSWORD ?? '',
  }),
  // DD_* are the variable names that Datadog's own tools use.
  datadog: Object.freeze({
    apiKey: process.env.DD_API_KEY,
    site: process.env.DD_SITE || 'datadoghq.com',
    service: process.env.DD_SERVICE || 'express-library',
    env: process.env.DD_ENV,
  }),
});

export default config;
