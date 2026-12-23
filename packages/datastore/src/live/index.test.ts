/** The tests of the light entry of a live query: what it loads, and a reader that uses nothing else. */

import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { describe, expect, it } from "vitest";
import * as contract from "../contract/index.js";
import { liveOpening, memoryLiveSource } from "../contract/live/source.js";
import * as live from "./index.js";

const PACKAGE = fileURLToPath(new URL("../..", import.meta.url));

/** This function gives the files and the packages that an entry loads in a browser. Each package stays outside of the bundle. */
async function loadsOf(entry: string): Promise<{ readonly files: string[]; readonly packages: string[] }> {
  const { metafile } = await build({ absWorkingDir: PACKAGE, entryPoints: [entry], bundle: true, write: false, metafile: true, platform: "browser", format: "esm", packages: "external" });
  const [output] = Object.values(metafile.outputs);
  return {
    files: Object.keys(metafile.inputs).sort(),
    packages: [...new Set(output!.imports.filter(({ external }) => external === true).map(({ path }) => path))].sort(),
  };
}

describe("the entry ./live", () => {
  it("loads the apply rule only, and no package", async () => {
    expect(await loadsOf("src/live/index.ts")).toEqual({ files: ["src/contract/live/apply.ts", "src/live/index.ts"], packages: [] });
  });

  it("is lighter than ./contract, so the reader of the bundle sees a package when an entry has one", async () => {
    expect((await loadsOf("src/contract/index.ts")).packages).toEqual(expect.arrayContaining(["@procedures/client", "zod"]));
  });

  it("gives the same functions as ./contract, not a copy", () => {
    expect(Object.keys(live).sort()).toEqual(["NO_POSITION", "applyLiveMessage", "emptyLiveState", "liveRows", "liveSince"]);
    for (const [name, value] of Object.entries(live)) expect(contract[name as keyof typeof contract]).toBe(value);
  });

  it("keeps a page current through a server that starts again with new positions", () => {
    const state = live.emptyLiveState();
    /** This function opens a session of the page, as its transport does, and gives the kinds of the messages. */
    const open = (source: contract.LiveSource): string[] =>
      liveOpening(source, live.liveSince(state)).map((message) => {
        live.applyLiveMessage(state, message);
        return message.type;
      });
    const first = memoryLiveSource();
    first.write({ type: "set", id: "a", values: { n: 1 } });
    expect(open(first)).toEqual(["snapshot", "caught-up"]);
    first.write({ type: "set", id: "b", values: { n: 2 } });
    first.write({ type: "delete", id: "a" });
    expect(open(first)).toEqual(["changes", "caught-up"]);
    expect(live.liveRows(state)).toEqual([{ id: "b", version: 2, values: { n: 2 } }]);

    // The new server knows less than the page. Without the reset, the page keeps `b` and drops the new `c`.
    const second = memoryLiveSource();
    second.write({ type: "set", id: "c", values: { n: 3 } });
    expect(open(second)).toEqual(["reset", "snapshot", "caught-up"]);
    expect(live.liveRows(state)).toEqual([{ id: "c", version: 1, values: { n: 3 } }]);
  });
});
