import { fakeClock } from "@mark1russell7/algebra/clock";
import { faultPlanOf, faultsOf, type FaultPlan } from "@mark1russell7/rigor-chaos";
import { describe, expect, it } from "vitest";
import { SIGNAL_WAITS } from "./browser.js";
import { NEW_WAIT, newWait } from "./negotiation.js";
import { RtcRelay } from "./relay-mailbox.js";
import type { IceCandidate, SignalBody } from "./signal.js";
import { FakeConnection, call, reset, settle, type SendFault } from "../test/fake-call.js";

/** The step of the time of a run, in milliseconds. */
const STEP = 250;

/** The longest time from the join to a connection of the two sides, with one lost signal: one wait of the polite side, and two steps. */
const LIMIT = newWait(true) + STEP * 2;

/**
 * A connection that needs a candidate of the other side. Without one it stays `new`, as a browser does. It refuses a candidate with an
 * ICE name that is not in the remote description. With `sameOffer`, a second offer has the text of the first offer.
 */
class IceConnection extends FakeConnection {
  readonly #sameOffer: boolean;
  #path = "";

  constructor(owner: string, sameOffer: boolean) {
    super(owner);
    this.#sameOffer = sameOffer;
  }

  /** The ICE names of this side and the other side, as this side knows them. */
  get names(): readonly [string, string | undefined] {
    return [this.localIce, this.remoteIce];
  }

