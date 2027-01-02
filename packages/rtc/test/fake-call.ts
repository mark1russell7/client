// The fakes of the tests of a call: a connection with no media, the relay in the same process, and the steps of the time.
import { fakeClock } from "@mark1russell7/algebra/clock";
import { startCall, type CallState, type ConnectionLike, type RelayCalls, type StreamLike, type TrackLike } from "../src/browser.js";
import type { RtcRelay } from "../src/relay-mailbox.js";
import type { IceCandidate, SessionDescription, SignalBody } from "../src/signal.js";

/**
 * A fake connection: it keeps the signaling state machine of WebRTC for offers and answers, with no media.
 * A remote offer with a local offer open is a collision: the fake does the implicit rollback of the polite side, and counts it.
 */
export class FakeConnection implements ConnectionLike {
  static all: FakeConnection[] = [];
  signalingState = "stable";
  connectionState = "new";
  localDescription: { type: string; sdp: string } | null = null;
  remote: SessionDescription | null = null;
  candidates: (IceCandidate | null)[] = [];
  tracks: TrackLike[] = [];
  closed = false;
  rollbacks = 0;
  onnegotiationneeded: (() => void) | null = null;
  onicecandidate: ((event: { readonly candidate: { toJSON(): unknown } | null }) => void) | null = null;
  ontrack: ((event: { readonly streams: readonly StreamLike[] }) => void) | null = null;
  onconnectionstatechange: (() => void) | null = null;
  /** The count of the calls of `restartIce()`. */
  restarts = 0;
  #offers = 0;
  /** True while a restart waits for the state `stable`. */
  #restartNeeded = false;
  /** True until an offer has the new ICE name of a restart. */
  #newIce = false;
  /** The number in the ICE name of this side. An offer or an answer after a restart has a new number, as the ICE credentials of an SDP text. */
  #ice = 0;
  /** The ICE name of the last gathering. A browser gathers one time for each ICE name. */
  #gathered: string | undefined;

  readonly owner: string;

  constructor(owner: string) {
    this.owner = owner;
    FakeConnection.all.push(this);
  }

  async setLocalDescription(): Promise<void> {
    await Promise.resolve();
    if (this.signalingState === "have-remote-offer") {
      this.localDescription = { type: "answer", sdp: `answer-from-${this.owner} ${this.localIce}` };
      this.signalingState = "stable";
      this.#gather();
      this.negotiated();
      this.#offerAgain();
    } else {
      // An offer with a new ICE name ends the need for a restart.
      if (this.#newIce) {
        this.#ice += 1;
        this.#restartNeeded = false;
      }
      this.#newIce = false;
      this.localDescription = { type: "offer", sdp: `offer-${++this.#offers}-from-${this.owner} ${this.localIce}` };
      this.signalingState = "have-local-offer";
      this.#gather();
    }
  }

  protected get localIce(): string {
    return `ice-${String(this.#ice)}-of-${this.owner}`;
  }

  /** The ICE name of the other side, from its last description. */
  protected get remoteIce(): string | undefined {
    return this.remote?.sdp.split(" ").at(-1);
  }

  /** A browser gathers the candidates after setLocalDescription ends, in a later task. */
  #gather(): void {
    const usernameFragment = this.localIce;
    if (this.#gathered === usernameFragment) return;
    this.#gathered = usernameFragment;
    task(() => this.onicecandidate?.({ candidate: { toJSON: () => ({ candidate: `cand-${this.owner}`, sdpMid: "0", sdpMLineIndex: 0, usernameFragment }) } }));
  }

