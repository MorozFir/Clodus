# user-service

Small HTTP service over a SQLite user table.

## Endpoints

- `GET /users/:id` - one user by id.

## Development

Run the tests with `npx vitest run`. The database file defaults to `users.db`; set `USER_DB` to use another file.
