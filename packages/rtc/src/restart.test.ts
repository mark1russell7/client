import { fakeClock, type FakeClock } from "@mark1russell7/algebra/clock";
import { faultPlan, faultPlanOf, faultsOf, type FaultPlan } from "@mark1russell7/rigor-chaos";
import { describe, expect, it } from "vitest";
import { FakeConnection, call, reset, settle, type SendFault } from "../test/fake-call.js";
import { DISCONNECTED_AFTER, FakeNetwork, RoutedConnection } from "../test/fake-network.js";
import { SIGNAL_WAITS } from "./browser.js";
import { DISCONNECTED_WAIT, NO_RESTART, POLITE_RESTART_WAIT, RESTART_WAITS, onConnectionState, onRemoteOffer, restartDue, type RestartState } from "./negotiation.js";
import { RtcRelay } from "./relay-mailbox.js";

describe("the restarts of a connection, as decisions", () => {
  const LOST: RestartState = { lost: true, restarts: 0 };

  it("waits after the state disconnected, and the polite side waits longer", () => {
    expect(onConnectionState(NO_RESTART, false, "disconnected")).toEqual({ state: LOST, decision: { action: "wait", ms: DISCONNECTED_WAIT } });
    expect(onConnectionState(NO_RESTART, true, "disconnected")).toEqual({ state: LOST, decision: { action: "wait", ms: DISCONNECTED_WAIT + POLITE_RESTART_WAIT } });
    expect(onConnectionState(LOST, false, "disconnected")).toEqual({ state: LOST, decision: { action: "none" } });
  });

  it("restarts the impolite side at once in the state failed, and the polite side after a wait", () => {
    for (const state of [NO_RESTART, LOST]) {
      expect(onConnectionState(state, false, "failed")).toEqual({ state: { lost: true, restarts: 1 }, decision: { action: "restart", ms: RESTART_WAITS[0] } });
    }
    expect(onConnectionState(NO_RESTART, true, "failed")).toEqual({ state: LOST, decision: { action: "wait", ms: POLITE_RESTART_WAIT } });
    expect(onConnectionState(LOST, true, "failed").decision).toEqual({ action: "none" });
  });

  it("does not restart in a loop when each restart fails at once", () => {
    const { state } = onConnectionState(NO_RESTART, false, "failed");
    expect(onConnectionState(state, false, "failed")).toEqual({ state, decision: { action: "none" } });
    expect(onConnectionState(state, false, "connecting")).toEqual({ state, decision: { action: "none" } });
  });

  it("restarts at the end of each wait, and the last wait repeats", () => {
    let state = LOST;
    const waits: number[] = [];
    for (let count = 0; count < 4; count += 1) {
      const step = restartDue(state, false);
      state = step.state;
      if (step.decision.action === "restart") waits.push(step.decision.ms);
    }
    expect(waits).toEqual([RESTART_WAITS[0], RESTART_WAITS[1], RESTART_WAITS[1], RESTART_WAITS[1]]);
    expect(restartDue(NO_RESTART, false)).toEqual({ state: NO_RESTART, decision: { action: "none" } });
  });

  it("takes an offer of the other side as a restart only while the path is lost", () => {
    expect(onRemoteOffer(LOST, true)).toEqual({ state: { lost: true, restarts: 1 }, decision: { action: "wait", ms: RESTART_WAITS[0]! + POLITE_RESTART_WAIT } });
    expect(onRemoteOffer(NO_RESTART, true)).toEqual({ state: NO_RESTART, decision: { action: "none" } });
  });

  it("stops the wait in the states connected and closed", () => {
    for (const end of ["connected", "closed"]) expect(onConnectionState({ lost: true, restarts: 3 }, true, end)).toEqual({ state: NO_RESTART, decision: { action: "clear" } });
  });
});

/** The longest time from the new path to the sound, in milliseconds. */
const LIMIT = 10_000;
const CUT_AT = 5_000;
const STEP = 500;

/** The plan of one cut of the path of the call. The new path is there after `length` milliseconds. */
const pathCut = (length: number): FaultPlan => faultPlanOf([], [{ window: { from: CUT_AT, to: CUT_AT + length }, direction: "up", at: { ms: 0 }, kind: "cut" }]);

interface Sides {
  readonly clock: FakeClock;
  readonly connections: readonly RoutedConnection[];
  readonly people: readonly ReturnType<typeof call>[];
  readonly offers: string[];
  readonly run: (until: number, stop?: () => boolean) => Promise<void>;
  readonly hasSound: () => boolean;
  readonly end: () => Promise<void>;
}

