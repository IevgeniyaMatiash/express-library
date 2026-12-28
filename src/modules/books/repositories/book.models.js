import { DataTypes } from 'sequelize';
import { READING_STATUSES } from '../../../constants/readingStatus.js';
import { TARGET_AUDIENCES } from '../../../constants/targetAudience.js';

/** @typedef {import('sequelize').ModelStatic<import('sequelize').Model>} Model */

/**
 * Defines the tables: books, authors, genres and the many-to-many links
 * book_authors and book_genres. Deleting a book deletes its links.
 *
 * @param {import('sequelize').Sequelize} sequelize
 * @returns {{ Book: Model, Author: Model, Genre: Model, BookAuthor: Model, BookGenre: Model }}
 */
function defineBookModels(sequelize) {
  const Book = sequelize.define('Book', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    title: { type: DataTypes.STRING(255), allowNull: false },
    readingStatus: { type: DataTypes.ENUM(...READING_STATUSES), allowNull: false },
    targetAudience: { type: DataTypes.ENUM(...TARGET_AUDIENCES), allowNull: false },
    recommendedAge: { type: DataTypes.SMALLINT },
    isInLibrary: { type: DataTypes.BOOLEAN, allowNull: false },
    // Refers to the auth module by table name only. Books outlive their owner.
    ownerId: { type: DataTypes.UUID, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL' },
  }, { tableName: 'books', underscored: true });

  const Author = sequelize.define('Author', {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    // Empty, not NULL, for single-name authors: NULLs would bypass the unique constraint.
    firstName: { type: DataTypes.STRING(255), allowNull: false, defaultValue: '', unique: 'authors_full_name' },
    lastName: { type: DataTypes.STRING(255), allowNull: false, unique: 'authors_full_name' },
  }, { tableName: 'authors', underscored: true, timestamps: false });

  const Genre = sequelize.define('Genre', {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    name: { type: DataTypes.STRING(255), allowNull: false, unique: true },
  }, { tableName: 'genres', underscored: true, timestamps: false });

  const linkOptions = { underscored: true, timestamps: false };
  const BookAuthor = sequelize.define('BookAuthor', {}, { ...linkOptions, tableName: 'book_authors' });
  const BookGenre = sequelize.define('BookGenre', {}, { ...linkOptions, tableName: 'book_genres' });

  Book.belongsToMany(Author, { through: BookAuthor, as: 'authors', foreignKey: 'bookId', otherKey: 'authorId' });
  Author.belongsToMany(Book, { through: BookAuthor, as: 'books', foreignKey: 'authorId', otherKey: 'bookId' });
  Book.belongsToMany(Genre, { through: BookGenre, as: 'genres', foreignKey: 'bookId', otherKey: 'genreId' });
  Genre.belongsToMany(Book, { through: BookGenre, as: 'books', foreignKey: 'genreId', otherKey: 'bookId' });

  return { Book, Author, Genre, BookAuthor, BookGenre };
}

export default defineBookModels;
