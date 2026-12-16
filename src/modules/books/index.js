'use strict';

module.exports = {
  BookBuilder: require('./book.builder'),
  BookService: require('./book.service'),
  BookController: require('./book.controller'),
  createBookRouter: require('./book.routes'),
  InMemoryBookRepository: require('./repositories/InMemoryBookRepository'),
};
