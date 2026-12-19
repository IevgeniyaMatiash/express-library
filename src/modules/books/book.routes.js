'use strict';

const { Router } = require('express');

/** @typedef {import('./book.controller')} BookController */

/**
 * @param {BookController} bookController
 * @returns {import('express').Router}
 */
function createBookRouter(bookController) {
  const router = Router();

  router.route('/')
    .get(bookController.getAll)
    .post(bookController.create)
    .delete(bookController.deleteByName);

  router.route('/:id')
    .put(bookController.replace)
    .patch(bookController.update)
    .delete(bookController.deleteById);

  return router;
}

module.exports = createBookRouter;
