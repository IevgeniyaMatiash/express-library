'use strict';

const config = require('./config');
const createContainer = require('./container');
const createApp = require('./app');

const app = createApp(createContainer());

app.listen(config.port, () => {
  console.log(`Library API listening on http://localhost:${config.port}${config.apiPrefix}`);
});
