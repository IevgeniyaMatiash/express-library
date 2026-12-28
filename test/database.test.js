import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import createDatabase from '../src/database/index.js';
import prepareSchema from '../src/database/prepareSchema.js';
import { SequelizeUserRepository } from '../src/modules/auth/index.js';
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
    const firstUsers = new SequelizeUserRepository(firstRun);
    await prepareSchema(firstRun);
    const owner = await firstUsers.create({ username: 'owner', passwordHash: '-', role: 'member' });
    const created = await firstRepository.create(data, owner.id);
    assert.equal(created.ownerId, owner.id);
    await firstRun.close();

    const secondRun = createDatabase(url, { max: 1 });
    const secondRepository = new SequelizeBookRepository(secondRun);
    new SequelizeUserRepository(secondRun);
    await prepareSchema(secondRun);
    assert.deepEqual(await secondRepository.findAll(), [created]);
    await secondRun.close();
  });

  it('creates the six tables with the expected key columns', async () => {
    const { rows } = await db.query(`SELECT table_name, string_agg(column_name, ',' ORDER BY ordinal_position) AS columns
      FROM information_schema.columns WHERE table_schema = 'public' GROUP BY table_name`);
    const tables = Object.fromEntries(rows.map((/** @type {any} */ row) => [row.table_name, row.columns]));
    assert.deepEqual(Object.keys(tables).sort(), ['authors', 'book_authors', 'book_genres', 'books', 'genres', 'users']);
    assert.match(tables.books, /^id,title,reading_status,/);
    assert.equal(tables.authors, 'id,first_name,last_name');
    assert.equal(tables.genres, 'id,name');
    assert.equal(tables.book_authors, 'book_id,author_id');
    assert.equal(tables.book_genres, 'book_id,genre_id');
  });

  it('upgrades a database without roles and owners, keeping its data', async () => {
    await db.exec(`ALTER TABLE books DROP COLUMN owner_id; ALTER TABLE users DROP COLUMN role; DROP TYPE enum_users_role`);
    const sequelize = createDatabase(url, { max: 1 });
    const books = new SequelizeBookRepository(sequelize);
    const users = new SequelizeUserRepository(sequelize);
    await prepareSchema(sequelize);
    await prepareSchema(sequelize); // and starting again changes nothing

    const owner = await users.findByUsername('owner');
    assert.equal(owner.role, 'member');
    const [oldBook] = await books.findAll();
    assert.deepEqual([oldBook.title, oldBook.ownerId], ['Кобзар', null]);

    const book = await books.create(new BookBuilder().withTitle('Dune').withGenres(['SF']).forAdults().build(), owner.id);
    await sequelize.models.User.destroy({ where: { id: owner.id } });
    assert.equal((await books.findById(book.id)).ownerId, null);
    await sequelize.close();
  });
});
