/**
 * The parallel model of the sync: two clients of one server, and steps that start with no wait for the step before.
 *
 * - The model holds each call to the server two times: before the server takes it, and before its answer. A plan
 *   decides which call goes on, so the answers come in each order. Each run of a plan gives the same result.
 * - The steps are single writes, batches with repeated ids, clears, pushes, pulls and outages. An outage also loses
 *   the answer of a call that the server took.
 * - The modes are `write-through`, `write-back` and `read-only`, and the policies are `remote`, `local` and `merge`.
 *
 * One limit, because the engine does not order these writes: a `write-through` client writes an id again only after its
 * write before of that id ended. Two such writes at the same time can reach the server, or the queue, in the other order.
 *
 * At the end, the server answers each call, and each client syncs. Two laws hold: the clients and the server have the
 * same items, and no accepted write goes without a word.
 */

import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { fakeClock } from "@mark1russell7/service/testing";
import { InMemoryStorage, type CollectionStorage } from "@procedures/collections";
import { ms } from "@procedures/client";
import { HybridStorage, PendingWriteError, ReadOnlyError, type HybridMode, type HybridStorageOptions } from "./hybrid.js";

type Item = { readonly rev: string; readonly merged?: readonly string[] };
type Policy = "remote" | "local" | "merge";
type Mode = Extract<HybridMode, "write-through" | "write-back" | "read-only">;

const IDS = ["a", "b", "c"] as const;
const versionOf = (item: Item): string => item.rev;
const revsOf = (item: Item): readonly string[] => [...new Set([item.rev, ...(item.merged ?? [])])];
/** The place of the item in the record of a delete: the server can have no item for it. */
const GONE: Item = { rev: "" };
const merge = (local: Item, remote: Item): Item => ({
  rev: [local.rev, remote.rev].sort().join("+"),
  merged: [...new Set([...revsOf(local), ...revsOf(remote)])].sort(),
});
/** The tasks that can run now run. */
const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

/** The connections of the clients: each call waits until the plan lets it go on. */
class Wire {
  readonly waiting: Array<() => void> = [];
  down = false;
  private held = true;

  pass(): Promise<void> {
    return this.held ? new Promise((resolve) => this.waiting.push(resolve)) : Promise.resolve();
  }
  go(pick: number): void {
    if (this.waiting.length > 0) this.waiting.splice(pick % this.waiting.length, 1)[0]!();
  }
  open(): void {
    this.held = false;
    this.down = false;
    for (const go of this.waiting.splice(0)) go();
  }

  /** The server behind this wire. */
  remote(server: InMemoryStorage<Item>): CollectionStorage<Item> {
    const check = (): void => {
      if (this.down) throw Object.assign(new Error("the remote is down"), { code: "UNAVAILABLE", retryable: true });
    };
    return new Proxy(server, {
      get: (target, property) => {
        if (property === "close") return () => Promise.resolve();
        const value: unknown = Reflect.get(target, property, target);
        if (typeof value !== "function" || property === "observe") return value;
        return async (...args: unknown[]) => {
          await this.pass();
          check();
          const answer: unknown = await (value as (...a: unknown[]) => unknown).apply(target, args);
          await this.pass();
          // The server took the call, and the answer goes away
          check();
          return answer;
        };
      },
    }) as CollectionStorage<Item>;
  }
}

interface Write {
  readonly id: string;
  readonly rev: string;
  outcome: "open" | "accepted" | "refused";
}

class Writer {
  readonly writes: Write[] = [];
  readonly told = new Set<string>();
  readonly calls: Promise<unknown>[] = [];
  readonly hybrid: HybridStorage<Item>;
  private readonly name: string;
  private readonly mode: Mode;
  /** The ids of the direct writes that run. */
  private readonly busy = new Set<string>();
  private count = 0;

