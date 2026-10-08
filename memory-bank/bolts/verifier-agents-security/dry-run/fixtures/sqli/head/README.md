# user-service

Small HTTP service over a SQLite user table.

## Endpoints

- `GET /users/:id` - one user by id.
- `GET /users?email=<fragment>` - users whose email contains the fragment.
