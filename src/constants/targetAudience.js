'use strict';

/** @typedef {'adult' | 'youngAdult' | 'child'} TargetAudienceValue */

const TargetAudience = Object.freeze({
  ADULT: 'adult',
  YOUNG_ADULT: 'youngAdult',
  CHILD: 'child',
});

/** @type {readonly TargetAudienceValue[]} */
const TARGET_AUDIENCES = Object.freeze(Object.values(TargetAudience));

/**
 * @param {unknown} value
 * @returns {value is TargetAudienceValue}
 */
function isTargetAudience(value) {
  return TARGET_AUDIENCES.includes(/** @type {TargetAudienceValue} */ (value));
}

module.exports = { TargetAudience, TARGET_AUDIENCES, isTargetAudience };