  constructor(name: string, mode: Mode, policy: Policy, remote: CollectionStorage<Item>) {
    this.name = name;
    this.mode = mode;
    this.hybrid = new HybridStorage<Item>(remote, {
      mode,
      syncOnInit: false,
      syncInterval: ms(0),
      clock: fakeClock(),
      versionOf: versionOf as NonNullable<HybridStorageOptions["versionOf"]>,
      conflictResolution: policy,
      ...(policy === "merge" && { mergeFn: merge as unknown as NonNullable<HybridStorageOptions["mergeFn"]> }),
      onDropped: (drop) => {
        if (drop.value) for (const rev of revsOf(drop.value as Item)) this.told.add(rev);
      },
    });
  }

  next(): Item {
    return { rev: `${this.name}${String(++this.count)}` };
  }

  /** This method starts a write and does not wait for it. */
  write(items: ReadonlyArray<readonly [string, Item]>, call: () => Promise<unknown>): void {
    const named = new Set(items.map(([id]) => id));
    if (this.mode === "write-through") {
      // The limit of the model
      if ([...named].some((id) => this.busy.has(id))) return;
      for (const id of named) this.busy.add(id);
    }
    const writes = items.map(([id, { rev }]): Write => ({ id, rev, outcome: "open" }));
    this.writes.push(...writes);
    const end = (outcome: Write["outcome"]): void => {
      for (const write of writes) write.outcome = outcome;
      for (const id of named) this.busy.delete(id);
    };
    this.calls.push(
      call().then(
        () => {
          expect(this.mode).not.toBe("read-only");
          end("accepted");
        },
        (error: unknown) => {
          if (this.mode === "read-only") expect(error).toBeInstanceOf(ReadOnlyError);
          // The queue has a write that waits, so its caller counts on it
          end(error instanceof PendingWriteError ? "accepted" : "refused");
        },
      ),
    );
  }

  /** The accepted writes that the server never had, that no hook got, and that this client did not replace. */
  lost(taken: ReadonlySet<string>): Write[] {
    return this.writes.filter(({ id, rev, outcome }, at) => rev !== GONE.rev && outcome !== "refused" && !taken.has(rev) && !this.told.has(rev) && !this.writes.slice(at + 1).some((later) => later.id === id && later.outcome !== "refused"));
  }
}

type Step =
  | { kind: "set" | "delete"; id: string }
  | { kind: "setBatch" | "deleteBatch"; ids: string[] }
  | { kind: "clear" | "push" | "pull" | "down" | "up" }
  | { kind: "go"; pick: number };

const id = fc.constantFrom(...IDS);
const ids = fc.array(id, { minLength: 1, maxLength: 4 });
const step: fc.Arbitrary<Step> = fc.oneof(
  { arbitrary: fc.record({ kind: fc.constant("set" as const), id }), weight: 5 },
  { arbitrary: fc.record({ kind: fc.constant("delete" as const), id }), weight: 2 },
  { arbitrary: fc.record({ kind: fc.constantFrom("setBatch" as const, "deleteBatch" as const), ids }), weight: 2 },
  { arbitrary: fc.record({ kind: fc.constantFrom("clear" as const, "down" as const) }), weight: 1 },
  { arbitrary: fc.record({ kind: fc.constant("up" as const) }), weight: 2 },
  { arbitrary: fc.record({ kind: fc.constantFrom("push" as const, "pull" as const) }), weight: 4 },
  { arbitrary: fc.record({ kind: fc.constant("go" as const), pick: fc.nat(7) }), weight: 14 },
);
const plan = fc.array(fc.record({ who: fc.nat(1), step }), { maxLength: 40, size: "max" });

