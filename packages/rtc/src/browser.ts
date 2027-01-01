/**
 * The entry `/browser` of `@procedures/rtc`: a call of one page, as a mesh of `RTCPeerConnection`s.
 *
 * - `startCall()` joins a room through the relay and connects to each other member. Each connection does perfect negotiation
 *   (`negotiation.ts`), so either side can make an offer, and a collision ends well.
 * - The impolite side makes the first offer of a connection. So a join has no collision, and no side rolls back its offer. In
 *   the first connection of a page, Chromium can lose its gathering in a rollback: the connection then stays `new`, with no error.
 * - Each step of a connection runs after the step before it, in the sequence of the signals.
 * - A signal whose relay call fails goes to the relay again after a short wait (`SIGNAL_WAITS`), before the signals after it.
 * - A connection that loses its path, for example at a change of the network, gets an ICE restart (`negotiation.ts`). The tracks and
 *   the streams stay, so the page changes nothing.
 * - A connection that stays in the state `new` (its offer, its answer or its candidates are lost) gets one more offer after `newWait()`, with
 *   new ICE names. The offers of a side have numbers, so a late answer to an old offer changes nothing.
 * - The local tracks go to each connection. The remote tracks of each member go to the state, so the page can play them.
 * - A lost relay (for example a new start of the host) gives the status `reconnecting`. The call closes its connections, joins
 *   again with a new peer id after a short wait, and connects again. The page shows the status.
 * - The ICE servers are input data. The default is none: on one private network (a tailnet), the host candidates are enough.
 * - The entry uses no browser type. The page gives the factory of the connections, or the call takes `RTCPeerConnection` of the page.
 */

import { realClock, type Cancel, type Clock } from "@mark1russell7/algebra/clock";
import {
  NEW_NEGOTIATION,
  NO_RESTART,
  isPolite,
  newWait,
  offerEnded,
  offerStarted,
  onCandidateError,
  onConnectionState,
  onDescription,
  onRemoteOffer,
  remoteAnswerSet,
  restartDue,
  type NegotiationState,
  type RestartState,
  type RestartStep,
  type SignalingState,
} from "./negotiation.js";
import type { JoinAnswer, WaitAnswer } from "./relay-mailbox.js";
import { applyEvents, joinView, type RoomAction, type RoomView } from "./room.js";
import { recordFailure, recordSecondOffer } from "./telemetry.js";
import { decodeCandidate, decodeEvent, type IceCandidate, type PeerId, type RoomEvent, type RoomMember, type SessionDescription, type SignalBody } from "./signal.js";

/** The part of a media track that the call uses. */
export interface TrackLike {
  readonly kind: string;
  enabled: boolean;
  stop(): void;
}

/** The part of a media stream that the call uses. */
export interface StreamLike {
  getTracks(): readonly TrackLike[];
}

/** The part of an `RTCPeerConnection` that the call uses. */
export interface ConnectionLike {
  readonly signalingState: string;
  readonly connectionState: string;
  readonly localDescription: { readonly type: string; readonly sdp: string } | null;
  setLocalDescription(): Promise<void>;
  setRemoteDescription(description: SessionDescription): Promise<void>;
  addIceCandidate(candidate: IceCandidate | null): Promise<void>;
  addTrack(track: TrackLike, stream: StreamLike): unknown;
  close(): void;
  /** This method makes the next offer an ICE restart. With no such method, the call cannot repair a lost path. */
  restartIce?(): void;
  onnegotiationneeded: (() => void) | null;
  onicecandidate: ((event: { readonly candidate: { toJSON(): unknown } | null }) => void) | null;
  ontrack: ((event: { readonly streams: readonly StreamLike[] }) => void) | null;
  onconnectionstatechange: (() => void) | null;
}

/** The calls of the relay procedures (`rtc.join`, `rtc.signal`, `rtc.wait`, `rtc.leave`) from the page. */
export interface RelayCalls {
  join(room: string, consent: boolean): Promise<JoinAnswer>;
  signal(peer: PeerId, to: PeerId, body: SignalBody): Promise<unknown>;
  wait(peer: PeerId, after: number): Promise<WaitAnswer>;
  leave(peer: PeerId): Promise<unknown>;
}

