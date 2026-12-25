// Equivalent of `gradle assemble`: produces a deployable artifact in build/
// containing only runtime files. Deploy with: cd build && npm ci --omit=dev && npm start
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const BUILD_DIR = path.join(ROOT, 'build');
const ARTIFACTS = ['src', 'package.json', 'package-lock.json', 'README.md'];

fs.rmSync(BUILD_DIR, { recursive: true, force: true });
fs.mkdirSync(BUILD_DIR, { recursive: true });

for (const artifact of ARTIFACTS) {
  fs.cpSync(path.join(ROOT, artifact), path.join(BUILD_DIR, artifact), { recursive: true });
}
console.log(`Assembled ${ARTIFACTS.join(', ')} into build/`);
