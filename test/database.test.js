import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import createDatabase from '../src/database/index.js';
import { BookBuilder, SequelizeBookRepository } from '../src/modules/books/index.js';

describe('Database persistence', () => {
  /** @type {PGlite} */
  let db;
  /** @type {PGLiteSocketServer} */
  let socketServer;
  /** @type {string} */
  let url;

  before(async () => {
    db = await PGlite.create();
    socketServer = new PGLiteSocketServer({ db, port: 0, host: '127.0.0.1' });
    await socketServer.start();
    url = `postgres://postgres:postgres@${socketServer.getServerConn()}/postgres`;
  });
  after(async () => {
    await socketServer?.stop();
    await db?.close();
  });

  it('keeps books after the application restarts', async () => {
    const data = new BookBuilder().withTitle('Кобзар')
      .withAuthors([{ firstName: 'Тарас', lastName: 'Шевченко' }]).withGenres(['Poetry']).forAdults().build();

    const firstRun = createDatabase(url, { max: 1 });
    const firstRepository = new SequelizeBookRepository(firstRun);
    await firstRun.sync();
    const created = await firstRepository.create(data);
    await firstRun.close();

    const secondRun = createDatabase(url, { max: 1 });
    const secondRepository = new SequelizeBookRepository(secondRun);
    await secondRun.sync();
    assert.deepEqual(await secondRepository.findAll(), [created]);
    await secondRun.close();
  });

  it('creates the five library tables with the expected key columns', async () => {
    const { rows } = await db.query(`SELECT table_name, string_agg(column_name, ',' ORDER BY ordinal_position) AS columns
      FROM information_schema.columns WHERE table_schema = 'public' GROUP BY table_name`);
    const tables = Object.fromEntries(rows.map((/** @type {any} */ row) => [row.table_name, row.columns]));
    assert.deepEqual(Object.keys(tables).sort(), ['authors', 'book_authors', 'book_genres', 'books', 'genres']);
    assert.match(tables.books, /^id,title,reading_status,/);
    assert.equal(tables.authors, 'id,first_name,last_name');
    assert.equal(tables.genres, 'id,name');
    assert.equal(tables.book_authors, 'book_id,author_id');
    assert.equal(tables.book_genres, 'book_id,genre_id');
  });
});
