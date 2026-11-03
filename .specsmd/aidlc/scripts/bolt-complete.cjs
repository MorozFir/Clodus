#!/usr/bin/env node

/**
 * specsmd Bolt Completion Script
 *
 * Called from bolt-start.md skill when a bolt completes.
 * Updates bolt status, stories, and cascades to unit/intent status.
 *
 * ═══════════════════════════════════════════════════════════════════════════════
 * EXECUTION FLOW
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * This script performs a deterministic cascade of status updates when a bolt
 * completes. It replaces manual multi-step LLM operations that were prone
 * to being skipped due to "Lost in the Middle" effect.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │                              STATUS CASCADE                               │
 * │                                                                          │
 * │  Bolt Complete ──→ Stories Complete ──→ Unit Complete ──→ Intent Complete │
 * │        │                  │                   │                     │        │
 * │        ▼                  ▼                   ▼                     ▼        │
 * │   bolt.md          story/*.md       unit-brief.md      requirements.md   │
 * │   status:          status:           status:            status:          │
 * │   complete         complete          complete           complete         │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │                            STEP-BY-STEP                                  │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * Step 1: READ BOLT FILE
 *   ┌─────────────────────────────────────────────────────────────────────┐
 *   │ Input:  bolt-id (e.g., "analytics-tracker-events-87d7fac1")   │
 *   │ Output: Bolt object with id, unit, intent, stories array           │
 *   │                                                                  │
 *   │ - Scans memory-bank/bolts/ for matching directory                 │
 *   │ - Reads bolt.md frontmatter                                       │
 *   │ - Extracts: intent, unit, stories, current_status                │
 *   └─────────────────────────────────────────────────────────────────────┘
 *
 * Step 2: UPDATE BOLT STATUS
 *   ┌─────────────────────────────────────────────────────────────────────┐
 *   │ Action: Update bolt.md frontmatter                                │
 *   │                                                                  │
 *   │   status: in-progress → complete                                  │
 *   │   completed: {ISO-8601-timestamp}                                 │
 *   │   current_stage: null                                            │
 *   │   stages_completed: [adds final stage if not present]            │
 *   └─────────────────────────────────────────────────────────────────────┘
 *
 * Step 3: UPDATE ALL STORIES
 *   ┌─────────────────────────────────────────────────────────────────────┐
 *   │ For each story in bolt.stories array:                             │
 *   │                                                                  │
 *   │ 1. Find story file (fuzzy matching)    │
 *   │ 2. Read story frontmatter                                         │
 *   │ 3. If not complete:                                              │
 *   │      status: {current} → complete                                 │
 *   │      implemented: false → true                                    │
 *   │                                                                  │
 *   │ Story search strategy:                                           │
 *   │ - Direct path: {intent}/units/{unit}/stories/{story}.md          │
 *   │ - Fuzzy match: filename starts with {story}-                    │
 *   └─────────────────────────────────────────────────────────────────────┘
 *
 * Step 4: UPDATE UNIT STATUS
 *   ┌─────────────────────────────────────────────────────────────────────┐
 *   │ Action: Check ALL bolts for this unit, update if all complete     │
 *   │                                                                  │
 *   │ 1. Scan memory-bank/bolts/ for bolts with matching unit         │
 *   │ 2. Check if ALL bolts have status: complete                     │
 *   │ 3. If yes, update unit-brief.md:                                │
 *   │      status: {current} → complete                                 │
 *   │                                                                  │
 *   │ Note: Unit path = {intent}/units/{unit}/unit-brief.md            │
 *   │       Unit directory name equals the unit slug                   │
 *   └─────────────────────────────────────────────────────────────────────┘
 *
 * Step 5: UPDATE INTENT STATUS
 *   ┌─────────────────────────────────────────────────────────────────────┐
 *   │ Action: Check ALL units for this intent, update if all complete  │
 *   │                                                                  │
 *   │ 1. Scan {intent}/units/ for all unit directories                │
 *   │ 2. Read each unit-brief.md status                               │
 *   │ 3. If ALL units have status: complete:                           │
 *   │      Update requirements.md:                                      │
 *   │      status: {current} → complete                                 │
 *   │                                                                  │
 *   │ Note: Intent path = {intent}/requirements.md                     │
 *   └─────────────────────────────────────────────────────────────────────┘
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │                          FILE STRUCTURE                                │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 *   memory-bank/
 *   ├── bolts/
 *   │   └── {unit-slug}-{bolt-slug}/
 *   │       └── bolt.md              ← Updated: status, completed
 *   ├── intents/
 *   │   └── {intent}/
 *   │       ├── requirements.md       ← Updated: status (if all units complete)
 *   │       └── units/
 *   │           └── {unit}/
 *   │               ├── unit-brief.md  ← Updated: status (if all bolts complete)
 *   │               └── stories/
 *   │                   ├── {story}.md  ← Updated: status, implemented
 *   │                   └── ...
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │                              USAGE                                       │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 *   From agent skill (bolt-start.md Step 10):
 *
 *     node .specsmd/aidlc/scripts/bolt-complete.cjs analytics-tracker-events
 *
 *   With optional stage name:
 *
 *     node .specsmd/aidlc/scripts/bolt-complete.cjs analytics-tracker-events --last-stage test
 *
 *   With optional summary text of the git commit:
 *
 *     node .specsmd/aidlc/scripts/bolt-complete.cjs analytics-tracker-events-87d7fac1 --summary "<summary>"
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │                              GIT STEP                                    │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 *   EN: When bolt.md has a `git:` block with `branch`, after the status updates the script runs
 *       `aidlc-git commit --intent <intent> --bolt <bolt-id> --stage complete --summary <text>` in the bolt
 *       worktree, prints `aidlc-git commit exit <n>` and exits 1 if the call failed. It does not integrate the
 *       bolt branch: integration is done by the coordinator with `aidlc-run finish <bolt-id>`.
 *       The executable is AIDLC_GIT_BIN, else the work tree launcher integrations/specsmd/bin/aidlc-git, else
 *       `aidlc-git` on PATH; an AIDLC_GIT_BIN that names a launcher <root>/integrations/specsmd/bin/aidlc-git runs
 *       `node <root>/integrations/specsmd/dist/bin/aidlc-git.js` instead of the launcher, so the dist of the bolt
 *       worktree never runs. Arguments are passed as an argv array without a shell. A bolt without a `git:` block
 *       or without `branch` skips the call.
 *   RU: Когда в bolt.md есть блок `git:` с `branch`, после обновления статусов скрипт запускает
 *       `aidlc-git commit --intent <intent> --bolt <bolt-id> --stage complete --summary <text>` в worktree болта,
 *       печатает `aidlc-git commit exit <n>` и завершается с кодом 1, если вызов не удался. Ветку болта скрипт
 *       не интегрирует: интеграцию выполняет координатор командой `aidlc-run finish <bolt-id>`.
 *       Исполняемый файл: AIDLC_GIT_BIN, иначе launcher integrations/specsmd/bin/aidlc-git рабочего
 *       дерева, иначе `aidlc-git` из PATH; AIDLC_GIT_BIN, указывающий на лаунчер
 *       <root>/integrations/specsmd/bin/aidlc-git, запускает `node <root>/integrations/specsmd/dist/bin/aidlc-git.js`
 *       вместо лаунчера, поэтому dist worktree болта не запускается. Аргументы передаются массивом argv без
 *       оболочки. Болт без блока `git:` или без `branch` пропускает вызов.
 *
 * ═══════════════════════════════════════════════════════════════════════════════
 */

