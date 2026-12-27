// The state of a Kafka topic. Processes with old views write puts, marks and tombstones, and the compaction removes
// records at random. Each process, and a new process that reads only what is left, must have the state of a reference that
// saw each record.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { type KafkaEntry, type KafkaRecord } from "./kafka-format.js";
import { createKafkaIndex, logKey, MARK_STAY_MS, NAME_LETTERS, type KafkaIndex } from "./kafka-index.js";

const HOUR = 3_600_000;
const KEYS = ["a", "b"] as const;

interface Step {
  readonly do: "publish" | "remove" | "tidy" | "sync" | "wait" | "compact" | "forget";
  readonly process: number;
  readonly key: number;
  /** A publish expects the last record of the view, no record, or a bad position. */
  readonly expects: "view" | "none" | "bad";
  readonly ms: number;
  readonly cut: number;
  /** A remove or a tidy acts on a view of this moment, or on an older one. */
  readonly old: boolean;
}

const step: fc.Arbitrary<Step> = fc.record({
  do: fc.oneof(
    { weight: 8, arbitrary: fc.constant("publish" as const) },
    { weight: 4, arbitrary: fc.constant("remove" as const) },
    { weight: 4, arbitrary: fc.constant("tidy" as const) },
    { weight: 2, arbitrary: fc.constant("sync" as const) },
    { weight: 3, arbitrary: fc.constant("wait" as const) },
    { weight: 3, arbitrary: fc.constant("compact" as const) },
    { weight: 1, arbitrary: fc.constant("forget" as const) },
  ),
  process: fc.nat({ max: 2 }),
  key: fc.nat({ max: KEYS.length - 1 }),
  expects: fc.constantFrom("view" as const, "view" as const, "view" as const, "none" as const, "bad" as const),
  ms: fc.constantFrom(1_000, MARK_STAY_MS, HOUR, 2 * HOUR),
  cut: fc.nat({ max: 100 }),
  old: fc.boolean(),
});

/** One record of the topic with its time. */
interface Kept extends KafkaRecord {
  readonly at: number;
}

/** A reference that reads each record at its write, with the rules of the port and no compaction. */
function reference(latest: boolean): { write(record: KafkaRecord): void; state(): unknown } {
  const puts = new Map<string, { readonly position: number; readonly body: string; there: boolean }[]>();
  let head = 0;
  const top = (key: string): { readonly position: number; readonly body: string } | undefined => {
    const last = puts.get(key)?.at(-1);
    return last?.there === true ? last : undefined;
  };
  return {
    write({ offset, key: record, headers, value }) {
      const key = logKey(record);
      if (value === undefined) return;
      const list = puts.get(key) ?? [];
      puts.set(key, list);
      if (headers["removed"] !== undefined) {
        for (const put of list) if (put.position === Number(headers["removed"])) put.there = false;
      } else if ((top(key)?.position ?? 0) === Number(headers["expected"])) {
        head = offset + 1;
        list.push({ position: head, body: value, there: true });
      }
    },
    state: () => ({
      head,
      last: KEYS.map((key) => [key, top(key)?.position, latest ? top(key)?.body : undefined]),
      live: [...puts.values()].flatMap((list) => list.filter((put) => put.there && (!latest || put === list.at(-1))).map((put) => put.position)).sort((a, b) => a - b),
    }),
  };
}

/** The state of an index, in the form of the reference. */
function stateOf(index: KafkaIndex, end: number): unknown {
  return {
    head: index.head(),
    last: KEYS.map((key) => [key, index.last(key)?.position, index.last(key)?.body]),
    live: Array.from({ length: end + 1 }, (_unused, position) => position).filter((position) => index.isLive(position)),
  };
}

