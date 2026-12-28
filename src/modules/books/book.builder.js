import { TargetAudience } from '../../constants/targetAudience.js';
import { ReadingStatus } from '../../constants/readingStatus.js';
import { ValidationError } from '../../errors/index.js';
import isPlainObject from '../../utils/isPlainObject.js';
import { validateBook } from './book.validator.js';

/** @typedef {import('./book.types.js').Book} Book */
/** @typedef {import('./book.types.js').BookData} BookData */

/** @type {ReadonlyArray<keyof BookData>} */
const BOOK_FIELDS = Object.freeze([
  'title', 'authors', 'genres', 'readingStatus', 'targetAudience', 'recommendedAge', 'isInLibrary',
]);

/** Values used for optional fields the client did not set (on create and on PUT). */
const BOOK_DEFAULTS = Object.freeze({
  authors: Object.freeze([]),
  readingStatus: ReadingStatus.WANT_TO_READ,
  isInLibrary: false,
});

/**
 * Fluent builder for book data. Collects fields step by step and validates the
 * complete result once, in build(). Validation rules live in book.validator.
 *
 * @example
 * const book = new BookBuilder()
 *   .withTitle('Matilda')
 *   .withAuthors([{ firstName: 'Roald', lastName: 'Dahl' }])
 *   .withGenres(['Fantasy'])
 *   .forChildren(8)
 *   .build();
 */
class BookBuilder {
  /**
   * Raw, not yet validated values (may include unknown fields from client input).
   * @type {Record<string, unknown>}
   */
  #data = {};

  /**
   * Starts a builder from an existing book, copying only book data fields (no id/timestamps).
   * @param {Book | BookData} book
   * @returns {BookBuilder}
   */
  static from(book) {
    const builder = new BookBuilder();
    for (const field of BOOK_FIELDS) {
      if (book[field] !== undefined) {
        builder.#data[field] = book[field];
      }
    }
    return builder;
  }

  /** @param {string} title @returns {this} */
  withTitle(title) {
    this.#data.title = title;
    return this;
  }

  /** @param {import('./book.types.js').BookAuthor[]} authors @returns {this} */
  withAuthors(authors) {
    this.#data.authors = authors;
    return this;
  }

  /** @param {string[]} genres @returns {this} */
  withGenres(genres) {
    this.#data.genres = genres;
    return this;
  }

  /** @param {import('./book.types.js').ReadingStatusValue} readingStatus @returns {this} */
  withReadingStatus(readingStatus) {
    this.#data.readingStatus = readingStatus;
    return this;
  }

  /**
   * Leaving the "child" audience clears recommendedAge, which only applies to child books.
   * @param {unknown} targetAudience - validated in build()
   * @returns {this}
   */
  withTargetAudience(targetAudience) {
    this.#data.targetAudience = targetAudience;
    if (targetAudience !== TargetAudience.CHILD) {
      delete this.#data.recommendedAge;
    }
    return this;
  }

  /** @param {unknown} recommendedAge - validated in build() @returns {this} */
  withRecommendedAge(recommendedAge) {
    this.#data.recommendedAge = recommendedAge;
    return this;
  }

  /** @param {boolean} isInLibrary @returns {this} */
  withIsInLibrary(isInLibrary) {
    this.#data.isInLibrary = isInLibrary;
    return this;
  }

  /** @returns {this} */
  forAdults() {
    return this.withTargetAudience(TargetAudience.ADULT);
  }

  /** @returns {this} */
  forYoungAdults() {
    return this.withTargetAudience(TargetAudience.YOUNG_ADULT);
  }

  /** @param {number} [recommendedAge] - optional @returns {this} */
  forChildren(recommendedAge) {
    this.withTargetAudience(TargetAudience.CHILD);
    return recommendedAge === undefined ? this : this.withRecommendedAge(recommendedAge);
  }

  /**
   * Applies raw client input (e.g. a request body). targetAudience is applied
   * first, so an explicitly sent recommendedAge is kept and then validated.
   * Unknown fields are kept too, so build() can report them.
   *
   * @param {unknown} fields
   * @returns {this}
   * @throws {ValidationError} if fields is not a plain object
   */
  apply(fields) {
    if (!isPlainObject(fields)) {
      throw new ValidationError(['Request body must be a JSON object']);
    }
    const { targetAudience, ...rest } = fields;
    if (Object.hasOwn(fields, 'targetAudience')) {
      this.withTargetAudience(targetAudience);
    }
    Object.assign(this.#data, rest);
    return this;
  }

  /**
   * Fills unset optional fields from BOOK_DEFAULTS, then validates.
   * @returns {BookData} validated, normalised book data
   * @throws {ValidationError}
   */
  build() {
    return validateBook({ ...BOOK_DEFAULTS, ...this.#data });
  }
}

export default BookBuilder;
