'use strict';

const { toBookResponse } = require('./book.mapper');

/**
 * HTTP layer only: translates requests into service calls and results into
 * responses. Express 5 forwards rejected promises to the error handler.
 */
class BookController {
  /** @param {{ bookService: import('./book.service') }} deps */
  constructor({ bookService }) {
    this.bookService = bookService;
  }

  getAll = async (req, res) => {
    const books = await this.bookService.getAll();
    res.json(books.map(toBookResponse));
  };

  getByName = async (req, res) => {
    const book = await this.bookService.getByName(req.params.name);
    res.json(toBookResponse(book));
  };

  create = async (req, res) => {
    const book = await this.bookService.create(req.body);
    res.status(201).location(`${req.baseUrl}/name/${encodeURIComponent(book.name)}`).json(toBookResponse(book));
  };

  replace = async (req, res) => {
    const book = await this.bookService.replace(req.params.id, req.body);
    res.json(toBookResponse(book));
  };

  update = async (req, res) => {
    const book = await this.bookService.update(req.params.id, req.body);
    res.json(toBookResponse(book));
  };

  deleteByName = async (req, res) => {
    await this.bookService.deleteByName(req.params.name);
    res.status(204).end();
  };
}

module.exports = BookController;
