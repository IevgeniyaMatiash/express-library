'use strict';

const TargetAudience = Object.freeze({
  ADULT: 'adult',
  YOUNG_ADULT: 'youngAdult',
  CHILD: 'child',
});

const TARGET_AUDIENCES = Object.freeze(Object.values(TargetAudience));

module.exports = { TargetAudience, TARGET_AUDIENCES };