/** This function does the steps, and gives the first difference. */
function run(latest: boolean, steps: readonly Step[]): { readonly left: number; readonly written: number } {
  let now = 0;
  let end = 0;
  let names = 0;
  let log: Kept[] = [];
  const truth = reference(latest);
  const name = (): string => String((names += 1)).padStart(NAME_LETTERS, "0");
  const fresh = (): { index: KafkaIndex; next: number; readAt: number } => ({ index: createKafkaIndex({ latest, now: () => now }), next: 0, readAt: now });
  const processes = [fresh(), fresh(), fresh()];
  const read = (one: { index: KafkaIndex; next: number; readAt: number }): void => {
    one.index.apply(log.filter((record) => record.offset >= one.next));
    [one.next, one.readAt] = [end, now];
  };
  const write = (entries: readonly KafkaEntry[]): void => {
    for (const entry of entries) {
      const record = { ...entry, offset: end, at: now };
      end += 1;
      log.push(record);
      truth.write(record);
    }
  };
  /** The compaction removes a record with a later record of its name. The two are at least one hour old. */
  const compact = (cut: number, tombstones: boolean): void => {
    const old = log.filter((record) => record.at <= now - HOUR);
    const cleaned = old.slice(0, Math.ceil((old.length * cut) / 100));
    const last = new Map(cleaned.map((record) => [record.key, record.offset]));
    const gone = new Set(cleaned.filter((record) => last.get(record.key) !== record.offset || (tombstones && record.value === undefined)));
    log = log.filter((record) => !gone.has(record));
  };

  for (const { do: action, process, key: at, expects, ms, cut, old } of steps) {
    now += 1_000;
    const one = processes[process]!;
    const key = KEYS[at]!;
    if (action === "publish") {
      const expected = expects === "view" ? (one.index.last(key)?.position ?? 0) : expects === "none" ? 0 : end + 1;
      const record = `${name()}${key}`;
      one.index.watch(record);
      const position = end + 1;
      write([{ key: record, headers: { expected: String(expected) }, value: `body ${String(position)}` }]);
      // Another process can write before this one reads its verdict.
      if (old) {
        const other = processes[(process + 1) % 3]!;
        read(other);
        write(other.index.removal(key, position, name));
      }
      const { head } = truth.state() as { readonly head: number };
      read(one);
      expect(one.index.verdict(record)).toBe(head === position);
    } else if (action === "remove" || action === "tidy") {
      // A process reads the topic and then writes, so its view is never older than one call.
      if (!old || now - one.readAt >= MARK_STAY_MS / 2) read(one);
      if (action === "tidy") write([...new Set([key, ...one.index.due(cut % 3)])].flatMap((each) => one.index.tidy(each, name)));
      else {
        const last = one.index.last(key);
        if (last !== undefined) write(one.index.removal(key, last.position, name));
      }
    } else if (action === "sync") read(one);
    else if (action === "wait") now += ms;
    else if (action === "compact") compact(cut, false);
    else {
      // After a week the tombstones go too. A process with no read for a day starts again.
      now += 8 * 24 * HOUR;
      compact(100, true);
      processes.splice(0, 3, fresh(), fresh(), fresh());
    }
    if (action !== "publish") {
      const late = fresh();
      read(late);
      expect(stateOf(late.index, end)).toEqual(truth.state());
    }
  }
  for (const one of processes) {
    read(one);
    expect(stateOf(one.index, end)).toEqual(truth.state());
  }
  return { left: log.length, written: end };
}

describe.each([true, false])("the state of a topic with latest %s", (latest) => {
  it("is the state of the reference in each process, with races, old views and a compaction at each moment", () => {
    fc.assert(
      fc.property(fc.array(step, { minLength: 5, maxLength: 40 }), (steps) => void run(latest, steps)),
      { numRuns: Number(process.env["KAFKA_INDEX_RUNS"] ?? 10_000), seed: 1226 },
    );
  }, 600_000);

  it("keeps a small count of records for a key with many changes", () => {
    const base = { process: 0, key: 0, expects: "view", ms: HOUR, cut: 100, old: false } as const;
    const change: readonly Step[] = [{ ...base, do: "publish" }, ...(latest ? [] : [{ ...base, do: "remove" } as const]), { ...base, do: "tidy" }, { ...base, do: "wait" }];
    const { left, written } = run(latest, [...Array.from({ length: 200 }, () => change).flat(), { ...base, do: "tidy" }, { ...base, do: "forget" }]);
    expect(written).toBeGreaterThan(400);
    expect(left).toBeLessThan(8);
  });
});

describe("the marks of many removed keys", () => {
  it("go after ten minutes, the oldest first, and the mark of the head stays", () => {
    let now = 0;
    let names = 0;
    let end = 0;
    const index = createKafkaIndex({ latest: false, now: () => now });
    const write = (entries: readonly KafkaEntry[]): void => index.apply(entries.map((entry) => ({ ...entry, offset: (end += 1) - 1 })));
    const name = (): string => String((names += 1)).padStart(NAME_LETTERS, "0");
    const change = (key: string): void => {
      write([{ key: `${name()}${key}`, headers: { expected: "0" }, value: "" }]);
      write(index.removal(key, end, name));
      now += 1;
    };
    for (const key of ["a", "b", "c", "d"]) change(key);
    expect(index.due(10)).toEqual([]);
    now = MARK_STAY_MS;
    expect(index.due(10)).toEqual(["a"]);
    now += 10;
    expect(index.due(2)).toEqual(["b", "c"]);
    const last = index.due(10);
    expect(last).toEqual(["d"]);
    // No later mark is there, so this one is the proof of the head.
    expect(index.tidy("d", name)).toEqual([]);
    expect(index.due(10)).toEqual([]);
    write(["a", "b", "c"].flatMap((key) => index.tidy(key, name)));
    change("e");
    now += MARK_STAY_MS;
    // Each key comes again until its mark is gone.
    expect(index.due(10)).toEqual(["d", "e"]);
    expect(index.tidy("d", name)).toHaveLength(1);
  });
});

describe("a key with many changes in ten minutes", () => {
  it("does not make each next change slower", () => {
    const index = createKafkaIndex({ latest: true, now: () => 0 });
    let names = 0;
    let end = 0;
    const write = (entries: readonly KafkaEntry[]): void => index.apply(entries.map((entry) => ({ ...entry, offset: (end += 1) - 1 })));
    const name = (): string => String((names += 1)).padStart(NAME_LETTERS, "0");
    for (let n = 0; n < 40_000; n += 1) {
      write([{ key: `${name()}k`, headers: { expected: String(index.last("k")?.position ?? 0) }, value: String(n) }]);
      write(index.tidy("k", name));
    }
    expect(index.last("k")?.body).toBe("39999");
    // No mark is old enough to go, so the key still has each of its changes. The usual time is much less than one second.
  }, 10_000);
});
