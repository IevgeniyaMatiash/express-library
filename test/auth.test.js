import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import createApp from '../src/app.js';
import createContainer from '../src/container.js';
import createDatabase from '../src/database/index.js';
import { Logger } from '../src/logging/index.js';
import { InMemoryUserRepository, SequelizeUserRepository, TokenService } from '../src/modules/auth/index.js';
import { InMemoryBookRepository } from '../src/modules/books/index.js';

/** @typedef {import('../src/modules/auth/repositories/UserRepository.js').default} UserRepository */

const jwt = { secret: 'test-secret'.repeat(3), expiresIn: 60 };
const reader = { username: 'Reader', password: 'correct horse' };
const BOOK_ID = '00000000-0000-4000-8000-000000000000';
/** Set once the user exists. */
let userId = '';

/** @param {unknown} value */
const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
/**
 * Builds a JWT by hand, independently of the library the app uses.
 * @param {object} claims
 * @param {{ secret?: string, alg?: string }} [options]
 */
const forge = (claims, { secret = jwt.secret, alg = 'HS256' } = {}) => {
  const content = `${encode({ alg, typ: 'JWT' })}.${encode(claims)}`;
  const signature = alg === 'none' ? '' : createHmac(alg === 'HS512' ? 'sha512' : 'sha256', secret).update(content).digest('base64url');
  return `${content}.${signature}`;
};
const inOneMinute = () => Math.floor(Date.now() / 1000) + 60;
const validClaims = () => ({ sub: userId, iss: 'express-library', exp: inOneMinute() });

const openInMemory = async () => ({
  createEmptyRepository: async () => /** @type {UserRepository} */ (new InMemoryUserRepository()),
  close: async () => {},
});
const openPostgres = async () => {
  const db = await PGlite.create();
  const socketServer = new PGLiteSocketServer({ db, port: 0, host: '127.0.0.1' });
  await socketServer.start();
  const sequelize = createDatabase(`postgres://postgres:postgres@${socketServer.getServerConn()}/postgres`, { max: 1 });
  const repository = new SequelizeUserRepository(sequelize);
  return {
    createEmptyRepository: async () => {
      await sequelize.sync({ force: true });
      return /** @type {UserRepository} */ (repository);
    },
    close: async () => {
      await sequelize.close();
      await socketServer.stop();
      await db.close();
    },
  };
};

for (const [storageName, openStorage] of /** @type {const} */ ([['in-memory', openInMemory], ['PostgreSQL', openPostgres]])) {
  describe(`Authentication (${storageName})`, () => {
    /** @type {Awaited<ReturnType<typeof openInMemory>>} */
    let storage;
    /** @type {UserRepository} */
    let userRepository;
    /** @type {import('node:http').Server | undefined} */
    let server;
    /** @type {string} */
    let apiUrl;

    /**
     * @param {string} method
     * @param {string} path
     * @param {{ body?: unknown, authorization?: string }} [options]
     */
    const request = async (method, path, { body, authorization } = {}) => {
      const res = await fetch(`${apiUrl}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', ...(authorization && { Authorization: authorization }) },
        body: typeof body === 'string' ? body : JSON.stringify(body),
      });
      const text = await res.text();
      return { status: res.status, headers: res.headers, body: text ? JSON.parse(text) : undefined };
    };

    before(async () => {
      storage = await openStorage();
    });
    beforeEach(async () => {
      server?.close();
      userRepository = await storage.createEmptyRepository();
      server = createApp(createContainer({
        bookRepository: new InMemoryBookRepository(), userRepository, jwt, logger: new Logger([]),
      })).listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
      apiUrl = `http://localhost:${port}/api/v1`;
    });
    after(async () => {
      server?.close();
      await storage?.close();
    });

    it('registers, logs in and opens the books with the token', async () => {
      const registered = await request('POST', '/auth/register', { body: reader });
      assert.equal(registered.status, 201);
      assert.deepEqual(Object.keys(registered.body), ['id', 'username', 'role']);
      assert.equal(registered.body.role, 'member');
      assert.equal(registered.body.username, 'reader');

      const login = await request('POST', '/auth/login', { body: { ...reader, username: 'READER' } });
      assert.equal(login.status, 200);
      assert.equal(login.headers.get('cache-control'), 'no-store');
      assert.equal(login.body.tokenType, 'Bearer');
      assert.equal(login.body.expiresIn, 60);
      const claims = JSON.parse(Buffer.from(login.body.accessToken.split('.')[1], 'base64url').toString());
      assert.equal(claims.sub, registered.body.id);
      assert.equal(claims.exp - claims.iat, 60);

      const books = await request('GET', '/books', { authorization: `Bearer ${login.body.accessToken}` });
      assert.deepEqual([books.status, books.body], [200, []]);
    });

    it('stores a salted hash, not the password', async () => {
      await request('POST', '/auth/register', { body: reader });
      await request('POST', '/auth/register', { body: { ...reader, username: 'other' } });
      const first = await userRepository.findByUsername('reader');
      const second = await userRepository.findByUsername('other');
      assert.match(first.passwordHash, /^scrypt\$/);
      assert.ok(!first.passwordHash.includes(reader.password));
      assert.notEqual(first.passwordHash, second.passwordHash);
    });

    it('returns 409 for a taken username, whatever its case', async () => {
      await request('POST', '/auth/register', { body: reader });
      const res = await request('POST', '/auth/register', { body: { ...reader, username: 'rEADER' } });
      assert.equal(res.status, 409);
      assert.equal(res.body.detail, 'Username "reader" is already taken');
    });

    it('lets only one of two simultaneous registrations win', async () => {
      const results = await Promise.all([1, 2].map(() => request('POST', '/auth/register', { body: reader })));
      assert.deepEqual(results.map(({ status }) => status).sort(), [201, 409]);
    });

    it('answers a wrong password and an unknown user identically', async () => {
      await request('POST', '/auth/register', { body: reader });
      const wrongPassword = await request('POST', '/auth/login', { body: { ...reader, password: 'wrong password' } });
      const unknownUser = await request('POST', '/auth/login', { body: { ...reader, username: 'nobody' } });
      assert.equal(wrongPassword.status, 401);
      assert.equal(wrongPassword.headers.get('www-authenticate'), 'Bearer');
      assert.deepEqual(wrongPassword.body, unknownUser.body);
    });

    it('returns 400 for invalid credentials payloads', async () => {
      const res = await request('POST', '/auth/register', { body: { username: 'a b', password: 'short', admin: true } });
      assert.equal(res.status, 400);
      assert.equal(res.body.errors.length, 3);
      /** @type {unknown[]} */
      const invalidBodies = [[], { username: 'reader' }, { username: { $ne: 1 }, password: 'long enough' }, '{'];
      for (const body of invalidBodies) {
        assert.equal((await request('POST', '/auth/login', { body })).status, 400);
      }
    });
  });
}

