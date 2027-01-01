import { describe, expect, it } from "vitest";
import { fakeClock } from "@mark1russell7/service/testing";
import { NORMAL_RUN_MS, PassSlots, SLOW_RUN_MS, type NextView } from "./pass-slots.js";

/** A pass that the test ends, with a note of its start. */
function held(started: string[], name: string): { pass: () => Promise<void>; end: () => void } {
  let end = (): void => undefined;
  const wait = new Promise<void>((resolve) => (end = resolve));
  return {
    pass: () => {
      started.push(name);
      return wait;
    },
    end: () => end(),
  };
}

const turn = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

describe("PassSlots", () => {
  for (const slow of [1, 32, 100]) {
    it(`gives a normal partition a place at once while ${slow} slow partitions run and wait`, async () => {
      const slots = new PassSlots(32);
      const started: string[] = [];
      const passes = Array.from({ length: slow }, (_, index) => held(started, `slow-${index}`));
      passes.forEach((_, index) => slots.note(`slow-${index}`, "v", SLOW_RUN_MS + 1));
      const work = passes.map((entry, index) => slots.run(`slow-${index}`, entry.pass));
      await turn();
      expect(started).toHaveLength(Math.min(slow, 16));

      const normal = held(started, "normal");
      const done = slots.run("normal", normal.pass);
      await turn();
      expect(started.at(-1)).toBe("normal");

      // Each slow pass still runs, in the order of the calls
      normal.end();
      for (const entry of passes) entry.end();
      await Promise.all([...work, done]);
      expect(started.filter((name) => name !== "normal")).toEqual(passes.map((_, index) => `slow-${index}`));
    });
  }

  it("gives the normal partitions each place, and never more than the places at one time", async () => {
    const slots = new PassSlots(4);
    const started: string[] = [];
    const passes = Array.from({ length: 6 }, (_, index) => held(started, `t${index}`));
    const work = passes.map((entry, index) => slots.run(`t${index}`, entry.pass));
    await turn();
    expect(started).toEqual(["t0", "t1", "t2", "t3"]);
    for (const entry of passes) entry.end();
    await Promise.all(work);
    expect(started).toHaveLength(6);
  });

  it("notes a slow view one time, and a partition is normal again when its last slow view is fast or gone", async () => {
    const slots = new PassSlots(2);
    expect(slots.note("a", "v1", SLOW_RUN_MS)).toBe(false);
    expect(slots.note("a", "v1", SLOW_RUN_MS + 1)).toBe(true);
    expect(slots.note("a", "v1", SLOW_RUN_MS + 1)).toBe(false);
    expect(slots.note("a", "v2", SLOW_RUN_MS + 1)).toBe(true);
    slots.note("b", "v", SLOW_RUN_MS + 1);

    // The one slow place has a pass of b, so a waits while it has a slow view
    const started: string[] = [];
    const slow = held(started, "b");
    const work = [slots.run("b", slow.pass)];
    slots.note("a", "v1", 1);
    work.push(slots.run("a", async () => void started.push("a, slow")));
    await turn();
    expect(started).toEqual(["b"]);
    slots.forget("a", "v2");
    work.push(slots.run("a", async () => void started.push("a, normal")));
    await turn();
    expect(started).toEqual(["b", "a, normal"]);
    slow.end();
    await Promise.all(work);
  });

  it("keeps a slow view slow until a run of at most half the limit, so a view near the limit does not change each time", async () => {
    const slots = new PassSlots(1);
    const limitOf = (): Promise<number | undefined> => slots.run("a", (next) => next());
    expect(await limitOf()).toBe(SLOW_RUN_MS);
    slots.note("a", "v", SLOW_RUN_MS + 1);
    expect(await limitOf()).toBeUndefined();
    expect(slots.note("a", "v", NORMAL_RUN_MS + 1)).toBe(false);
    expect(await limitOf()).toBeUndefined();
    slots.note("a", "v", NORMAL_RUN_MS);
    expect(await limitOf()).toBe(SLOW_RUN_MS);
  });

  it("moves a pass to a slow place at once when its partition becomes slow", async () => {
    const slots = new PassSlots(1);
    const kinds: string[] = [];
    await slots.run(
      "a",
      async (next) => {
        expect(await next()).toBe(SLOW_RUN_MS);
        slots.note("a", "v", SLOW_RUN_MS + 1);
        expect(await next()).toBeUndefined();
        expect(await next()).toBeUndefined();
      },
      (kind) => void kinds.push(kind)
    );
    expect(kinds).toEqual(["normal", "slow"]);
  });

  it("moves a pass to a slow place before its next view, only when it held a normal place for more than the limit", async () => {
    const clock = fakeClock();
    const slots = new PassSlots(2, clock);
    const kinds: string[] = [];
    const views: string[] = [];
    let next: NextView = async () => undefined;
    let end = (): void => undefined;
    const pass = slots.run(
      "a",
      async (give) => {
        next = give;
        await new Promise<void>((resolve) => (end = resolve));
      },
      (kind, waitedMs) => void kinds.push(`${kind} ${waitedMs}`)
    );
    await turn();
    clock.block(SLOW_RUN_MS);
    await next();
    expect(kinds).toEqual(["normal 0"]);

    // The one slow place is held, so the pass gives its place to a normal partition and waits
    const started: string[] = [];
    slots.note("slow", "v", SLOW_RUN_MS + 1);
    const other = held(started, "slow");
    const slow = slots.run("slow", other.pass);
    await turn();
    clock.block(1);
    const moved = next().then(() => void views.push("next view of a"));
    await expect(slots.run("normal", async () => "ran")).resolves.toBe("ran");
    expect([started, views]).toEqual([["slow"], []]);
    clock.block(300);
    other.end();
    await Promise.all([slow, moved]);
    expect(views).toEqual(["next view of a"]);
    expect(kinds).toEqual(["normal 0", "slow 300"]);

    // A pass on a slow place keeps it
    clock.block(SLOW_RUN_MS * 5);
    await next();
    expect(kinds).toHaveLength(2);
    end();
    await pass;
    // Each place came back
    const last = [held(started, "n1"), held(started, "n2")];
    const work = last.map((entry) => slots.run("n", entry.pass));
    await turn();
    expect(started).toEqual(["slow", "n1", "n2"]);
    for (const entry of last) entry.end();
    await Promise.all(work);
  });

  it("gives the place back when a pass fails", async () => {
    const slots = new PassSlots(1);
    slots.note("a", "v", SLOW_RUN_MS + 1);
    await expect(slots.run("a", () => Promise.reject(new Error("no")))).rejects.toThrow("no");
    await expect(slots.run("a", async () => 1)).resolves.toBe(1);
  });
});
