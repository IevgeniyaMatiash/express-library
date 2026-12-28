/** @typedef {import('./auth.service.js').default} AuthService */

/** HTTP layer for managing users. */
class UserController {
  /** @type {AuthService} */
  #authService;

  /** @param {{ authService: AuthService }} deps */
  constructor({ authService }) {
    this.#authService = authService;
  }

  /**
   * PATCH /users/:username — changes a user's role (admins only).
   * @param {import('express').Request<{ username: string }>} req
   * @param {import('express').Response} res
   * @returns {Promise<void>}
   */
  changeRole = async (req, res) => {
    const { id, username, role } = await this.#authService.changeRole(req.params.username, req.body, res.locals.actor);
    res.json({ id, username, role });
  };
}

export default UserController;
