'use strict';

const { TargetAudience } = require('../../constants/targetAudience');
const { ValidationError } = require('../../errors');
const { validateBook, isPlainObject } = require('./book.validator');

/** @typedef {import('./book.types').Book} Book */
/** @typedef {import('./book.types').BookData} BookData */

/** @type {ReadonlyArray<keyof BookData>} */
const BOOK_FIELDS = Object.freeze([
  'name', 'author', 'genre', 'targetAudience', 'recommendedAge', 'isInLibrary', 'isRead',
]);

/** Values used for flags the client did not set (on create and on PUT). */
const BOOK_DEFAULTS = Object.freeze({
  isInLibrary: false,
  isRead: false,
});

/**
 * Fluent builder for book data. Collects fields step by step and validates the
 * complete result once, in build(). Validation rules live in book.validator.
 *
 * @example
 * const book = new BookBuilder()
 *   .withName('Matilda')
 *   .withAuthor('Roald Dahl')
 *   .withGenre('Fantasy')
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

  /** @param {string} name @returns {this} */
  withName(name) {
    this.#data.name = name;
    return this;
  }

  /** @param {string} author @returns {this} */
  withAuthor(author) {
    this.#data.author = author;
    return this;
  }

  /** @param {string} genre @returns {this} */
  withGenre(genre) {
    this.#data.genre = genre;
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

  /** @param {boolean} isRead @returns {this} */
  withIsRead(isRead) {
    this.#data.isRead = isRead;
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

module.exports = BookBuilder;
