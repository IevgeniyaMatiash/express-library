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
import { BookBuilder, InMemoryBookRepository, SequelizeBookRepository } from '../src/modules/books/index.js';

/** @typedef {import('../src/modules/books/index.js').BookRepository} BookRepository */
/**
 * @typedef {object} Storage
 * @property {() => Promise<import('../src/container.js').Repositories>} createEmptyRepositories
 * @property {() => Promise<void>} close
 */

const adultBook = new BookBuilder()
  .withTitle('Dune').withAuthors([{ firstName: 'Frank', lastName: 'Herbert' }]).withGenres(['Science fiction'])
  .forAdults()
  .build();
const childBook = new BookBuilder()
  .withTitle('The Gruffalo').withAuthors([{ firstName: 'Julia', lastName: 'Donaldson' }])
  .withGenres(['Picture book'])
  .forChildren(3)
  .build();

/** Well-formed id that no book has. */
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

/** @returns {Promise<Storage>} */
const openInMemoryStorage = async () => ({
  createEmptyRepositories: async () => ({
    bookRepository: new InMemoryBookRepository(), userRepository: new InMemoryUserRepository(),
  }),
  close: async () => {},
});

/**
 * Uses the server in TEST_DATABASE_URL (its library tables are emptied!) or, by
 * default, an in-process PostgreSQL (PGlite), so no database has to be installed.
 * @returns {Promise<Storage>}
 */
const openPostgresStorage = async () => {
  let url = process.env.TEST_DATABASE_URL;
  let stopServer = async () => {};
  if (!url) {
    const db = await PGlite.create();
    const socketServer = new PGLiteSocketServer({ db, port: 0, host: '127.0.0.1' });
    await socketServer.start();
    url = `postgres://postgres:postgres@${socketServer.getServerConn()}/postgres`;
    stopServer = async () => {
      await socketServer.stop();
      await db.close();
    };
  }
  // PGlite accepts a single connection.
  const sequelize = createDatabase(url, process.env.TEST_DATABASE_URL ? undefined : { max: 1 });
  const repositories = {
    bookRepository: new SequelizeBookRepository(sequelize), userRepository: new SequelizeUserRepository(sequelize),
  };
  await prepareSchema(sequelize);
  return {
    createEmptyRepositories: async () => {
      await sequelize.truncate({ cascade: true });
      return repositories;
    },
    close: async () => {
      await sequelize.close();
      await stopServer();
    },
  };
};

/**
 * The API must behave identically whichever storage is used.
 * @param {string} storageName
 * @param {() => Promise<Storage>} openStorage
 */
