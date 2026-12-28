import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import createApp from '../src/app.js';
import createContainer from '../src/container.js';
import createDatabase from '../src/database/index.js';
import prepareSchema from '../src/database/prepareSchema.js';
import { Logger } from '../src/logging/index.js';
import { InMemoryUserRepository, SequelizeUserRepository } from '../src/modules/auth/index.js';
import { InMemoryBookRepository, SequelizeBookRepository } from '../src/modules/books/index.js';

const jwt = { secret: 'test-secret'.repeat(3), expiresIn: 60 };
const dune = { title: 'Dune', genres: ['SF'], targetAudience: 'adult' };

const openInMemory = async () => ({
  createEmptyRepositories: async () => /** @type {import('../src/container.js').Repositories} */ ({
    bookRepository: new InMemoryBookRepository(), userRepository: new InMemoryUserRepository(),
  }),
  close: async () => {},
});
const openPostgres = async () => {
  const db = await PGlite.create();
  const socketServer = new PGLiteSocketServer({ db, port: 0, host: '127.0.0.1' });
  await socketServer.start();
  const sequelize = createDatabase(`postgres://postgres:postgres@${socketServer.getServerConn()}/postgres`, { max: 1 });
  const repositories = {
    bookRepository: new SequelizeBookRepository(sequelize), userRepository: new SequelizeUserRepository(sequelize),
  };
  await prepareSchema(sequelize);
  return {
    createEmptyRepositories: async () => {
      await sequelize.truncate({ cascade: true });
      return /** @type {import('../src/container.js').Repositories} */ (repositories);
    },
    close: async () => {
      await sequelize.close();
      await socketServer.stop();
      await db.close();
    },
  };
};

