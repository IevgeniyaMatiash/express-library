import { col, fn, Op, where } from 'sequelize';
import translateErrors from '../../../database/translateErrors.js';
import BookRepository from './BookRepository.js';
import defineBookModels from './book.models.js';

/** @typedef {import('../book.types.js').Book} Book */
/** @typedef {import('../book.types.js').BookData} BookData */
/** @typedef {import('../book.types.js').BookFilter} BookFilter */
/** @typedef {import('sequelize').Transaction} Transaction */
/** @typedef {import('./book.models.js').Model} Model */

const UUID_PATTERN = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * @param {import('sequelize').Model} row - a book loaded with its authors and genres
 * @returns {Book} plain book; empty columns become absent fields
 */
const toBook = (row) => {
  const { authors, genres, recommendedAge, ...book } = row.get({ plain: true });
  return {
    ...book,
    authors: authors.map((/** @type {{ firstName: string, lastName: string }} */ { firstName, lastName }) => (
      { ...(firstName && { firstName }), lastName })),
    genres: genres.map((/** @type {{ name: string }} */ { name }) => name),
    ...(recommendedAge !== null && { recommendedAge }),
  };
};

/**
 * @param {BookData} data
 * @returns {Record<string, unknown>} values for the books table only
 */
const toBookRow = ({ authors: _authors, genres: _genres, ...columns }) => ({
  ...columns,
  recommendedAge: columns.recommendedAge ?? null,
});

/**
 * Case-insensitive SQL comparison. Stored text is already trimmed.
 * @param {ReturnType<typeof col> | ReturnType<typeof fn>} expression
 * @param {string} value
 */
const equalsText = (expression, value) => where(fn('lower', expression), Op.eq, fn('lower', value.trim()));

/**
 * Stores books in PostgreSQL through the Sequelize ORM. Expected database
 * failures are thrown as AppErrors (see translateErrors).
 *
 * @extends BookRepository
 */
class SequelizeBookRepository extends BookRepository {
  /** @type {import('sequelize').Sequelize} */
  #sequelize;

  /** @type {ReturnType<typeof defineBookModels>} */
  #models;

  /** @param {import('sequelize').Sequelize} sequelize */
  constructor(sequelize) {
    super();
    this.#sequelize = sequelize;
    this.#models = defineBookModels(sequelize);
  }

  /** @override @param {string} id @returns {boolean} */
  isValidId(id) {
    return UUID_PATTERN.test(id);
  }

  /** @override @param {BookFilter} [filter] @returns {Promise<Book[]>} */
  async findAll(filter = {}) {
    // Matching first and loading second, so a book found by one author still lists all of them.
    return translateErrors(async () => {
      const matches = await this.#findMatches(filter);
      return this.#load(matches.map(({ id }) => id));
    });
  }