  override async setLocalDescription(): Promise<void> {
    await super.setLocalDescription();
    const local = this.localDescription;
    if (this.#sameOffer && local?.type === "offer") this.localDescription = { type: "offer", sdp: local.sdp.replace(/^offer-\d+/, "offer") };
  }

  override async addIceCandidate(candidate: IceCandidate | null): Promise<void> {
    if (this.remote !== null && candidate !== null && candidate.usernameFragment !== this.remoteIce) throw new Error(`unknown ICE name ${String(candidate.usernameFragment)}`);
    await super.addIceCandidate(candidate);
    this.negotiated();
  }

  protected override negotiated(): void {
    const names = this.names.join(" ");
    if (this.signalingState !== "stable" || names === this.#path) return;
    if (!this.candidates.some((candidate) => candidate?.usernameFragment === this.remoteIce)) return;
    this.#path = names;
    super.negotiated();
  }
}

/** The word of a signal. */
const wordOf = (body: SignalBody): string => (body.kind === "description" ? body.description.type : body.kind);

/** A plan with one fault. Connection 0 is the relay, and a frame is one call of `rtc.signal` from one of the two sides. */
const planOf = (frame: number, kind: "drop" | "reset" | "cut"): FaultPlan =>
  faultPlanOf([{ connection: 0, direction: "up", at: { frame }, ...(kind === "drop" ? { kind, count: 1 } : { kind }) }]);

const IDS = [["a", "b"], ["b", "a"]] as const;

/** This function starts a call of ana and ben, with a fault plan for their signals. */
async function start(ids: readonly string[], plan: FaultPlan, options: { readonly sameOffer?: boolean; readonly tracks?: readonly string[]; readonly fault?: SendFault } = {}) {
  const clock = fakeClock(0);
  const left = [...ids];
  const relay = new RtcRelay({ clock, newId: () => left.shift()! });
  const sent: string[] = [];
  const hits: string[] = [];
  const fault: SendFault = (person, body) => {
    const frame = sent.length;
    const word = `${wordOf(body)} of ${person}`;
    sent.push(word);
    const hit = faultsOf(plan, 0).find(({ at }) => "frame" in at && at.frame === frame);
    if (hit === undefined) return options.fault?.(person, body);
    hits.push(word);
    if (hit.kind === "drop") return "lost";
    if (hit.kind === "reset") throw reset();
    return "after";
  };
  const connections: IceConnection[] = [];
  const people: ReturnType<typeof call>[] = [];
  for (const person of ["ana", "ben"]) {
    const connect = (): IceConnection => {
      const pc = new IceConnection(person, options.sameOffer ?? false);
      connections.push(pc);
      return pc;
    };
    people.push(call(() => relay, person, clock, fault, options.tracks?.includes(person) ?? true, connect));
    await settle();
  }
  const run = async (until: number, stop = () => false): Promise<void> => {
    while (clock.now() < until && !stop()) {
      await clock.advance(STEP);
      await settle(8);
    }
  };
  /** True when the two sides have a path, with the same ICE names on each side. */
  const isConnected = (): boolean => {
    const [one, two] = connections;
    if (one === undefined || two === undefined) return false;
    return [one, two].every((pc) => pc.connectionState === "connected" && pc.signalingState === "stable") && one.names.join() === [...two.names].reverse().join();
  };
  const end = async (): Promise<void> => {
    for (const { handle } of people) await handle.leave();
    relay.close();
  };
  return { clock, connections, people, sent, hits, run, isConnected, end };
}

describe("a call that loses one signal", () => {
  // `drop`: the relay gives a good reply, and the member never gets the signal. `reset`: the relay does not get the call. `cut`: the reply is lost.
  const cases = IDS.flatMap((ids) => (["drop", "reset", "cut"] as const).flatMap((kind) => [false, true].map((sameOffer) => ({ ids, kind, sameOffer }))));
  it.each(cases)("connects the two sides for each signal in turn ($kind, ids $ids, same text of a second offer: $sameOffer)", async ({ ids, kind, sameOffer }) => {
    const lost = new Set<string>();
    for (let frame = 0; ; frame += 1) {
      const sides = await start(ids, planOf(frame, kind), { sameOffer });
      await sides.run(LIMIT, sides.isConnected);
      const at = `signal ${String(frame)} (${sides.hits.join()}) of ${sides.sent.join(", ")}`;
      expect(sides.isConnected(), at).toBe(true);
      // The connection stays, and the offers end.
      await sides.run(sides.clock.now() + STEP * 2);
      const signals = sides.sent.length;
      await sides.run(sides.clock.now() + LIMIT * 3);
      expect(sides.isConnected(), at).toBe(true);
      expect(sides.sent, at).toHaveLength(signals);
      for (const { handle } of sides.people) expect(handle.state(), at).toMatchObject({ status: "in-call", error: undefined, members: [{ connection: "connected" }] });
      await sides.end();
      for (const hit of sides.hits) lost.add(hit);
      if (sides.hits.length === 0) break;
    }
    const [polite, impolite] = ids[0] === "a" ? ["ana", "ben"] : ["ben", "ana"];
    for (const word of ["hello of ana", "hello of ben", `offer of ${impolite}`, `answer of ${polite}`, "candidate of ana", "candidate of ben"]) expect(lost).toContain(word);
  });

  it.each(IDS)("makes the second offer from the impolite side at the end of `NEW_WAIT` (ids %s, %s)", async (...ids) => {
    const [polite, impolite] = ids[0] === "a" ? ["ana", "ben"] : ["ben", "ana"];
    let answers = 0;
    const sides = await start(ids, faultPlanOf([]), { fault: (_, body) => (wordOf(body) === "answer" && answers++ === 0 ? "lost" : undefined) });
    const offers = (): string[] => sides.sent.filter((word) => word.startsWith("offer"));
    await sides.run(NEW_WAIT - STEP);
    expect(offers()).toEqual([`offer of ${impolite}`]);
    expect(sides.isConnected()).toBe(false);
    await sides.run(NEW_WAIT);
    expect(offers()).toEqual([`offer of ${impolite}`, `offer of ${impolite}`]);
    expect(sides.sent.filter((word) => word.startsWith("answer"))).toEqual([`answer of ${polite}`, `answer of ${polite}`]);
    expect(sides.isConnected()).toBe(true);
    await sides.end();
  });
});

describe("the wait of a connection in the state `new`", () => {
  it("makes offers until an offer arrives, and no offer after the member left", async () => {
    let lose = true;
    const sides = await start(IDS[0], faultPlanOf([]), { fault: (_, body) => (lose && body.kind === "description" ? "lost" : undefined) });
    const offersOf = (person: string): number => sides.sent.filter((word) => word === `offer of ${person}`).length;
    await sides.run(NEW_WAIT * 4);
    expect(offersOf("ben")).toBe(5);
    expect(sides.isConnected()).toBe(false);
    lose = false;
    await sides.run(NEW_WAIT * 4 + LIMIT, sides.isConnected);
    expect(sides.isConnected()).toBe(true);
    await sides.end();

    const alone = await start(IDS[0], faultPlanOf([]), { fault: (_, body) => (body.kind === "description" ? "lost" : undefined) });
    await alone.people[0]!.handle.leave();
    await settle();
    const signals = alone.sent.length;
    await alone.run(LIMIT * 4);
    expect(alone.sent).toHaveLength(signals);
    await alone.end();
  });

  it("makes no second offer while the first offer is on its way to the relay", async () => {
    // Ben is the impolite side. Each send of ben fails for 30 s, so its signals wait in sequence.
    let isDown = true;
    const sides = await start(IDS[0], faultPlanOf([]), {
      fault: (person) => {
        if (isDown && person === "ben") throw reset();
        return undefined;
      },
    });
    await sides.run(30_000);
    isDown = false;
    await sides.run(30_000 + SIGNAL_WAITS.at(-1)! + STEP, sides.isConnected);
    expect(sides.isConnected()).toBe(true);
    expect(sides.sent.filter((word) => word === "offer of ben")).toHaveLength(1);
    await sides.end();
  });

  it("makes no offer when no side has a track", async () => {
    const sides = await start(IDS[0], faultPlanOf([]), { tracks: [] });
    await sides.run(LIMIT * 4);
    expect(sides.sent.filter((word) => word.startsWith("offer"))).toEqual([]);
    expect(sides.people.map(({ handle }) => handle.state().error)).toEqual([undefined, undefined]);
    await sides.end();
  });
});
