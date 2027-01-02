// The follow helper of a page: it opens the stream again from the last cursor after a cut, with a wait that grows.
import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createPageFollow, type PageFollowItem, type PageFollowOptions, type PageFollowReason } from "./page-follow.js";

/** One open of the fake stream: its input, the item sink and the controls of its end. */
interface Open {
  readonly input: { readonly cursor?: string; readonly reason: PageFollowReason };
  readonly push: (item: unknown) => void;
  readonly end: () => void;
  readonly fail: (error: unknown) => void;
  aborted: boolean;
}

const WATCH_MS = 5_000;
const cut = Object.assign(new Error("The server does not answer."), { code: "unavailable" });
const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

/** A helper on a fake stream, a fake timer list and a fixed random part. */
function setup(extra: Partial<PageFollowOptions> = {}) {
  const opens: Open[] = [];
  const changes: PageFollowItem[] = [];
  const lives: boolean[] = [];
  // The waits before a new open. The watches of the silence of a stream are apart, so a test runs them only when it asks.
  const timers: { ms: number; run: () => void }[] = [];
  const watches: (() => void)[] = [];
  let wall = 10_000;
  const options: PageFollowOptions = {
    open: (input, onItem, signal) =>
      new Promise<void>((resolve, reject) => {
        const one: Open = { input, push: onItem, end: () => resolve(), fail: reject, aborted: false };
        (signal as AbortSignal).addEventListener("abort", () => (one.aborted = true));
        opens.push(one);
      }),
    change: (item) => changes.push(item),
    live: (on) => lives.push(on),
    refused: (error) => (error as { code?: unknown }).code !== "unavailable",
    setTimeout: (run, ms) => (ms === WATCH_MS ? watches.push(run) : timers.push({ ms, run })),
    now: () => wall,
    abort: () => new AbortController(),
    random: () => 1,
    silentMs: 3 * WATCH_MS,
    ...extra,
  };
  const follow = createPageFollow(options);
  const tick = (): void => {
    const timer = timers.shift();
    timer?.run();
  };
  const watch = (): void => {
    for (const run of watches.splice(0)) run();
  };
  return { options, follow, opens, changes, lives, timers, tick, watch, setWall: (ms: number) => (wall = ms) };
}

const change = (seq: number, at = 9_000) => ({ kind: "change", cursor: `e:${seq}:${seq}`, epoch: "e", seq, artifact: seq, at });

