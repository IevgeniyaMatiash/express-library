'use strict';

// Equivalent of `gradle clean`: removes all generated output.
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const OUTPUT_DIRS = ['build', 'coverage'];

for (const dir of OUTPUT_DIRS) {
  fs.rmSync(path.join(ROOT, dir), { recursive: true, force: true });
}
console.log(`Cleaned: ${OUTPUT_DIRS.join(', ')}`);
