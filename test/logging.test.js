import { describe, it, before, after, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { DatabaseError } from 'sequelize';
import createApp from '../src/app.js';
import createContainer from '../src/container.js';
import { DatadogTransport, Logger } from '../src/logging/index.js';
import { InMemoryUserRepository } from '../src/modules/auth/index.js';
import { InMemoryBookRepository } from '../src/modules/books/index.js';

/** @param {() => boolean} condition */
const waitFor = async (condition) => {
  for (let i = 0; i < 200 && !condition(); i += 1) {
    await delay(10);
  }
  assert.ok(condition(), 'timed out');
};

/** @param {http.Server} server */
const listen = async (server) => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)));
  return `http://127.0.0.1:${/** @type {import('node:net').AddressInfo} */ (server.address()).port}`;
};

describe('Request logging', () => {
  /** @type {any[]} */
  let entries;
  /** @type {http.Server} */
  let server;
  /** @type {string} */
  let url;
  /** @type {string} */
  let token;
  const bookRepository = new InMemoryBookRepository();
  /** @type {string} */
  let userId;

  before(async () => {
    const userRepository = new InMemoryUserRepository();
    ({ id: userId } = await userRepository.create({ username: 'member', passwordHash: '-', role: 'member' }));
    const container = createContainer({
      bookRepository,
      userRepository,
      jwt: { secret: 'test-secret'.repeat(3), expiresIn: 60 },
      logger: new Logger([{ write: (entry) => entries.push(entry) }]),
    });
    token = await container.tokenService.issue(userId);
    server = http.createServer(createApp(container));
    url = await listen(server);
  });
  beforeEach(() => {
    entries = [];
  });
  afterEach(() => mock.restoreAll());
  after(() => server.close());

  it('logs one structured entry per request, with the user', async () => {
    const res = await fetch(`${url}/api/v1/books?title=Dune`, { headers: { Authorization: `Bearer ${token}` } });
    await waitFor(() => entries.length > 0);
    assert.equal(entries.length, 1);
    const [entry] = entries;
    assert.equal(entry.level, 'info');
    assert.match(entry.message, /^GET \/api\/v1\/books\?title=Dune 200 \d+ms$/);
    assert.deepEqual(entry.http, {
      method: 'GET', url: '/api/v1/books?title=Dune', status_code: 200, request_id: res.headers.get('x-request-id'),
    });
    assert.ok(entry.duration > 0);
    assert.equal(entry.usr.id, userId);
    assert.ok(entry.network.client.ip);
  });

  it('logs rejected requests as warnings and never logs tokens or passwords', async () => {
    await fetch(`${url}/api/v1/books`, { headers: { Authorization: 'Bearer secret-token' } });
    await fetch(`${url}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'reader', password: 'secret-password' }),
    });
    await waitFor(() => entries.length === 2);
    assert.deepEqual(entries.map(({ level, http: { status_code: status } }) => [level, status]), [['warn', 401], ['warn', 401]]);
    assert.doesNotMatch(JSON.stringify(entries), /secret-/);
  });

  it('logs the cause of a 500 under the same request id, without SQL parameters', async () => {
    const cause = Object.assign(new Error('relation missing'), { code: '42P01', sql: 'SELECT 1', parameters: ['secret-value'] });
    mock.method(bookRepository, 'findAll', async () => {
      throw new DatabaseError(cause);
    });
    await fetch(`${url}/api/v1/books`, { headers: { Authorization: `Bearer ${token}` } });
    await waitFor(() => entries.length === 2);
    const [failure, request] = entries;
    assert.deepEqual([failure.level, request.level], ['error', 'error']);
    assert.equal(failure.http.request_id, request.http.request_id);
    assert.match(failure.error.stack, /Caused by: .*relation missing.*42P01/s);
    assert.doesNotMatch(JSON.stringify(entries), /secret-value/);
  });

  it('logs requests that the client aborts', async () => {
    mock.method(bookRepository, 'findAll', () => delay(300, []));
    const controller = new AbortController();
    const pending = fetch(`${url}/api/v1/books`, { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal });
    setTimeout(() => controller.abort(), 100);
    await assert.rejects(pending);
    await waitFor(() => entries.length === 1);
    assert.match(entries[0].message, /aborted by the client/);
    assert.equal(entries[0].http.status_code, undefined);
  });
});

describe('DatadogTransport', () => {
  /** @type {Array<{ headers: http.IncomingHttpHeaders, body: any[] }>} */
  let received;
  /** @type {number} */
  let responseStatus;
  /** @type {http.Server} */
  let intake;
  /** @type {string} */
  let url;

  before(async () => {
    intake = http.createServer(async (req, res) => {
      const chunks = [];
      for await (const chunk of req) {
        chunks.push(chunk);
      }
      received.push({ headers: req.headers, body: JSON.parse(Buffer.concat(chunks).toString()) });
      res.writeHead(responseStatus).end('{}');
    });
    url = await listen(intake);
  });
  beforeEach(() => {
    received = [];
    responseStatus = 202;
  });
  afterEach(() => mock.restoreAll());
  after(() => intake.close());

  /** @param {Partial<import('../src/logging/DatadogTransport.js').DatadogOptions>} [options] */
  const createTransport = (options) => new DatadogTransport({
    apiKey: 'test-key', site: 'datadoghq.com', service: 'library', env: 'test', url, flushIntervalMs: 60000, ...options,
  });

  it('sends entries with the API key and the Datadog fields', async () => {
    const transport = createTransport();
    new Logger([transport]).info('hello', { http: { status_code: 200 } });
    await transport.close();
    assert.equal(received.length, 1);
    assert.equal(received[0].headers['dd-api-key'], 'test-key');
    const [{ timestamp, hostname, ...entry }] = received[0].body;
    assert.ok(timestamp && hostname);
    assert.deepEqual(entry, {
      level: 'info', message: 'hello', http: { status_code: 200 }, ddsource: 'nodejs', service: 'library', ddtags: 'env:test',
    });
  });

  it('sends in the background, without an explicit flush', async () => {
    const transport = createTransport({ flushIntervalMs: 20 });
    new Logger([transport]).info('hello');
    await delay(1); // The transport's timer does not keep the process alive; waitFor does.
    await waitFor(() => received.length === 1);
    await transport.close();
  });

  it('splits many entries into batches of 100', async () => {
    const transport = createTransport();
    const logger = new Logger([transport]);
    for (let i = 0; i < 250; i += 1) {
      logger.info(String(i));
    }
    await logger.close();
    assert.deepEqual(received.map(({ body }) => body.length), [100, 100, 50]);
  });

  it('keeps entries while Datadog is failing, and reports the outage once', async () => {
    const report = mock.method(console, 'error', () => {});
    const transport = createTransport();
    const logger = new Logger([transport]);
    responseStatus = 503;
    for (let i = 0; i < 1100; i += 1) {
      logger.info(String(i));
    }
    await transport.flush();
    await transport.flush();
    assert.equal(report.mock.callCount(), 1);
    responseStatus = 202;
    received = [];
    await logger.close();
    const messages = received.flatMap(({ body }) => body.map(({ message }) => message));
    assert.equal(messages.length, 1000);
    assert.deepEqual([messages[0], messages.at(-1)], ['100', '1099']);
  });

  it('drops entries that Datadog refuses, without leaking the API key', async () => {
    const report = mock.method(console, 'error', () => {});
    responseStatus = 403;
    const transport = createTransport();
    new Logger([transport]).info('hello');
    await transport.flush();
    await transport.close();
    assert.equal(received.length, 1);
    assert.deepEqual(report.mock.calls[0].arguments, ['Sending logs to Datadog failed: HTTP 403']);
  });

  it('survives an unreachable Datadog', async () => {
    mock.method(console, 'error', () => {});
    const transport = createTransport({ url: 'http://127.0.0.1:1' });
    new Logger([transport]).info('hello');
    await transport.close();
  });
});
