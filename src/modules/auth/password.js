import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

// OWASP-recommended scrypt cost. Stored with each hash, so it can be raised later.
const COST = Object.freeze({ N: 2 ** 15, r: 8, p: 3 });
const KEY_LENGTH = 32;
const SALT_LENGTH = 16;

/**
 * @param {string} password
 * @param {Buffer} salt
 * @param {{ N: number, r: number, p: number }} cost
 * @returns {Promise<Buffer>}
 */
function deriveKey(password, salt, { N, r, p }) {
  return new Promise((resolve, reject) => {
    // Normalised, because keyboards encode letters such as "й" in different ways.
    scrypt(password.normalize('NFC'), salt, KEY_LENGTH, { N, r, p, maxmem: 256 * N * r }, (err, key) => (
      err ? reject(err) : resolve(key)));
  });
}

/**
 * @param {string} password
 * @returns {Promise<string>} `scrypt$N$r$p$salt$key`
 */
async function hashPassword(password) {
  const salt = randomBytes(SALT_LENGTH);
  const key = await deriveKey(password, salt, COST);
  return ['scrypt', COST.N, COST.r, COST.p, salt.toString('base64'), key.toString('base64')].join('$');
}

/**
 * @param {string} password
 * @param {string} hash - from hashPassword
 * @returns {Promise<boolean>}
 */
async function verifyPassword(password, hash) {
  const [, N, r, p, salt, key] = hash.split('$');
  const actual = await deriveKey(password, Buffer.from(salt, 'base64'), { N: Number(N), r: Number(r), p: Number(p) });
  return timingSafeEqual(actual, Buffer.from(key, 'base64'));
}

export { hashPassword, verifyPassword };
