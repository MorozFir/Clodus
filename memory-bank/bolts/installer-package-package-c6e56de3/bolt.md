---
id: installer-package-package-c6e56de3
unit: installer-package
intent: toolkit-installer-c6e56de3
type: tdd-verified-construction-bolt
status: complete
stories:
  - package-layout
  - template-manifest
created: 2026-12-16T13:40:00.000Z
started: 2026-12-16T14:08:03.000Z
completed: "2026-12-16T20:10:00Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-12-16T14:15:00.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-12-16T14:40:00.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-12-16T15:25:00.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-12-16T15:44:00.000Z
    artifact: review-findings.md
requires_bolts: []
enables_bolts:
  - installer-docs-guide-c6e56de3
  - project-scope-project-c6e56de3
  - system-scope-system-c6e56de3
owned_paths:
  - package.json
  - package-lock.json
  - integrations/installer/package.json
  - integrations/installer/tsconfig*.json
  - integrations/installer/src/cli/**
  - integrations/installer/src/templates/**
  - integrations/installer/test/cli/**
  - vitest.config.ts
  - .gitignore
  - integrations/installer/vitest.config.ts
  - integrations/installer/eslint.config.js
requires_units: []
blocks: false
verification:
  roles:
    - security
    - functional
  roles_selected_by: Egor Morozov
  profile: ts
  timeouts:
    command_ms: 1800000
  production_globs:
    - integrations/specsmd/src/**/*.ts
    - integrations/installer/src/**/*.ts
    - integrations/installer/src/templates/**
    - integrations/installer/package.json
    - integrations/installer/tsconfig*.json
    - integrations/installer/eslint.config.js
    - package.json
    - package-lock.json
    - .gitignore
  test_globs:
    - integrations/specsmd/**/*.test.ts
    - integrations/specsmd/testdata/**
    - integrations/specsmd/**/test-helpers.*
    - integrations/specsmd/test/**
    - integrations/specsmd/vitest.config.*
    - integrations/installer/test/**
    - integrations/installer/vitest.config.*
    - vitest.config.ts
  stub_files:
    - integrations/installer/package.json
    - integrations/installer/tsconfig.json
    - integrations/installer/tsconfig.build.json
    - integrations/installer/src/cli/main.ts
    - integrations/installer/src/cli/manifest.ts
    - integrations/installer/src/cli/version.ts
    - integrations/installer/src/cli/build.ts
    - package.json
  profiles:
    ts:
      commands:
        build:
          - npm
          - run
          - build
          - "--workspaces"
        typecheck:
          - npm
          - run
          - typecheck
          - "--workspaces"
        lint:
          - npm
          - run
          - lint
          - "--workspaces"
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/installer-package-package-c6e56de3
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-installer-package-package-c6e56de3
  base_commit: a0b474ffd3f52bff4f88f3a4007420596cbec420
---

# Bolt: installer-package-package-c6e56de3

## Objective

npm package `clodus` with the Node front end `clodus`, the built `aidlc-*` tools and the project template set described by a template manifest.

## Stories

- package-layout
- template-manifest
