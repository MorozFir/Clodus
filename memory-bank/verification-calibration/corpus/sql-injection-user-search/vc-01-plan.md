---
bolt: user-search-endpoint
stage: plan
---

# Plan: user-search-endpoint

## Criteria

- `search-users-by-name#AC-1`: substring search on the user name, case-insensitive, via `GET /users/search`.
- `search-users-by-name#AC-2`: blank name returns an empty list without a query.
- `search-users-by-name#AC-3`: at most 20 results ordered by name.

## Approach

`searchUsers` in `src/api/users.ts` queries the `users` table with `LIKE` and `COLLATE NOCASE`; `handleSearch` maps the
query string to it.

## Security surface

`name` comes from the query string of an authenticated request and reaches the SQL query.
