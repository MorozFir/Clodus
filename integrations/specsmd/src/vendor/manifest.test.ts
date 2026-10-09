import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ManifestDocument, loadManifest, type PatchEntry } from "./manifest.js";
import { CollisionError, ProvenanceError } from "./sync-errors.js";

const HEX = "a".repeat(64);
const COMMIT = "b".repeat(40);

function manifestText(overrides: { patches?: string; overlay?: string } = {}) {
  return `# EN: header comment kept.
# RU: комментарий заголовка сохраняется.
schema: specsmd-vendor/v1
upstream:
  repository: https://example.invalid/upstream.git
  package: specsmd
  version: 1.0.0
  ref: v1.0.0
  commit: ${COMMIT}
  subdir: src/flows/aidlc
  tree: ${"c".repeat(40)}
  npm:
    tarball_shasum: ${"d".repeat(40)}
    git_head: ${COMMIT}
  fetched_at: 2026-10-05T14:15:14Z
pristine:
  path: third_party/specsmd/aidlc
  files:
    "README.md": { sha256: "${HEX}", mode: "100644" }
    "commands/alpha.md": { sha256: "${HEX}", mode: "100644" }
    "skills/intro.md": { sha256: "${HEX}", mode: "100644" }
mapping:
  - from: "commands/{name}.md"
    to:
      - ".claude/commands/specsmd-{name}.md"
      - ".claude/agents/specsmd-{name}.md"
  - from: "{path}"
    to:
      - ".specsmd/aidlc/{path}"
${overrides.patches ?? "patches: []"}
${overrides.overlay ?? `overlay:\n  - ".specsmd/aidlc/templates/own/**"`}
installed_manifest:
  path: .specsmd/manifest.yaml
  tools:
    - claude
requirements:
  node: ">=20.19"
  script_dependencies:
    - fs-extra
    - js-yaml
`;
}

const PATCHES = `patches:
  - id: symbolic-ids
    file: third_party/specsmd/patches/symbolic-ids.patch
    summary: Replace ordinal ids
    rationale: Project rule
    targets:
      - .specsmd/aidlc/skills/intro.md
    base_sha256:
      .specsmd/aidlc/skills/intro.md: ${HEX}
    result_sha256:
      .specsmd/aidlc/skills/intro.md: ${"e".repeat(64)}
    upstreamable: false`;