/** The status of a call. */
export type CallStatus = "joining" | "in-call" | "reconnecting" | "closed";

/** One other member of the call, as the page shows it. */
export interface CallMember {
  readonly member: RoomMember;
  /** The `connectionState` of the connection: `new`, `connecting`, `connected`, `disconnected`, `failed` or `closed`. */
  readonly connection: string;
  /** The remote streams of the member. The page plays them. */
  readonly streams: readonly StreamLike[];
}

/** The state of a call, for the page. */
export interface CallState {
  readonly status: CallStatus;
  readonly me: PeerId | undefined;
  readonly members: readonly CallMember[];
  readonly muted: boolean;
  /** The last error, in words. A new join clears it. */
  readonly error: string | undefined;
}

/** The options of a call. */
export interface CallOptions {
  readonly room: string;
  /** True when the person agreed to the terms of the room, for example the recording banner. */
  readonly consent: boolean;
  readonly relay: RelayCalls;
  /** The local media: each track goes to each connection. */
  readonly local: StreamLike;
  /** The ICE servers, as `RTCConfiguration.iceServers` takes them. The default is none. */
  readonly iceServers?: readonly unknown[] | undefined;
  /** The factory of a connection. The default is `new RTCPeerConnection(config)` of the page. */
  readonly connect?: ((config: { readonly iceServers: readonly unknown[] }) => ConnectionLike) | undefined;
  /** The clock of the waits before a join again. */
  readonly clock?: Clock | undefined;
  /** This function gets each new state. */
  readonly onState?: ((state: CallState) => void) | undefined;
}

/** A running call. */
export interface Call {
  readonly state: () => CallState;
  /** This method turns the local audio tracks off or on. */
  setMuted(muted: boolean): void;
  /** This method leaves the room and stops the local tracks. */
  leave(): Promise<void>;
}

/** The waits before a join again, in milliseconds. The last wait repeats. */
export const REJOIN_WAITS: readonly number[] = [500, 1_000, 2_000, 5_000, 10_000];

/** The longest wait of the polite side for the first offer of the other side, in milliseconds. Then the polite side makes the offer. */
export const OFFER_WAIT = 2_000;

/** The waits before a failed signal goes to the relay again, in milliseconds. The last wait repeats while the member is in the call. */
export const SIGNAL_WAITS: readonly number[] = [250, 500, 1_000, 2_000, 5_000];

/** The wire codes of a refused signal. The same signal gets the same answer, so the call does not send it again. */
const REFUSED: ReadonlySet<string | undefined> = new Set(["NOT_FOUND", "FORBIDDEN", "UNAUTHORIZED", "VALIDATION_ERROR"]);

/** The failures of the long poll in sequence after which the call joins again. */
export const WAIT_FAILURES_BEFORE_REJOIN = 3;

interface Link {
  readonly member: RoomMember;
  readonly pc: ConnectionLike;
  readonly polite: boolean;
  negotiation: NegotiationState;
  streams: StreamLike[];
  /** The last step of the link. Each new step runs after it. */
  tail: Promise<void>;
  /**
   * The last send to the member. Each signal is a separate call, and two calls can arrive in the other sequence.
   * A candidate before its offer fails, so each send to a member starts after the send before it.
   */
  sends: Promise<void>;
  /** The end of the wait of the polite side for the first offer of the member. */
  offerWait: Cancel | undefined;
  restart: RestartState;
  /** The end of the wait before a restart. */
  restartWait: Cancel | undefined;
  /** The last description from the member. A sender whose reply was lost sends the same description again. */
  heard: { readonly description: SessionDescription; readonly offer: number | undefined } | undefined;
  /** The end of the wait in the state `new`. */
  newWait: Cancel | undefined;
  /** The number of the last offer of this side. */
  offers: number;
  /** The number of the last offer of the member that this side took. The answer has it. */
  answers: number | undefined;
  /** The count of the signals that the relay does not have yet. */
  unsent: number;
  /** The words of the last failed step. They go when the connection is there. */
  failed: string | undefined;
}

