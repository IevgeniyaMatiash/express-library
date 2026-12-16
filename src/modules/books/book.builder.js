'use strict';

const { TargetAudience } = require('../../constants/targetAudience');
const { ValidationError } = require('../../errors');
const { validateBook, isPlainObject } = require('./book.validator');

const BOOK_FIELDS = Object.freeze(['name', 'author', 'genre', 'targetAudience', 'recommendedAge']);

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
  #data = {};

  /** Starts a builder from an existing book, copying only book data fields (no id/timestamps). */
  static from(book) {
    const builder = new BookBuilder();
    for (const field of BOOK_FIELDS) {
      if (book[field] !== undefined) {
        builder.#data[field] = book[field];
      }
    }
    return builder;
  }

  withName(name) {
    this.#data.name = name;
    return this;
  }

  withAuthor(author) {
    this.#data.author = author;
    return this;
  }

  withGenre(genre) {
    this.#data.genre = genre;
    return this;
  }

  /** Leaving the "child" audience clears recommendedAge, which only applies to child books. */
  withTargetAudience(targetAudience) {
    this.#data.targetAudience = targetAudience;
    if (targetAudience !== TargetAudience.CHILD) {
      delete this.#data.recommendedAge;
    }
    return this;
  }

  withRecommendedAge(recommendedAge) {
    this.#data.recommendedAge = recommendedAge;
    return this;
  }

  forAdults() {
    return this.withTargetAudience(TargetAudience.ADULT);
  }

  forYoungAdults() {
    return this.withTargetAudience(TargetAudience.YOUNG_ADULT);
  }

  forChildren(recommendedAge) {
    return this.withTargetAudience(TargetAudience.CHILD).withRecommendedAge(recommendedAge);
  }

  /**
   * Applies raw client input (e.g. a request body). targetAudience is applied
   * first, so an explicitly sent recommendedAge is kept and then validated.
   * Unknown fields are kept too, so build() can report them.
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
   * @returns {import('./repositories/BookRepository').BookData} validated, normalised book data
   * @throws {ValidationError}
   */
  build() {
    return validateBook({ ...this.#data });
  }
}

module.exports = BookBuilder;
