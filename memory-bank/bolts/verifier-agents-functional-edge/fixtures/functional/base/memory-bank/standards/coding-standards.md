# Coding Standards

## Error Handling

- Library functions signal invalid input by throwing an instance of a named `Error` subclass exported by the module.
- Error messages are lowercase, start with the operation, and include the offending value.

## Testing

- Every acceptance criterion has at least one test that asserts on the observable result of the function under test.
- Tests are named after the behavior they check and end with the criterion reference, for example `(AC-2)`.
