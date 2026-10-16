import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { SYNC_EXIT } from "../../shared/exit-codes.js";
import { verify } from "../../vendor/verify.js";
import { loadBuiltinCatalogue } from "./catalogue.js";
import { CATALOGUE_FILE, ROOT } from "./test-helpers.js";

describe("catalogue overlay", () => {
  it("catalogue is an overlay file and sync verify passes", async () => {
    const upstream = parse(
      readFileSync(
        join(ROOT, "third_party", "specsmd", "UPSTREAM.yaml"),
        "utf8",
      ),
    ) as { overlay: string[] };
    expect(upstream.overlay).toContain(".specsmd/aidlc/model-catalog.yaml");
    expect(loadBuiltinCatalogue(ROOT).schema).toBe("aidlc-models-catalog/v1");
    const report = await verify({ root: ROOT, resolveDependency: () => true });
    expect(report.exit).toBe(SYNC_EXIT.OK);
    expect(report.orphans).not.toContain(".specsmd/aidlc/model-catalog.yaml");
    expect(CATALOGUE_FILE).toContain("model-catalog.yaml");
  });
});
