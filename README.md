# Express Library API

RESTful API for a home library.

## Run

Requires Node.js 26 LTS or newer.

```bash
npm install
cp .env.example .env    # database connection settings
docker compose up -d    # PostgreSQL (or point DATABASE_URL at your own server)
npm start        # http://localhost:3000 (override with PORT)
npm run dev      # restart on file changes
```

## Database

Books are stored in PostgreSQL through the [Sequelize](https://sequelize.org) ORM.

| Variable            | Meaning                                                                       |
|---------------------|-------------------------------------------------------------------------------|
| `DATABASE_URL`      | required, `postgres://user:password@host:port/database`                       |
| `PORT`              | optional, default 3000                                                        |
| `TEST_DATABASE_URL` | optional, server for the API tests — **its library tables are emptied**       |

Variables come from the environment or from `.env` in the working directory. Missing tables are
created on startup; existing tables are never altered, so later schema changes need a migration.
Create the database with a UTF-8 locale (the PostgreSQL default), otherwise non-Latin filters become case-sensitive.

| Table          | Columns                                                                                                    |
|----------------|------------------------------------------------------------------------------------------------------------|
| `books`        | `id`, `title`, `reading_status`, `target_audience`, `recommended_age`, `is_in_library`, `created_at`, `updated_at` |
| `authors`      | `id`, `first_name`, `last_name`                                                                            |
| `book_authors` | `book_id`, `author_id`                                                                                     |
| `genres`       | `id`, `name`                                                                                               |
| `book_genres`  | `book_id`, `genre_id`                                                                                      |

Authors and genres are created on first use and shared between books (matched by exact spelling).
Deleting a book removes its links but keeps the authors and genres.

`npm test` needs no database: it runs the API tests against both the in-memory storage and
[PGlite](https://pglite.dev), an in-process PostgreSQL.

## Build tasks (Gradle-style)

| npm script              | Gradle equivalent | What it does                                     |
|-------------------------|-------------------|--------------------------------------------------|
| `npm run clean`         | `clean`           | Deletes `build/` and `coverage/`                 |
| `npm run lint`          | static analysis   | ESLint (`lint:fix` auto-fixes)                   |
| `npm run typecheck`     | `compileJava`     | Type-checks JSDoc types (TypeScript, no emit)    |
| `npm test`              | `test`            | Runs all tests                                   |
| `npm run test:coverage` | `jacocoTestReport`| Tests with a coverage table                      |
| `npm run check`         | `check`           | lint + typecheck + test                          |
| `npm run assemble`      | `assemble`        | Copies runtime files into `build/`               |
| `npm run build`         | `build`           | clean → check → assemble                         |

Deploy the artifact with `cd build && npm ci --omit=dev && npm start`.

## macOS executable

`npm run package:macos` (from any OS) creates `build/macos/express-library`, a standalone
executable for Apple Silicon Macs that needs no Node.js installed, only a PostgreSQL server to connect to. Intel Macs are not supported.

When built on a Mac it is ready to run. When built on Windows or Linux, copy it to the Mac and
sign it once there, because macOS refuses to run unsigned arm64 programs:

```bash
chmod +x express-library
codesign --force --sign - express-library
export DATABASE_URL=postgres://user:password@host:5432/library   # or a .env file in this folder
./express-library               # http://localhost:3000
PORT=8080 ./express-library     # another port
```

If macOS blocks a downloaded copy, run `xattr -d com.apple.quarantine express-library`.
`npm run clean`, `assemble` and `build` delete `build/`, including this executable.

## Books — `/api/v1/books`

| Method | Path   | Description                                                        | Success |
|--------|--------|--------------------------------------------------------------------|---------|
| GET    | `/`    | List books; optional filters `?title=`, `?author=`, `?genre=`, `?readingStatus=`, `?isInLibrary=` | 200 |
| GET    | `/:id` | Get one book                                                       | 200     |
| POST   | `/`    | Create a book; `Location` points to `/api/v1/books/{id}`           | 201     |
| PUT    | `/:id` | Replace a book (full payload; omitted optional fields return to their defaults) | 200 |
| PATCH  | `/:id` | Update some fields                                                 | 200     |
| DELETE | `/:id` | Delete one book                                                    | 204     |
| DELETE | `/?title=` | Delete **all** matching books; `title` required, other filters narrow it | 204 |

Text filters (`title`, `author`, `genre`) compare case-insensitively, ignoring surrounding spaces;
`author` is the full name (`?author=Roald%20Dahl`). A book matches if any of its authors / genres does.
`readingStatus` takes one of its values, `isInLibrary` takes `true` or `false`. Filters combine with AND
(`?readingStatus=wantToRead&isInLibrary=true` — books to read next on the shelf). They return every match (an empty list if none).
Books without an author never match an `author` filter.
`DELETE ?title=…` removes exactly the books `GET` with the same query lists. Unlike `GET`, which ignores
unknown query parameters, it rejects them with 400, so a mistyped filter never deletes extra books.

### Book fields

| Field            | Type    | Rules                                               |
|------------------|---------|-----------------------------------------------------|
| `title`          | string  | required, 1–255 chars                               |
| `authors`        | array   | up to 20 of `{ "firstName", "lastName" }`, `firstName` optional; `[]` if not sent |
| `genres`         | array   | required, 1–20 strings of 1–255 chars               |
| `readingStatus`  | string  | `read` \| `reading` \| `wantToRead` (default)       |
| `targetAudience` | string  | required: `adult` \| `youngAdult` \| `child`        |
| `recommendedAge` | integer | optional, 0–18; allowed only for `child` books      |
| `isInLibrary`    | boolean | always present; `false` if not sent                 |

Errors are `application/problem+json` ([RFC 9457](https://www.rfc-editor.org/rfc/rfc9457)).
`errors` is present only when validation fails:

```json
{
  "type": "about:blank",
  "title": "Bad Request",
  "status": 400,
  "detail": "Validation failed",
  "errors": ["\"title\" must be a non-empty string"]
}
```

| Status | When                                                                          |
|--------|-------------------------------------------------------------------------------|
| 400    | Invalid payload, query or `id` format; malformed JSON or URL                  |
| 404    | No such book or route                                                         |
| 409    | Conflict with stored data (unique or foreign key) or with a concurrent request |
| 413    | Request body too large (over 100 KB)                                          |
| 415    | Unsupported content encoding or charset                                       |
| 422    | The payload passed validation, but the database rejected its values           |
| 500    | Unexpected error (a bug)                                                      |
| 503    | Database unreachable, overloaded or not answering; try again later            |

With PATCH, changing `targetAudience` away from `child` drops `recommendedAge` automatically.

## Architecture

```
src/
  server.js           entry point (starts HTTP server)
  app.js              builds the Express app from injected dependencies
  container.js        composition root — wires concrete implementations
  config/             configuration from environment
  database/           PostgreSQL connection (Sequelize), database error → AppError translation
  constants/          shared enums (TargetAudience, ReadingStatus)
  errors/             AppError hierarchy (NotFoundError, ValidationError, ConflictError, ...)
  middleware/         404 and central error handler
  modules/books/
    book.routes.js      URL → controller mapping
    book.controller.js  HTTP in/out only
    book.service.js     business rules
    book.builder.js     fluent BookBuilder — assembles book data, validates on build()
    book.validator.js   payload validation rules
    book.mapper.js      storage entity → API response
    repositories/       BookRepository contract, Sequelize models and implementation, in-memory one for tests
```

Each layer depends only on the one below it, through constructor injection.
To use another storage, implement `BookRepository` and pass it in `container.js` — services, controllers and routes stay unchanged.

## Templates to add

All fields:
{
"title": "Matilda",
"authors": [{ "firstName": "Roald", "lastName": "Dahl" }],
"genres": ["Fantasy"],
"readingStatus": "reading",
"targetAudience": "child",
"recommendedAge": 8,
"isInLibrary": true
}

Required fields only:
{
"title": "Bibliya",
"genres": ["Fiction"],
"targetAudience": "adult"
}
