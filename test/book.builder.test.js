import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import BookBuilder from '../src/modules/books/book.builder.js';
import { ValidationError } from '../src/errors/index.js';

const baseBuilder = () => new BookBuilder()
  .withTitle('  Matilda ')
  .withAuthors([{ firstName: ' Roald ', lastName: 'Dahl' }])
  .withGenres(['Fantasy ']);

describe('BookBuilder', () => {
  it('builds a child book with recommendedAge, trimming strings', () => {
    assert.deepEqual(baseBuilder().forChildren(8).build(), {
      title: 'Matilda',
      authors: [{ firstName: 'Roald', lastName: 'Dahl' }],
      genres: ['Fantasy'],
      readingStatus: 'wantToRead',
      targetAudience: 'child',
      recommendedAge: 8,
      isInLibrary: false,
    });
  });

  it('defaults isInLibrary to false and readingStatus to wantToRead', () => {
    const book = baseBuilder().forAdults().build();
    assert.equal(book.isInLibrary, false);
    assert.equal(book.readingStatus, 'wantToRead');
  });

  it('builds a child book without recommendedAge', () => {
    const book = baseBuilder().forChildren().build();
    assert.equal(book.targetAudience, 'child');
    assert.equal('recommendedAge' in book, false);
  });

  it('builds a book without an author', () => {
    const book = new BookBuilder().withTitle('Beowulf').withGenres(['Epic']).forAdults().build();
    assert.deepEqual(book.authors, []);
  });

  it('requires title, genres and targetAudience', () => {
    assert.throws(
      () => new BookBuilder().build(),
      (err) => err instanceof ValidationError && err.details.length === 3,
    );
  });

  it('sets isInLibrary and readingStatus explicitly', () => {
    const book = baseBuilder().forAdults().withIsInLibrary(true).withReadingStatus('reading').build();
    assert.equal(book.isInLibrary, true);
    assert.equal(book.readingStatus, 'reading');
  });

  it('rejects an invalid isInLibrary / readingStatus', () => {
    assert.throws(
      () => baseBuilder().forAdults().apply({ readingStatus: 'yes', isInLibrary: 1 }).build(),
      (err) => err instanceof ValidationError
        && err.details.includes('"readingStatus" must be one of: read, reading, wantToRead')
        && err.details.includes('"isInLibrary" must be a boolean'),
    );
  });

  it('from() keeps existing isInLibrary / readingStatus values', () => {
    const existing = baseBuilder().forAdults().withReadingStatus('read').withIsInLibrary(true).build();
    const book = BookBuilder.from(existing).withGenres(['Classic']).build();
    assert.equal(book.readingStatus, 'read');
    assert.equal(book.isInLibrary, true);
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
    assert.throws(() => new BookBuilder().withTitle('Only title').build(), ValidationError);
  });

  it('rejects recommendedAge explicitly set on a non-child book', () => {
    assert.throws(() => baseBuilder().forAdults().withRecommendedAge(10).build(), ValidationError);
  });

  it('from() copies only book fields from an existing entity', () => {
    const entity = { id: 'x', createdAt: new Date(), ...baseBuilder().forAdults().build() };
    const book = BookBuilder.from(entity).withGenres(['Classic']).build();
    assert.equal('id' in book, false);
    assert.deepEqual(book.genres, ['Classic']);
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
