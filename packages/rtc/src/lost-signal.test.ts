// A call in which one signal is lost with no word: the sender has a good reply, and the signal never comes to the other side.
import { fakeClock, type FakeClock } from "@mark1russell7/algebra/clock";
import { faultPlanOf, faultsOf, type FaultPlan } from "@mark1russell7/rigor-chaos";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { describe, expect, it } from "vitest";
import { CheckedConnection, type Pair } from "../test/checked-connection.js";
import { call, reset, settle, type SendFault } from "../test/fake-call.js";
import { FAILED_AFTER } from "../test/fake-network.js";
import { NEW_NEGOTIATION, NEW_WAIT, POLITE_RESTART_WAIT, newWait, onDescription } from "./negotiation.js";
import { RtcRelay } from "./relay-mailbox.js";
import { decodeBody, type SignalBody } from "./signal.js";
import { RTC_SCOPE, RTC_SIDE, SECOND_OFFERS, SECOND_OFFER_EVENT } from "./telemetry.js";

const IDS = [["a", "b"], ["b", "a"]] as const;
const STEP = 250;
const PEOPLE = ["ana", "ben"];

const wordOf = (body: SignalBody): string => (body.kind === "description" ? body.description.type : body.kind);

/** This function makes the fault of a plan. Connection 0 is ana, connection 1 is ben, and a frame is one signal to the relay. */
function faultOf(plan: FaultPlan, sent: string[][]): SendFault {
  return (person, body) => {
    const connection = PEOPLE.indexOf(person);
    const frame = sent[connection]!.push(wordOf(body)) - 1;
    return faultsOf(plan, connection).some(({ at, kind }) => kind === "drop" && "frame" in at && at.frame === frame) ? "drop" : undefined;
  };
}

interface Run {
  readonly clock: FakeClock;
  readonly pair: Pair;
  readonly people: readonly ReturnType<typeof call>[];
  readonly run: (ms: number, stop?: () => boolean) => Promise<void>;
  readonly isConnected: () => boolean;
  readonly end: () => Promise<void>;
}

async function start(ids: readonly string[], fault: SendFault | ((clock: FakeClock) => SendFault)): Promise<Run> {
  const clock = fakeClock(0);
  const left = [...ids];
  const relay = new RtcRelay({ clock, newId: () => left.shift()! });
  const pair: Pair = [];
  const people: ReturnType<typeof call>[] = [];
  const send = fault.length === 1 ? (fault as (clock: FakeClock) => SendFault)(clock) : (fault as SendFault);
  for (const person of PEOPLE) {
    people.push(call(() => relay, person, clock, send, true, () => new CheckedConnection(person, pair, clock)));
    await settle(10);
  }
  return {
    clock,
    pair,
    people,
    run: async (ms, stop = () => false) => {
      const until = clock.now() + ms;
      while (clock.now() < until && !stop()) {
        await clock.advance(STEP);
        await settle(6);
      }
    },
    isConnected: () => people.every(({ handle }) => handle.state().members.length === 1 && handle.state().members.every((member) => member.connection === "connected")),
    end: async () => {
      for (const { handle } of people) await handle.leave();
      relay.close();
    },
  };
}

/** A signal that the other side needs. A lost `hello` changes nothing. */
const NEEDED = new Set(["offer", "answer", "candidate"]);
/** The longest time to the connection: the wait in the state `new`, a wait for a failed check, and a restart. */
const LIMIT = newWait(true) + FAILED_AFTER + 10_000;

