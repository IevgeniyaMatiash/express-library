# Express Library API

RESTful API for a home library.

## Run

Requires Node.js 26 LTS or newer.

```bash
npm install
npm start        # http://localhost:3000 (override with PORT)
npm run dev      # restart on file changes
```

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
executable for Apple Silicon Macs that needs no Node.js installed. Intel Macs are not supported.

When built on a Mac it is ready to run. When built on Windows or Linux, copy it to the Mac and
sign it once there, because macOS refuses to run unsigned arm64 programs:

```bash
chmod +x express-library
codesign --force --sign - express-library
./express-library               # http://localhost:3000
PORT=8080 ./express-library     # another port
```

If macOS blocks a downloaded copy, run `xattr -d com.apple.quarantine express-library`.
`npm run clean`, `assemble` and `build` delete `build/`, including this executable.

## Books — `/api/v1/books`

| Method | Path   | Description                                                        | Success |
|--------|--------|--------------------------------------------------------------------|---------|
| GET    | `/`    | List books; optional filters `?name=`, `?author=`, `?genre=`, `?isRead=`, `?isInLibrary=` | 200 |
| GET    | `/:id` | Get one book                                                       | 200     |
| POST   | `/`    | Create a book; `Location` points to `/api/v1/books/{id}`           | 201     |
| PUT    | `/:id` | Replace a book (full payload; omitted flags become `false`, omitted optional fields are removed) | 200 |
| PATCH  | `/:id` | Update some fields                                                 | 200     |
| DELETE | `/:id` | Delete one book                                                    | 204     |
| DELETE | `/?name=` | Delete **all** matching books; `name` required, other filters narrow it | 204 |

Text filters (`name`, `author`, `genre`) compare case-insensitively, ignoring surrounding spaces;
`isRead` / `isInLibrary` take `true` or `false`. Filters combine with AND
(`?isRead=false&isInLibrary=true` — unread books on the shelf). They return every match (an empty list if none).
Books without an author never match an `author` filter.
`DELETE ?name=…` removes exactly the books `GET` with the same query lists. Unlike `GET`, which ignores
unknown query parameters, it rejects them with 400, so a mistyped filter never deletes extra books.

### Book fields

| Field            | Type    | Rules                                               |
|------------------|---------|-----------------------------------------------------|
| `name`           | string  | required, 1–255 chars                               |
| `author`         | string  | optional, 1–255 chars                               |
| `genre`          | string  | required, 1–255 chars                               |
| `targetAudience` | string  | required: `adult` \| `youngAdult` \| `child`        |
| `recommendedAge` | integer | optional, 0–18; allowed only for `child` books      |
| `isInLibrary`    | boolean | always present; `false` if not sent                 |
| `isRead`         | boolean | always present; `false` if not sent                 |

Errors use `{ "error": { "message": "...", "details": ["..."] } }`.

| Status | When                                                                          |
|--------|-------------------------------------------------------------------------------|
| 400    | Invalid payload, query or `id` format; malformed JSON or URL                  |
| 404    | No such book or route                                                         |
| 413    | Request body too large (over 100 KB)                                          |
| 415    | Unsupported content encoding or charset                                       |

With PATCH, changing `targetAudience` away from `child` drops `recommendedAge` automatically.

## Architecture

```
src/
  server.js           entry point (starts HTTP server)
  app.js              builds the Express app from injected dependencies
  container.js        composition root — wires concrete implementations
  config/             configuration from environment
  constants/          shared enums (TargetAudience)
  errors/             AppError hierarchy (NotFoundError, ValidationError)
  middleware/         404 and central error handler
  modules/books/
    book.routes.js      URL → controller mapping
    book.controller.js  HTTP in/out only
    book.service.js     business rules
    book.builder.js     fluent BookBuilder — assembles book data, validates on build()
    book.validator.js   payload validation rules
    book.mapper.js      storage entity → API response
    repositories/       BookRepository contract + in-memory implementation
```

Each layer depends only on the one below it, through constructor injection.
To add a database, implement `BookRepository` (e.g. `MongoBookRepository`)
and pass it in `container.js` — services, controllers and routes stay unchanged.

## Templates to add

All fields:
{
"name": "Matilda",
"author": "Roald Dahl",
"genre": "Fantasy",
"targetAudience": "child",
"recommendedAge": 8,
"isInLibrary": true,
"isRead": false
}

Required fields only:
{
"name": "Bibliya",
"genre": "Fiction",
"targetAudience": "adult"
}
