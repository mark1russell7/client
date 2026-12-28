/** The tests of the reasons for which a store does not answer: real faults of SQLite files, the words, the error and the procedure. */

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { openDatabase, sqliteFault } from "@mark1russell7/sqlite";
import { createRegistry, describeRegistry, invokePath, outputValue, PURE_EFFECTS } from "@procedures/client";
import { afterAll, describe, expect, it } from "vitest";
import { StoreFault } from "../contract/faults.js";
import { createDatastoreModule } from "../module.js";
import { DATASTORE_ATTRIBUTES } from "../telemetry.js";
import { isPassing, isStoreReason, STORE_REASONS, storeFaultText, storeReasonOf, StoreUnavailable, type FaultEffect, type StoreReason } from "./index.js";
import type { FaultListOutput } from "./procedures.js";

const folder = mkdtempSync(join(tmpdir(), "datastore-reasons-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

const REASONS = Object.keys(STORE_REASONS) as StoreReason[];
const reasonOf = (error: unknown): StoreReason => storeReasonOf(error, sqliteFault(error)?.kind);

/** This function gives the error that work throws. */
function thrownBy(work: () => unknown): unknown {
  try {
    work();
  } catch (error) {
    return error;
  }
  throw new Error("the work threw nothing");
}

describe("the reason of an error", () => {
  it("tells a lock of a different program", () => {
    const path = join(folder, "lock.db");
    const other = openDatabase(path, { wal: false });
    other.exec("CREATE TABLE t (a)");
    other.exec("PRAGMA locking_mode = EXCLUSIVE; BEGIN EXCLUSIVE");
    try {
      const error = thrownBy(() => openDatabase(path, { wal: false, busyTimeoutMs: 1 }));
      expect(reasonOf(error)).toBe("busy");
      // The code of a lock needs no kind
      expect(storeReasonOf(error)).toBe("busy");
    } finally {
      other.close();
    }
  });

  it("tells a full disk, a file that is not a database, and a store to read only", () => {
    const db = openDatabase(join(folder, "full.db"), { wal: false });
    db.exec("CREATE TABLE t (a)");
    // The file has no room for one more page, so SQLite gives the error of a full disk
    db.exec("PRAGMA max_page_count = 2");
    expect(reasonOf(thrownBy(() => db.exec("INSERT INTO t VALUES (zeroblob(100000))")))).toBe("full");
    db.close();
    const readOnly = openDatabase(join(folder, "full.db"), { readOnly: true, wal: false });
    expect(reasonOf(thrownBy(() => readOnly.exec("INSERT INTO t VALUES (1)")))).toBe("read-only");
    readOnly.close();
    const text = join(folder, "text.db");
    writeFileSync(text, "this is a text and not a database. ".repeat(40));
    const readWrong = (): void => {
      const wrong = openDatabase(text, { readOnly: true, wal: false });
      try {
        wrong.prepare("SELECT count(*) FROM sqlite_schema").get();
      } finally {
        wrong.close();
      }
    };
    expect(reasonOf(thrownBy(readWrong))).toBe("not-a-database");
  });

  it("does not tell one cause for a file that SQLite cannot open", () => {
    const reasonAt = (path: string, readOnly: boolean): StoreReason => reasonOf(thrownBy(() => openDatabase(path, { readOnly, wal: false }).close()));
    expect([reasonAt(join(folder, "lost.db"), true), reasonAt(join(folder, "lost", "a.db"), true), reasonAt(folder, false)]).toEqual(["cannot-open", "cannot-open", "cannot-open"]);
  });

  it.each<[string, unknown, string | undefined, StoreReason]>([
    ["a refused connection", Object.assign(new Error("x"), { code: "ECONNREFUSED", syscall: "connect" }), undefined, "no-answer"],
    ["a cut connection", new StoreFault("STORE_CUT", "write"), undefined, "no-answer"],
    ["no answer in time", new StoreFault("STORE_TIMEOUT", "read"), undefined, "no-answer"],
    ["a lock of a server", new StoreFault("STORE_BUSY", "write"), undefined, "busy"],
    ["a broken file", new Error("x"), "corrupt", "broken"],
    ["a file with no right of the user", new Error("x"), "permission", "no-access"],
    ["a file system with no access", Object.assign(new Error("x"), { code: "EACCES" }), undefined, "no-access"],
    ["a file that is not there", Object.assign(new Error("x"), { code: "ENOENT" }), undefined, "file-missing"],
    ["a kind that the list does not have", new Error("x"), "misuse", "other"],
    ["an unknown error", new Error("secret"), undefined, "other"],
    ["nothing", undefined, undefined, "other"],
    ["null", null, undefined, "other"],
  ])("gives %s one word", (_name, error, kind, reason) => {
    expect(storeReasonOf(error, kind)).toBe(reason);
  });

  it("knows its own words only", () => {
    expect(REASONS.every(isStoreReason)).toBe(true);
    for (const value of ["toString", "", "BUSY", 1, undefined]) expect(isStoreReason(value)).toBe(false);
  });
});

describe("the words of a failed call", () => {
  it("tells the cause, the effect and the next step", () => {
    expect(storeFaultText("busy", "read")).toEqual({ message: "The store does not answer. Another program locks the store now. Try again in a moment.", retryable: true });
    expect(storeFaultText("busy", "nothing")).toEqual({ message: "The store does not answer. Another program locks the store now. Nothing changed. Try again in a moment.", retryable: true });
    expect(storeFaultText("full", "nothing")).toEqual({ message: "The store does not answer. The disk of the store is full. Make room on it. Nothing changed.", retryable: false });
    expect(storeFaultText("no-answer", "unknown")).toEqual({ message: "The store gave no answer. The program of the store does not answer now. It is not known if the store has the change. Read the data again.", retryable: false });
    expect(storeFaultText("full", { done: "1 of 2 entries changed." })).toEqual({ message: "1 of 2 entries changed. The reason: The disk of the store is full. Make room on it.", retryable: false });
  });

  it("offers a new try only when nothing changed and the fault goes away by itself", () => {
    const effects: fc.Arbitrary<FaultEffect> = fc.oneof(fc.constantFrom("read" as const, "nothing" as const, "unknown" as const), fc.string().map((done) => ({ done })));
    fc.assert(
      fc.property(fc.constantFrom(...REASONS), effects, (reason, effect) => {
        const { message, retryable } = storeFaultText(reason, effect);
        const isSafe = effect === "read" || effect === "nothing";
        expect(retryable).toBe(isSafe && isPassing(reason));
        expect(message.includes("Nothing changed.")).toBe(effect === "nothing" || (typeof effect === "object" && effect.done.includes("Nothing changed.")));
        expect(message.endsWith("Try again in a moment.")).toBe(retryable);
      }),
      { seed: seedOf("faults/words"), numRuns: 200 },
    );
  });

  it("puts the words, the reason and the cause in an error, and no text of the cause", () => {
    const cause = new StoreFault("STORE_BUSY", "write", new Error("secret"));
    const error = new StoreUnavailable(storeReasonOf(cause), cause.changed, { cause });
    expect(error).toMatchObject({ name: "StoreUnavailable", code: "UNAVAILABLE", reason: "busy", retryable: true, cause });
    expect(error.message).not.toContain("secret");
    const cut = new StoreFault("STORE_CUT", "write");
    expect(new StoreUnavailable(storeReasonOf(cut), cut.changed)).toMatchObject({ reason: "no-answer", retryable: false });
  });
});

describe("datastore.fault.list", () => {
  const registry = createRegistry(createDatastoreModule());
  const list = async (input: object): Promise<FaultListOutput> => (await outputValue(await invokePath(["datastore", "fault", "list"], input, { registry }))) as FaultListOutput;

  it("gives each reason with its words, and is pure", async () => {
    const { reasons } = await list({});
    expect(reasons.map(({ reason }) => reason)).toEqual(REASONS);
    expect(reasons[0]).toEqual({ reason: "ok", text: STORE_REASONS.ok, retryable: false, passes: false });
    expect(reasons.find(({ reason }) => reason === "busy")).toEqual({ reason: "busy", text: STORE_REASONS.busy, passes: true, ...storeFaultText("busy", "read") });
    expect((await list({ effect: "unknown" })).reasons.filter(({ retryable }) => retryable)).toEqual([]);
    expect(describeRegistry(registry).procedures.find(({ path }) => path.join(".") === "datastore.fault.list")!.effects).toMatchObject(PURE_EFFECTS);
  });

  it("makes one span with its outcome", async () => {
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      await list({});
      const own = (await capture.spans()).filter(({ name }) => name === "datastore.fault.list");
      expect(own.map(({ attributes }) => attributes[DATASTORE_ATTRIBUTES.outcome])).toEqual(["ok"]);
      expect((await capture.metricPoints()).length).toBeGreaterThan(0);
    } finally {
      unregister();
      await capture.shutdown();
    }
  });
});
