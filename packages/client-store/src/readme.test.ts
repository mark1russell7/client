/** The first example of the README runs as it is, and gives the result of its comment. */

import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as client from "@procedures/client";
import * as store from "./index.js";

const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");

/** The packages that the example can import. */
const PACKAGES: Record<string, Record<string, unknown>> = { "@procedures/client": { ...client }, "@procedures/store": { ...store } };

const folders: string[] = [];
afterEach(() => {
  vi.restoreAllMocks();
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
});

describe("the README", () => {
  it("has a first example that runs", async () => {
    const example = /\n## Example\n[^]*?```ts\n([^]*?)```/.exec(readme)?.[1] ?? "";
    const folder = mkdtempSync(join(tmpdir(), "store-readme-"));
    folders.push(folder);
    // An import becomes a read of the package, and the file goes to a folder of the test
    const code = example
      .replace(/^import \{([^}]*)\} from "([^"]+)";$/gm, (_line, names: string, name: string) => {
        const missing = names.split(",").map((part) => part.trim()).filter((part) => part !== "" && !(part in (PACKAGES[name] ?? {})));
        expect(missing, `exports of ${name}`).toEqual([]);
        return `const {${names}} = packages[${JSON.stringify(name)}];`;
      })
      .replace('"./programs.json"', JSON.stringify(join(folder, "programs.json")));
    expect(code).not.toContain("import ");

    const print = vi.fn();
    const AsyncFunction = (async () => undefined).constructor as new (...args: string[]) => (packages: typeof PACKAGES, console: { log: typeof print }) => Promise<void>;
    await new AsyncFunction("packages", "console", code)(PACKAGES, { log: print });
    expect(print.mock.calls).toEqual([[15]]);
    expect(example).toContain("// 15");
  });
});
