# Coding Standards

## Languages

- Go 1.22 for services under `internal/`; TypeScript (strict, ES2022, Node 20) for packages under `src/`.

## Naming

- Go: exported identifiers PascalCase, unexported camelCase, files snake_case, tests `TestUnit_Scenario`.
- TypeScript: functions and variables camelCase, types PascalCase, constants UPPER_SNAKE, files kebab-case,
  tests `*.test.ts`.

## Comments

- Exported functions and types have a doc comment: English line first, Russian line second.

## Error Handling

- Go: return errors; wrap with context: `fmt.Errorf("read page %s: %w", name, err)`; lowercase, no trailing
  punctuation, no "failed to". Never discard an error with `_`.
- TypeScript: throw typed `Error` subclasses with `cause`; `try/catch` only at boundaries (HTTP handlers, CLI).
- Handle-or-return: never both log and return the same error. Boundaries log.
- No silent fallbacks: a failure is returned or thrown, or the fallback is required by a story and logged at `warn`.

## Concurrency

- Types documented as safe for concurrent use protect shared state with `sync.Mutex`/`sync.RWMutex` (Go).

## Testing

- Go: table-driven tests with the standard `testing` package. TypeScript: `vitest`.
- Tests observe the behavior named by an acceptance criterion; one test per criterion at least.
- Tests are hermetic: no network, temporary directories only.
