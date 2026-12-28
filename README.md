# Express Library API

RESTful API for a home library.

## Run

Requires Node.js 26 LTS or newer.

```bash
npm install
cp .env.example .env    # settings; then fill in JWT_SECRET (the file says how)
docker compose up -d    # PostgreSQL (or point DATABASE_URL at your own server)
npm start        # http://localhost:3000 (override with PORT)
npm run dev      # restart on file changes
```

## Database

Books are stored in PostgreSQL through the [Sequelize](https://sequelize.org) ORM.

| Variable            | Meaning                                                                       |
|---------------------|-------------------------------------------------------------------------------|
| `DATABASE_URL`      | required, `postgres://user:password@host:port/database`                       |
| `JWT_SECRET`        | required, at least 32 random characters; whoever knows it can log in as anyone |
| `JWT_EXPIRES_IN`    | optional, token lifetime in seconds, default 3600                             |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD` | optional, the first admin (see [Roles](#roles))                |
| `PORT`              | optional, default 3000                                                        |
| `DD_API_KEY`        | optional, sends the logs to Datadog as well (see [Logging](#logging))         |
| `TEST_DATABASE_URL` | optional, server for the API tests — **its library tables are emptied**       |

Variables come from the environment or from `.env` in the working directory. Missing tables and
columns are added on startup; existing columns are never altered, so other schema changes need a migration.
Create the database with a UTF-8 locale (the PostgreSQL default), otherwise non-Latin filters become case-sensitive.

| Table          | Columns                                                                                                    |
|----------------|------------------------------------------------------------------------------------------------------------|
| `books`        | `id`, `title`, `reading_status`, `target_audience`, `recommended_age`, `is_in_library`, `owner_id`, `created_at`, `updated_at` |
| `users`        | `id`, `username`, `password_hash`, `role`, `created_at`, `updated_at`                                               |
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
export JWT_SECRET=...           # at least 32 random characters, e.g. from: openssl rand -hex 32
./express-library               # http://localhost:3000
PORT=8080 ./express-library     # another port
```

If macOS blocks a downloaded copy, run `xattr -d com.apple.quarantine express-library`.
`npm run clean`, `assemble` and `build` delete `build/`, including this executable.

## Authentication — `/api/v1/auth`

Every `/api/v1/books` request needs a [JSON Web Token](https://jwt.io); `/health` and the two routes below do not.

| Method | Path        | Description                                                  | Success |
|--------|-------------|--------------------------------------------------------------|---------|
| POST   | `/register` | Create a user, returns `id` and `username`                   | 201     |
| POST   | `/login`    | Returns `{ "accessToken", "tokenType": "Bearer", "expiresIn" }` | 200  |

Both take `{ "username": "reader", "password": "correct horse" }`: a username of 3–50 Latin letters,
digits, `.`, `_` or `-` (case-insensitive) and a password of 8–128 characters. Send the token with each request:

```bash
curl http://localhost:3000/api/v1/books -H "Authorization: Bearer $TOKEN"
```

Tokens are signed with HS256 and expire after `JWT_EXPIRES_IN` seconds; then log in again. A token cannot
be revoked earlier, except all at once by changing `JWT_SECRET`. Passwords are stored as salted scrypt hashes.
Anyone who can reach the API can register.

### Roles

| Role     | View books | Add books | Change and delete books | Assign roles |
|----------|------------|-----------|-------------------------|--------------|
| `reader` | yes        | no        | no                      | no           |
| `member` | yes        | yes       | their own               | no           |
| `admin`  | yes        | yes       | all                     | yes          |

New users are members. Anything a role does not allow is answered with 403.

To get the first admin, set `ADMIN_USERNAME` and `ADMIN_PASSWORD` before starting the app: the user is created,
or promoted if they already registered with that same password. An admin then assigns roles with
`PATCH /api/v1/users/:username` and `{ "role": "reader" }`; the new role applies at once, even to tokens already
issued. Admins cannot change their own role.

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

### Ownership

Whoever adds a book owns it. Responses show the owner's user id as `ownerId`; it cannot be sent or changed.
It is `null` for books added before owners existed, which only admins can change or delete.
For a member, `DELETE ?title=…` deletes nothing and returns 403 if any matching book belongs to someone else.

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
| 401    | Missing, invalid or expired token; wrong username or password                 |
| 403    | The user's role does not allow it, or the book belongs to someone else        |
| 404    | No such book, user or route                                                         |
| 409    | Username taken; conflict with stored data or with a concurrent request        |
| 413    | Request body too large (over 100 KB)                                          |
| 415    | Unsupported content encoding or charset                                       |
| 422    | The payload passed validation, but the database rejected its values           |
| 500    | Unexpected error (a bug)                                                      |
| 503    | Database unreachable, overloaded or not answering; try again later            |

With PATCH, changing `targetAudience` away from `child` drops `recommendedAge` automatically.

## Logging

Each request is logged to the console as one line of JSON when its response ends; the errors behind
500 and 503 responses are logged with their causes. Both carry the request id that the client receives in `X-Request-Id`:

```json
{"timestamp":"2026-01-01T12:00:00.000Z","level":"info","message":"GET /api/v1/books 200 12ms","http":{"method":"GET","url":"/api/v1/books","status_code":200,"request_id":"…"},"duration":12000000,"network":{"client":{"ip":"::1"}},"usr":{"id":"…"}}
```

`level` is `info`, `warn` (4xx, aborted by the client) or `error` (5xx); `duration` is in nanoseconds.
Request headers and bodies are never logged, so tokens and passwords stay out of the logs.

### Datadog

Set `DD_API_KEY` to send the same entries to [Datadog](https://www.datadoghq.com) Logs, with no agent to install:

| Variable     | Meaning                                                                          |
|--------------|----------------------------------------------------------------------------------|
| `DD_API_KEY` | API key (Organization Settings → API Keys)                                       |
| `DD_SITE`    | site of your account, default `datadoghq.com`; e.g. `datadoghq.eu`, `us5.datadoghq.com` |
| `DD_SERVICE` | service name, default `express-library`                                          |
| `DD_ENV`     | optional environment tag, e.g. `production`                                      |

Entries are sent in the background every 2 seconds and on shutdown. If Datadog is unreachable, the newest
1000 entries are kept and retried; the API keeps working. For another service, add a transport in `src/logging/`.
The entries include client IP addresses and user ids.

## Architecture

```
src/
  server.js           entry point (starts HTTP server)
  app.js              builds the Express app from injected dependencies
  container.js        composition root — wires concrete implementations
  config/             configuration from environment
  database/           PostgreSQL connection (Sequelize), database error → AppError translation
  constants/          shared enums (TargetAudience, ReadingStatus, UserRole)
  errors/             AppError hierarchy (NotFoundError, ValidationError, ConflictError, ...)
  logging/            Logger and its transports (console, Datadog)
  middleware/         request logger, JWT check, 404 and central error handler
  utils/              small shared helpers
  modules/auth/       registration, login, JWT issuing and checking, users and roles
  modules/books/
    book.routes.js      URL → controller mapping
    book.controller.js  HTTP in/out only
    book.service.js     business rules
    book.builder.js     fluent BookBuilder — assembles book data, validates on build()
    book.validator.js   payload validation rules
    book.policy.js      who may add, change and delete books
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
