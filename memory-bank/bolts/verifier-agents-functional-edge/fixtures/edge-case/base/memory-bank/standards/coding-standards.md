# Coding Standards

## Linting

- `eslint` with `no-unused-vars` and `no-unused-imports` runs in the lint step of every build; lint findings fail the build.

## Error Handling

- Invalid input is rejected with a named `Error` subclass exported by the module, never with a built-in `TypeError`
  thrown by accident.
- Errors are not swallowed: a function either handles an error completely or lets it propagate with context.