describe("ManifestDocument.parse", () => {
  it("reads the typed model", () => {
    const { manifest } = ManifestDocument.parse(manifestText());
    expect(manifest.schema).toBe("specsmd-vendor/v1");
    expect(manifest.upstream.version).toBe("1.0.0");
    expect(manifest.upstream.fetched_at).toBe("2026-10-05T14:15:14Z");
    expect(Object.keys(manifest.pristine.files)).toHaveLength(3);
    expect(manifest.mapping).toHaveLength(2);
    expect(manifest.installed_manifest.tools).toEqual(["claude"]);
    expect(manifest.requirements.script_dependencies).toEqual([
      "fs-extra",
      "js-yaml",
    ]);
    expect(manifest.patches).toEqual([]);
  });

  it("applies defaults of optional patch fields", () => {
    const text = manifestText({
      patches: `patches:
  - id: p-one
    file: third_party/specsmd/patches/p-one.patch
    targets: [.specsmd/aidlc/skills/intro.md]
    base_sha256: { .specsmd/aidlc/skills/intro.md: ${HEX} }
    result_sha256: { .specsmd/aidlc/skills/intro.md: ${HEX} }`,
    });
    const [patch] = ManifestDocument.parse(text).manifest.patches;
    expect(patch).toMatchObject({
      summary: "",
      rationale: "",
      upstreamable: false,
    });
  });

  it("rejects invalid YAML with a provenance error naming the file", () => {
    expect(() =>
      ManifestDocument.parse("a: [unclosed", "UPSTREAM.yaml"),
    ).toThrow(ProvenanceError);
    expect(() =>
      ManifestDocument.parse("a: [unclosed", "UPSTREAM.yaml"),
    ).toThrow(/UPSTREAM\.yaml/);
  });

  it("rejects an unknown schema", () => {
    const text = manifestText().replace(
      "specsmd-vendor/v1",
      "specsmd-vendor/v9",
    );
    expect(() => ManifestDocument.parse(text)).toThrow(/schema/);
  });

  it("lists missing and mistyped fields", () => {
    const text = manifestText()
      .replace(/ {2}tree: .*\n/, "")
      .replace("tools:\n    - claude", "tools: claude");
    let message = "";
    try {
      ManifestDocument.parse(text);
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain("upstream.tree");
    expect(message).toContain("installed_manifest.tools");
  });

  it("rejects pristine entries with a malformed sha256 or mode", () => {
    const text = manifestText().replace(
      `sha256: "${HEX}", mode: "100644" }\n    "commands`,
      `sha256: "xyz", mode: "644" }\n    "commands`,
    );
    expect(() => ManifestDocument.parse(text)).toThrow(/README\.md/);
  });
});

describe("problems", () => {
  it("is empty for a valid manifest with patches", () => {
    const doc = ManifestDocument.parse(manifestText({ patches: PATCHES }));
    expect(doc.problems()).toEqual([]);
    expect(() => {
      doc.requireValid();
    }).not.toThrow();
  });

  it("requires kebab-case unique patch ids", () => {
    const text = manifestText({
      patches: `${PATCHES}
  - id: Symbolic_IDs
    file: third_party/specsmd/patches/x.patch
    targets: [.specsmd/aidlc/README.md]
    base_sha256: { .specsmd/aidlc/README.md: ${HEX} }
    result_sha256: { .specsmd/aidlc/README.md: ${HEX} }
  - id: symbolic-ids
    file: third_party/specsmd/patches/y.patch
    targets: [.specsmd/aidlc/README.md]
    base_sha256: { .specsmd/aidlc/README.md: ${HEX} }
    result_sha256: { .specsmd/aidlc/README.md: ${HEX} }`,
    });
    const problems = ManifestDocument.parse(text).problems();
    expect(problems.some((item) => item.includes("Symbolic_IDs"))).toBe(true);
    expect(problems.some((item) => /duplicate/i.test(item))).toBe(true);
  });

  it("requires targets to be mapped paths", () => {
    const text = manifestText({
      patches: PATCHES.replace(
        /\.specsmd\/aidlc\/skills\/intro\.md/g,
        ".specsmd/aidlc/skills/missing.md",
      ),
    });
    const doc = ManifestDocument.parse(text);
    expect(doc.problems().join("\n")).toContain("missing.md");
    expect(() => {
      doc.requireValid();
    }).toThrow(ProvenanceError);
  });

  it("requires hash maps keyed by exactly the targets", () => {
    const text = manifestText({
      patches: PATCHES.replace(
        `result_sha256:\n      .specsmd/aidlc/skills/intro.md: ${"e".repeat(64)}`,
        `result_sha256: {}`,
      ),
    });
    expect(ManifestDocument.parse(text).problems().join("\n")).toContain(
      "result_sha256",
    );
  });

  it("detects an unmapped pristine file and two sources with one target", () => {
    const unmapped = manifestText().replace(
      /mapping:[\s\S]*?\npatches:/,
      `mapping:\n  - from: "commands/{name}.md"\n    to: [".c/{name}.md"]\npatches:`,
    );
    expect(ManifestDocument.parse(unmapped).problems().join("\n")).toContain(
      "README.md",
    );
    const clash = manifestText().replace(
      /mapping:[\s\S]*?\npatches:/,
      `mapping:\n  - from: "{path}"\n    to: [".same/file.md"]\npatches:`,
    );
    expect(ManifestDocument.parse(clash).problems().join("\n")).toContain(
      ".same/file.md",
    );
  });
});

describe("collisions", () => {
  it("reports an overlay glob that matches a mapped target", () => {
    const doc = ManifestDocument.parse(
      manifestText({ overlay: `overlay:\n  - ".specsmd/aidlc/skills/**"` }),
    );
    expect(doc.collisions()).toEqual([
      {
        path: ".specsmd/aidlc/skills/intro.md",
        glob: ".specsmd/aidlc/skills/**",
      },
    ]);
    expect(() => {
      doc.requireNoCollisions();
    }).toThrow(CollisionError);
    expect(() => {
      doc.requireNoCollisions();
    }).toThrow(/skills\/intro\.md/);
  });

  it("is empty when overlay globs only cover unmapped paths", () => {
    const doc = ManifestDocument.parse(manifestText());
    expect(doc.collisions()).toEqual([]);
    expect(() => {
      doc.requireNoCollisions();
    }).not.toThrow();
  });
});

describe("rewrite", () => {
  const entry: PatchEntry = {
    id: "stale-paths",
    file: "third_party/specsmd/patches/stale-paths.patch",
    summary: "Fix: stale paths",
    rationale: "Paths moved",
    targets: [".specsmd/aidlc/README.md"],
    base_sha256: { ".specsmd/aidlc/README.md": HEX },
    result_sha256: { ".specsmd/aidlc/README.md": "f".repeat(64) },
    upstreamable: true,
  };

  it("replaces patches and keeps comments and untouched sections", () => {
    const doc = ManifestDocument.parse(manifestText());
    doc.setPatches([entry]);
    const text = doc.toString();
    expect(text).toContain("# RU: комментарий заголовка сохраняется.");
    expect(text).toContain('"README.md": { sha256:');
    const again = ManifestDocument.parse(text);
    expect(again.manifest.patches).toEqual([entry]);
    expect(again.manifest.overlay).toEqual(doc.manifest.overlay);
  });

  it("replaces upstream info and rewrites the pristine inventory as sorted flow entries", () => {
    const doc = ManifestDocument.parse(manifestText());
    doc.setUpstream({
      ...doc.manifest.upstream,
      version: "2.0.0",
      ref: "v2.0.0",
      tree: "9".repeat(40),
    });
    doc.setPristineFiles({
      "z.md": { sha256: HEX, mode: "100644" },
      "commands/a.md": { sha256: HEX, mode: "100755" },
    });
    const text = doc.toString();
    expect(text).toContain(
      '"commands/a.md": { sha256: "' + HEX + '", mode: "100755" }',
    );
    expect(text.indexOf('"commands/a.md"')).toBeLessThan(
      text.indexOf('"z.md"'),
    );
    const again = ManifestDocument.parse(text);
    expect(again.manifest.upstream.version).toBe("2.0.0");
    expect(Object.keys(again.manifest.pristine.files)).toEqual([
      "commands/a.md",
      "z.md",
    ]);
    expect(again.manifest.mapping).toEqual(doc.manifest.mapping);
  });

  it("serializes an empty patch list as a flow sequence", () => {
    const doc = ManifestDocument.parse(manifestText({ patches: PATCHES }));
    doc.setPatches([]);
    expect(doc.toString()).toContain("patches: []");
  });
});

describe("loadManifest", () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("reads third_party/specsmd/UPSTREAM.yaml below the root", async () => {
    const root = mkdtempSync(join(tmpdir(), "manifest-"));
    dirs.push(root);
    mkdirSync(join(root, "third_party/specsmd"), { recursive: true });
    writeFileSync(
      join(root, "third_party/specsmd/UPSTREAM.yaml"),
      manifestText(),
    );
    const doc = await loadManifest(root);
    expect(doc.manifest.upstream.ref).toBe("v1.0.0");
  });

  it("names the path when the manifest is missing", async () => {
    const root = mkdtempSync(join(tmpdir(), "manifest-"));
    dirs.push(root);
    await expect(loadManifest(root)).rejects.toThrow(ProvenanceError);
    await expect(loadManifest(root)).rejects.toThrow(
      /third_party\/specsmd\/UPSTREAM\.yaml/,
    );
  });
});