const fs = require('fs-extra');
const path = require('path');
const { spawnSync } = require('child_process');
const yaml = require('js-yaml');

// Theme colors for output
const colors = {
    reset: '\x1b[0m',
    green: '\x1b[32m',
    red: '\x1b[31m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    dim: '\x1b[90m',
    bright: '\x1b[1m'
};

// Memory bank paths (relative to project root)
const MEMORY_BANK_DIR = 'memory-bank';
const BOLTS_DIR = path.join(MEMORY_BANK_DIR, 'bolts');
const INTENTS_DIR = path.join(MEMORY_BANK_DIR, 'intents');
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Extract frontmatter from a markdown file
 */
function extractFrontmatter(content) {
    const match = content.match(/^---\n([\s\S]+?)\n---/);
    if (!match) return null;

    try {
        return yaml.load(match[1]);
    } catch (error) {
        console.error(`${colors.red}Error parsing YAML frontmatter:${colors.reset}`, error.message);
        return null;
    }
}

/**
 * Update frontmatter in a markdown file
 */
function updateFrontmatter(content, newFrontmatter) {
    const match = content.match(/^---\n([\s\S]+?)\n---/);
    if (!match) return null;

    const newYaml = yaml.dump(newFrontmatter, {
        lineWidth: -1,
        noRefs: true,
        quotingType: '"',
        forceQuotes: false,
        sortKeys: false
    }).trim();

    return `---\n${newYaml}\n---${content.slice(match[0].length)}`;
}

/**
 * Format timestamp as ISO 8601
 * Format: YYYY-MM-DDTHH:MM:SSZ (no milliseconds, per memory-bank.yaml convention)
 */
function getTimestamp() {
    const date = new Date();
    // Format to ISO 8601 without milliseconds
    return date.toISOString().replace(/\.\d+Z$/, 'Z');
}

/**
 * Read a bolt file and extract metadata
 */
async function readBolt(boltId) {
    const boltDir = boltId;

    const boltPath = path.join(BOLTS_DIR, boltDir, 'bolt.md');

    if (!await fs.pathExists(boltPath)) {
        throw new Error(`Bolt file not found: ${boltPath}`);
    }

    const content = await fs.readFile(boltPath, 'utf8');
    const frontmatter = extractFrontmatter(content);

    if (!frontmatter) {
        throw new Error(`Invalid bolt file (no frontmatter): ${boltPath}`);
    }

    return {
        id: frontmatter.id || boltDir.replace(/\/$/, ''),
        path: boltPath,
        dir: boltDir,
        content,
        frontmatter
    };
}

/**
 * Find a story file by ID
 * Tries multiple approaches to find the story file:
 * 1. Direct path with unit name
 * 2. Search all unit directories with prefix matching
 * 3. Fuzzy search by story ID pattern
 */
async function findStoryFile(intent, unit, storyId) {
    // Try with .md extension (direct path)
    let storyPath = path.join(INTENTS_DIR, intent, 'units', unit, 'stories', `${storyId}.md`);

    if (await fs.pathExists(storyPath)) {
        return storyPath;
    }

    // Try without extension if storyId already has it
    storyPath = path.join(INTENTS_DIR, intent, 'units', unit, 'stories', storyId);
    if (await fs.pathExists(storyPath)) {
        return storyPath;
    }

    // Search unit directories by exact unit name
    // Ищем каталоги юнитов по точному имени юнита
    const intentUnitsDir = path.join(INTENTS_DIR, intent, 'units');
    if (await fs.pathExists(intentUnitsDir)) {
        const unitDirs = await fs.readdir(intentUnitsDir).catch(() => []);

        for (const unitDir of unitDirs) {
            if (unitDir === unit) {
                storyPath = path.join(intentUnitsDir, unitDir, 'stories', `${storyId}.md`);
                if (await fs.pathExists(storyPath)) {
                    return storyPath;
                }

                // Also try fuzzy match - story ID might be embedded in filename
                const storiesDir = path.join(intentUnitsDir, unitDir, 'stories');
                if (await fs.pathExists(storiesDir)) {
                    const storyFiles = await fs.readdir(storiesDir).catch(() => []);

                    // Look for files that start with the story ID or contain it
                    for (const storyFile of storyFiles) {
                        const baseName = storyFile.replace('.md', '');
                        if (baseName === storyId || baseName.startsWith(`${storyId}-`)) {
                            return path.join(storiesDir, storyFile);
                        }
                    }
                }
            }
        }
    }

    return null;
}

/**
 * Update bolt file to complete status
 */
async function updateBoltStatus(bolt, lastStage) {
    const newFrontmatter = {
        ...bolt.frontmatter,
        status: 'complete',
        completed: getTimestamp(),
        current_stage: null
    };

    // Ensure stages_completed includes the final stage
    const stagesCompleted = bolt.frontmatter.stages_completed || [];
    if (lastStage && !stagesCompleted.find(s => s.name === lastStage)) {
        stagesCompleted.push({
            name: lastStage,
            completed: getTimestamp(),
            artifact: `completion-stage-${lastStage}.md`
        });
    }
    newFrontmatter.stages_completed = stagesCompleted;

    const newContent = updateFrontmatter(bolt.content, newFrontmatter);
    if (!newContent) {
        throw new Error('Failed to update bolt frontmatter');
    }

    await fs.writeFile(bolt.path, newContent, 'utf8');
    return newFrontmatter;
}

/**
 * Resolve the file of every story of the bolt
 * Разрешает файл каждой истории болта
 *
 * EN: Returns the resolved paths and the ids that have no file, without writing anything.
 * RU: Возвращает найденные пути и id без файла, ничего не записывая.
 */
async function resolveStoryFiles(bolt) {
    const stories = bolt.frontmatter.stories || [];
    const intent = bolt.frontmatter.intent;
    const unit = bolt.frontmatter.unit;
    const resolved = [];
    const missing = [];

    for (const storyId of stories) {
        const storyPath = await findStoryFile(intent, unit, storyId);
        if (storyPath) {
            resolved.push({ storyId, storyPath });
        } else {
            missing.push(storyId);
        }
    }

    return { resolved, missing };
}

/**
 * Update all stories in the bolt to complete status
 */
async function updateStories(resolved) {
    if (resolved.length === 0) {
        return { updated: 0, skipped: 0, errors: 0 };
    }

    const results = { updated: 0, skipped: 0, errors: 0, details: [] };

    for (const { storyId, storyPath } of resolved) {
        const content = await fs.readFile(storyPath, 'utf8');
        const frontmatter = extractFrontmatter(content);

        if (!frontmatter) {
            console.log(`  ${colors.red}✗${colors.reset} ${storyId} - ${colors.dim}Invalid frontmatter${colors.reset}`);
            results.errors++;
            results.details.push({ storyId, status: 'error', reason: 'Invalid frontmatter' });
            continue;
        }

        // Check if already complete
        if (frontmatter.status === 'complete' && frontmatter.implemented === true) {
            console.log(`  ${colors.dim}−${colors.reset} ${storyId} - ${colors.dim}Already complete${colors.reset}`);
            results.skipped++;
            results.details.push({ storyId, status: 'skipped', reason: 'Already complete' });
            continue;
        }

        // Update frontmatter
        const newFrontmatter = {
            ...frontmatter,
            status: 'complete',
            implemented: true
        };

        const newContent = updateFrontmatter(content, newFrontmatter);
        if (newContent) {
            await fs.writeFile(storyPath, newContent, 'utf8');
            const oldStatus = frontmatter.status || 'draft';
            console.log(`  ${colors.green}✓${colors.reset} ${storyId} - ${colors.dim}${oldStatus} → complete${colors.reset}`);
            results.updated++;
            results.details.push({ storyId, status: 'updated', from: oldStatus, to: 'complete' });
        } else {
            console.log(`  ${colors.red}✗${colors.reset} ${storyId} - ${colors.dim}Failed to update${colors.reset}`);
            results.errors++;
            results.details.push({ storyId, status: 'error', reason: 'Failed to update' });
        }
    }

    return results;
}

/**
 * Update unit status if all bolts are complete
 */
async function updateUnitStatus(bolt) {
    const unit = bolt.frontmatter.unit;
    const intent = bolt.frontmatter.intent;

    // Find all bolts for this unit
    const boltDirs = await fs.readdir(BOLTS_DIR).catch(() => []);
    const unitBolts = [];

    for (const boltDir of boltDirs) {
        const boltPath = path.join(BOLTS_DIR, boltDir, 'bolt.md');
        if (await fs.pathExists(boltPath)) {
            const content = await fs.readFile(boltPath, 'utf8');
            const frontmatter = extractFrontmatter(content);
            if (frontmatter && frontmatter.unit === unit) {
                unitBolts.push({
                    id: frontmatter.id || boltDir,
                    status: frontmatter.status
                });
            }
        }
    }

    const allComplete = unitBolts.every(b => b.status === 'complete');

    // Find unit brief
    const unitBriefPath = path.join(INTENTS_DIR, intent, 'units', unit, 'unit-brief.md');

    if (!await fs.pathExists(unitBriefPath)) {
        console.log(`\n${colors.dim}Unit brief not found, skipping unit status update${colors.reset}`);
        return { updated: false };
    }

    const unitBriefContent = await fs.readFile(unitBriefPath, 'utf8');
    const unitBriefFrontmatter = extractFrontmatter(unitBriefContent);

    if (!unitBriefFrontmatter) {
        console.log(`\n${colors.dim}Invalid unit brief frontmatter, skipping${colors.reset}`);
        return { updated: false };
    }

    const currentStatus = unitBriefFrontmatter.status || 'unknown';

    if (allComplete && currentStatus !== 'complete') {
        const newFrontmatter = {
            ...unitBriefFrontmatter,
            status: 'complete'
        };
        const newContent = updateFrontmatter(unitBriefContent, newFrontmatter);
        if (newContent) {
            await fs.writeFile(unitBriefPath, newContent, 'utf8');
            console.log(`\n${colors.green}✓${colors.reset} Unit status: ${currentStatus} → complete`);
            return { updated: true, from: currentStatus, to: 'complete' };
        }
    } else if (allComplete) {
        console.log(`\n${colors.dim}Unit status already complete${colors.reset}`);
    } else {
        const incompleteCount = unitBolts.filter(b => b.status !== 'complete').length;
        console.log(`\n${colors.dim}Unit has ${incompleteCount} incomplete bolt(s), status unchanged${colors.reset}`);
    }

    return { updated: false };
}

/**
 * Update intent status if all units are complete
 */
async function updateIntentStatus(bolt) {
    const intent = bolt.frontmatter.intent;

    // Find all units for this intent
    const intentPath = path.join(INTENTS_DIR, intent);
    const unitsDir = path.join(intentPath, 'units');

    if (!await fs.pathExists(unitsDir)) {
        console.log(`${colors.dim}No units directory found for intent${colors.reset}`);
        return { updated: false };
    }

    const unitDirs = await fs.readdir(unitsDir).catch(() => []);
    const allComplete = [];

    for (const unitDir of unitDirs) {
        const unitBriefPath = path.join(unitsDir, unitDir, 'unit-brief.md');
        if (await fs.pathExists(unitBriefPath)) {
            const content = await fs.readFile(unitBriefPath, 'utf8');
            const frontmatter = extractFrontmatter(content);
            if (frontmatter) {
                allComplete.push(frontmatter.status === 'complete');
            }
        }
    }

    const unitsAllComplete = allComplete.length > 0 && allComplete.every(Boolean);

    // Find requirements file
    const requirementsPath = path.join(intentPath, 'requirements.md');

    if (!await fs.pathExists(requirementsPath)) {
        console.log(`${colors.dim}Requirements file not found, skipping intent status update${colors.reset}`);
        return { updated: false };
    }

    const requirementsContent = await fs.readFile(requirementsPath, 'utf8');
    const requirementsFrontmatter = extractFrontmatter(requirementsContent);

    if (!requirementsFrontmatter) {
        console.log(`${colors.dim}Invalid requirements frontmatter, skipping${colors.reset}`);
        return { updated: false };
    }

    const currentStatus = requirementsFrontmatter.status || 'unknown';

    if (unitsAllComplete && currentStatus !== 'complete') {
        const newFrontmatter = {
            ...requirementsFrontmatter,
            status: 'complete'
        };
        const newContent = updateFrontmatter(requirementsContent, newFrontmatter);
        if (newContent) {
            await fs.writeFile(requirementsPath, newContent, 'utf8');
            console.log(`${colors.green}✓${colors.reset} Intent status: ${currentStatus} → complete`);
            return { updated: true, from: currentStatus, to: 'complete' };
        }
    } else if (unitsAllComplete) {
        console.log(`${colors.dim}Intent status already complete${colors.reset}`);
    } else {
        const incompleteCount = allComplete.filter(c => !c).length;
        console.log(`${colors.dim}Intent has ${incompleteCount} incomplete unit(s), status unchanged${colors.reset}`);
    }

    return { updated: false };
}

/**
 * Quote a value for the retry commands that are printed for the user
 * Экранирует значение для команд повтора, которые печатаются пользователю
 */
function shellQuote(value) {
    return `'${String(value).replace(/'/g, `'\\''`)}'`;
}

/**
 * Command of the `aidlc-git` dist beside a pinned launcher
 * Команда dist `aidlc-git` рядом с заданным лаунчером
 *
 * EN: When `bin` is a launcher named aidlc-git in <root>/integrations/specsmd/bin, returns
 *     [node, <root>/integrations/specsmd/dist/bin/aidlc-git.js]: the launcher selects the dist of its working
 *     directory, which is the bolt worktree, so it is bypassed. Any other value returns null.
 * RU: Если `bin` - лаунчер с именем aidlc-git в <root>/integrations/specsmd/bin, возвращает
 *     [node, <root>/integrations/specsmd/dist/bin/aidlc-git.js]: лаунчер выбирает dist своего рабочего каталога,
 *     то есть worktree болта, поэтому он обходится. Для любого другого значения возвращает null.
 */
function pinnedLauncherDist(bin) {
    const launcher = path.resolve(bin);
    const binDir = path.dirname(launcher);
    const packageDir = path.dirname(binDir);
    if (
        path.basename(launcher) !== 'aidlc-git' ||
        path.basename(binDir) !== 'bin' ||
        path.basename(packageDir) !== 'specsmd' ||
        path.basename(path.dirname(packageDir)) !== 'integrations'
    ) {
        return null;
    }
    return [process.execPath, path.join(packageDir, 'dist', 'bin', 'aidlc-git.js')];
}

/**
 * Choose the `aidlc-git` command for a directory
 * Выбирает команду `aidlc-git` для каталога
 *
 * EN: Returns the program and its leading arguments. AIDLC_GIT_BIN first: a launcher
 *     <root>/integrations/specsmd/bin/aidlc-git runs as `node <root>/integrations/specsmd/dist/bin/aidlc-git.js`
 *     (pinnedLauncherDist), any other value runs as given. Then the launcher integrations/specsmd/bin/aidlc-git of
 *     the work tree root of `cwd`, then `aidlc-git` on PATH.
 * RU: Возвращает программу и ее начальные аргументы. Сначала AIDLC_GIT_BIN: лаунчер
 *     <root>/integrations/specsmd/bin/aidlc-git запускается как `node <root>/integrations/specsmd/dist/bin/aidlc-git.js`
 *     (pinnedLauncherDist), любое другое значение запускается как задано. Затем launcher
 *     integrations/specsmd/bin/aidlc-git корня рабочего дерева `cwd`, затем `aidlc-git` из PATH.
 */
function gitCommand(cwd) {
    if (process.env.AIDLC_GIT_BIN) {
        return pinnedLauncherDist(process.env.AIDLC_GIT_BIN) || [process.env.AIDLC_GIT_BIN];
    }
    return [gitExecutable(cwd)];
}

/**
 * Choose the `aidlc-git` executable of the work tree of a directory
 * Выбирает исполняемый файл `aidlc-git` рабочего дерева каталога
 *
 * EN: The launcher integrations/specsmd/bin/aidlc-git of the work tree root of `cwd`, else `aidlc-git` on PATH.
 * RU: Launcher integrations/specsmd/bin/aidlc-git корня рабочего дерева `cwd`, иначе `aidlc-git` из PATH.
 */
function gitExecutable(cwd) {
    const top = spawnSync('git', ['rev-parse', '--show-toplevel'], { cwd, encoding: 'utf8', shell: false });
    if (top.status === 0) {
        const launcher = path.join(top.stdout.trim(), 'integrations', 'specsmd', 'bin', 'aidlc-git');
        if (fs.existsSync(launcher)) {
            return launcher;
        }
    }
    return 'aidlc-git';
}

/**
 * Run one `aidlc-git` call in a directory and report its exit code
 * Запускает один вызов `aidlc-git` в каталоге и сообщает его код выхода
 *
 * EN: The command comes from gitCommand; arguments are an argv array, no shell is involved.
 *     A call that cannot start counts as a failure.
 * RU: Команду выбирает gitCommand; аргументы - массив argv, оболочка не используется.
 *     Вызов, который не удалось запустить, считается неудачным.
 */
function runGit(label, args, cwd) {
    const [executable, ...leading] = gitCommand(cwd || process.cwd());
    const result = spawnSync(executable, [...leading, ...args], { stdio: 'inherit', shell: false, cwd });
    const code = typeof result.status === 'number' ? result.status : -1;
    if (result.error) {
        console.error(`${colors.red}Error:${colors.reset} cannot run ${executable}: ${result.error.message}`);
    }
    const color = code === 0 ? colors.green : colors.red;
    console.log(`${color}aidlc-git ${label} exit ${code}${colors.reset}`);
    return code;
}

/**
 * Commit the completion state when the bolt has a recorded branch
 * Коммитит состояние завершения, если у болта записана ветка
 *
 * EN: `commit` runs in the start directory (the bolt worktree). The bolt branch is integrated by the coordinator
 *     with `aidlc-run finish`. Returns null when the bolt has no `git:` block with `branch`, otherwise { ok }
 *     after printing the report and, on failure, the exact retry command. `boltId` is the validated folder id.
 * RU: `commit` запускается в стартовом каталоге (worktree болта). Ветку болта интегрирует координатор
 *     командой `aidlc-run finish`. Возвращает null, если у болта нет блока `git:` с `branch`, иначе { ok }
 *     после печати отчета и, при неудаче, точной команды повтора. `boltId` - проверенный id каталога.
 */
async function gitCompletion(bolt, boltId, summary) {
    const block = bolt.frontmatter.git;
    if (!block || typeof block.branch !== 'string' || block.branch === '') {
        return null;
    }

    const intent = bolt.frontmatter.intent;
    if (typeof intent !== 'string' || !SLUG.test(intent)) {
        console.error(`${colors.red}Error:${colors.reset} intent "${intent}" of the bolt is not a kebab-case slug; git step skipped`);
        return { ok: false };
    }

    const commitArgs = [
        'commit', '--intent', intent, '--bolt', boltId,
        '--stage', 'complete', '--summary', summary
    ];
    const retry = [];
    const quoted = args => ['aidlc-git', ...args].map(shellQuote).join(' ');

    const commit = runGit('commit', commitArgs, process.cwd());
    if (commit !== 0) {
        retry.push(quoted(commitArgs));
    }

    if (retry.length > 0) {
        console.log(`\n${colors.yellow}The bolt is complete in memory-bank, the git step is not. Run the missing commands:${colors.reset}`);
        for (const command of retry) {
            console.log(`  ${command}`);
        }
    }
    return { ok: retry.length === 0 };
}

/**
 * Validate bolt status before allowing completion
 *
 * Pre-flight checks to ensure:
 * - Bolt is in "in-progress" status (can't complete already-complete or not-started bolts)
 * - Bolt has not already been completed
 */
function validateBoltStatus(bolt) {
    const status = bolt.frontmatter.status || 'unknown';

    // Cannot complete a bolt that's already complete
    if (status === 'complete') {
        return { valid: false, reason: 'Bolt is already complete' };
    }

    // Bolt should be in-progress before completing
    if (status !== 'in-progress') {
        return { valid: false, reason: `Bolt status is "${status}", expected "in-progress"` };
    }

    return { valid: true };
}

/**
 * Main: Mark bolt as complete with all dependent updates
 */
async function boltMarkComplete(boltId, lastStage, summary) {
    console.log(`${colors.bright}${colors.blue}════════════════════════════════════════${colors.reset}`);
    console.log(`${colors.bright}${colors.blue}Bolt Completion: ${boltId}${colors.reset}`);
    console.log(`${colors.bright}${colors.blue}════════════════════════════════════════${colors.reset}\n`);

    try {
        // Step 1: Read bolt file
        const bolt = await readBolt(boltId);

        // Step 1.5: Validate bolt status before proceeding
        const validation = validateBoltStatus(bolt);
        if (!validation.valid) {
            console.error(`\n${colors.red}Error:${colors.reset} ${validation.reason}`);
            console.error(`${colors.dim}Use bolt-status command to check current state.${colors.reset}`);
            return 1;
        }

        console.log(`${colors.dim}Bolt: ${bolt.id}${colors.reset}`);
        console.log(`${colors.dim}Intent: ${bolt.frontmatter.intent}${colors.reset}`);
        console.log(`${colors.dim}Unit: ${bolt.frontmatter.unit}${colors.reset}`);
        console.log(`${colors.dim}Stories: ${(bolt.frontmatter.stories || []).length}${colors.reset}\n`);

        // Step 1.6: Resolve every story file before anything is written, so a rerun stays possible
        // Шаг 1.6: Находим все файлы историй до любой записи, чтобы повторный запуск оставался возможным
        const { resolved, missing } = await resolveStoryFiles(bolt);
        if (missing.length > 0) {
            for (const storyId of missing) {
                console.error(`  ${colors.red}✗${colors.reset} ${storyId} - ${colors.dim}File not found${colors.reset}`);
            }
            console.error(`\n${colors.red}Error:${colors.reset} ${missing.length} story file(s) not found; nothing was written`);
            return 1;
        }

        // Step 2: Update bolt file to complete status
        await updateBoltStatus(bolt, lastStage);
        console.log(`${colors.green}✓${colors.reset} Bolt status: ${bolt.frontmatter.status || 'in-progress'} → complete\n`);

        // Step 3: Update stories
        console.log(`${colors.bright}Updating stories:${colors.reset}`);
        const storyResults = await updateStories(resolved);
        console.log(`\n${colors.dim}Stories: ${colors.green}${storyResults.updated} updated${colors.reset}, ${colors.dim}${storyResults.skipped} skipped${colors.reset}${storyResults.errors > 0 ? `, ${colors.red}${storyResults.errors} errors${colors.reset}` : ''}\n`);

        // Step 4: Update unit status
        await updateUnitStatus(bolt);
        console.log();

        // Step 5: Update intent status
        await updateIntentStatus(bolt);
        console.log();

        // Final summary
        console.log(`${colors.bright}${colors.blue}════════════════════════════════════════${colors.reset}`);
        console.log(`${colors.bright}${colors.green}✓ Bolt Complete: ${boltId}${colors.reset}`);
        console.log(`${colors.bright}${colors.blue}════════════════════════════════════════${colors.reset}`);

        // Step 6: Commit the completion state (integration is aidlc-run finish)
        // Шаг 6: Коммит состояния завершения и слияние ветки болта
        let gitFailed = false;
        if (storyResults.errors > 0) {
            console.log(`${colors.yellow}Git step skipped: ${storyResults.errors} story update error(s)${colors.reset}`);
        } else {
            const gitResult = await gitCompletion(bolt, boltId, summary);
            gitFailed = gitResult !== null && !gitResult.ok;
        }

        return storyResults.errors > 0 || gitFailed ? 1 : 0;

    } catch (error) {
        console.error(`\n${colors.red}Error:${colors.reset}`, error.message);
        return 1;
    }
}

// CLI entry point
// EN: Arguments: <bolt-id> [--last-stage <stage-name>] [--summary <text>].
// RU: Аргументы: <bolt-id> [--last-stage <stage-name>] [--summary <text>].
const boltId = process.argv[2];

// EN: Value of an option; a missing value or a following flag is a usage error (exit 1).
// RU: Значение опции; отсутствующее значение или следующий флаг - ошибка использования (код 1).
function optionValue(name) {
    const at = process.argv.indexOf(name, 3);
    if (at < 0) return null;
    const value = process.argv[at + 1];
    if (value === undefined || value.startsWith('--')) {
        console.error(`${colors.red}Error:${colors.reset} Option ${name} needs a value`);
        process.exit(1);
    }
    return value;
}

if (!boltId) {
    console.error(`${colors.red}Error:${colors.reset} Bolt ID required`);
    console.error(`${colors.dim}Usage: node bolt-complete.cjs <bolt-id> [--last-stage <stage-name>] [--summary <text>]${colors.reset}`);
    process.exit(1);
}

// Ordinal ids (all digits, or digits followed by "-") and every id that is not a kebab-case slug
// (including ".", "..", path separators, upper case) are rejected before any path is built.
// Порядковые id (только цифры или цифры с "-") и любой id, не являющийся kebab-case slug
// (включая ".", "..", разделители пути, верхний регистр), отклоняются до построения путей.
if (/^\d+(?:-|$)/.test(boltId) || !SLUG.test(boltId)) {
    console.error(`${colors.red}Error:${colors.reset} Bolt id "${boltId}" is not supported (ordinal or not a kebab-case slug)`);
    console.error(`${colors.dim}Expected {unit-slug}-{bolt-slug}-{intent-hash}, e.g. indexer-core-chunking-87d7fac1${colors.reset}`);
    process.exit(1);
}

const lastStage = optionValue('--last-stage');
const summary = optionValue('--summary') || `complete bolt ${boltId}`;

boltMarkComplete(boltId, lastStage, summary)
    .then(exitCode => process.exit(exitCode))
    .catch(error => {
        console.error(`${colors.red}Error:${colors.reset}`, error.message);
        process.exit(1);
    });