  async setRemoteDescription(description: SessionDescription): Promise<void> {
    await Promise.resolve();
    if (description.type === "offer") {
      // The implicit rollback of a local offer.
      if (this.signalingState === "have-local-offer") {
        this.rollbacks += 1;
        // A rollback of the first offer drops its ICE name.
        if (this.remote === null) this.#ice += 1;
      }
      this.signalingState = "have-remote-offer";
      const before = this.remoteIce;
      this.remote = description;
      // The answer to a restart has a new ICE name too.
      if (before !== undefined && before !== this.remoteIce) this.#ice += 1;
    } else {
      if (this.signalingState !== "have-local-offer") throw new Error(`answer in state ${this.signalingState}`);
      this.signalingState = "stable";
      this.remote = description;
      this.negotiated();
      this.#offerAgain();
    }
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

  restartIce(): void {
    this.restarts += 1;
    this.#restartNeeded = true;
    this.#newIce = true;
    later(() => this.#offerAgain());
  }

  /** A browser gives the event `negotiationneeded` of a restart in the state `stable` only. */
  #offerAgain(): void {
    if (!this.#restartNeeded || this.closed || this.signalingState !== "stable") return;
    this.#restartNeeded = false;
    later(() => this.onnegotiationneeded?.());
  }

  /** An offer and its answer are set. With no network in the test, the connection has its path at once. */
  protected negotiated(): void {
    this.ontrack?.({ streams: [{ getTracks: () => [] }] });
    this.become("connected");
  }

  /** This method sets the state of the connection and tells it to the call. */
  become(state: string): void {
    this.connectionState = state;
    this.onconnectionstatechange?.();
  }
}

export function localStream(hasTrack = true): StreamLike & { track: TrackLike } {
  const track: TrackLike = { kind: "audio", enabled: true, stop: () => undefined };
  return { track, getTracks: () => (hasTrack ? [track] : []) };
}

/**
 * The fault of one send of a signal: it throws before the relay has the signal, it answers `"after"` and the reply is lost, or it
 * answers `"lost"`: the sender gets a good reply, and the signal does not come to the member.
 */
export type SendFault = (person: string, body: SignalBody) => "after" | "lost" | undefined;

/** The calls of a relay in the same process, as one person. */
export function calls(relay: () => RtcRelay, person: string, fault: SendFault = () => undefined): RelayCalls {
  const step = async <T>(run: () => T | Promise<T>): Promise<T> => {
    await Promise.resolve();
    return run();
  };
  return {
    join: (room) => step(() => relay().join(room, person, person)),
    signal: (peer, to, body) =>
      step(() => {
        const when = fault(person, body);
        if (when === "lost") return;
        relay().send(peer, person, to, body);
        if (when === "after") throw reset();
      }),
    wait: (peer, after) => step(() => relay().wait(peer, person, after)),
    leave: (peer) => step(() => relay().leave(peer, person)),
  };
}

/** The error of a cut connection, as a procedure client gives it. */
export function reset(): Error {
  return Object.assign(new Error("the connection was reset"), { code: "NETWORK_ERROR", retryable: true });
}

/** This function runs a step after the current microtasks. */
function later(run: () => void): void {
  void Promise.resolve().then(run);
}

/** The next task of Node, with no timer. The test config has no Node types. */
const nextTask = (globalThis as unknown as { setImmediate(run: () => void): unknown }).setImmediate;

/**
 * This function runs a step in a later task, after each microtask. It uses no timer: on Windows, a timer of 0 ms can take
 * 16 ms, and a test of a long call waits for hundreds of tasks.
 */
export function task(run: () => void): void {
  nextTask(run);
}

/** This function lets the tasks and the microtasks of the calls run. */
export async function settle(rounds = 40): Promise<void> {
  for (let round = 0; round < rounds; round += 1) await new Promise<void>((resolve) => task(resolve));
}

export function call(relay: () => RtcRelay, person: string, clock = fakeClock(0), fault?: SendFault, hasTrack = true, connect: () => ConnectionLike = () => new FakeConnection(person)) {
  const states: CallState[] = [];
  const local = localStream(hasTrack);
  const handle = startCall({
    room: "global",
    consent: true,
    relay: calls(relay, person, fault),
    local,
    clock,
    connect,
    onState: (state) => states.push(state),
  });
  return { handle, local, states };
}