for (const [storageName, openStorage] of /** @type {const} */ ([['in-memory', openInMemory], ['PostgreSQL', openPostgres]])) {
  describe(`Roles and ownership (${storageName})`, () => {
    /** @type {Awaited<ReturnType<typeof openInMemory>>} */
    let storage;
    /** @type {import('../src/container.js').Repositories} */
    let repositories;
    /** @type {import('../src/container.js').Container} */
    let container;
    /** @type {import('node:http').Server | undefined} */
    let server;
    /** @type {string} */
    let apiUrl;
    /** @type {Record<string, { id: string, token: string }>} */
    let users;

    /**
     * @param {string} user
     * @param {string} method
     * @param {string} path
     * @param {unknown} [body]
     * @returns {Promise<{ status: number, body: any }>}
     */
    const as = async (user, method, path, body) => {
      const res = await fetch(`${apiUrl}${path}`, {
        method,
        headers: { Authorization: `Bearer ${users[user].token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const text = await res.text();
      return { status: res.status, body: text ? JSON.parse(text) : undefined };
    };
    /** @param {string} user */
    const addDune = async (user) => (await as(user, 'POST', '/books', dune)).body;

    before(async () => {
      storage = await openStorage();
    });
    beforeEach(async () => {
      server?.close();
      repositories = await storage.createEmptyRepositories();
      container = createContainer({ ...repositories, jwt, logger: new Logger([]) });
      users = {};
      for (const [username, role] of /** @type {const} */ ([
        ['reader', 'reader'], ['member', 'member'], ['other', 'member'], ['admin', 'admin'],
      ])) {
        const { id } = await repositories.userRepository.create({ username, passwordHash: '-', role });
        users[username] = { id, token: await container.tokenService.issue(id) };
      }
      server = createApp(container).listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
      apiUrl = `http://localhost:${port}/api/v1`;
    });
    after(async () => {
      server?.close();
      await storage?.close();
    });

    it('lets readers view books, and answers every change with 403', async () => {
      const book = await addDune('member');
      assert.deepEqual((await as('reader', 'GET', '/books')).body, [book]);
      assert.equal((await as('reader', 'GET', `/books/${book.id}`)).status, 200);
      for (const [method, path, body] of /** @type {const} */ ([
        ['POST', '/books', dune], ['PUT', `/books/${book.id}`, dune], ['PATCH', `/books/${book.id}`, {}],
        ['DELETE', `/books/${book.id}`], ['DELETE', '/books?title=Dune'],
      ])) {
        const res = await as('reader', method, path, body);
        assert.deepEqual(res, {
          status: 403,
          body: { type: 'about:blank', title: 'Forbidden', status: 403, detail: 'The role "reader" can only view books' },
        }, `${method} ${path}`);
      }
      assert.deepEqual((await as('reader', 'GET', '/books')).body, [book]);
    });

    it('makes the creator the owner, and never lets a client choose', async () => {
      assert.equal((await addDune('member')).ownerId, users.member.id);
      const res = await as('member', 'POST', '/books', { ...dune, ownerId: users.other.id });
      assert.deepEqual([res.status, res.body.errors], [400, ['Unknown field(s): ownerId']]);
    });

    it('lets members change and delete their own books', async () => {
      const { id } = await addDune('member');
      assert.equal((await as('member', 'PUT', `/books/${id}`, dune)).status, 200);
      assert.equal((await as('member', 'PATCH', `/books/${id}`, { title: 'Dune 2' })).status, 200);
      assert.equal((await as('member', 'DELETE', `/books/${id}`)).status, 204);
    });

    it('answers 403 when a member touches the book of another', async () => {
      const book = await addDune('other');
      for (const [method, body] of /** @type {const} */ ([['PUT', dune], ['PATCH', { title: 'Mine' }], ['DELETE']])) {
        const res = await as('member', method, `/books/${book.id}`, body);
        assert.deepEqual([res.status, res.body.detail], [403, 'This book belongs to someone else'], method);
      }
      assert.deepEqual((await as('member', 'GET', `/books/${book.id}`)).body, book);
    });

    it('deletes nothing by title if one match belongs to someone else', async () => {
      await addDune('member');
      await addDune('other');
      const res = await as('member', 'DELETE', '/books?title=Dune');
      assert.equal(res.status, 403);
      assert.equal((await as('member', 'GET', '/books')).body.length, 2);
      assert.equal((await as('admin', 'DELETE', '/books?title=Dune')).status, 204);
    });

    it('deletes by title when every match is owned', async () => {
      await addDune('member');
      await addDune('member');
      assert.equal((await as('member', 'DELETE', '/books?title=Dune')).status, 204);
    });

    it('lets admins change any book without taking it over', async () => {
      const { id } = await addDune('member');
      for (const [method, body] of /** @type {const} */ ([['PUT', dune], ['PATCH', { title: 'Dune 2' }]])) {
        const res = await as('admin', method, `/books/${id}`, body);
        assert.deepEqual([res.status, res.body.ownerId], [200, users.member.id]);
      }
      assert.equal((await as('admin', 'DELETE', `/books/${id}`)).status, 204);
    });

    it('leaves books without an owner to admins', async () => {
      const { id } = await repositories.bookRepository.create({
        title: 'Old', authors: [], genres: ['SF'], readingStatus: 'read', targetAudience: 'adult', isInLibrary: true,
      }, null);
      assert.equal((await as('member', 'DELETE', `/books/${id}`)).status, 403);
      assert.equal((await as('admin', 'DELETE', `/books/${id}`)).status, 204);
    });

    it('applies a new role at once, to tokens already issued', async () => {
      const res = await as('admin', 'PATCH', '/users/Member', { role: 'reader' });
      assert.deepEqual(res, { status: 200, body: { id: users.member.id, username: 'member', role: 'reader' } });
      assert.equal((await as('member', 'POST', '/books', dune)).status, 403);
    });

    it('lets only admins assign roles, and never their own', async () => {
      for (const user of ['reader', 'member']) {
        assert.equal((await as(user, 'PATCH', `/users/${user}`, { role: 'admin' })).status, 403);
      }
      assert.equal((await as('admin', 'PATCH', '/users/admin', { role: 'reader' })).status, 403);
      assert.equal((await as('admin', 'PATCH', '/users/nobody', { role: 'reader' })).status, 404);
      for (const body of [{ role: 'boss' }, {}, [], { role: 'admin', id: 1 }]) {
        assert.equal((await as('admin', 'PATCH', '/users/member', body)).status, 400);
      }
      assert.equal((await fetch(`${apiUrl}/users/member`, { method: 'PATCH' })).status, 401);
    });

    it('creates the configured admin once', async () => {
      const boss = { username: 'Boss', password: 'boss password' };
      await container.authService.ensureAdmin(boss);
      await container.authService.ensureAdmin(boss);
      const { accessToken } = await container.authService.login(boss);
      assert.equal((await container.authService.authenticate(accessToken)).role, 'admin');
    });

    it('promotes an existing user only if the password matches', async () => {
      const boss = { username: 'boss', password: 'boss password' };
      await container.authService.register(boss);
      await assert.rejects(container.authService.ensureAdmin({ ...boss, password: 'another one' }), /already registered/);
      assert.equal((await repositories.userRepository.findByUsername('boss')).role, 'member');
      await container.authService.ensureAdmin(boss);
      assert.equal((await repositories.userRepository.findByUsername('boss')).role, 'admin');
    });
  });
}
