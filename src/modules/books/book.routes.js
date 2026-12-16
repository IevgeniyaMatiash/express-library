'use strict';

const { Router } = require('express');

/** @param {import('./book.controller')} bookController */
function createBookRouter(bookController) {
  const router = Router();

  router.route('/')
    .get(bookController.getAll)
    .post(bookController.create);

  router.route('/name/:name')
    .get(bookController.getByName)
    .delete(bookController.deleteByName);

  router.route('/:id')
    .put(bookController.replace)
    .patch(bookController.update);

  return router;
}

module.exports = createBookRouter;