const describeBooksApi = (storageName, openStorage) => describe(`Books API (${storageName})`, () => {
  /** @type {Storage} */
  let storage;
  /** @type {import('node:http').Server | undefined} */
  let server;
  /** @type {string} */
  let baseUrl;
  /** @type {string} */
  let authorization;
  /** @type {string} */
  let userId;

  /**
   * @param {string} method
   * @param {string} path
   * @param {unknown} [body]
   * @returns {Promise<{ status: number, headers: Headers, body: any }>}
   */
  const request = async (method, path, body) => {
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: { Authorization: authorization, ...(body !== undefined && { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, headers: res.headers, body: text ? JSON.parse(text) : undefined };
  };
  /** @param {Partial<import('../src/modules/books/book.types.js').BookData>} book */
  const createBook = async (book) => (await request('POST', '/api/v1/books', book)).body;

  before(async () => {
    storage = await openStorage();
  });
  beforeEach(async () => {
    server?.close();
    const repositories = await storage.createEmptyRepositories();
    const user = await repositories.userRepository.create({ username: 'member', passwordHash: '-', role: 'member' });
    userId = user.id;
    const container = createContainer({
      ...repositories,
      jwt: { secret: 'test-secret'.repeat(3), expiresIn: 60 },
      logger: new Logger([]),
    });
    authorization = `Bearer ${await container.tokenService.issue(userId)}`;
    server = createApp(container).listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
    baseUrl = `http://localhost:${port}`;
  });
  after(async () => {
    server?.close();
    await storage?.close();
  });

  describe('POST /api/v1/books', () => {
    it('creates an adult book', async () => {
      const res = await request('POST', '/api/v1/books', adultBook);
      assert.equal(res.status, 201);
      assert.match(res.body.id, /^[0-9a-f-]{36}$/);
      assert.equal(res.headers.get('location'), `/api/v1/books/${res.body.id}`);
      assert.equal(res.body.recommendedAge, undefined);
      assert.deepEqual({ ...res.body, id: undefined, createdAt: undefined, updatedAt: undefined },
        { ...adultBook, ownerId: userId, id: undefined, createdAt: undefined, updatedAt: undefined });
    });

    it('creates a child book with recommendedAge', async () => {
      const res = await request('POST', '/api/v1/books', childBook);
      assert.equal(res.status, 201);
      assert.equal(res.body.recommendedAge, 3);
    });

    it('accepts a child book without recommendedAge', async () => {
      const { recommendedAge, ...book } = childBook;
      const res = await request('POST', '/api/v1/books', book);
      assert.equal(res.status, 201);
      assert.equal('recommendedAge' in res.body, false);
    });

    it('accepts a book without an author', async () => {
      const { authors, ...book } = adultBook;
      const res = await request('POST', '/api/v1/books', book);
      assert.equal(res.status, 201);
      assert.deepEqual(res.body.authors, []);
    });

    it('rejects an empty author name when one is sent', async () => {
      const res = await request('POST', '/api/v1/books', { ...adultBook, authors: [{ lastName: '  ' }] });
      assert.equal(res.status, 400);
      assert.deepEqual(res.body.errors, ['"authors[0].lastName" must be a non-empty string']);
    });

    it('rejects an out-of-range recommendedAge', async () => {
      const res = await request('POST', '/api/v1/books', { ...childBook, recommendedAge: 30 });
      assert.equal(res.status, 400);
    });

    it('rejects recommendedAge on a non-child book', async () => {
      const res = await request('POST', '/api/v1/books', { ...adultBook, recommendedAge: 16 });
      assert.equal(res.status, 400);
    });

    it('reports every validation error at once', async () => {
      const res = await request('POST', '/api/v1/books', { title: '', targetAudience: 'teen', foo: 1 });
      assert.equal(res.status, 400);
      // unknown field, title, genres, targetAudience (authors are optional)
      assert.equal(res.body.errors.length, 4);
    });

    it('defaults isInLibrary to false and readingStatus to wantToRead', async () => {
      const { isInLibrary, readingStatus, ...withoutFlags } = adultBook;
      const res = await request('POST', '/api/v1/books', withoutFlags);
      assert.equal(res.status, 201);
      assert.equal(res.body.isInLibrary, false);
      assert.equal(res.body.readingStatus, 'wantToRead');
    });

    it('accepts explicit isInLibrary / readingStatus', async () => {
      const res = await request('POST', '/api/v1/books', { ...adultBook, isInLibrary: false, readingStatus: 'read' });
      assert.equal(res.status, 201);
      assert.equal(res.body.isInLibrary, false);
      assert.equal(res.body.readingStatus, 'read');
    });

    it('rejects an unknown readingStatus', async () => {
      const res = await request('POST', '/api/v1/books', { ...adultBook, readingStatus: 'finished' });
      assert.equal(res.status, 400);
      assert.deepEqual(res.body.errors, ['"readingStatus" must be one of: read, reading, wantToRead']);
    });

    it('rejects malformed JSON', async () => {
      const res = await fetch(`${baseUrl}/api/v1/books`, {
        method: 'POST', headers: { Authorization: authorization, 'Content-Type': 'application/json' }, body: '{bad',
      });
      assert.equal(res.status, 400);
    });
  });

  describe('GET', () => {
    it('lists books', async () => {
      await createBook(adultBook);
      await createBook(childBook);
      const res = await request('GET', '/api/v1/books');
      assert.equal(res.status, 200);
      assert.equal(res.body.length, 2);
    });

    it('filters books by title via query parameter', async () => {
      const created = await createBook(adultBook);
      await createBook(childBook);
      const res = await request('GET', '/api/v1/books?title=Dune');
      assert.equal(res.status, 200);
      assert.deepEqual(res.body, [created]);
    });

    it('matches the title case-insensitively and supports encoded titles', async () => {
      const created = await createBook(childBook);
      const res = await request('GET', `/api/v1/books?title=${encodeURIComponent('  the GRUFFALO ')}`);
      assert.equal(res.status, 200);
      assert.deepEqual(res.body.map((/** @type {{ id: string }} */ b) => b.id), [created.id]);
    });

    it('returns every book sharing the title', async () => {
      await createBook(adultBook);
      await createBook({ ...adultBook, authors: [{ firstName: 'Someone', lastName: 'Else' }] });
      const res = await request('GET', '/api/v1/books?title=dune');
      assert.equal(res.body.length, 2);
    });

    it('returns an empty list for an unknown title', async () => {
      await createBook(adultBook);
      const res = await request('GET', '/api/v1/books?title=Unknown');
      assert.equal(res.status, 200);
      assert.deepEqual(res.body, []);
    });

    it('filters books by genre, case-insensitively', async () => {
      const dune = await createBook(adultBook);
      await createBook(childBook);
      const res = await request('GET', '/api/v1/books?genre=SCIENCE%20FICTION');
      assert.equal(res.status, 200);
      assert.deepEqual(res.body, [dune]);
    });

    it('filters books by author, case-insensitively', async () => {
      const gruffalo = await createBook(childBook);
      await createBook(adultBook);
      const res = await request('GET', '/api/v1/books?author=julia%20donaldson');
      assert.equal(res.status, 200);
      assert.deepEqual(res.body, [gruffalo]);
    });

    it('combines filters (all must match)', async () => {
      const dune = await createBook(adultBook);
      await createBook({ ...adultBook, title: 'Children of Dune' });
      await createBook({ ...adultBook, genres: ['Classic'] });
      const res = await request('GET', '/api/v1/books?author=Frank%20Herbert&genre=Science%20fiction&title=Dune');
      assert.deepEqual(res.body, [dune]);
      assert.equal((await request('GET', '/api/v1/books?author=Frank%20Herbert')).body.length, 3);
    });

    it('filters by readingStatus', async () => {
      const unread = await createBook(adultBook);
      await createBook({ ...childBook, readingStatus: 'read' });
      const res = await request('GET', '/api/v1/books?readingStatus=wantToRead');
      assert.equal(res.status, 200);
      assert.deepEqual(res.body, [unread]);
    });

    it('filters by isInLibrary', async () => {
      await createBook({ ...adultBook, isInLibrary: true });
      const lent = await createBook({ ...childBook, isInLibrary: false });
      assert.deepEqual((await request('GET', '/api/v1/books?isInLibrary=false')).body, [lent]);
      assert.equal((await request('GET', '/api/v1/books?isInLibrary=true')).body.length, 1);
    });

    it('combines boolean and text filters', async () => {
      const target = await createBook({ ...adultBook, isInLibrary: true, readingStatus: 'wantToRead' });
      await createBook({ ...adultBook, isInLibrary: true, readingStatus: 'read' });
      await createBook({ ...childBook, isInLibrary: true, readingStatus: 'wantToRead' });
      const res = await request('GET', '/api/v1/books?readingStatus=wantToRead&isInLibrary=true&genre=science%20fiction');
      assert.deepEqual(res.body, [target]);
    });

    it('rejects invalid readingStatus / isInLibrary filters', async () => {
      const res = await request('GET', '/api/v1/books?readingStatus=yes&isInLibrary=1');
      assert.equal(res.status, 400);
      assert.deepEqual(res.body.errors, [
        'Query parameter "readingStatus" must be one of: read, reading, wantToRead',
        'Query parameter "isInLibrary" must be "true" or "false"',
      ]);
    });

    it('author filter skips books without an author', async () => {
      const { authors, ...anonymous } = adultBook;
      await createBook(anonymous);
      const dune = await createBook(adultBook);
      assert.deepEqual((await request('GET', '/api/v1/books?author=frank%20herbert')).body, [dune]);
    });

    it('rejects empty genre / author parameters, reporting each', async () => {
      const res = await request('GET', '/api/v1/books?genre=&author=');
      assert.equal(res.status, 400);
      assert.equal(res.body.errors.length, 2);
    });

    it('rejects an empty or repeated title parameter', async () => {
      assert.equal((await request('GET', '/api/v1/books?title=')).status, 400);
      assert.equal((await request('GET', '/api/v1/books?title=a&title=b')).status, 400);
    });

    it('does not expose GET by name path', async () => {
      await createBook(adultBook);
      assert.equal((await request('GET', '/api/v1/books/name/Dune')).status, 404);
    });
  });

  describe('GET /api/v1/books/:id', () => {
    it('returns the book the Location header points to', async () => {
      const created = await request('POST', '/api/v1/books', adultBook);
      const res = await request('GET', /** @type {string} */ (created.headers.get('location')));
      assert.equal(res.status, 200);
      assert.deepEqual(res.body, created.body);
    });

    it('returns 404 for an unknown id', async () => {
      assert.equal((await request('GET', `/api/v1/books/${UNKNOWN_ID}`)).status, 404);
    });
  });

  describe('invalid id format', () => {
    for (const method of ['GET', 'PUT', 'PATCH', 'DELETE']) {
      it(`${method} returns 400`, async () => {
        const body = method === 'PUT' || method === 'PATCH' ? adultBook : undefined;
        const res = await request(method, '/api/v1/books/nope', body);
        assert.equal(res.status, 400);
        assert.deepEqual(res.body.errors, ['"id" has an invalid format']);
      });
    }
  });

  describe('client errors raised by Express', () => {
    it('returns 413 for an excessively large body', async () => {
      const res = await request('POST', '/api/v1/books', { ...adultBook, title: 'x'.repeat(200 * 1024) });
      assert.equal(res.status, 413);
      assert.equal(typeof res.body.detail, 'string');
    });

    /** @type {Array<[string, Record<string, string>]>} */
    const unsupported = [
      ['content encoding', { 'Content-Type': 'application/json', 'Content-Encoding': 'compress' }],
      ['charset', { 'Content-Type': 'application/json; charset=latin1' }],
    ];
    for (const [name, headers] of unsupported) {
      it(`returns 415 for an unsupported ${name}`, async () => {
        const res = await fetch(`${baseUrl}/api/v1/books`, {
          method: 'POST', headers: { Authorization: authorization, ...headers }, body: JSON.stringify(adultBook),
        });
        assert.equal(res.status, 415);
        assert.equal(typeof (/** @type {any} */ (await res.json())).detail, 'string');
      });
    }

    it('returns 400 for a malformed URL', async () => {
      const res = await request('GET', '/api/v1/books/%E0%A4%A');
      assert.equal(res.status, 400);
      assert.equal(res.body.detail, 'Malformed URL');
    });
  });

  describe('PUT /api/v1/books/:id', () => {
    it('resets omitted isInLibrary / readingStatus and drops omitted authors', async () => {
      const created = await createBook({ ...adultBook, isInLibrary: true, readingStatus: 'read' });
      const { isInLibrary, readingStatus, authors, ...replacement } = adultBook;
      const res = await request('PUT', `/api/v1/books/${created.id}`, replacement);
      assert.equal(res.status, 200);
      assert.equal(res.body.isInLibrary, false);
      assert.equal(res.body.readingStatus, 'wantToRead');
      assert.deepEqual(res.body.authors, []);
    });

    it('replaces a book', async () => {
      const created = await createBook(adultBook);
      const res = await request('PUT', `/api/v1/books/${created.id}`, childBook);
      assert.equal(res.status, 200);
      assert.equal(res.body.targetAudience, 'child');
      assert.equal(res.body.createdAt, created.createdAt);
    });

    it('rejects an incomplete payload', async () => {
      const created = await createBook(adultBook);
      const res = await request('PUT', `/api/v1/books/${created.id}`, { title: 'Only title' });
      assert.equal(res.status, 400);
    });

    it('returns 404 for an unknown id', async () => {
      const res = await request('PUT', `/api/v1/books/${UNKNOWN_ID}`, adultBook);
      assert.equal(res.status, 404);
    });
  });

  describe('PATCH /api/v1/books/:id', () => {
    it('marks a book as read without touching other fields', async () => {
      const created = await createBook(adultBook);
      const res = await request('PATCH', `/api/v1/books/${created.id}`, { readingStatus: 'read' });
      assert.equal(res.status, 200);
      assert.equal(res.body.readingStatus, 'read');
      assert.equal(res.body.isInLibrary, false);
      assert.equal(res.body.title, adultBook.title);
    });

    it('updates selected fields', async () => {
      const created = await createBook(adultBook);
      const res = await request('PATCH', `/api/v1/books/${created.id}`, { genres: ['Classic'] });
      assert.equal(res.status, 200);
      assert.deepEqual(res.body.genres, ['Classic']);
      assert.equal(res.body.title, adultBook.title);
    });

    it('drops recommendedAge when audience changes away from child', async () => {
      const created = await createBook(childBook);
      const res = await request('PATCH', `/api/v1/books/${created.id}`, { targetAudience: 'youngAdult' });
      assert.equal(res.status, 200);
      assert.equal(res.body.recommendedAge, undefined);
    });

    it('allows changing audience to child without recommendedAge', async () => {
      const created = await createBook(adultBook);
      const res = await request('PATCH', `/api/v1/books/${created.id}`, { targetAudience: 'child' });
      assert.equal(res.status, 200);
      assert.equal(res.body.targetAudience, 'child');
    });
  });

  describe('DELETE /api/v1/books?title=', () => {
    it('deletes a book by title via query parameter', async () => {
      await createBook(adultBook);
      await createBook(childBook);
      assert.equal((await request('DELETE', '/api/v1/books?title=Dune')).status, 204);
      const remaining = (await request('GET', '/api/v1/books')).body;
      assert.deepEqual(remaining.map((/** @type {{ title: string }} */ b) => b.title), ['The Gruffalo']);
    });

    it('matches the title case-insensitively and supports encoded titles', async () => {
      await createBook(childBook);
      const res = await request('DELETE', `/api/v1/books?title=${encodeURIComponent('  tHe gRuFfAlO ')}`);
      assert.equal(res.status, 204);
      assert.deepEqual((await request('GET', '/api/v1/books')).body, []);
    });

    it('deletes every book sharing the title, as GET with the same query lists', async () => {
      await createBook(adultBook);
      await createBook({ ...adultBook, authors: [{ firstName: 'Someone', lastName: 'Else' }] });
      await createBook(childBook);
      assert.equal((await request('GET', '/api/v1/books?title=dune')).body.length, 2);
      assert.equal((await request('DELETE', '/api/v1/books?title=dune')).status, 204);
      assert.equal((await request('GET', '/api/v1/books')).body.length, 1);
    });

    it('returns 404 for an unknown title', async () => {
      await createBook(adultBook);
      assert.equal((await request('DELETE', '/api/v1/books?title=Unknown')).status, 404);
      assert.equal((await request('GET', '/api/v1/books')).body.length, 1);
    });

    it('requires the title parameter, so it never deletes every book', async () => {
      await createBook(adultBook);
      const res = await request('DELETE', '/api/v1/books');
      assert.equal(res.status, 400);
      assert.deepEqual(res.body.errors, ['Query parameter "title" is required']);
      assert.equal((await request('GET', '/api/v1/books')).body.length, 1);
    });

    it('rejects an empty or repeated title parameter', async () => {
      assert.equal((await request('DELETE', '/api/v1/books?title=')).status, 400);
      assert.equal((await request('DELETE', '/api/v1/books?title=a&title=b')).status, 400);
    });

    it('rejects unknown parameters without deleting anything', async () => {
      await createBook(adultBook);
      await createBook({ ...adultBook, authors: [{ firstName: 'Someone', lastName: 'Else' }] });
      const res = await request('DELETE', '/api/v1/books?title=Dune&autor=Frank%20Herbert');
      assert.equal(res.status, 400);
      assert.deepEqual(res.body.errors, ['Unknown query parameter(s): autor']);
      assert.equal((await request('GET', '/api/v1/books')).body.length, 2);
    });

    it('narrows the deletion with author / genre, matching GET with the same query', async () => {
      await createBook(adultBook);
      const other = await createBook({ ...adultBook, authors: [{ firstName: 'Someone', lastName: 'Else' }] });
      const query = '?title=Dune&author=Frank%20Herbert';
      assert.equal((await request('GET', `/api/v1/books${query}`)).body.length, 1);
      assert.equal((await request('DELETE', `/api/v1/books${query}`)).status, 204);
      assert.deepEqual((await request('GET', '/api/v1/books')).body, [other]);
    });

    it('narrows the deletion with readingStatus, matching GET with the same query', async () => {
      await createBook({ ...adultBook, readingStatus: 'read' });
      const unread = await createBook(adultBook);
      assert.equal((await request('DELETE', '/api/v1/books?title=Dune&readingStatus=read')).status, 204);
      assert.deepEqual((await request('GET', '/api/v1/books')).body, [unread]);
    });

    it('no longer exposes DELETE by name path', async () => {
      await createBook(adultBook);
      assert.equal((await request('DELETE', '/api/v1/books/name/Dune')).status, 404);
      assert.equal((await request('GET', '/api/v1/books')).body.length, 1);
    });
  });

  describe('DELETE /api/v1/books/:id', () => {
    it('deletes only the book with that id, even when titles repeat', async () => {
      const first = await createBook(adultBook);
      const second = await createBook({ ...adultBook, authors: [{ firstName: 'Someone', lastName: 'Else' }] });
      assert.equal((await request('DELETE', `/api/v1/books/${first.id}`)).status, 204);
      assert.deepEqual((await request('GET', '/api/v1/books?title=Dune')).body, [second]);
    });

    it('returns 404 for an unknown id', async () => {
      assert.equal((await request('DELETE', `/api/v1/books/${UNKNOWN_ID}`)).status, 404);
    });

    it('returns 404 when deleting the same id twice', async () => {
      const created = await createBook(adultBook);
      assert.equal((await request('DELETE', `/api/v1/books/${created.id}`)).status, 204);
      assert.equal((await request('DELETE', `/api/v1/books/${created.id}`)).status, 404);
    });
  });

  describe('several authors and genres', () => {
    const goodOmens = {
      ...adultBook,
      title: 'Good Omens',
      authors: [{ firstName: 'Terry', lastName: 'Pratchett' }, { firstName: 'Neil', lastName: 'Gaiman' }],
      genres: ['Fantasy', 'Comedy'],
    };

    it('stores all of them, returned in alphabetical order', async () => {
      const created = await createBook(goodOmens);
      assert.deepEqual(created.authors, goodOmens.authors.toReversed());
      assert.deepEqual(created.genres, ['Comedy', 'Fantasy']);
      assert.deepEqual((await request('GET', `/api/v1/books/${created.id}`)).body, created);
    });

    it('finds a book by any author and genre, still listing all of them', async () => {
      const created = await createBook(goodOmens);
      await createBook(adultBook);
      for (const query of ['author=neil%20gaiman', 'author=Terry%20Pratchett', 'genre=comedy', 'author=Neil%20Gaiman&genre=Fantasy']) {
        assert.deepEqual((await request('GET', `/api/v1/books?${query}`)).body, [created]);
      }
    });

    it('shares authors and genres between books, keeping them when one book goes', async () => {
      const first = await createBook(goodOmens);
      const second = await createBook({ ...goodOmens, title: 'Another' });
      assert.equal((await request('DELETE', '/api/v1/books?title=Good%20Omens&author=Neil%20Gaiman')).status, 204);
      assert.equal((await request('GET', `/api/v1/books/${first.id}`)).status, 404);
      assert.deepEqual((await request('GET', '/api/v1/books')).body, [second]);
    });

    it('PATCH replaces the lists it is given and keeps the others', async () => {
      const created = await createBook(goodOmens);
      const res = await request('PATCH', `/api/v1/books/${created.id}`, { authors: [{ lastName: 'Homer' }] });
      assert.deepEqual(res.body.authors, [{ lastName: 'Homer' }]);
      assert.deepEqual(res.body.genres, created.genres);
      assert.deepEqual((await request('GET', '/api/v1/books?author=homer')).body, [res.body]);
    });

    it('creates books sharing new authors concurrently', async () => {
      const titles = Array.from({ length: 10 }, (_, i) => `Volume ${i}`);
      const statuses = await Promise.all(titles.map(async (title, i) => (await request('POST', '/api/v1/books', {
        ...goodOmens, title, authors: i % 2 ? goodOmens.authors : goodOmens.authors.toReversed(),
      })).status));
      assert.deepEqual(new Set(statuses), new Set([201]));
      assert.equal((await request('GET', '/api/v1/books?author=Neil%20Gaiman')).body.length, 10);
    });

    /** @type {Array<[string, object, string]>} */
    const invalid = [
      ['a missing last name', { authors: [{ firstName: 'Neil' }] }, '"authors[0].lastName" must be a non-empty string'],
      ['an author given as text', { authors: ['Neil'] }, '"authors[0]" must be an object with "lastName" and optional "firstName"'],
      ['an unknown author field', { authors: [{ lastName: 'A', age: 1 }] }, 'Unknown field(s) in "authors[0]": age'],
      ['duplicate authors', { authors: [{ lastName: 'A' }, { lastName: ' a ' }] }, '"authors" must not contain duplicates'],
      ['duplicate genres', { genres: ['Epic', 'epic'] }, '"genres" must not contain duplicates'],
      ['an empty genre list', { genres: [] }, '"genres" must be an array of 1 to 20 items'],
      ['too many authors', { authors: Array.from({ length: 21 }, (_, i) => ({ lastName: `A${i}` })) }, '"authors" must be an array of 0 to 20 items'],
    ];
    for (const [name, fields, message] of invalid) {
      it(`rejects ${name}`, async () => {
        const res = await request('POST', '/api/v1/books', { ...adultBook, ...fields });
        assert.equal(res.status, 400);
        assert.deepEqual(res.body.errors, [message]);
      });
    }
  });

  it('matches Cyrillic text case-insensitively', async () => {
    const book = await createBook({ ...adultBook, title: 'Кобзар' });
    const query = `?title=${encodeURIComponent('КОБЗАР')}`;
    assert.deepEqual((await request('GET', `/api/v1/books${query}`)).body, [book]);
  });

  it('treats quotes and SQL wildcards in filters as plain text', async () => {
    const book = await createBook({ ...adultBook, title: "O'Brien 100%_\\" });
    await createBook(childBook);
    const find = async (/** @type {string} */ title) => (
      await request('GET', `/api/v1/books?title=${encodeURIComponent(title)}`)).body;
    assert.deepEqual(await find(book.title), [book]);
    assert.deepEqual(await find('%'), []);
    assert.deepEqual(await find("' OR '1'='1"), []);
  });

  it('rejects null characters', async () => {
    assert.equal((await request('POST', '/api/v1/books', { ...adultBook, title: 'a\0b' })).status, 400);
    assert.equal((await request('GET', '/api/v1/books?title=a%00b')).status, 400);
  });

  describe('error format (RFC 9457 problem details)', () => {
    it('describes an error with type, title, status and detail', async () => {
      const res = await request('GET', `/api/v1/books/${UNKNOWN_ID}`);
      assert.match(res.headers.get('content-type') ?? '', /^application\/problem\+json/);
      assert.deepEqual(res.body, {
        type: 'about:blank', title: 'Not Found', status: 404, detail: `Book with id "${UNKNOWN_ID}" not found`,
      });
    });

    it('lists every validation message in errors', async () => {
      const res = await request('GET', '/api/v1/books?title=');
      assert.match(res.headers.get('content-type') ?? '', /^application\/problem\+json/);
      assert.deepEqual(res.body, {
        type: 'about:blank',
        title: 'Bad Request',
        status: 400,
        detail: 'Validation failed',
        errors: ['Query parameter "title" must be a single non-empty string'],
      });
    });

    it('covers errors raised by Express', async () => {
      const res = await request('GET', '/api/v1/books/%E0%A4%A');
      assert.match(res.headers.get('content-type') ?? '', /^application\/problem\+json/);
      assert.deepEqual(res.body, { type: 'about:blank', title: 'Bad Request', status: 400, detail: 'Malformed URL' });
    });
  });

  it('returns 404 for unknown routes', async () => {
    assert.equal((await request('GET', '/api/v1/unknown')).status, 404);
  });
});

describeBooksApi('in-memory', openInMemoryStorage);
describeBooksApi('PostgreSQL', openPostgresStorage);