/** This function starts a call of ana and ben on a network with a plan of cuts, and runs it to the first cut. */
async function start(ids: readonly string[], plan: FaultPlan, options: { readonly deaf?: string | undefined; readonly fault?: SendFault | undefined } = {}): Promise<Sides> {
  const clock = fakeClock(0);
  const network = new FakeNetwork(clock, plan);
  const left = [...ids];
  const relay = new RtcRelay({ clock, newId: () => left.shift()! });
  const connections: RoutedConnection[] = [];
  const offers: string[] = [];
  const fault: SendFault = (person, body) => {
    if (body.kind === "description" && body.description.type === "offer") offers.push(person);
    return options.fault?.(person, body);
  };
  const run: Sides["run"] = async (until, stop = () => false) => {
    while (clock.now() < until && !stop()) {
      await clock.advance(STEP);
      await settle(4);
    }
  };
  const people: ReturnType<typeof call>[] = [];
  for (const person of ["ana", "ben"]) {
    people.push(
      call(() => relay, person, clock, fault, true, () => {
        const pc = new RoutedConnection(person, network, person !== options.deaf);
        connections.push(pc);
        return pc;
      }),
    );
    await settle();
  }
  const hasSound = (): boolean => connections.length === 2 && connections.every((pc) => pc.hasSound && pc.connectionState === "connected");
  await run(CUT_AT - STEP);
  expect(hasSound()).toBe(true);
  offers.length = 0;
  const end = async (): Promise<void> => {
    for (const { handle } of people) await handle.leave();
    relay.close();
  };
  return { clock, connections, people, offers, run, hasSound, end };
}

const IDS = [["a", "b"], ["b", "a"]] as const;

