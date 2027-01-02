/**
 * The queue file after an append that did not finish: in the process before, and in this process.
 */

import { appendFile, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FileQueueStore } from "./file-queue.js";
import type { QueuedOperation } from "./queue.js";

/** The number of the next appends that write only a part of their line and then fail */
const fault = vi.hoisted(() => ({ parts: 0 }));
vi.mock("node:fs/promises", async (original) => {
  const real = await original<typeof import("node:fs/promises")>();
  return {
    ...real,
    appendFile: async (path: string, line: string) => {
      if (fault.parts > 0) {
        fault.parts--;
        await real.appendFile(path, line.slice(0, 12));
        throw Object.assign(new Error("ENOSPC: no space left on device"), { code: "ENOSPC" });
      }
      await real.appendFile(path, line, "utf8");
    },
  };
});

const set = (id: string): QueuedOperation => ({ type: "set", data: { id, value: 1 }, timestamp: 1 });

describe("FileQueueStore after a part of a line", () => {
  let folder: string;
  let path: string;
  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), "file-queue-"));
    path = join(folder, "queue.jsonl");
    fault.parts = 0;
  });
  afterEach(() => rm(folder, { recursive: true, force: true }));

  it("load drops the part and writes the file again, so the next append has its own line", async () => {
    await new FileQueueStore(path).append(set("a"));
    await appendFile(path, '{"type":"set","da');
    const store = new FileQueueStore(path);
    expect(await store.load()).toEqual([set("a")]);
    expect((await readFile(path, "utf8")).split("\n")).toHaveLength(2);
    await store.append(set("b"));
    expect(await new FileQueueStore(path).load()).toEqual([set("a"), set("b")]);
  });

  it.each([1, 2])("the append after %i failed appends cuts the part of the line", async (failures) => {
    const store = new FileQueueStore(path);
    await store.append(set("a"));
    fault.parts = failures;
    for (let failure = 0; failure < failures; failure++) await expect(store.append(set("lost"))).rejects.toThrow("ENOSPC");
    await store.append(set("b"));
    expect(await new FileQueueStore(path).load()).toEqual([set("a"), set("b")]);
  });

  it("the first append can fail too", async () => {
    const store = new FileQueueStore(path);
    fault.parts = 1;
    await expect(store.append(set("lost"))).rejects.toThrow("ENOSPC");
    await store.append(set("b"));
    expect(await new FileQueueStore(path).load()).toEqual([set("b")]);
  });
});
