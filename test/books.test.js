'use strict';

const { describe, it, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const createApp = require('../src/app');
const createContainer = require('../src/container');
const { BookBuilder } = require('../src/modules/books');

const adultBook = new BookBuilder()
  .withName('Dune').withAuthor('Frank Herbert').withGenre('Science fiction')
  .forAdults()
  .build();
const childBook = new BookBuilder()
  .withName('The Gruffalo').withAuthor('Julia Donaldson').withGenre('Picture book')
  .forChildren(3)
  .build();

describe('Books API', () => {
  let server;
  let baseUrl;

  const request = async (method, path, body) => {
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, headers: res.headers, body: text ? JSON.parse(text) : undefined };
  };
  const createBook = async (book) => (await request('POST', '/api/v1/books', book)).body;

  beforeEach(async () => {
    server?.close();
    server = createApp(createContainer()).listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://localhost:${server.address().port}`;
  });
  after(() => server.close());

  describe('POST /api/v1/books', () => {
    it('creates an adult book', async () => {
      const res = await request('POST', '/api/v1/books', adultBook);
      assert.equal(res.status, 201);
      assert.match(res.body.id, /^[0-9a-f-]{36}$/);
      assert.equal(res.headers.get('location'), '/api/v1/books/name/Dune');
      assert.equal(res.body.recommendedAge, undefined);
      assert.deepEqual({ ...res.body, id: undefined, createdAt: undefined, updatedAt: undefined },
        { ...adultBook, id: undefined, createdAt: undefined, updatedAt: undefined });
    });

    it('creates a child book with recommendedAge', async () => {
      const res = await request('POST', '/api/v1/books', childBook);
      assert.equal(res.status, 201);
      assert.equal(res.body.recommendedAge, 3);
    });

    it('rejects a child book without recommendedAge', async () => {
      const { recommendedAge, ...book } = childBook;
      const res = await request('POST', '/api/v1/books', book);
      assert.equal(res.status, 400);
      assert.deepEqual(res.body.error.details, ['"recommendedAge" is required for child books']);
    });

    it('rejects recommendedAge on a non-child book', async () => {
      const res = await request('POST', '/api/v1/books', { ...adultBook, recommendedAge: 16 });
      assert.equal(res.status, 400);
    });

    it('reports every validation error at once', async () => {
      const res = await request('POST', '/api/v1/books', { name: '', targetAudience: 'teen', foo: 1 });
      assert.equal(res.status, 400);
      assert.equal(res.body.error.details.length, 5);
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

    it('gets a book by name', async () => {
      const created = await createBook(adultBook);
      const res = await request('GET', '/api/v1/books/name/Dune');
      assert.equal(res.status, 200);
      assert.deepEqual(res.body, created);
    });

    it('matches the name case-insensitively and supports encoded names', async () => {
      const created = await createBook(childBook);
      const res = await request('GET', `/api/v1/books/name/${encodeURIComponent('the GRUFFALO')}`);
      assert.equal(res.status, 200);
      assert.equal(res.body.id, created.id);
    });

    it('returns 404 for an unknown name', async () => {
      const res = await request('GET', '/api/v1/books/name/Unknown');
      assert.equal(res.status, 404);
    });

    it('no longer exposes GET by id', async () => {
      const created = await createBook(adultBook);
      assert.equal((await request('GET', `/api/v1/books/${created.id}`)).status, 404);
    });
  });

  describe('PUT /api/v1/books/:id', () => {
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
      const res = await request('PUT', '/api/v1/books/nope', adultBook);
      assert.equal(res.status, 404);
    });
  });

  describe('PATCH /api/v1/books/:id', () => {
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

    it('requires recommendedAge when audience changes to child', async () => {
      const created = await createBook(adultBook);
      const res = await request('PATCH', `/api/v1/books/${created.id}`, { targetAudience: 'child' });
      assert.equal(res.status, 400);
    });
  });

  describe('DELETE /api/v1/books/name/:name', () => {
    it('deletes a book by name', async () => {
      await createBook(adultBook);
      assert.equal((await request('DELETE', '/api/v1/books/name/Dune')).status, 204);
      assert.equal((await request('GET', '/api/v1/books/name/Dune')).status, 404);
    });

    it('matches the name case-insensitively', async () => {
      await createBook(childBook);
      await createBook(adultBook);
      const res = await request('DELETE', `/api/v1/books/name/${encodeURIComponent('  tHe gRuFfAlO ')}`);
      assert.equal(res.status, 204);
      const remaining = (await request('GET', '/api/v1/books')).body;
      assert.deepEqual(remaining.map((b) => b.name), ['Dune']);
    });

    it('returns 404 for an unknown name', async () => {
      assert.equal((await request('DELETE', '/api/v1/books/name/Unknown')).status, 404);
    });

    it('no longer exposes DELETE by id', async () => {
      const created = await createBook(adultBook);
      assert.equal((await request('DELETE', `/api/v1/books/${created.id}`)).status, 404);
      assert.equal((await request('GET', '/api/v1/books/name/Dune')).status, 200);
    });
  });

  it('returns 404 for unknown routes', async () => {
    assert.equal((await request('GET', '/api/v1/unknown')).status, 404);
  });
});
