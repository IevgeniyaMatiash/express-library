import { Router } from 'express';

/**
 * @param {import('./auth.controller.js').default} authController
 * @returns {import('express').Router}
 */
function createAuthRouter(authController) {
  const router = Router();
  router.post('/register', authController.register);
  router.post('/login', authController.login);
  return router;
}

export default createAuthRouter;
