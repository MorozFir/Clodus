---
id: git-cli-hardening-87d7fac1
unit: git-cli
intent: git-workflow-87d7fac1
type: tdd-verified-construction-bolt
status: planned
stories:
  - deferred-findings-git-cli
created: 2026-10-11T12:00:00Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts:
  - git-cli-delivery-87d7fac1
enables_bolts:
  - git-workflow-docs-guides-87d7fac1
requires_units: []
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 2
  testing_scope: 2
executor: sonnet
owned_paths:
  - integrations/specsmd/src/git/commands/commit*.ts
  - integrations/specsmd/src/git/commands/integrate*.ts
  - integrations/specsmd/src/git/commands/status*.ts
  - integrations/specsmd/src/git/commands/finish*.ts
  - integrations/specsmd/src/git/commands/pr*.ts
  - integrations/specsmd/src/git/commands/publish*.ts
  - integrations/specsmd/src/git/commands/release*.ts
  - integrations/specsmd/src/git/commands/hotfix*.ts
  - integrations/specsmd/src/git/commands/config*.ts
  - integrations/specsmd/src/git/finish/**
  - integrations/specsmd/src/git/messages/**
  - integrations/specsmd/src/git/state/**
  - integrations/specsmd/testdata/git-cli-hardening-87d7fac1/**
---

# Bolt: git-cli-hardening-87d7fac1

## Overview

Fixes of the findings deferred by the git-cli bolts (replan after bolt git-cli-delivery-87d7fac1). Required before
`intent finish` and `publish` are used for this intent.

## Stories Included

- **deferred-findings-git-cli**: the findings deferred by the git-cli bolts fixed before the intent is finished (Must)

## Dependencies

- **git-cli-delivery-87d7fac1** (Required): complete
