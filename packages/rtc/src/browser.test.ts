import { fakeClock } from "@mark1russell7/algebra/clock";
import { describe, expect, it } from "vitest";
import { REJOIN_WAITS, SIGNAL_WAITS, startCall, type CallState, type ConnectionLike, type RelayCalls, type StreamLike, type TrackLike } from "./browser.js";
import { RelayRefusal, RtcRelay } from "./relay-mailbox.js";
import type { IceCandidate, SessionDescription, SignalBody } from "./signal.js";

/**
 * A fake connection: it keeps the signaling state machine of WebRTC for offers and answers, with no media.
 * A remote offer with a local offer open is a collision: the fake does the implicit rollback of the polite side.
 */
class FakeConnection implements ConnectionLike {
  static all: FakeConnection[] = [];
  signalingState = "stable";
  connectionState = "new";
  localDescription: { type: string; sdp: string } | null = null;
  remote: SessionDescription | null = null;
  candidates: (IceCandidate | null)[] = [];
  tracks: TrackLike[] = [];
  closed = false;
  onnegotiationneeded: (() => void) | null = null;
  onicecandidate: ((event: { readonly candidate: { toJSON(): unknown } | null }) => void) | null = null;
  ontrack: ((event: { readonly streams: readonly StreamLike[] }) => void) | null = null;
  onconnectionstatechange: (() => void) | null = null;
  #offers = 0;

  readonly owner: string;

  constructor(owner: string) {
    this.owner = owner;
    FakeConnection.all.push(this);
  }

  async setLocalDescription(): Promise<void> {
    await Promise.resolve();
    if (this.signalingState === "have-remote-offer") {
      this.localDescription = { type: "answer", sdp: `answer-from-${this.owner}` };
      this.signalingState = "stable";
      this.#connected();
    } else {
      this.localDescription = { type: "offer", sdp: `offer-${++this.#offers}-from-${this.owner}` };
      this.signalingState = "have-local-offer";
      // A browser gathers the candidates after setLocalDescription ends, in a later task.
      task(() => this.onicecandidate?.({ candidate: { toJSON: () => ({ candidate: `cand-${this.owner}`, sdpMid: "0", sdpMLineIndex: 0 }) } }));
    }
  }

  async setRemoteDescription(description: SessionDescription): Promise<void> {
    await Promise.resolve();
    if (description.type === "offer") {
      // The implicit rollback of a local offer.
      this.signalingState = "have-remote-offer";
    } else {
      if (this.signalingState !== "have-local-offer") throw new Error(`answer in state ${this.signalingState}`);
      this.signalingState = "stable";
      this.#connected();
    }
    this.remote = description;
  }

  async addIceCandidate(candidate: IceCandidate | null): Promise<void> {
    await Promise.resolve();
    if (this.remote === null) throw new Error("no remote description");
    this.candidates.push(candidate);
  }

  addTrack(track: TrackLike): unknown {
    this.tracks.push(track);
    later(() => this.onnegotiationneeded?.());
    return {};
  }

  close(): void {
    this.closed = true;
    this.connectionState = "closed";
  }

  #connected(): void {
    this.connectionState = "connected";
    this.ontrack?.({ streams: [{ getTracks: () => [] }] });
    this.onconnectionstatechange?.();
  }
}

function localStream(): StreamLike & { track: TrackLike } {
  const track: TrackLike = { kind: "audio", enabled: true, stop: () => undefined };
  return { track, getTracks: () => [track] };
}

/** The fault of one send of a signal: it throws before the relay has the signal, or it answers `"after"` and the reply is lost. */
type SendFault = (person: string, body: SignalBody) => "after" | undefined;

/** The calls of a relay in the same process, as one person. */
function calls(relay: () => RtcRelay, person: string, fault: SendFault = () => undefined): RelayCalls {
  const step = async <T>(run: () => T | Promise<T>): Promise<T> => {
    await Promise.resolve();
    return run();
  };
  return {
    join: (room) => step(() => relay().join(room, person, person)),
    signal: (peer, to, body) =>
      step(() => {
        const when = fault(person, body);
        relay().send(peer, person, to, body);
        if (when === "after") throw reset();
      }),
    wait: (peer, after) => step(() => relay().wait(peer, person, after)),
    leave: (peer) => step(() => relay().leave(peer, person)),
  };
}

