/** The budget of the checks of a copy: which files one round checks again. */

import { fakeWallClock } from "@mark1russell7/algebra/clock";
import { blobStore, memoryBytes, type BlobStore } from "@mark1russell7/backup";
import { sha256Hex } from "@mark1russell7/rigor-generators";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { describe, expect, it } from "vitest";
import { bytesOf, documentWith } from "../test/fixtures/media.js";
import { createMediaCopyModule, repairMedia, runMediaCopy } from "./copy.js";
import { nextChecks } from "./copy-checks.js";
import { mediaStore } from "./store.js";

const START = 1_700_000_000_000;
const SIZE = 100;
const FILES = [1, 2, 3, 4].map((seed) => bytesOf(SIZE, seed));
/** The ids of the files in the order of the checks when each check has the same instant. */
const IDS = FILES.map((bytes) => sha256Hex(bytes)).sort();

describe("nextChecks", () => {
  it("gives each file with no good check, then the oldest checks up to the budget", () => {
    const files = [{ id: "a", size: 60, at: 3 }, { id: "b", size: 60, at: 1 }, { id: "c", size: 5000 }, { id: "d", size: 60, at: 2 }, { id: "e", size: 60, at: 1 }];
    expect(nextChecks(files, 1)).toEqual(["c", "b"]);
    expect(nextChecks(files, 60)).toEqual(["c", "b"]);
    expect(nextChecks(files, 61)).toEqual(["c", "b", "e"]);
    expect(nextChecks(files, 1000)).toEqual(["c", "b", "e", "d", "a"]);
  });
});

/** Two stores with the four files, and a round of the copy that tells which files it checked. */
async function setup() {
  const first = blobStore(memoryBytes());
  const second = blobStore(memoryBytes());
  const clock = fakeWallClock(START);
  const store = mediaStore(first);
  const add = async (name: string, files: readonly Uint8Array<ArrayBuffer>[]): Promise<void> => {
    const { token } = await store.putDocument(name, documentWith(files));
    for (const bytes of files) await store.putChunk(sha256Hex(bytes), 0, bytes, token);
  };
  await add("shelf", FILES);
  const checked = new Set<string>();
  const seen: BlobStore = { ...second, get: async (id) => (checked.add(id), second.get(id)) };
  let at = START;
  const round = async (maxBytes = SIZE) => {
    clock.set((at += 1000));
    checked.clear();
    const { verified } = await runMediaCopy(first, seen, { checks: { maxBytes, clock } });
    return { files: [...checked].sort(), ok: verified.ok, problems: verified.problems.map(({ file, state }) => [file, state]) };
  };
  return { first, second, add, round };
}

describe("a round of the copy with a budget", () => {
  it("checks each file in the first round, and then the oldest checks in turn", async () => {
    const { add, round } = await setup();
    expect((await round()).files).toEqual(IDS);
    for (const id of [...IDS, ...IDS]) expect(await round()).toEqual({ files: [id], ok: true, problems: [] });
    expect((await round(2 * SIZE)).files).toEqual(IDS.slice(0, 2));
    // A new file is in the next round, and it does not take the budget.
    const late = bytesOf(5000, 9);
    await add("late", [late]);
    expect((await round()).files).toEqual([IDS[2]!, sha256Hex(late)].sort());
  });

  it("checks a file with a problem in each round until a repair", async () => {
    const { first, second, round } = await setup();
    await round();
    await second.delete(IDS[0]!);
    expect(await round()).toEqual({ files: [IDS[0]], ok: false, problems: [[IDS[0], "missing"]] });
    expect(await round()).toEqual({ files: IDS.slice(0, 2), ok: false, problems: [[IDS[0], "missing"]] });
    await repairMedia(first, second, "second");
    expect(await round()).toEqual({ files: [IDS[0], IDS[2]].sort(), ok: true, problems: [] });
    expect((await round()).files).toEqual([IDS[3]]);
  });

  it.each(["{", "[]", '{"format":"media-checks/9","files":{}}'])("checks each file when it cannot read the instants: %s", async (text) => {
    const { second, round } = await setup();
    await round();
    await second.refs.put("media/checks", new TextEncoder().encode(text));
    expect((await round()).files).toEqual(IDS);
    expect((await round()).files).toEqual([IDS[0]]);
  });

  it("refuses a budget that is no count of bytes", async () => {
    const { round } = await setup();
    for (const bad of [0, -1, 1.5, Number.NaN]) await expect(round(bad)).rejects.toThrow(/checks\.maxBytes/);
  });

  it("is an option of the module", async () => {
    const { first, second } = await setup();
    const registry = createRegistry(createMediaCopyModule({ first, second, checks: { maxBytes: SIZE } }));
    const copy = async () => outputValue(await invokePath(["media", "copy"], {}, { registry }), ["media", "copy"]);
    expect([await copy(), await copy()]).toMatchObject([{ files: 4 }, { files: 1, ok: true }]);
  });
});
