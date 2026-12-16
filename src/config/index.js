'use strict';

const config = Object.freeze({
  port: Number(process.env.PORT) || 3000,
  apiPrefix: '/api/v1',
});

module.exports = config;
