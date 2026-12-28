import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { DatabaseError } from 'sequelize';
import createApp from '../src/app.js';
import createContainer from '../src/container.js';
import createDatabase from '../src/database/index.js';
import { Logger } from '../src/logging/index.js';
import translateErrors from '../src/database/translateErrors.js';

const book = { title: 'Dune', genres: ['Science fiction'], targetAudience: 'adult' };

/**
 * @param {number} status
 * @param {string} title
 * @param {string} detail
 */
const problem = (status, title, detail) => ({ type: 'about:blank', title, status, detail });

const USER_ID = '00000000-0000-4000-8000-000000000000';

describe('Database errors', () => {
  /** @type {PGlite} */
  let db;
  /** @type {PGLiteSocketServer} */
  let socketServer;
  /** @type {import('sequelize').Sequelize} */
  let sequelize;
  /** @type {import('node:http').Server} */
  let server;
  /** @type {string} */
  let booksUrl;
  /** @type {string} */
  let authorization;
  /** @type {import('../src/logging/Logger.js').LogEntry[]} */
  let logged = [];

  /** @param {import('sequelize').Sequelize} database */
  const buildContainer = (database) => createContainer({
    sequelize: database,
    jwt: { secret: 'test-secret'.repeat(3), expiresIn: 60 },
    logger: new Logger([{ write: (entry) => logged.push(entry) }]),
  });

  before(async () => {
    db = await PGlite.create();
    socketServer = new PGLiteSocketServer({ db, port: 0, host: '127.0.0.1' });
    await socketServer.start();
    sequelize = createDatabase(`postgres://postgres:postgres@${socketServer.getServerConn()}/postgres`, { max: 1 });
    const container = buildContainer(sequelize);
    authorization = `Bearer ${await container.tokenService.issue(USER_ID)}`;
    server = createApp(container).listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
    booksUrl = `http://localhost:${port}/api/v1/books`;
  });
  beforeEach(async () => {
    logged = [];
    await sequelize.sync({ force: true });
    await sequelize.models.User.create({ id: USER_ID, username: 'member', passwordHash: '-' });
  });
  after(async () => {
    server?.close();
    await sequelize?.close();
    await socketServer?.stop();
    await db?.close();
  });

  const post = async () => {
    const res = await fetch(booksUrl, {
      method: 'POST', headers: { Authorization: authorization, 'Content-Type': 'application/json' }, body: JSON.stringify(book),
    });
    return { status: res.status, body: /** @type {any} */ (await res.json()) };
  };
  const countRows = async (/** @type {string} */ table) => (
    /** @type {any} */ ((await sequelize.query(`SELECT count(*)::int AS count FROM ${table}`))[0][0]).count);

  it('returns 409 for a unique constraint violation', async () => {
    await sequelize.query('CREATE UNIQUE INDEX unique_title ON books (title)');
    assert.equal((await post()).status, 201);
    assert.deepEqual(await post(), { status: 409, body: problem(409, 'Conflict', 'Conflict with existing data') });
  });

  it('returns 422 for values the database rejects, rolling everything back', async () => {
    await sequelize.query("ALTER TABLE genres ADD CHECK (name <> 'Science fiction')");
    assert.deepEqual(await post(), { status: 422, body: problem(422, 'Unprocessable Entity', 'Data rejected by the database') });
    assert.equal(await countRows('books'), 0);
  });

  it('keeps 500 for unexpected errors such as a missing table, without leaking details', async () => {
    await sequelize.query('DROP TABLE book_genres');
    const res = await fetch(booksUrl, { headers: { Authorization: authorization } });
    assert.equal(res.status, 500);
    assert.deepEqual(await res.json(), problem(500, 'Internal Server Error', 'An unexpected error occurred'));
  });

  it('returns 503 and logs the cause when the database is unreachable', async () => {
    const offline = createDatabase('postgres://nobody@127.0.0.1:1/none');
    const offlineServer = createApp(buildContainer(offline)).listen(0);
    await new Promise((resolve) => offlineServer.once('listening', resolve));
    const { port } = /** @type {import('node:net').AddressInfo} */ (offlineServer.address());
    const res = await fetch(`http://localhost:${port}/api/v1/books`, { headers: { Authorization: authorization } });
    offlineServer.close();
    await offline.close();
    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), problem(503, 'Service Unavailable', 'Service temporarily unavailable'));
    const { error } = /** @type {any} */ (logged.find(({ level }) => level === 'error'));
    assert.match(error.stack, /Caused by: .*ECONNREFUSED/s);
  });

  /** @type {Array<[string, number | undefined]>} */
  const codes = [
    ['40001', 409], ['40P01', 409], ['55P03', 409],
    ['22001', 422], ['22003', 422], ['23502', 422], ['23514', 422],
    ['08006', 503], ['53300', 503], ['57014', 503], ['57P01', 503], ['ECONNRESET', 503],
    ['42P01', undefined], ['42601', undefined],
  ];
  for (const [code, statusCode] of codes) {
    it(`maps ${code} to ${statusCode ?? 'an unchanged error'}`, async () => {
      const error = new DatabaseError(Object.assign(new Error('failure'), { code, sql: '' }));
      await assert.rejects(translateErrors(async () => { throw error; }), (/** @type {any} */ err) => (
        statusCode ? err.statusCode === statusCode && err.cause === error : err === error));
    });
  }
});