describe('Access to books', () => {
  /** @type {import('node:http').Server} */
  let server;
  /** @type {string} */
  let booksUrl;

  before(async () => {
    const userRepository = new InMemoryUserRepository();
    ({ id: userId } = await userRepository.create({ username: 'member', passwordHash: '-', role: 'member' }));
    server = createApp(createContainer({
      bookRepository: new InMemoryBookRepository(), userRepository, jwt, logger: new Logger([]),
    })).listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
    booksUrl = `http://localhost:${port}/api/v1/books`;
  });
  after(() => server.close());

  /** @param {string} [authorization] */
  const get = async (authorization) => {
    const res = await fetch(booksUrl, { headers: authorization ? { Authorization: authorization } : {} });
    return { status: res.status, headers: res.headers, body: /** @type {any} */ (await res.json()) };
  };

  it('needs a token for every method, checked before the body is read', async () => {
    for (const [method, path] of [
      ['GET', ''], ['POST', ''], ['DELETE', '?title=x'],
      ['GET', `/${BOOK_ID}`], ['PUT', `/${BOOK_ID}`], ['PATCH', `/${BOOK_ID}`], ['DELETE', `/${BOOK_ID}`],
    ]) {
      const res = await fetch(`${booksUrl}${path}`, {
        method, headers: { 'Content-Type': 'application/json' }, body: method === 'GET' ? undefined : '{malformed',
      });
      assert.equal(res.status, 401, `${method} ${path}`);
      assert.match(res.headers.get('content-type'), /^application\/problem\+json/);
      assert.equal(res.headers.get('www-authenticate'), 'Bearer');
    }
  });

  it('accepts a correctly signed token', async () => {
    assert.equal((await get(`Bearer ${forge(validClaims())}`)).status, 200);
    assert.equal((await get(`bearer ${forge(validClaims())}`)).status, 200);
  });

  /** @type {Array<[string, () => string, string]>} */
  const rejected = [
    ['another scheme', () => 'Basic cmVhZGVyOng=', 'A bearer token is required'],
    ['garbage', () => 'Bearer garbage', 'The token is invalid'],
    ['another secret', () => `Bearer ${forge(validClaims(), { secret: 'x'.repeat(40) })}`, 'The token is invalid'],
    ['alg "none"', () => `Bearer ${forge(validClaims(), { alg: 'none' })}`, 'The token is invalid'],
    ['another algorithm', () => `Bearer ${forge(validClaims(), { alg: 'HS512' })}`, 'The token is invalid'],
    ['another issuer', () => `Bearer ${forge({ ...validClaims(), iss: 'other' })}`, 'The token is invalid'],
    ['no expiry', () => `Bearer ${forge({ ...validClaims(), exp: undefined })}`, 'The token is invalid'],
    ['an expired token', () => `Bearer ${forge({ ...validClaims(), exp: inOneMinute() - 120 })}`, 'The token has expired'],
    ['a user that does not exist', () => `Bearer ${forge({ ...validClaims(), sub: BOOK_ID })}`, 'The user no longer exists'],
  ];
  for (const [name, authorization, detail] of rejected) {
    it(`rejects ${name}`, async () => {
      const res = await get(authorization());
      assert.deepEqual([res.status, res.body.detail], [401, detail]);
    });
  }

  it('keeps /health public', async () => {
    assert.equal((await fetch(new URL('/health', booksUrl))).status, 200);
  });

  it('refuses a missing or short secret and an invalid lifetime', () => {
    assert.throws(() => new TokenService({ secret: '', expiresIn: 60 }), /JWT_SECRET/);
    assert.throws(() => new TokenService({ secret: 'short', expiresIn: 60 }), /JWT_SECRET/);
    assert.throws(() => new TokenService({ ...jwt, expiresIn: NaN }), /JWT_EXPIRES_IN/);
  });
});