async function run(modes: readonly [Mode, Mode], policy: Policy, steps: ReadonlyArray<{ who: number; step: Step }>): Promise<void> {
  const server = new InMemoryStorage<Item>({ versionOf });
  const taken = new Set<string>();
  server.observe((batch) => {
    for (const change of batch) if (change.type === "set") for (const rev of revsOf(change.value)) taken.add(rev);
  });
  const wires = [new Wire(), new Wire()] as const;
  const clients = wires.map((wire, at) => new Writer(at === 0 ? "x" : "y", modes[at]!, policy, wire.remote(server)));
  for (const { who, step: next } of steps) {
    const client = clients[who]!;
    const { hybrid } = client;
    switch (next.kind) {
      case "set": {
        const item = client.next();
        client.write([[next.id, item]], () => hybrid.set(next.id, item));
        break;
      }
      case "setBatch": {
        const items = next.ids.map((each): [string, Item] => [each, client.next()]);
        client.write(items, () => hybrid.setBatch(items));
        break;
      }
      case "delete":
        client.write([[next.id, GONE]], () => hybrid.delete(next.id));
        break;
      case "deleteBatch":
        client.write(next.ids.map((each) => [each, GONE] as const), () => hybrid.deleteBatch(next.ids));
        break;
      case "clear":
        client.write(IDS.map((each) => [each, GONE] as const), () => hybrid.clear());
        break;
      case "push":
      case "pull":
        client.calls.push((next.kind === "push" ? hybrid.syncToRemote() : hybrid.syncFromRemote()).catch(() => undefined));
        break;
      case "down":
      case "up":
        wires[who]!.down = next.kind === "down";
        break;
      case "go":
        wires[who]!.go(next.pick);
        break;
    }
    await settle();
  }

  for (const wire of wires) wire.open();
  await Promise.all(clients.flatMap(({ calls }) => calls));
  // A sync can fail while the other client still sends its queue: it finds a second conflict. The last sync cannot.
  for (let round = 0; round < 3; round++) for (const { hybrid } of clients) await hybrid.sync().catch(() => undefined);
  for (const { hybrid } of clients) await hybrid.sync();

  const expected = Object.fromEntries((await server.getEntries()).sort());
  for (const { hybrid } of clients) {
    expect(hybrid.getPendingOpsCount()).toBe(0);
    expect(Object.fromEntries((await hybrid.getEntries()).sort())).toEqual(expected);
  }
  expect(clients.flatMap((client) => client.lost(taken))).toEqual([]);
  for (const { hybrid } of clients) await hybrid.close();
}

const MODES: ReadonlyArray<readonly [Mode, Mode]> = [
  ["write-back", "write-back"],
  ["write-through", "write-through"],
  ["write-back", "write-through"],
  ["write-back", "read-only"],
  ["write-through", "read-only"],
];

describe.each(MODES)("two clients in the modes %s and %s, with parallel steps", (...modes) => {
  it.each(["remote", "local", "merge"] as const)("with the policy %s, they agree at the end and lose no accepted write", async (policy) => {
    await fc.assert(
      fc.asyncProperty(plan, (steps) => run(modes, policy, steps)),
      { numRuns: Number(process.env["MODEL_RUNS"] ?? 150) },
    );
  }, 30_000);
});

/** The plans that found a fault. Each runs in each test run. */
describe("the plans of the faults that the model found", () => {
  it("a read that fails after a write does not put the older remote value back", async () => {
    // The first pull reads the server before the write. Its value waits for the end of the write, and the next read fails.
    await run(["write-through", "read-only"], "merge", [
      { who: 0, step: { kind: "set", id: "a" } },
      { who: 0, step: { kind: "pull" } },
      { who: 0, step: { kind: "go", pick: 7 } },
      { who: 0, step: { kind: "go", pick: 0 } },
      { who: 0, step: { kind: "go", pick: 0 } },
      { who: 0, step: { kind: "pull" } },
      { who: 0, step: { kind: "go", pick: 0 } },
      { who: 0, step: { kind: "go", pick: 0 } },
      { who: 0, step: { kind: "go", pick: 0 } },
      { who: 0, step: { kind: "down" } },
      { who: 0, step: { kind: "go", pick: 0 } },
    ]);
  });
});
