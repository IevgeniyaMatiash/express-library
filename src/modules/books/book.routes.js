import { Router } from 'express';

/** @typedef {import('./book.controller.js').default} BookController */

/**
 * @param {BookController} bookController
 * @returns {import('express').Router}
 */
function createBookRouter(bookController) {
  const router = Router();

  router.route('/')
    .get(bookController.getAll)
    .post(bookController.create)
    .delete(bookController.deleteByTitle);

  router.route('/:id')
    .get(bookController.getById)
    .put(bookController.replace)
    .patch(bookController.update)
    .delete(bookController.deleteById);

  return router;
}

export default createBookRouter;
