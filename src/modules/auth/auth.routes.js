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

/**
 * Expects an authenticated request.
 * @param {import('./user.controller.js').default} userController
 * @returns {import('express').Router}
 */
function createUserRouter(userController) {
  const router = Router();
  router.patch('/:username', userController.changeRole);
  return router;
}

export { createAuthRouter, createUserRouter };
