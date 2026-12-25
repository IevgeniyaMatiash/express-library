// Equivalent of `gradle clean`: removes all generated output.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUTPUT_DIRS = ['build', 'coverage'];

for (const dir of OUTPUT_DIRS) {
  fs.rmSync(path.join(ROOT, dir), { recursive: true, force: true });
}
console.log(`Cleaned: ${OUTPUT_DIRS.join(', ')}`);
