# Development validation policy

Scope: all development sessions and worktrees of the project.

- Finish one coherent change batch before validation. During implementation use the smallest relevant static check or targeted test.
- Reuse passing results while their source, tests, dependencies, tools and configuration are unchanged; record what was compared.
- After a failure, fix all known defects first and repeat only failed or invalidated checks.
- Run the full suite once at the final verification or integration boundary. Required gates are not skipped.
- Documentation-only changes need diff, consistency and link checks, not runtime tests.
- Record exact commands, results, reused evidence and unrun checks.