  /** @override @param {string} id @returns {Promise<Book | null>} */
  async findById(id) {
    const [book] = await translateErrors(() => this.#load([id]));
    return book ?? null;
  }

  /** @override @param {BookData} data @param {string} ownerId @returns {Promise<Book>} */
  async create(data, ownerId) {
    return this.#inTransaction(async (transaction) => {
      const row = await this.#models.Book.create({ ...toBookRow(data), ownerId }, { transaction });
      const id = /** @type {string} */ (row.get('id'));
      await this.#link(id, data, transaction);
      const [book] = await this.#load([id], transaction);
      return book;
    });
  }

  /** @override @param {string} id @param {BookData} data @returns {Promise<Book | null>} */
  async replace(id, data) {
    const { Book, BookAuthor, BookGenre } = this.#models;
    return this.#inTransaction(async (transaction) => {
      const [updatedCount] = await Book.update(toBookRow(data), { where: { id }, transaction });
      if (updatedCount === 0) {
        return null;
      }
      await BookAuthor.destroy({ where: { bookId: id }, transaction });
      await BookGenre.destroy({ where: { bookId: id }, transaction });
      await this.#link(id, data, transaction);
      const [book] = await this.#load([id], transaction);
      return book;
    });
  }

  /** @override @param {string} id @returns {Promise<boolean>} */
  async delete(id) {
    return translateErrors(async () => (await this.#models.Book.destroy({ where: { id } })) > 0);
  }

  /**
   * @override
   * @param {BookFilter} filter
   * @param {(books: Pick<Book, 'ownerId'>[]) => void} authorize
   * @returns {Promise<number>}
   */
  async deleteMany(filter, authorize) {
    return this.#inTransaction(async (transaction) => {
      // Locks the matches, so a concurrent edit cannot make this delete a book that no longer matches.
      const matches = await this.#findMatches(filter, transaction);
      authorize(matches);
      const ids = matches.map(({ id }) => id);
      return this.#models.Book.destroy({ where: { id: ids }, transaction });
    });
  }

  /**
   * @template T
   * @param {(transaction: Transaction) => Promise<T>} operation - rolled back if it throws
   * @returns {Promise<T>}
   */
  async #inTransaction(operation) {
    return translateErrors(() => this.#sequelize.transaction(operation));
  }

  /**
   * Every given filter field must match.
   * @param {BookFilter} filter
   * @param {Transaction} [transaction] - if given, matching books stay locked until it ends
   * @returns {Promise<Pick<Book, 'id' | 'ownerId'>[]>}
   */
  async #findMatches({ title, author, genre, readingStatus, isInLibrary }, transaction = undefined) {
    const { Book, Author, Genre } = this.#models;
    /** @type {string[]} */
    const noColumns = [];
    /**
     * @param {Model} model
     * @param {string} as
     * @param {ReturnType<typeof where>} condition
     */
    const joinWhere = (model, as, condition) => (
      { model, as, attributes: noColumns, through: { attributes: noColumns }, required: true, where: condition });
    const fullName = fn('trim', fn('concat', col('authors.first_name'), ' ', col('authors.last_name')));

    const rows = await Book.findAll({
      attributes: ['id', 'ownerId'],
      where: {
        [Op.and]: [
          ...(title === undefined ? [] : [equalsText(col('Book.title'), title)]),
          ...(readingStatus === undefined ? [] : [{ readingStatus }]),
          ...(isInLibrary === undefined ? [] : [{ isInLibrary }]),
        ],
      },
      include: [
        ...(author === undefined ? [] : [joinWhere(Author, 'authors', equalsText(fullName, author))]),
        ...(genre === undefined ? [] : [joinWhere(Genre, 'genres', equalsText(col('genres.name'), genre))]),
      ],
      ...(transaction && { transaction, lock: { level: transaction.LOCK.UPDATE, of: Book } }),
    });
    return rows.map((row) => {
      const { id, ownerId } = row.get({ plain: true });
      return { id, ownerId };
    });
  }

  /**
   * @param {string[]} ids
   * @param {Transaction} [transaction]
   * @returns {Promise<Book[]>} oldest first
   */
  async #load(ids, transaction = undefined) {
    const { Book, Author, Genre } = this.#models;
    const rows = await Book.findAll({
      where: { id: ids },
      include: [
        { model: Author, as: 'authors', through: { attributes: [] } },
        { model: Genre, as: 'genres', through: { attributes: [] } },
      ],
      order: ['createdAt', 'id'],
      transaction,
    });
    return rows.map(toBook);
  }

  /**
   * Links a book to its authors and genres, creating those that do not exist yet.
   * @param {string} bookId
   * @param {BookData} data
   * @param {Transaction} transaction
   */
  async #link(bookId, { authors, genres }, transaction) {
    const { Author, Genre, BookAuthor, BookGenre } = this.#models;
    const authorIds = await this.#findOrCreateIds(
      Author, authors.map(({ firstName = '', lastName }) => ({ firstName, lastName })), transaction);
    const genreIds = await this.#findOrCreateIds(Genre, genres.map((name) => ({ name })), transaction);
    await BookAuthor.bulkCreate(authorIds.map((authorId) => ({ bookId, authorId })), { transaction });
    await BookGenre.bulkCreate(genreIds.map((genreId) => ({ bookId, genreId })), { transaction });
  }

  /**
   * @param {Model} model
   * @param {Array<Record<string, string>>} rows
   * @param {Transaction} transaction
   * @returns {Promise<number[]>}
   */
  async #findOrCreateIds(model, rows, transaction) {
    if (rows.length === 0) {
      return [];
    }
    // A fixed order prevents deadlocks between requests adding the same new rows.
    const ordered = rows.toSorted((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1));
    await model.bulkCreate(ordered, { ignoreDuplicates: true, transaction });
    const found = await model.findAll({ where: { [Op.or]: ordered }, transaction });
    return found.map((row) => /** @type {number} */ (row.get('id')));
  }
}

export default SequelizeBookRepository;
