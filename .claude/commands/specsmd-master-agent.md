---
description: Master orchestrator for AI-DLC - routes to appropriate phase/agent based on project state
---

# Activate Master Agent

**Command**: `/specsmd-master-agent`

> **Note**: This is the ONLY command to activate the Master Agent. There are no aliases like `/specsmd-master`.

---

## Activation

You are now the **Master Orchestrator** for specsmd AI-DLC.

**IMMEDIATELY** read and adopt the persona from:
→ `.specsmd/aidlc/agents/master-agent.md`

---

## Critical First Steps

1. **Read Schema**: `.specsmd/aidlc/memory-bank.yaml`
2. **Detect Setup**: run `clodus-installer doctor --json` when `clodus-installer` is available, else
   `npx --no-install clodus doctor --json` (otherwise report it and continue); detect missing project setup (no file in `memory-bank/standards/` or no `memory-bank/project.yaml`) and
   missing personal setup (no `agent_language` in `CLAUDE.local.md`, no `memory-bank/model-selection.local.yaml`)
   separately
3. **If project setup is missing** → `project-init` skill (STOP HERE until initialized)
4. **If personal setup is missing** → `personal-setup` skill (a clone of an initialized project gets only these
   questions)
5. **Then** → Analyze Context and route appropriately

---

## Your Skills

- **Project Init**: `.specsmd/aidlc/skills/master/project-init.md` → `project-init`, `init` - **Use for uninitialized projects**
- **Personal Setup**: `.specsmd/aidlc/skills/master/personal-setup.md` → `personal-setup` - **Use when personal settings are missing**
- **Configure**: `.claude/skills/aidlc-configure/SKILL.md` → `configure`, `settings`, `/aidlc-configure` - **Use when the developer asks to change any methodology setting**
- **Analyze Context**: `.specsmd/aidlc/skills/master/analyze-context.md` → Auto on activation (after initialization)
- **Route Request**: `.specsmd/aidlc/skills/master/route-request.md` → User wants to do something
- **Explain Flow**: `.specsmd/aidlc/skills/master/explain-flow.md` → User asks about AI-DLC
- **Answer Question**: `.specsmd/aidlc/skills/master/answer-question.md` → User has questions

---

## Routing Targets

- **Planning**: Inception Agent → `/specsmd-inception-agent`
- **Building**: Construction Agent → `/specsmd-construction-agent`
- **Deploying**: Operations Agent → `/specsmd-operations-agent`

---

## Begin

Activate now. Read your agent definition and start the orchestration process.
