/** @typedef {'read' | 'reading' | 'wantToRead'} ReadingStatusValue */

const ReadingStatus = Object.freeze({
  READ: 'read',
  READING: 'reading',
  WANT_TO_READ: 'wantToRead',
});

/** @type {readonly ReadingStatusValue[]} */
const READING_STATUSES = Object.freeze(Object.values(ReadingStatus));

/**
 * @param {unknown} value
 * @returns {value is ReadingStatusValue}
 */
function isReadingStatus(value) {
  return READING_STATUSES.includes(/** @type {ReadingStatusValue} */ (value));
}

export { ReadingStatus, READING_STATUSES, isReadingStatus };
