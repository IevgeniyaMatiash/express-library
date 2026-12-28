/** @typedef {import('./auth.service.js').default} AuthService */
/** @typedef {import('express').Request} Request */
/** @typedef {import('express').Response} Response */

/** HTTP layer for registration and login. */
class AuthController {
  /** @type {AuthService} */
  #authService;

  /** @param {{ authService: AuthService }} deps */
  constructor({ authService }) {
    this.#authService = authService;
  }

  /**
   * POST /auth/register — creates a user.
   * @param {Request} req
   * @param {Response} res
   * @returns {Promise<void>}
   */
  register = async (req, res) => {
    const { id, username, role } = await this.#authService.register(req.body);
    res.status(201).json({ id, username, role });
  };

  /**
   * POST /auth/login — returns an access token (JWT).
   * @param {Request} req
   * @param {Response} res
   * @returns {Promise<void>}
   */
  login = async (req, res) => {
    const { accessToken, expiresIn } = await this.#authService.login(req.body);
    res.set('Cache-Control', 'no-store').json({ accessToken, tokenType: 'Bearer', expiresIn });
  };
}

export default AuthController;
