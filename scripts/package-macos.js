// Builds a standalone macOS (Apple Silicon) executable: the app bundled into the Node.js binary,
// so the target Mac needs neither Node.js nor npm. Runs on any OS.
// Intel Macs are not covered: Node.js single executables support macOS on arm64 only.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUTPUT_DIR = path.join(ROOT, 'build', 'macos');
const CACHE_DIR = path.join(ROOT, 'node_modules', '.cache', 'node-macos');
const EXECUTABLE = path.join(OUTPUT_DIR, 'express-library');

// The embedded Node.js must be the same version as the one generating the executable.
const NODE_NAME = `node-${process.version}-darwin-arm64`;
const DIST_URL = `https://nodejs.org/dist/${process.version}`;

/**
 * @param {string} url
 * @returns {Promise<Buffer>}
 */
async function download(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Download failed (${response.status}): ${url}`);
  }
  return Buffer.from(await response.arrayBuffer());
}

/**
 * Downloads the official macOS Node.js binary (cached), verifying its published checksum.
 * @returns {Promise<string>} path to the binary
 */
async function fetchMacNode() {
  const binary = path.join(CACHE_DIR, NODE_NAME, 'bin', 'node');
  if (fs.existsSync(binary)) {
    return binary;
  }

  const archiveName = `${NODE_NAME}.tar.gz`;
  console.log(`Downloading ${archiveName}...`);
  const [archive, checksums] = await Promise.all([
    download(`${DIST_URL}/${archiveName}`),
    download(`${DIST_URL}/SHASUMS256.txt`),
  ]);
  const actual = createHash('sha256').update(archive).digest('hex');
  if (!checksums.toString().split('\n').includes(`${actual}  ${archiveName}`)) {
    throw new Error(`Checksum mismatch for ${archiveName}`);
  }

  fs.mkdirSync(CACHE_DIR, { recursive: true });
  fs.writeFileSync(path.join(CACHE_DIR, archiveName), archive);
  // Relative paths: GNU tar on Windows would read "C:" as a remote host.
  execFileSync('tar', ['-xzf', archiveName, `${NODE_NAME}/bin/node`], { cwd: CACHE_DIR, stdio: 'inherit' });
  fs.rmSync(path.join(CACHE_DIR, archiveName));
  return binary;
}

const macNode = await fetchMacNode();

fs.rmSync(OUTPUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUTPUT_DIR, { recursive: true });

const bundle = path.join(OUTPUT_DIR, 'bundle.cjs');
const seaConfig = path.join(OUTPUT_DIR, 'sea-config.json');

await build({
  entryPoints: [path.join(ROOT, 'src', 'server.js')],
  outfile: bundle,
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: `node${process.versions.node}`,
});

fs.writeFileSync(seaConfig, JSON.stringify({
  main: bundle,
  executable: macNode,
  output: EXECUTABLE,
  disableExperimentalSEAWarning: true,
  // Both must stay off when building for another platform.
  useCodeCache: false,
  useSnapshot: false,
}));
execFileSync(process.execPath, ['--build-sea', seaConfig], { stdio: 'inherit' });
fs.rmSync(bundle);
fs.rmSync(seaConfig);
fs.chmodSync(EXECUTABLE, 0o755);

console.log(`Built ${path.relative(ROOT, EXECUTABLE)} (macOS arm64)`);
if (process.platform === 'darwin') {
  execFileSync('codesign', ['--force', '--sign', '-', EXECUTABLE], { stdio: 'inherit' });
} else {
  console.log('Not signed yet. On the Mac, run once:');
  console.log('  chmod +x express-library && codesign --force --sign - express-library');
}