/** This function gives the factory of the page: `new RTCPeerConnection(config)`. */
function pageConnect(config: { readonly iceServers: readonly unknown[] }): ConnectionLike {
  const Ctor = (globalThis as { RTCPeerConnection?: new (config: unknown) => ConnectionLike }).RTCPeerConnection;
  if (Ctor === undefined) throw new Error("This browser has no RTCPeerConnection.");
  return new Ctor(config);
}

/** This function gives the words of an error. */
function wordsOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** This function gives the wire code of an error of a call, when it has one. */
function codeOf(error: unknown): string | undefined {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : undefined;
}

/** This function starts a call: it joins the room and connects to each member. */
export function startCall(options: CallOptions): Call {
  const clock = options.clock ?? realClock;
  const connect = options.connect ?? pageConnect;
  const iceServers = options.iceServers ?? [];
  const links = new Map<PeerId, Link>();
  let view: RoomView | undefined;
  let status: CallStatus = "joining";
  let muted = false;
  let error: string | undefined;
  let rejoins = 0;
  let pending: Cancel | undefined;
  /** The number of the join. A loop of an older join stops. */
  let epoch = 0;

  /** This function reads the status after an await, where the narrowing of TypeScript is stale. */
  const isClosed = (): boolean => status === "closed";

  const state = (): CallState => ({
    status,
    me: view?.me,
    muted,
    error,
    members: [...links.values()].map((link) => ({ member: link.member, connection: link.pc.connectionState, streams: [...link.streams] })),
  });
  const tell = (): void => options.onState?.(state());
  const fail = (words: string): void => {
    error = words;
    tell();
  };

  const pause = (ms: number): Promise<void> => new Promise((resolve) => void clock.after(ms, resolve));
  const send = (to: PeerId, body: SignalBody): void => {
    const me = view?.me;
    const link = links.get(to);
    if (me === undefined || link === undefined) return;
    const isCurrent = (): boolean => view?.me === me && links.get(to) === link;
    link.unsent += 1;
    const go = async (): Promise<void> => {
      let words: string | undefined;
      for (let failures = 0; isCurrent(); failures += 1) {
        try {
          await options.relay.signal(me, to, body);
          if (words !== undefined && error === words) {
            error = undefined;
            tell();
          }
          return;
        } catch (cause) {
          if (!isCurrent()) return;
          words = `A signal to ${link.member.label} failed: ${wordsOf(cause)}`;
          fail(words);
          recordFailure("rtc.signal.failed", cause);
          if (REFUSED.has(codeOf(cause))) return;
          await pause(SIGNAL_WAITS[Math.min(failures, SIGNAL_WAITS.length - 1)]!);
        }
      }
    };
    link.sends = link.sends.then(go).finally(() => {
      link.unsent -= 1;
    });
  };
  const step = (link: Link, run: () => Promise<void>): void => {
    link.tail = link.tail.then(run).catch((cause: unknown) => {
      if (links.get(link.member.peer) !== link) return;
      link.failed = `The connection to ${link.member.label} failed: ${wordsOf(cause)}`;
      fail(link.failed);
      recordFailure("rtc.connection.failed", cause);
    });
  };
  const sendLocal = (link: Link): void => {
    const local = link.pc.localDescription;
    if (local === null || (local.type !== "offer" && local.type !== "answer")) return;
    send(link.member.peer, { kind: "description", description: { type: local.type, sdp: local.sdp }, offer: local.type === "offer" ? link.offers : link.answers });
  };
  /** This function makes an offer and sends it. With `isSecond`, the offer has new ICE names, so the browser gathers its candidates again. */
  const offer = (link: Link, isSecond = false): void =>
    step(link, async () => {
      if (isSecond) link.pc.restartIce?.();
      link.negotiation = offerStarted(link.negotiation);
      link.offers += 1;
      try {
        await link.pc.setLocalDescription();
        sendLocal(link);
      } finally {
        link.negotiation = offerEnded(link.negotiation);
      }
    });
  /** This function makes one more offer when the connection stays in the state `new`. While a signal still goes to the relay, it waits again. */
  const watchNew = (link: Link): void => {
    link.newWait?.();
    link.newWait = clock.after(newWait(link.polite), () => {
      link.newWait = undefined;
      if (link.pc.connectionState !== "new") return;
      if (link.unsent === 0) {
        recordSecondOffer(link.polite);
        offer(link, true);
      }
      watchNew(link);
    });
  };

  /** This function does the decision about a restart. */
  const restart = (link: Link, { state: next, decision }: RestartStep): void => {
    link.restart = next;
    if (decision.action === "none") return;
    link.restartWait?.();
    link.restartWait = undefined;
    if (decision.action === "clear") return;
    link.restartWait = clock.after(decision.ms, () => {
      link.restartWait = undefined;
      restart(link, restartDue(link.restart, link.polite));
    });
    // The browser then gives the event `negotiationneeded`, and the offer goes to the member as each other offer.
    if (decision.action === "restart") link.pc.restartIce?.();
  };

  const open = (member: RoomMember): void => {
    const me = view?.me;
    if (me === undefined || links.has(member.peer)) return;
    const pc = connect({ iceServers });
    const link: Link = { member, pc, polite: isPolite(me, member.peer), negotiation: NEW_NEGOTIATION, streams: [], tail: Promise.resolve(), sends: Promise.resolve(), offerWait: undefined, restart: NO_RESTART, restartWait: undefined, heard: undefined, newWait: undefined, offers: 0, answers: undefined, unsent: 0, failed: undefined };
    links.set(member.peer, link);
    // The answer to the first offer has the local tracks too. The browser gives the event again when it needs one more offer.
    pc.onnegotiationneeded = () => {
      if (!link.polite || link.heard !== undefined) return offer(link);
      link.offerWait ??= clock.after(OFFER_WAIT, () => {
        link.offerWait = undefined;
        offer(link);
      });
    };
    pc.onicecandidate = (event) => {
      if (event.candidate === null) return send(member.peer, { kind: "candidate", candidate: null });
      const candidate = decodeCandidate(event.candidate.toJSON());
      if (candidate.tag === "ok") send(member.peer, { kind: "candidate", candidate: candidate.value });
    };
    pc.ontrack = (event) => {
      for (const stream of event.streams) if (!link.streams.includes(stream)) link.streams.push(stream);
      tell();
    };
    pc.onconnectionstatechange = () => {
      // The browser can give an event of a link that is closed. Such an event starts no wait.
      if (links.get(member.peer) === link) restart(link, onConnectionState(link.restart, link.polite, pc.connectionState));
      if (pc.connectionState === "connected" && link.failed !== undefined && error === link.failed) error = undefined;
      tell();
    };
    for (const track of options.local.getTracks()) pc.addTrack(track, options.local);
    send(member.peer, { kind: "hello" });
    watchNew(link);
    tell();
  };

  const close = (peer: PeerId): void => {
    const link = links.get(peer);
    if (link === undefined) return;
    links.delete(peer);
    link.offerWait?.();
    link.restartWait?.();
    link.newWait?.();
    link.pc.close();
    tell();
  };

  const deliver = (from: PeerId, body: SignalBody): void => {
    const link = links.get(from);
    if (link === undefined) return;
    switch (body.kind) {
      case "hello":
        return;
      case "bye":
        return close(from);
      case "description":
        // A second answer fails in the state `stable`, and a second offer gives a second answer. So a copy does nothing.
        if (link.heard?.description.type === body.description.type && link.heard.description.sdp === body.description.sdp && link.heard.offer === body.offer) return;
        link.heard = { description: body.description, offer: body.offer };
        link.offerWait?.();
        return step(link, async () => {
          const decided = onDescription(link.negotiation, link.polite, link.pc.signalingState as SignalingState, { type: body.description.type, offer: body.offer }, link.offers);
          link.negotiation = decided.state;
          if (decided.decision.action === "ignore") return;
          if (body.description.type === "offer") link.answers = body.offer;
          // The member is there, so this side gives the connection the whole wait again.
          if (link.newWait !== undefined) watchNew(link);
          if (body.description.type === "offer" && links.get(from) === link) restart(link, onRemoteOffer(link.restart, link.polite));
          try {
            await link.pc.setRemoteDescription(body.description);
          } finally {
            link.negotiation = remoteAnswerSet(link.negotiation);
          }
          if (decided.decision.answer) {
            await link.pc.setLocalDescription();
            sendLocal(link);
          }
        });
      case "candidate":
        return step(link, async () => {
          try {
            await link.pc.addIceCandidate(body.candidate);
          } catch (cause) {
            if (onCandidateError(link.negotiation) === "raise") throw cause;
          }
        });
    }
  };

  const apply = (actions: readonly RoomAction[]): void => {
    for (const action of actions) {
      if (action.kind === "connect") open(action.member);
      else if (action.kind === "disconnect") close(action.peer);
      else deliver(action.from, action.body);
    }
  };

  const closeAll = (): void => {
    for (const peer of [...links.keys()]) close(peer);
  };

  const rejoinLater = (words: string, cause: unknown): void => {
    recordFailure("rtc.relay.lost", cause);
    if (isClosed()) return;
    closeAll();
    view = undefined;
    status = "reconnecting";
    error = words;
    tell();
    const wait = REJOIN_WAITS[Math.min(rejoins, REJOIN_WAITS.length - 1)]!;
    rejoins += 1;
    pending = clock.after(wait, () => {
      pending = undefined;
      void join();
    });
  };

  const poll = async (mine: number): Promise<void> => {
    let failures = 0;
    while (mine === epoch && status !== "closed" && view !== undefined) {
      try {
        const answer = await options.relay.wait(view.me, view.seq);
        if (mine !== epoch || isClosed() || view === undefined) return;
        failures = 0;
        const events: RoomEvent[] = [];
        for (const raw of answer.events) {
          const event = decodeEvent(raw);
          if (event.tag === "ok") events.push(event.value);
        }
        const next = applyEvents(view, events);
        view = next.view;
        apply(next.actions);
      } catch (cause) {
        if (mine !== epoch || isClosed()) return;
        failures += 1;
        if (codeOf(cause) === "NOT_FOUND" || codeOf(cause) === "FORBIDDEN" || failures >= WAIT_FAILURES_BEFORE_REJOIN) {
          return rejoinLater(`The call lost its relay: ${wordsOf(cause)}`, cause);
        }
      }
    }
  };

  const join = async (): Promise<void> => {
    epoch += 1;
    const mine = epoch;
    status = rejoins === 0 ? "joining" : "reconnecting";
    tell();
    try {
      const answer = await options.relay.join(options.room, options.consent);
      if (mine !== epoch || isClosed()) return;
      const first = joinView(answer.peer, answer.members);
      view = first.view;
      status = "in-call";
      error = undefined;
      rejoins = 0;
      tell();
      apply(first.actions);
      void poll(mine);
    } catch (cause) {
      if (mine !== epoch || isClosed()) return;
      if (codeOf(cause) === "FORBIDDEN") {
        status = "closed";
        return fail(`You cannot join this call: ${wordsOf(cause)}`);
      }
      rejoinLater(`The join failed: ${wordsOf(cause)}`, cause);
    }
  };

  void join();

  return {
    state,
    setMuted(next: boolean): void {
      muted = next;
      for (const track of options.local.getTracks()) if (track.kind === "audio") track.enabled = !next;
      tell();
    },
    async leave(): Promise<void> {
      const me = view?.me;
      status = "closed";
      epoch += 1;
      pending?.();
      for (const peer of links.keys()) send(peer, { kind: "bye" });
      closeAll();
      for (const track of options.local.getTracks()) track.stop();
      view = undefined;
      tell();
      if (me !== undefined) await options.relay.leave(me).catch(() => undefined);
    },
  };
}
