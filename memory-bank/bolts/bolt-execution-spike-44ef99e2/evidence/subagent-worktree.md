# Evidence: subagent-worktree

- **Question**: For two background subagents spawned at the same time with `isolation: "worktree"`: worktree path,
  branch name, base commit, whether the caller can choose branch or base, whether they run concurrently, and what
  remains after each returns with and without changes.
- **Answer**: **partial** — isolation and concurrency work, but the caller controls neither branch nor base.
  - Path `<main repository root>/.claude/worktrees/agent-<agentId>`, branch `worktree-agent-<agentId>`.
    The main repository root is the main checkout (`/home/morozfir/orca/Clodus`), **not** the coordinator's worktree.
  - Base: `origin/<default-branch>` (here `01307ce`, `main`), **not** the coordinator's `HEAD` (`45337f1` of the bolt
    branch). The only control is the setting `worktree.baseRef: "fresh" | "head"` (C4.4–C4.6, C4.20); a branch name or
    an arbitrary base cannot be passed by the caller (C4.6). The branch name is derived from the agent id.
  - Concurrency: yes (overlapping timestamps below).
  - Cleanup: no changes -> worktree and branch removed when the subagent returns; changes (a commit) -> worktree and
    branch stay (unlocked) until the periodic sweep (`cleanupPeriodDays`, C4.10, C4.23); while running the worktree is
    `locked`. A subagent killed with its session leaves the worktree `locked` (see `subagent-lifetime.md`).
- **Client version**: 2.1.303.
- **Mode**: background, interactive coordinator (this session, in the bolt worktree
  `/home/morozfir/orca/workspaces/Clodus/feature-parallelisation-construction-bolt-execution-spike-parallelisation-44ef99e2`, HEAD `45337f1`).

## Experiment (2026-10-19 18:37Z)

Before: `git rev-parse HEAD` -> `45337f11eda9…`; `git rev-parse main origin/main origin/HEAD` -> `01307ce…` (all three);
`git symbolic-ref refs/remotes/origin/HEAD` -> `refs/remotes/origin/main`; no `worktree-*` branches.

Three calls in one message, each `Agent(subagent_type="general-purpose", model="haiku", run_in_background=true, isolation="worktree", …)`:

- A: `pwd; git rev-parse --show-toplevel; git branch --show-current; git rev-parse HEAD` / `sleep 20` /
  `echo probe-a > probe-a.txt && git add probe-a.txt && git commit -q -m "chore(probe): add probe-a file"` / `git worktree list`
- B: the same with `probe-b`
- C: no changes: `pwd; git branch --show-current; git rev-parse HEAD; git status --short | wc -l`

Results (verbatim from the notifications):

```
A step 1: 18:37:34.877857935
          /home/morozfir/orca/Clodus/.claude/worktrees/agent-a1a45c24206f23214
          worktree-agent-a1a45c24206f23214
          01307ce00a9ce566ebc9b75c8eb4bdb99cb08d94
          01307ce Initial commit
A step 2: 18:37:56.264401391
A step 3: 08a3177 chore(probe): add probe-a file
B step 1: 18:37:37.089383466
          /home/morozfir/orca/Clodus/.claude/worktrees/agent-a23cae9a5a2968e88
          worktree-agent-a23cae9a5a2968e88
          01307ce00a9ce566ebc9b75c8eb4bdb99cb08d94
B step 2: 18:37:58.180231957
B step 3: 0b62ae8 chore(probe): add probe-b file
C:        /home/morozfir/orca/Clodus/.claude/worktrees/agent-a04f37a96e04a7aa8
          worktree-agent-a04f37a96e04a7aa8
          01307ce00a9ce566ebc9b75c8eb4bdb99cb08d94
          0
```

A ran 18:37:34–18:37:56, B 18:37:37–18:37:58: concurrent. The notifications of A and B carry
`<worktree><worktreePath>/home/morozfir/orca/Clodus/.claude/worktrees/agent-a1a45c24206f23214</worktreePath><worktreeBranch>worktree-agent-a1a45c24206f23214</worktreeBranch></worktree>`
(and the same for B); C's notification has no `<worktree>` element.

`git worktree list` while A and B ran (18:37:54, after C returned):

```
/home/morozfir/orca/Clodus/.claude/worktrees/agent-a1a45c24206f23214  01307ce [worktree-agent-a1a45c24206f23214] locked
/home/morozfir/orca/Clodus/.claude/worktrees/agent-a23cae9a5a2968e88  01307ce [worktree-agent-a23cae9a5a2968e88] locked
```

(no entry for C; `git branch --list 'worktree-*'` showed only A and B). After both returned (18:39:04):

```
/home/morozfir/orca/Clodus/.claude/worktrees/agent-a1a45c24206f23214  08a3177 [worktree-agent-a1a45c24206f23214]
/home/morozfir/orca/Clodus/.claude/worktrees/agent-a23cae9a5a2968e88  0b62ae8 [worktree-agent-a23cae9a5a2968e88]
+ worktree-agent-a1a45c24206f23214 08a3177 chore(probe): add probe-a file
+ worktree-agent-a23cae9a5a2968e88 0b62ae8 chore(probe): add probe-b file
```

Cleanup by hand afterwards: `git worktree remove --force` of both and `git branch -D` of both branches.

## Documentation

`docs-claude-code.md` Q4: C4.8 ("branched by default from your default branch rather than the parent session's
`HEAD`"), C4.5 (`"fresh"`: from `origin/<default-branch>`), C4.6 ("You can't set `worktree.baseRef` to a branch
name."), C4.9/C4.10 (no changes -> removed; changes -> stays until the periodic sweep), C4.16 (`WorktreeCreate` hook
replaces the git logic and returns the path). Experiment and documentation agree.

## Consequence for the runner

`isolation: "worktree"` cannot host an AI-DLC bolt: the bolt needs its own branch from the topic branch
(`base_commit` of the gate), a known branch name (`bolt/<bolt-id>`), and a path under the runner's control. The
subagent backend therefore creates the bolt worktree itself (`git worktree add -b bolt/<bolt-id> <path> <topic HEAD>`,
as `aidlc-git bolt start` does today) and spawns the subagent **without** `isolation`, with the prompt naming the
worktree path as its working directory. Alternatives with residual risk: `worktree.baseRef: "head"` bases on "local
`HEAD`" (C4.20) — not verified whether that is the coordinator worktree's `HEAD` or the main checkout's — and still
gives no branch name; a `WorktreeCreate` hook would apply to every worktree of the session.

Open risk for the runner bolt (not verified here): a subagent without `isolation` keeps the coordinator's session
`cwd`; the Bash tool resets its working directory to the project directory after a `cd` outside it (observed in this
session: "Shell cwd was reset to …"), and hook input `cwd` / `CLAUDE_PROJECT_DIR` name the coordinator's worktree, so
`aidlc-hook` would resolve the coordinator's root, not the bolt worktree. Every Bash call of such a subagent must
start with `cd <bolt worktree> &&`, and the hook root resolution for subagent bolts must be tested in
`bolt-execution-runner-44ef99e2`.
