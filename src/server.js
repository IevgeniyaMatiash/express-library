import config from './config/index.js';
import createContainer from './container.js';
import createApp from './app.js';

const app = createApp(createContainer());

app.listen(config.port, () => {
  console.log(`Library API listening on http://localhost:${config.port}${config.apiPrefix}`);
});
