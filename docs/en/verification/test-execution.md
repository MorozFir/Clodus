# Development validation cadence

Complete a coherent change batch before validation. During development, select checks for the affected behavior. Run the required full suite after the final batch is ready at its verification or integration boundary.

| Change | Development validation |
|---|---|
| Documentation or instructions without executable behavior changes | Review the diff, mirrored content, references and formatting as needed |
| Local source change | Run the relevant existing test or focused static check after the batch |
| Shared interface, configuration, dependency or test harness | Consolidate static checks, then run one representative pilot before expanding coverage |
| Failed check | Diagnose retained evidence, fix known related defects together, then rerun failed or invalidated checks |

Reuse passing results while their relevant inputs, tools, dependencies, configuration and execution context remain valid. Reference the original evidence and compared identities. A session restart, handoff or receipt-only edit does not by itself require another run. A changed namespace or dependency may invalidate reuse. Historical evidence must not be presented as a fresh run.

Do not repeat a successful full build, installation or suite after each small edit. Group independent static diagnostics into one batch. Broaden checks when changed dependencies or observed failures justify it. Before expensive fixture runs, review the selected cases and setup/copy/hash cost; avoid unrelated repository-wide work. Immutable setup may be reused only where isolation and freshness rules permit it.

Required TDD red, green, locked-test integrity, stability, coverage, integration checks, checkpoints, resource controls and attempt budgets remain in force. A final relevant change requires appropriate revalidation. Reversible low-impact edits do not need new tests that merely mirror the edit. No existing test or gate is removed by this policy.

Each task handoff records the change batch, selected checks and rationale, reusable evidence with input identities, unrun checks, and the condition requiring broader or final validation. Report file, fixture, case, assertion and filtered-row counts separately. Preserve the original failure separately from reporting or cleanup failures.