describe("a call whose path is cut", () => {
  // With a cut of 1 ms, the new path is there at once: this is a change of the network. The other cuts end after one restart or more.
  const cases = IDS.flatMap((ids) => [1, 3_000, 20_000, 40_000].flatMap((length) => [undefined, "ana", "ben"].map((deaf) => ({ ids, length, deaf }))));
  it.each(cases)("has sound again within 10 s of the new path (ids $ids, a cut of $length ms, no loss seen by $deaf)", async ({ ids, length, deaf }) => {
    const sides = await start(ids, pathCut(length), { deaf });
    const first = [...sides.connections];
    await sides.run(CUT_AT);
    expect(sides.hasSound()).toBe(false);
    await sides.run(CUT_AT + length + LIMIT, () => sides.clock.now() >= CUT_AT + length && sides.hasSound());
    expect(sides.hasSound()).toBe(true);
    expect(sides.clock.now()).toBeLessThanOrEqual(CUT_AT + length + LIMIT);
    // The same connections have sound again: no side joined again, and each side keeps its remote stream.
    expect(sides.connections).toEqual(first);
    for (const { handle } of sides.people) expect(handle.state()).toMatchObject({ status: "in-call", error: undefined, members: [{ connection: "connected" }] });
    // After the sound, no more restart comes.
    const offers = sides.offers.length;
    await sides.run(sides.clock.now() + 30_000);
    expect(sides.offers).toHaveLength(offers);
    expect(sides.hasSound()).toBe(true);
    await sides.end();
  });

  it.each(IDS)("starts with one offer, from the impolite side, so no side rolls back (ids %s, %s)", async (...ids) => {
    const sides = await start(ids, pathCut(1));
    await sides.run(CUT_AT + LIMIT);
    expect(sides.offers).toEqual([ids[0] === "b" ? "ana" : "ben"]);
    expect(sides.connections.map((pc) => pc.rollbacks)).toEqual([0, 0]);
    await sides.end();
  });

  it.each(Array.from({ length: 12 }, (_, seed) => seed))("has sound again when cuts of the relay calls come too (seed %i)", async (seed) => {
    // Connection 0 is ana and connection 1 is ben. A frame is one relay call of a signal after the join.
    const perConnection = 2;
    const plan = faultPlan({ connections: 2, perConnection, kinds: { cut: 1, reset: 1 }, within: { frame: 4 } }, seed);
    const frames = new Map<string, number>();
    let cuts = 0;
    let on = false;
    const fault: SendFault = (person) => {
      if (!on) return undefined;
      const frame = frames.get(person) ?? 0;
      frames.set(person, frame + 1);
      const hit = faultsOf(plan, person === "ana" ? 0 : 1).find(({ at }) => "frame" in at && at.frame === frame);
      if (hit === undefined) return undefined;
      cuts += 1;
      if (hit.direction === "up") throw reset();
      return "after";
    };
    const sides = await start(IDS[seed % 2]!, pathCut(1), { fault });
    on = true;
    // Each cut call goes again after a wait, and the calls of the two sides come one after the other.
    const waits = SIGNAL_WAITS.slice(0, perConnection).reduce((sum, wait) => sum + wait, 0) * 2;
    await sides.run(CUT_AT + STEP);
    expect(sides.hasSound()).toBe(false);
    await sides.run(CUT_AT + 1 + LIMIT + waits, sides.hasSound);
    expect(sides.hasSound()).toBe(true);
    await sides.run(sides.clock.now() + 2_000);
    expect(cuts).toBeGreaterThan(0);
    for (const { handle } of sides.people) expect(handle.state().error).toBeUndefined();
    await sides.end();
  });

  // The relay gives a good reply to the lost signal, so its sender sees no error.
  it.each(IDS.flatMap((ids) => [undefined, "ana", "ben"].map((deaf) => ({ ids, deaf }))))("has sound again when one signal of the restart is lost, for each signal in turn (ids $ids, no loss seen by $deaf)", async ({ ids, deaf }) => {
    const lost = new Set<string>();
    for (let frame = 0; ; frame += 1) {
      const plan = faultPlanOf([{ connection: 0, direction: "up", at: { frame }, kind: "drop", count: 1 }]);
      let on = false;
      let next = 0;
      let hit: string | undefined;
      const fault: SendFault = (_, body) => {
        if (!on) return undefined;
        const at = next;
        next += 1;
        if (!faultsOf(plan, 0).some((one) => "frame" in one.at && one.at.frame === at)) return undefined;
        hit = body.kind === "description" ? body.description.type : body.kind;
        return "lost";
      };
      const sides = await start(ids, pathCut(1), { deaf, fault });
      on = true;
      await sides.run(CUT_AT + STEP);
      // The next restart comes after one wait more.
      await sides.run(CUT_AT + 1 + LIMIT * 2, sides.hasSound);
      const name = `signal ${String(frame)} of the restart: ${String(hit)}`;
      expect(sides.hasSound(), name).toBe(true);
      await sides.run(sides.clock.now() + 30_000);
      expect(sides.hasSound(), name).toBe(true);
      for (const { handle } of sides.people) expect(handle.state(), name).toMatchObject({ status: "in-call", error: undefined });
      await sides.end();
      if (hit === undefined) break;
      lost.add(hit);
    }
    for (const word of ["offer", "answer", "candidate"]) expect(lost).toContain(word);
  });

  it("restarts nothing when the connection comes back alone", async () => {
    const sides = await start(IDS[0], faultPlanOf([]));
    for (const pc of sides.connections) pc.become("disconnected");
    await sides.run(sides.clock.now() + DISCONNECTED_WAIT - STEP);
    for (const pc of sides.connections) pc.become("connected");
    await sides.run(sides.clock.now() + LIMIT);
    expect(sides.connections.map((pc) => pc.restarts)).toEqual([0, 0]);
    expect(sides.offers).toEqual([]);
    await sides.end();
  });

  it("restarts nothing after a member left", async () => {
    const sides = await start(IDS[0], pathCut(1));
    await sides.run(CUT_AT + DISCONNECTED_AFTER);
    expect(sides.connections.map((pc) => pc.connectionState)).toEqual(["disconnected", "disconnected"]);
    await sides.end();
    await sides.run(sides.clock.now() + LIMIT * 3);
    for (const pc of sides.connections) pc.become("failed");
    await sides.run(sides.clock.now() + LIMIT * 3);
    expect(sides.connections.map((pc) => pc.restarts)).toEqual([0, 0]);
  });

  it("goes on with no restart when the connection has no restartIce", async () => {
    const clock = fakeClock(0);
    let n = 0;
    const relay = new RtcRelay({ clock, newId: () => `p${String(++n)}` });
    const made: FakeConnection[] = [];
    const connect = (): FakeConnection => {
      const pc = new FakeConnection("old");
      Object.defineProperty(pc, "restartIce", { value: undefined });
      made.push(pc);
      return pc;
    };
    const ana = call(() => relay, "ana", clock, undefined, true, connect);
    await settle();
    const ben = call(() => relay, "ben", clock, undefined, true, connect);
    await settle();
    for (const pc of made) pc.become("failed");
    await clock.advance(LIMIT);
    await settle();
    for (const { handle } of [ana, ben]) expect(handle.state()).toMatchObject({ status: "in-call", error: undefined, members: [{ connection: "failed" }] });
    for (const { handle } of [ana, ben]) await handle.leave();
    relay.close();
  });
});