describe("the follow client of a page", () => {
  it("opens with no cursor, gives each change, and is live after caught-up", () => {
    const { follow, opens, changes, lives } = setup();
    follow.start();
    expect(opens.map((one) => one.input)).toEqual([{ reason: "first" }]);
    opens[0]!.push(change(1));
    opens[0]!.push({ kind: "caught-up", cursor: "e:1:1" });
    expect(changes.map((item) => item.seq)).toEqual([1]);
    expect(lives).toEqual([true]);
    expect(follow.state()).toMatchObject({ live: true, cursor: "e:1:1", opens: 1, reconnects: 0, lagMs: 1_000 });
  });

  it("opens again from the last cursor after a cut, after a wait that doubles to the limit, and counts each reconnect", async () => {
    const { follow, opens, lives, timers, tick } = setup({ maxWaitMs: 4_000 });
    follow.start();
    opens[0]!.push(change(3));
    opens[0]!.push({ kind: "caught-up", cursor: "e:3:3" });
    const waits: number[] = [];
    for (let index = 0; index < 4; index++) {
      opens.at(-1)!.fail(cut);
      await flush();
      waits.push(timers[0]!.ms);
      tick();
    }
    expect(waits).toEqual([1_000, 2_000, 4_000, 4_000]);
    expect(opens.slice(1).map((one) => one.input)).toEqual(Array.from({ length: 4 }, () => ({ cursor: "e:3:3", reason: "drop" })));
    expect(lives).toEqual([true, false]);
    expect(follow.state()).toMatchObject({ live: false, reconnects: 4, opens: 5 });
    // A live stream sets the wait back to the first wait.
    opens.at(-1)!.push({ kind: "caught-up", cursor: "e:3:3" });
    opens.at(-1)!.fail(cut);
    await flush();
    expect(timers.at(-1)?.ms).toBe(1_000);
  });

  it("opens again when a live stream is silent for the silent time, and counts the reconnect one time", async () => {
    const { follow, opens, timers, watch, setWall } = setup();
    follow.start();
    opens[0]!.push({ kind: "caught-up", cursor: "e:0:0" });
    setWall(10_000 + 2 * WATCH_MS);
    opens[0]!.push({ kind: "beat", cursor: "e:0:0" });
    watch();
    expect([opens[0]!.aborted, timers.length]).toEqual([false, 0]);
    setWall(10_000 + 5 * WATCH_MS);
    watch();
    expect(opens[0]!.aborted).toBe(true);
    // The close of the silent stream also ends its read with an error. It adds no second wait.
    opens[0]!.fail(cut);
    await flush();
    expect(timers).toHaveLength(1);
    timers.shift()!.run();
    expect(opens[1]?.input).toEqual({ cursor: "e:0:0", reason: "drop" });
    expect(follow.state()).toMatchObject({ reconnects: 1, heardAt: 10_000 + 2 * WATCH_MS });
  });

  it("renews at once from its cursor after a clean end, and counts no reconnect", async () => {
    const { follow, opens } = setup();
    follow.start();
    opens[0]!.push({ kind: "caught-up", cursor: "e:0:0" });
    opens[0]!.end();
    await flush();
    expect(opens[1]?.input).toEqual({ cursor: "e:0:0", reason: "renew" });
    expect(follow.state().reconnects).toBe(0);
  });

  it("waits after an end with no item, so a broken server gets no loop of opens", async () => {
    const { follow, opens, timers } = setup();
    follow.start();
    opens[0]!.end();
    await flush();
    expect(opens).toHaveLength(1);
    expect(timers).toHaveLength(1);
  });

  it("stops at a refusal, so the page keeps its poll", async () => {
    const { follow, opens, timers, lives } = setup();
    follow.start();
    opens[0]!.push({ kind: "caught-up", cursor: "e:0:0" });
    opens[0]!.fail(Object.assign(new Error("not a procedure"), { code: "invalid_argument" }));
    await flush();
    expect([opens.length, timers.length, lives]).toEqual([1, 0, [true, false]]);
    expect(follow.state()).toMatchObject({ refused: true, stopped: true });
    follow.start();
    expect(opens).toHaveLength(1);
  });

  it("closes the stream at stop, ignores its late items, and opens again from its cursor at start", async () => {
    const { follow, opens, changes } = setup();
    follow.start();
    opens[0]!.push(change(1));
    follow.stop();
    expect(opens[0]!.aborted).toBe(true);
    opens[0]!.push(change(2));
    opens[0]!.fail(cut);
    await flush();
    expect(changes.map((item) => item.seq)).toEqual([1]);
    follow.start();
    expect(opens[1]?.input).toEqual({ cursor: "e:1:1", reason: "renew" });
  });

  it("opens each time from the cursor of the last item, for each run of items, cuts and clean ends", async () => {
    const event = fc.oneof(fc.record({ kind: fc.constant("item" as const), seq: fc.nat(50) }), fc.constant({ kind: "caught-up" as const }), fc.constant({ kind: "cut" as const }), fc.constant({ kind: "end" as const }));
    await fc.assert(
      fc.asyncProperty(fc.array(event, { maxLength: 30 }), async (run) => {
        const { follow, opens, timers, tick } = setup();
        follow.start();
        let last: string | undefined;
        let cuts = 0;
        for (const step of run) {
          const open = opens.at(-1)!;
          const count = opens.length;
          if (step.kind === "item") {
            open.push(change(step.seq));
            last = `e:${step.seq}:${step.seq}`;
          } else if (step.kind === "caught-up") open.push({ kind: "caught-up", ...(last === undefined ? {} : { cursor: last }) });
          else {
            if (step.kind === "cut") open.fail(cut);
            else open.end();
            await flush();
            while (timers.length > 0) tick();
            if (opens.length === count) continue;
            const next = opens.at(-1)!;
            expect(next.input.cursor).toBe(last);
            if (next.input.reason === "drop") cuts += 1;
          }
        }
        expect(follow.state().reconnects).toBe(cuts);
      }),
      { seed: seedOf("page-follow-last-cursor"), numRuns: 120 },
    );
  });

  it("counts a stop and a start after a live stream as a renew, also after a failure before", async () => {
    const { follow, opens, tick } = setup();
    follow.start();
    opens[0]!.push({ kind: "caught-up", cursor: "e:1:1" });
    opens[0]!.fail(cut);
    await flush();
    tick();
    opens[1]!.push({ kind: "caught-up", cursor: "e:1:1" });
    for (let count = 0; count < 2; count++) {
      follow.stop();
      follow.start();
      opens.at(-1)!.push({ kind: "caught-up", cursor: "e:1:1" });
    }
    expect(opens.map((one) => one.input.reason)).toEqual(["first", "drop", "renew", "renew"]);
    expect(follow.state().reconnects).toBe(1);
  });

  it("waits and opens again when open throws directly", async () => {
    let calls = 0;
    const { follow, timers, tick } = setup({
      open: () => {
        calls += 1;
        throw cut;
      },
    });
    expect(() => follow.start()).not.toThrow();
    await flush();
    expect(timers.map((timer) => timer.ms)).toEqual([1_000]);
    tick();
    await flush();
    expect([calls, timers.length, follow.state().stopped]).toEqual([2, 1, false]);
  });

  it("drops a cursor that the server does not know, and tells the page", async () => {
    const resets: PageFollowItem[] = [];
    const { follow, opens, changes } = setup({ reset: (item) => resets.push(item) });
    follow.start();
    opens[0]!.push(change(7));
    opens[0]!.push({ kind: "reset", reason: "CURSOR_UNKNOWN" });
    opens[0]!.end();
    await flush();
    expect(resets).toEqual([{ kind: "reset", reason: "CURSOR_UNKNOWN" }]);
    expect(changes.map((item) => item.seq)).toEqual([7]);
    expect(opens[1]?.input).toEqual({ reason: "renew" });
    opens[1]!.push({ kind: "reset", cursor: "f:0:0" });
    expect(follow.state().cursor).toBe("f:0:0");
  });

  it("gives the items the type of the page", () => {
    interface Row extends PageFollowItem {
      readonly row?: string;
    }
    const rows: (string | undefined)[] = [];
    const follow = createPageFollow<Row>({
      ...setup().options,
      open: (_input, onItem) => {
        onItem({ kind: "change", row: "a" });
        return new Promise(() => undefined);
      },
      change: (item) => rows.push(item.row),
      reset: (item) => rows.push(item.row),
    });
    follow.start();
    expect(rows).toEqual(["a"]);
  });

  // The mutation tests add calls to the source, so its text then uses names from outside its body
  it.skipIf(process.env["STRYKER_MUTATOR_WORKER"] !== undefined)("uses nothing from outside its body, so a page can take its source as text", async () => {
    const make = new Function(`return (${createPageFollow.toString()})`)() as typeof createPageFollow;
    const lives: boolean[] = [];
    const follow = make({
      open: async (_input, onItem) => {
        onItem({ kind: "caught-up", cursor: "e:0:0" });
        return new Promise(() => undefined);
      },
      change: () => undefined,
      live: (on) => lives.push(on),
      refused: () => false,
      setTimeout: () => 0,
      now: () => 0,
      abort: () => new AbortController(),
    });
    follow.start();
    await flush();
    follow.stop();
    expect(lives).toEqual([true, false]);
  });
});
