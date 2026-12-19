'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const BookBuilder = require('../src/modules/books/book.builder');
const { ValidationError } = require('../src/errors');

const baseBuilder = () => new BookBuilder()
  .withName('  Matilda ')
  .withAuthor('Roald Dahl')
  .withGenre('Fantasy');

describe('BookBuilder', () => {
  it('builds a child book with recommendedAge, trimming strings', () => {
    assert.deepEqual(baseBuilder().forChildren(8).build(), {
      name: 'Matilda',
      author: 'Roald Dahl',
      genre: 'Fantasy',
      targetAudience: 'child',
      recommendedAge: 8,
      isInLibrary: false,
      isRead: false,
    });
  });

  it('defaults isInLibrary and isRead to false', () => {
    const book = baseBuilder().forAdults().build();
    assert.equal(book.isInLibrary, false);
    assert.equal(book.isRead, false);
  });

  it('builds a child book without recommendedAge', () => {
    const book = baseBuilder().forChildren().build();
    assert.equal(book.targetAudience, 'child');
    assert.equal('recommendedAge' in book, false);
  });

  it('builds a book without an author', () => {
    const book = new BookBuilder().withName('Beowulf').withGenre('Epic').forAdults().build();
    assert.equal('author' in book, false);
  });

  it('requires name, genre and targetAudience', () => {
    assert.throws(
      () => new BookBuilder().build(),
      (err) => err instanceof ValidationError && err.details.length === 3,
    );
  });

  it('sets isInLibrary and isRead explicitly', () => {
    const book = baseBuilder().forAdults().withIsInLibrary(false).withIsRead(true).build();
    assert.equal(book.isInLibrary, false);
    assert.equal(book.isRead, true);
  });

  it('rejects non-boolean isInLibrary / isRead', () => {
    assert.throws(
      () => baseBuilder().forAdults().apply({ isRead: 'yes', isInLibrary: 1 }).build(),
      (err) => err instanceof ValidationError
        && err.details.includes('"isRead" must be a boolean')
        && err.details.includes('"isInLibrary" must be a boolean'),
    );
  });

  it('from() keeps existing isInLibrary / isRead values', () => {
    const existing = baseBuilder().forAdults().withIsRead(true).withIsInLibrary(false).build();
    const book = BookBuilder.from(existing).withGenre('Classic').build();
    assert.equal(book.isRead, true);
    assert.equal(book.isInLibrary, false);
  });

  it('builds adult and young adult books without recommendedAge', () => {
    assert.equal(baseBuilder().forAdults().build().targetAudience, 'adult');
    assert.equal(baseBuilder().forYoungAdults().build().recommendedAge, undefined);
  });

  it('clears recommendedAge when switching away from child', () => {
    const book = baseBuilder().forChildren(8).forAdults().build();
    assert.equal(book.targetAudience, 'adult');
    assert.equal(book.recommendedAge, undefined);
  });

  it('throws ValidationError for an incomplete book', () => {
    assert.throws(() => new BookBuilder().withName('Only name').build(), ValidationError);
  });

  it('rejects recommendedAge explicitly set on a non-child book', () => {
    assert.throws(() => baseBuilder().forAdults().withRecommendedAge(10).build(), ValidationError);
  });

  it('from() copies only book fields from an existing entity', () => {
    const entity = { id: 'x', createdAt: new Date(), ...baseBuilder().forAdults().build() };
    const book = BookBuilder.from(entity).withGenre('Classic').build();
    assert.equal('id' in book, false);
    assert.equal(book.genre, 'Classic');
  });

  it('apply() reports unknown fields at build time', () => {
    assert.throws(
      () => baseBuilder().forAdults().apply({ isbn: '123' }).build(),
      (err) => err instanceof ValidationError && /Unknown field\(s\): isbn/.test(err.details[0]),
    );
  });

  it('apply() rejects non-object input', () => {
    assert.throws(() => new BookBuilder().apply([1, 2]), ValidationError);
  });

  it('build() does not mutate the builder, so it can be reused', () => {
    const builder = baseBuilder().forAdults();
    assert.deepEqual(builder.build(), builder.build());
  });
});
