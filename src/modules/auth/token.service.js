import { errors, jwtVerify, SignJWT } from 'jose';
import { UnauthorizedError } from '../../errors/index.js';

const ALGORITHM = 'HS256';
const ISSUER = 'express-library';
/** HS256 needs a key of at least 256 bits. */
const MIN_SECRET_BYTES = 32;

/** Issues and verifies JSON Web Tokens. The user id is in the `sub` claim. */
class TokenService {
  /** @type {Uint8Array} */
  #key;

  /** Token lifetime in seconds. @type {number} */
  expiresIn;

  /** @param {{ secret: string, expiresIn: number }} options */
  constructor({ secret, expiresIn }) {
    this.#key = new TextEncoder().encode(secret);
    if (this.#key.length < MIN_SECRET_BYTES) {
      throw new Error(`JWT_SECRET must be set to at least ${MIN_SECRET_BYTES} characters (see .env.example)`);
    }
    if (!Number.isInteger(expiresIn) || expiresIn <= 0) {
      throw new Error('JWT_EXPIRES_IN must be a positive whole number of seconds');
    }
    this.expiresIn = expiresIn;
  }

  /**
   * @param {string} userId
   * @returns {Promise<string>}
   */
  async issue(userId) {
    const now = Math.floor(Date.now() / 1000);
    return new SignJWT()
      .setProtectedHeader({ alg: ALGORITHM, typ: 'JWT' })
      .setSubject(userId)
      .setIssuer(ISSUER)
      .setIssuedAt(now)
      .setExpirationTime(now + this.expiresIn)
      .sign(this.#key);
  }

  /**
   * @param {string} token
   * @returns {Promise<string>} user id
   * @throws {UnauthorizedError}
   */
  async verify(token) {
    try {
      const { payload } = await jwtVerify(token, this.#key, {
        algorithms: [ALGORITHM], issuer: ISSUER, requiredClaims: ['sub', 'exp'],
      });
      return payload.sub;
    } catch (err) {
      if (err instanceof errors.JWTExpired) {
        throw new UnauthorizedError('The token has expired');
      }
      if (err instanceof errors.JOSEError) {
        throw new UnauthorizedError('The token is invalid');
      }
      throw err;
    }
  }
}

export default TokenService;
