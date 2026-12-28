import { toBookResponse } from './book.mapper.js';

/** @typedef {import('./book.service.js').default} BookService */
/** @typedef {import('express').Response} Response */

/**
 * HTTP layer only: translates requests into service calls and results into
 * responses. Express 5 forwards rejected promises to the error handler.
 *
 * Handlers are arrow-function fields so they keep `this` when passed to the router.
 */
class BookController {
  /** @type {BookService} */
  #bookService;

  /** @param {{ bookService: BookService }} deps */
  constructor({ bookService }) {
    this.#bookService = bookService;
  }

  /**
   * GET /books[?title=&author=&genre=&readingStatus=&isInLibrary=] — lists books, optionally filtered.
   * @param {import('express').Request} req
   * @param {Response} res
   * @returns {Promise<void>}
   */
  getAll = async (req, res) => {
    const books = await this.#bookService.getAll(req.query);
    res.json(books.map(toBookResponse));
  };

  /**
   * GET /books/:id — returns one book.
   * @param {import('express').Request<{ id: string }>} req
   * @param {Response} res
   * @returns {Promise<void>}
   */
  getById = async (req, res) => {
    const book = await this.#bookService.getById(req.params.id);
    res.json(toBookResponse(book));
  };

  /**
   * POST /books — creates a book.
   * @param {import('express').Request} req
   * @param {Response} res
   * @returns {Promise<void>}
   */
  create = async (req, res) => {
    const book = await this.#bookService.create(req.body, res.locals.actor);
    res.status(201).location(`${req.baseUrl}/${book.id}`).json(toBookResponse(book));
  };

  /**
   * PUT /books/:id — replaces a book.
   * @param {import('express').Request<{ id: string }>} req
   * @param {Response} res
   * @returns {Promise<void>}
   */
  replace = async (req, res) => {
    const book = await this.#bookService.replace(req.params.id, req.body, res.locals.actor);
    res.json(toBookResponse(book));
  };

  /**
   * PATCH /books/:id — partially updates a book.
   * @param {import('express').Request<{ id: string }>} req
   * @param {Response} res
   * @returns {Promise<void>}
   */
  update = async (req, res) => {
    const book = await this.#bookService.update(req.params.id, req.body, res.locals.actor);
    res.json(toBookResponse(book));
  };

  /**
   * DELETE /books/:id — deletes one book.
   * @param {import('express').Request<{ id: string }>} req
   * @param {Response} res
   * @returns {Promise<void>}
   */
  deleteById = async (req, res) => {
    await this.#bookService.deleteById(req.params.id, res.locals.actor);
    res.status(204).end();
  };

  /**
   * DELETE /books?title=[&other filters] — deletes every matching book.
   * @param {import('express').Request} req
   * @param {Response} res
   * @returns {Promise<void>}
   */
  deleteByTitle = async (req, res) => {
    await this.#bookService.deleteByTitle(req.query, res.locals.actor);
    res.status(204).end();
  };
}

export default BookController;