describe("a call that loses one signal", () => {
  it.each(IDS)("connects when each signal is lost one time in turn (ids %s, %s)", async (...ids) => {
    const clean: string[][] = [[], []];
    const first = await start(ids, faultOf(faultPlanOf([]), clean));
    expect(first.isConnected()).toBe(true);
    await first.end();
    const signals = clean.flatMap((words, connection) => words.map((word, frame) => ({ connection, frame, word })));
    expect(new Set(signals.map(({ word }) => word))).toEqual(new Set(["hello", ...NEEDED]));

    for (const { connection, frame, word } of signals) {
      const name = `${word} of ${PEOPLE[connection]!} (frame ${frame})`;
      const sent: string[][] = [[], []];
      const sides = await start(ids, faultOf(faultPlanOf([{ connection, direction: "up", at: { frame }, kind: "drop", count: 1 }]), sent));
      expect(sides.isConnected(), `${name}: the loss shows at the start`).toBe(!NEEDED.has(word));
      await sides.run(LIMIT, sides.isConnected);
      expect(sides.isConnected(), name).toBe(true);
      for (const { handle } of sides.people) expect(handle.state().error, name).toBeUndefined();
      // After the connection, no more offer comes.
      const count = sent.flat().length;
      await sides.run(30_000);
      expect(sent.flat(), name).toHaveLength(count);
      expect(sides.isConnected(), name).toBe(true);
      await sides.end();
    }
  });

  it.each(IDS)("makes one more offer after %s, %s stayed new for the wait, and again while each offer is lost", async (...ids) => {
    const offers: [string, number][] = [];
    const sides = await start(ids, (clock: FakeClock): SendFault => (person, body) => {
      if (wordOf(body) !== "offer") return undefined;
      offers.push([person, clock.now()]);
      return clock.now() < NEW_WAIT * 2 ? "drop" : undefined;
    });
    const impolite = ids[0] === "b" ? "ana" : "ben";
    await sides.run(NEW_WAIT * 2 + STEP);
    expect(offers.filter(([person]) => person === impolite).map(([, at]) => at)).toEqual([0, NEW_WAIT, NEW_WAIT * 2]);
    expect(sides.isConnected()).toBe(true);
    await sides.end();
  });

  it("makes no more offer after the member left, and none while a signal still goes to the relay", async () => {
    let offers = 0;
    let isDown = true;
    const sides = await start(["b", "a"], (person, body) => {
      if (person === "ana" && isDown) throw reset();
      if (person === "ana" && wordOf(body) === "offer") offers += 1;
      return undefined;
    });
    await sides.run(NEW_WAIT * 3);
    isDown = false;
    await sides.run(5_000, sides.isConnected);
    expect(sides.isConnected()).toBe(true);
    expect(offers).toBe(1);
    await sides.end();

    let sent = 0;
    const left = await start(["b", "a"], (): "drop" => {
      sent += 1;
      return "drop";
    });
    await left.people[1]!.handle.leave();
    await settle();
    const before = sent;
    await left.run(NEW_WAIT * 3);
    expect(sent).toBe(before);
    await left.end();
  });

  it("does not take a late answer to an offer that a later offer replaced", async () => {
    const sides = await start(["b", "a"], (clock: FakeClock): SendFault => (person, body) => {
      // The answer of ben waits at the relay call for more than the wait in the state new.
      if (person === "ben" && wordOf(body) === "answer" && clock.now() < NEW_WAIT + 1_000) throw reset();
      return undefined;
    });
    await sides.run(NEW_WAIT + STEP);
    expect(sides.pair.find((pc) => pc.owner === "ana")!.localDescription?.sdp).toMatch(/^offer-2/);
    await sides.run(8_000, sides.isConnected);
    expect(sides.isConnected()).toBe(true);
    // No check of the path failed: the time is less than the time of a failed check.
    expect(sides.clock.now()).toBeLessThan(FAILED_AFTER);
    for (const { handle } of sides.people) expect(handle.state().error).toBeUndefined();
    await sides.end();
  });

  it("records the second offer and the failures, with no name and no error text", async () => {
    const telemetry = captureTelemetry();
    const unregister = telemetry.register();
    try {
      let isDown = true;
      const sides = await start(["b", "a"], (person, body) => {
        if (person === "ana" && wordOf(body) === "offer" && isDown) {
          isDown = false;
          return "drop";
        }
        if (person === "ben" && wordOf(body) === "answer" && !isDown) {
          isDown = true;
          throw reset();
        }
        return undefined;
      });
      await sides.run(LIMIT, sides.isConnected);
      await sides.end();
      const logs = (await telemetry.logRecords()).filter((record) => record.instrumentationScope.name === RTC_SCOPE);
      expect(logs.find((record) => record.eventName === SECOND_OFFER_EVENT)?.attributes).toEqual({ [RTC_SIDE]: "impolite" });
      expect(logs.find((record) => record.eventName === "rtc.signal.failed")?.attributes).toEqual({ "error.type": "NETWORK_ERROR" });
      expect(JSON.stringify(logs.map(({ body, attributes }) => [body, attributes]))).not.toMatch(/ana|ben|connection was reset/);
      const points = (await telemetry.metricPoints()).filter((point) => point.name === SECOND_OFFERS);
      expect(points).toMatchObject([{ value: 1, attributes: { [RTC_SIDE]: "impolite" } }]);
    } finally {
      unregister();
      await telemetry.shutdown();
    }
  });
});

describe("the decisions", () => {
  it("gives the polite side a longer wait", () => {
    expect([newWait(false), newWait(true)]).toEqual([NEW_WAIT, NEW_WAIT + POLITE_RESTART_WAIT]);
  });

  it("ignores an answer with the number of an old offer only", () => {
    const decide = (type: "offer" | "answer", offer: number | undefined) => onDescription(NEW_NEGOTIATION, false, type === "offer" ? "stable" : "have-local-offer", { type, offer }, 2).decision.action;
    expect([decide("answer", 1), decide("answer", 2), decide("answer", undefined), decide("offer", 1)]).toEqual(["ignore", "accept", "accept", "accept"]);
  });

  it("decodes the number of an offer, and refuses a bad one", () => {
    const description = { type: "answer", sdp: "v=0\r\n" };
    const read = (offer: unknown) => decodeBody({ kind: "description", description, ...(offer === undefined ? {} : { offer }) });
    expect(read(3)).toEqual({ tag: "ok", value: { kind: "description", description, offer: 3 } });
    expect(read(undefined)).toEqual({ tag: "ok", value: { kind: "description", description } });
    for (const offer of [0, -1, 1.5, "1", null]) expect(read(offer)).toMatchObject({ tag: "err" });
  });
});