/** The error of a cut connection, as a procedure client gives it. */
function reset(): Error {
  return Object.assign(new Error("the connection was reset"), { code: "NETWORK_ERROR", retryable: true });
}

/** This function runs a step after the current microtasks. */
function later(run: () => void): void {
  void Promise.resolve().then(run);
}

/** The timer of the platform. The test config has no Node types. */
const platformTimer = (globalThis as unknown as { setTimeout(run: () => void, ms: number): unknown }).setTimeout;

/** This function runs a step in a later task, after each microtask. */
function task(run: () => void): void {
  platformTimer(run, 0);
}

/** This function lets the tasks and the microtasks of the calls run. */
async function settle(rounds = 40): Promise<void> {
  for (let round = 0; round < rounds; round += 1) await new Promise<void>((resolve) => task(resolve));
}

function call(relay: () => RtcRelay, person: string, clock = fakeClock(0), fault?: SendFault) {
  const states: CallState[] = [];
  const local = localStream();
  const handle = startCall({
    room: "global",
    consent: true,
    relay: calls(relay, person, fault),
    local,
    clock,
    connect: () => new FakeConnection(person),
    onState: (state) => states.push(state),
  });
  return { handle, local, states };
}

describe("startCall", () => {
  it("connects two peers, with either side free to offer", async () => {
    FakeConnection.all = [];
    const clock = fakeClock(0);
    let n = 0;
    const relay = new RtcRelay({ clock, newId: () => `p${++n}` });
    const ana = call(() => relay, "ana");
    await settle();
    const ben = call(() => relay, "ben");
    await settle();
    for (const side of [ana, ben]) {
      expect(side.handle.state().status).toBe("in-call");
      expect(side.handle.state().members).toHaveLength(1);
      expect(side.handle.state().members[0]!.connection).toBe("connected");
      expect(side.handle.state().members[0]!.streams).toHaveLength(1);
    }
    expect(ana.handle.state().error).toBeUndefined();
    expect(ben.handle.state().error).toBeUndefined();
    // Each side sent an offer at the start: a collision. The two connections still end stable with the candidates of the other side.
    expect(FakeConnection.all.every((pc) => pc.signalingState === "stable")).toBe(true);
    expect(FakeConnection.all.some((pc) => pc.candidates.length > 0)).toBe(true);

    ana.handle.setMuted(true);
    expect(ana.local.track.enabled).toBe(false);
    expect(ana.handle.state().muted).toBe(true);

    await ben.handle.leave();
    await settle();
    expect(ana.handle.state().members).toEqual([]);
    expect(ben.handle.state().status).toBe("closed");
    relay.close();
  });

  // The first peer is the polite side with the ids a and b, and the impolite side with the ids b and a.
  const wordOf = (body: SignalBody): string => (body.kind === "description" ? body.description.type : body.kind);
  const cases = [["a", "b"], ["b", "a"]].flatMap((ids) =>
    ["ana", "ben"].flatMap((person) => ["hello", "offer", "answer", "candidate"].flatMap((word) => (["before", "after"] as const).map((when) => ({ ids, person, word, when })))),
  );
  it.each(cases)("connects when the relay call of the first $word of $person is cut $when the relay has it (ids $ids)", async ({ ids, person, word, when }) => {
    FakeConnection.all = [];
    const clock = fakeClock(0);
    const left = [...ids];
    const relay = new RtcRelay({ clock, newId: () => left.shift()! });
    let cuts = 0;
    let signals = 0;
    const fault: SendFault = (who, body) => {
      signals += 1;
      if (who !== person || wordOf(body) !== word || cuts > 0) return undefined;
      cuts += 1;
      if (when === "before") throw reset();
      return "after";
    };
    const ana = call(() => relay, "ana", clock, fault);
    await settle();
    const ben = call(() => relay, "ben", clock, fault);
    await settle();
    await clock.advance(SIGNAL_WAITS[0]!);
    await settle();
    for (const side of [ana, ben]) {
      expect(side.handle.state().members.map((member) => member.connection)).toEqual(["connected"]);
      expect(side.handle.state().error).toBeUndefined();
    }
    expect(FakeConnection.all.map((pc) => pc.signalingState)).toEqual(["stable", "stable"]);
    // Only one side answers in a collision, so one of the two answers has no first send to cut.
    if (word !== "answer") expect(cuts).toBe(1);
    expect(signals).toBeLessThan(16);
    await ana.handle.leave();
    await ben.handle.leave();
    relay.close();
  });

  it("sends a signal again after longer waits, and stops when the member leaves", async () => {
    FakeConnection.all = [];
    const clock = fakeClock(0);
    let n = 0;
    const relay = new RtcRelay({ clock, newId: () => `p${++n}` });
    let tries = 0;
    const ana = call(() => relay, "ana", clock, () => {
      tries += 1;
      throw reset();
    });
    await settle();
    const ben = call(() => relay, "ben", clock);
    await settle();
    expect(tries).toBe(1);
    expect(ana.handle.state().error).toMatch(/A signal to ben failed: the connection was reset/);
    for (const [at, wait] of SIGNAL_WAITS.entries()) {
      await clock.advance(wait - 1);
      await settle();
      expect(tries).toBe(at + 1);
      await clock.advance(1);
      await settle();
      expect(tries).toBe(at + 2);
    }
    await ben.handle.leave();
    await settle();
    await clock.advance(SIGNAL_WAITS.at(-1)! * 3);
    await settle();
    expect(tries).toBe(SIGNAL_WAITS.length + 1);
    await ana.handle.leave();
    relay.close();
  });

  it("does not send a refused signal again, and sends the signal after it", async () => {
    FakeConnection.all = [];
    const clock = fakeClock(0);
    let n = 0;
    const relay = new RtcRelay({ clock, newId: () => `p${++n}` });
    const sent: string[] = [];
    const ana = call(() => relay, "ana", clock, (_, body) => {
      sent.push(wordOf(body));
      if (body.kind === "hello") throw Object.assign(new Error("not a signal body"), { code: "VALIDATION_ERROR" });
      return undefined;
    });
    await settle();
    const ben = call(() => relay, "ben", clock);
    await settle();
    await clock.advance(SIGNAL_WAITS[0]!);
    await settle();
    expect(sent.filter((word) => word === "hello")).toHaveLength(1);
    expect(ana.handle.state().members.map((member) => member.connection)).toEqual(["connected"]);
    await ana.handle.leave();
    await ben.handle.leave();
    relay.close();
  });

  it("joins again after a new start of the relay, and connects again", async () => {
    FakeConnection.all = [];
    const clock = fakeClock(0);
    let n = 0;
    let relay = new RtcRelay({ clock, newId: () => `p${++n}` });
    const ana = call(() => relay, "ana", clock);
    const ben = call(() => relay, "ben", clock);
    await settle();
    expect(ana.handle.state().members[0]?.connection).toBe("connected");

    // A new start of the host: each room is lost, and each open wait ends with no event.
    relay.close();
    relay = new RtcRelay({ clock, newId: () => `p${++n}` });
    await settle();
    expect(ana.handle.state().status).toBe("reconnecting");
    expect(ana.handle.state().error).toMatch(/lost its relay/);
    expect(ana.states.some((state) => state.status === "reconnecting")).toBe(true);

    await clock.advance(REJOIN_WAITS[0]!);
    await settle();
    for (const side of [ana, ben]) {
      expect(side.handle.state().status).toBe("in-call");
      expect(side.handle.state().members.map((member) => member.connection)).toEqual(["connected"]);
    }
    expect(ana.handle.state().me).not.toBe("p1");
    await ana.handle.leave();
    await ben.handle.leave();
  });

  it("stops at a refusal of the room rule", async () => {
    const forbidden: RelayCalls = {
      join: async () => {
        throw Object.assign(new Error("You cannot join this room."), { code: "FORBIDDEN" });
      },
      signal: async () => undefined,
      wait: async () => ({ events: [] }),
      leave: async () => undefined,
    };
    const handle = startCall({ room: "secret", consent: true, relay: forbidden, local: localStream(), connect: () => new FakeConnection("x") });
    await settle(5);
    expect(handle.state()).toMatchObject({ status: "closed", error: expect.stringMatching(/cannot join/) });
    expect(new RelayRefusal("FORBIDDEN", "x").code).toBe("FORBIDDEN");
  });
});
