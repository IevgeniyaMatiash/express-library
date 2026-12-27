import { describe, it, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import createApp from '../src/app.js';
import createContainer from '../src/container.js';
import { BookBuilder } from '../src/modules/books/index.js';

const adultBook = new BookBuilder()
  .withName('Dune').withAuthor('Frank Herbert').withGenre('Science fiction')
  .forAdults()
  .build();
const childBook = new BookBuilder()
  .withName('The Gruffalo').withAuthor('Julia Donaldson').withGenre('Picture book')
  .forChildren(3)
  .build();

/** Well-formed id that no book has. */
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

describe('Books API', () => {
  /** @type {import('node:http').Server | undefined} */
  let server;
  /** @type {string} */
  let baseUrl;

  /**
   * @param {string} method
   * @param {string} path
   * @param {unknown} [body]
   * @returns {Promise<{ status: number, headers: Headers, body: any }>}
   */
  const request = async (method, path, body) => {
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, headers: res.headers, body: text ? JSON.parse(text) : undefined };
  };
  /** @param {import('../src/modules/books/book.types.js').BookData} book */
  const createBook = async (book) => (await request('POST', '/api/v1/books', book)).body;

  beforeEach(async () => {
    server?.close();
    server = createApp(createContainer()).listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
    baseUrl = `http://localhost:${port}`;
  });
  after(() => server?.close());

  describe('POST /api/v1/books', () => {
    it('creates an adult book', async () => {
      const res = await request('POST', '/api/v1/books', adultBook);
      assert.equal(res.status, 201);
      assert.match(res.body.id, /^[0-9a-f-]{36}$/);
      assert.equal(res.headers.get('location'), `/api/v1/books/${res.body.id}`);
      assert.equal(res.body.recommendedAge, undefined);
      assert.deepEqual({ ...res.body, id: undefined, createdAt: undefined, updatedAt: undefined },
        { ...adultBook, id: undefined, createdAt: undefined, updatedAt: undefined });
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
      const { author, ...book } = adultBook;
      const res = await request('POST', '/api/v1/books', book);
      assert.equal(res.status, 201);
      assert.equal('author' in res.body, false);
    });

    it('rejects an empty author when one is sent', async () => {
      const res = await request('POST', '/api/v1/books', { ...adultBook, author: '  ' });
      assert.equal(res.status, 400);
      assert.deepEqual(res.body.error.details, ['"author" must be a non-empty string']);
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
      const res = await request('POST', '/api/v1/books', { name: '', targetAudience: 'teen', foo: 1 });
      assert.equal(res.status, 400);
      // unknown field, name, genre, targetAudience (author is optional)
      assert.equal(res.body.error.details.length, 4);
    });

    it('defaults isInLibrary and isRead to false', async () => {
      const { isInLibrary, isRead, ...withoutFlags } = adultBook;
      const res = await request('POST', '/api/v1/books', withoutFlags);
      assert.equal(res.status, 201);
      assert.equal(res.body.isInLibrary, false);
      assert.equal(res.body.isRead, false);
    });

    it('accepts explicit isInLibrary / isRead', async () => {
      const res = await request('POST', '/api/v1/books', { ...adultBook, isInLibrary: false, isRead: true });
      assert.equal(res.status, 201);
      assert.equal(res.body.isInLibrary, false);
      assert.equal(res.body.isRead, true);
    });

    it('rejects non-boolean isInLibrary / isRead', async () => {
      const res = await request('POST', '/api/v1/books', { ...adultBook, isRead: 'true' });
      assert.equal(res.status, 400);
      assert.deepEqual(res.body.error.details, ['"isRead" must be a boolean']);
    });

    it('rejects malformed JSON', async () => {
      const res = await fetch(`${baseUrl}/api/v1/books`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{bad',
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

    it('filters books by name via query parameter', async () => {
      const created = await createBook(adultBook);
      await createBook(childBook);
      const res = await request('GET', '/api/v1/books?name=Dune');
      assert.equal(res.status, 200);
      assert.deepEqual(res.body, [created]);
    });

    it('matches the name case-insensitively and supports encoded names', async () => {
      const created = await createBook(childBook);
      const res = await request('GET', `/api/v1/books?name=${encodeURIComponent('  the GRUFFALO ')}`);
      assert.equal(res.status, 200);
      assert.deepEqual(res.body.map((/** @type {{ id: string }} */ b) => b.id), [created.id]);
    });

    it('returns every book sharing the name', async () => {
      await createBook(adultBook);
      await createBook({ ...adultBook, author: 'Someone Else' });
      const res = await request('GET', '/api/v1/books?name=dune');
      assert.equal(res.body.length, 2);
    });

    it('returns an empty list for an unknown name', async () => {
      await createBook(adultBook);
      const res = await request('GET', '/api/v1/books?name=Unknown');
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
      await createBook({ ...adultBook, name: 'Children of Dune' });
      await createBook({ ...adultBook, genre: 'Classic' });
      const res = await request('GET', '/api/v1/books?author=Frank%20Herbert&genre=Science%20fiction&name=Dune');
      assert.deepEqual(res.body, [dune]);
      assert.equal((await request('GET', '/api/v1/books?author=Frank%20Herbert')).body.length, 3);
    });

    it('filters by isRead (unread books)', async () => {
      const unread = await createBook(adultBook);
      await createBook({ ...childBook, isRead: true });
      const res = await request('GET', '/api/v1/books?isRead=false');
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
      const target = await createBook({ ...adultBook, isInLibrary: true, isRead: false });
      await createBook({ ...adultBook, isInLibrary: true, isRead: true });
      await createBook({ ...childBook, isInLibrary: true, isRead: false });
      const res = await request('GET', '/api/v1/books?isRead=false&isInLibrary=true&genre=science%20fiction');
      assert.deepEqual(res.body, [target]);
    });

    it('rejects boolean filters other than "true" / "false"', async () => {
      const res = await request('GET', '/api/v1/books?isRead=yes&isInLibrary=1');
      assert.equal(res.status, 400);
      assert.deepEqual(res.body.error.details, [
        'Query parameter "isRead" must be "true" or "false"',
        'Query parameter "isInLibrary" must be "true" or "false"',
      ]);
    });

    it('author filter skips books without an author', async () => {
      const { author, ...anonymous } = adultBook;
      await createBook(anonymous);
      const dune = await createBook(adultBook);
      assert.deepEqual((await request('GET', '/api/v1/books?author=frank%20herbert')).body, [dune]);
    });

    it('rejects empty genre / author parameters, reporting each', async () => {
      const res = await request('GET', '/api/v1/books?genre=&author=');
      assert.equal(res.status, 400);
      assert.equal(res.body.error.details.length, 2);
    });

    it('rejects an empty or repeated name parameter', async () => {
      assert.equal((await request('GET', '/api/v1/books?name=')).status, 400);
      assert.equal((await request('GET', '/api/v1/books?name=a&name=b')).status, 400);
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
        assert.deepEqual(res.body.error.details, ['"id" has an invalid format']);
      });
    }
  });

  describe('client errors raised by Express', () => {
    it('returns 413 for an excessively large body', async () => {
      const res = await request('POST', '/api/v1/books', { ...adultBook, name: 'x'.repeat(200 * 1024) });
      assert.equal(res.status, 413);
      assert.equal(typeof res.body.error.message, 'string');
    });

    /** @type {Array<[string, Record<string, string>]>} */
    const unsupported = [
      ['content encoding', { 'Content-Type': 'application/json', 'Content-Encoding': 'compress' }],
      ['charset', { 'Content-Type': 'application/json; charset=latin1' }],
    ];
    for (const [name, headers] of unsupported) {
      it(`returns 415 for an unsupported ${name}`, async () => {
        const res = await fetch(`${baseUrl}/api/v1/books`, {
          method: 'POST', headers, body: JSON.stringify(adultBook),
        });
        assert.equal(res.status, 415);
        assert.equal(typeof (/** @type {any} */ (await res.json())).error.message, 'string');
      });
    }

    it('returns 400 for a malformed URL', async () => {
      const res = await request('GET', '/api/v1/books/%E0%A4%A');
      assert.equal(res.status, 400);
      assert.equal(res.body.error.message, 'Malformed URL');
    });
  });

  describe('PUT /api/v1/books/:id', () => {
    it('resets omitted isInLibrary / isRead to false and drops an omitted author', async () => {
      const created = await createBook({ ...adultBook, isInLibrary: true, isRead: true });
      const { isInLibrary, isRead, author, ...replacement } = adultBook;
      const res = await request('PUT', `/api/v1/books/${created.id}`, replacement);
      assert.equal(res.status, 200);
      assert.equal(res.body.isInLibrary, false);
      assert.equal(res.body.isRead, false);
      assert.equal('author' in res.body, false);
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
      const res = await request('PUT', `/api/v1/books/${created.id}`, { name: 'Only name' });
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
      const res = await request('PATCH', `/api/v1/books/${created.id}`, { isRead: true });
      assert.equal(res.status, 200);
      assert.equal(res.body.isRead, true);
      assert.equal(res.body.isInLibrary, false);
      assert.equal(res.body.name, adultBook.name);
    });

    it('updates selected fields', async () => {
      const created = await createBook(adultBook);
      const res = await request('PATCH', `/api/v1/books/${created.id}`, { genre: 'Classic' });
      assert.equal(res.status, 200);
      assert.equal(res.body.genre, 'Classic');
      assert.equal(res.body.name, adultBook.name);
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

  describe('DELETE /api/v1/books?name=', () => {
    it('deletes a book by name via query parameter', async () => {
      await createBook(adultBook);
      await createBook(childBook);
      assert.equal((await request('DELETE', '/api/v1/books?name=Dune')).status, 204);
      const remaining = (await request('GET', '/api/v1/books')).body;
      assert.deepEqual(remaining.map((/** @type {{ name: string }} */ b) => b.name), ['The Gruffalo']);
    });

    it('matches the name case-insensitively and supports encoded names', async () => {
      await createBook(childBook);
      const res = await request('DELETE', `/api/v1/books?name=${encodeURIComponent('  tHe gRuFfAlO ')}`);
      assert.equal(res.status, 204);
      assert.deepEqual((await request('GET', '/api/v1/books')).body, []);
    });

    it('deletes every book sharing the name, as GET with the same query lists', async () => {
      await createBook(adultBook);
      await createBook({ ...adultBook, author: 'Someone Else' });
      await createBook(childBook);
      assert.equal((await request('GET', '/api/v1/books?name=dune')).body.length, 2);
      assert.equal((await request('DELETE', '/api/v1/books?name=dune')).status, 204);
      assert.equal((await request('GET', '/api/v1/books')).body.length, 1);
    });

    it('returns 404 for an unknown name', async () => {
      await createBook(adultBook);
      assert.equal((await request('DELETE', '/api/v1/books?name=Unknown')).status, 404);
      assert.equal((await request('GET', '/api/v1/books')).body.length, 1);
    });

    it('requires the name parameter, so it never deletes every book', async () => {
      await createBook(adultBook);
      const res = await request('DELETE', '/api/v1/books');
      assert.equal(res.status, 400);
      assert.deepEqual(res.body.error.details, ['Query parameter "name" is required']);
      assert.equal((await request('GET', '/api/v1/books')).body.length, 1);
    });

    it('rejects an empty or repeated name parameter', async () => {
      assert.equal((await request('DELETE', '/api/v1/books?name=')).status, 400);
      assert.equal((await request('DELETE', '/api/v1/books?name=a&name=b')).status, 400);
    });

    it('rejects unknown parameters without deleting anything', async () => {
      await createBook(adultBook);
      await createBook({ ...adultBook, author: 'Someone Else' });
      const res = await request('DELETE', '/api/v1/books?name=Dune&autor=Frank%20Herbert');
      assert.equal(res.status, 400);
      assert.deepEqual(res.body.error.details, ['Unknown query parameter(s): autor']);
      assert.equal((await request('GET', '/api/v1/books')).body.length, 2);
    });

    it('narrows the deletion with author / genre, matching GET with the same query', async () => {
      await createBook(adultBook);
      const other = await createBook({ ...adultBook, author: 'Someone Else' });
      const query = '?name=Dune&author=Frank%20Herbert';
      assert.equal((await request('GET', `/api/v1/books${query}`)).body.length, 1);
      assert.equal((await request('DELETE', `/api/v1/books${query}`)).status, 204);
      assert.deepEqual((await request('GET', '/api/v1/books')).body, [other]);
    });

    it('narrows the deletion with isRead, matching GET with the same query', async () => {
      await createBook({ ...adultBook, isRead: true });
      const unread = await createBook(adultBook);
      assert.equal((await request('DELETE', '/api/v1/books?name=Dune&isRead=true')).status, 204);
      assert.deepEqual((await request('GET', '/api/v1/books')).body, [unread]);
    });

    it('no longer exposes DELETE by name path', async () => {
      await createBook(adultBook);
      assert.equal((await request('DELETE', '/api/v1/books/name/Dune')).status, 404);
      assert.equal((await request('GET', '/api/v1/books')).body.length, 1);
    });
  });

  describe('DELETE /api/v1/books/:id', () => {
    it('deletes only the book with that id, even when names repeat', async () => {
      const first = await createBook(adultBook);
      const second = await createBook({ ...adultBook, author: 'Someone Else' });
      assert.equal((await request('DELETE', `/api/v1/books/${first.id}`)).status, 204);
      assert.deepEqual((await request('GET', '/api/v1/books?name=Dune')).body, [second]);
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

  it('returns 404 for unknown routes', async () => {
    assert.equal((await request('GET', '/api/v1/unknown')).status, 404);
  });
});
