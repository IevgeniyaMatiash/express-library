'use strict';

// Equivalent of `gradle assemble`: produces a deployable artifact in build/
// containing only runtime files. Deploy with: cd build && npm ci --omit=dev && npm start
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const BUILD_DIR = path.join(ROOT, 'build');
const ARTIFACTS = ['src', 'package.json', 'package-lock.json', 'README.md'];

fs.rmSync(BUILD_DIR, { recursive: true, force: true });
fs.mkdirSync(BUILD_DIR, { recursive: true });

for (const artifact of ARTIFACTS) {
  fs.cpSync(path.join(ROOT, artifact), path.join(BUILD_DIR, artifact), { recursive: true });
}
console.log(`Assembled ${ARTIFACTS.join(', ')} into build/`);
