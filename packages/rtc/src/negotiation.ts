/**
 * Perfect negotiation of WebRTC as pure decisions (W3C WebRTC 1.0, section 10.7, "Perfect negotiation example").
 *
 * - Each side of a connection can make an offer at each time. Two offers at the same time are a collision.
 * - In a collision, the polite peer drops its own offer and takes the offer of the other peer. The impolite peer ignores the other offer.
 * - `isPolite()` gives the role of each side from the two peer ids. The two sides always agree, and exactly one side is polite.
 * - A connection that loses its path does not find a new one: it needs an ICE restart. `onConnectionState()`, `restartDue()` and
 *   `onRemoteOffer()` tell when. The impolite side starts first, so a restart has no collision in most cases.
 * - A lost offer or a lost answer leaves a connection in the state `new`, with no event. `onNewWait()` tells when a side makes a new offer.
 * - The functions here only decide. The entry `/browser` does each step on an `RTCPeerConnection`.
 * This module has no browser and no Node import.
 */

import type { PeerId, SessionDescription } from "./signal.js";

/**
 * This function tells if `me` is the polite side of the connection to `other`. The lower id is polite.
 * Two equal ids have no polite side: a peer has no connection to itself.
 */
export function isPolite(me: PeerId, other: PeerId): boolean {
  if (me === other) throw new RangeError("A peer has no connection to itself.");
  return me < other;
}

/** The signaling state of an `RTCPeerConnection`. */
export type SignalingState = "stable" | "have-local-offer" | "have-remote-offer" | "have-local-pranswer" | "have-remote-pranswer" | "closed";

/** The state of the negotiation of one connection, as the example of the specification keeps it. */
export interface NegotiationState {
  /** True from the start of an own offer until the send of that offer. */
  readonly makingOffer: boolean;
  /** True when the last description from the other side was an offer that this side ignored. */
  readonly ignoreOffer: boolean;
  /** True while this side sets a remote answer. */
  readonly settingRemoteAnswer: boolean;
}

/** The state of a new connection. */
export const NEW_NEGOTIATION: NegotiationState = { makingOffer: false, ignoreOffer: false, settingRemoteAnswer: false };

/** The state at the start of an own offer (the event `negotiationneeded`). */
export function offerStarted(state: NegotiationState): NegotiationState {
  return { ...state, makingOffer: true };
}

/** The state after the send of an own offer, or after a failure of the offer. */
export function offerEnded(state: NegotiationState): NegotiationState {
  return { ...state, makingOffer: false };
}

/**
 * The decision for a description from the other side.
 * - `ignore`: the impolite side ignores an offer in a collision. Each side ignores an answer when it has no open offer.
 * - `accept`: set the remote description. When `answer` is true, then make an answer and send it.
 */
export type DescriptionDecision = { readonly action: "ignore" } | { readonly action: "accept"; readonly answer: boolean };

/**
 * This function decides what to do with a description from the other side.
 * It gives the next state and the decision. Call `remoteAnswerSet()` after the remote description is set.
 */
export function onDescription(
  state: NegotiationState,
  polite: boolean,
  signaling: SignalingState,
  description: Pick<SessionDescription, "type">,
): { readonly state: NegotiationState; readonly decision: DescriptionDecision } {
  // After a second offer, two answers can come. The first one ends the offer, and the browser refuses the second one.
  if (description.type === "answer" && signaling === "stable") return { state, decision: { action: "ignore" } };
  const readyForOffer = !state.makingOffer && (signaling === "stable" || state.settingRemoteAnswer);
  const collision = description.type === "offer" && !readyForOffer;
  const ignoreOffer = !polite && collision;
  if (ignoreOffer) return { state: { ...state, ignoreOffer }, decision: { action: "ignore" } };
  return {
    state: { ...state, ignoreOffer, settingRemoteAnswer: description.type === "answer" },
    decision: { action: "accept", answer: description.type === "offer" },
  };
}

/** The state after the remote description is set, or after the set failed. */
export function remoteAnswerSet(state: NegotiationState): NegotiationState {
  return { ...state, settingRemoteAnswer: false };
}

/**
 * This function decides what to do when the add of a remote candidate fails.
 * A candidate of an offer that this side ignored fails as expected: `swallow`. Each other failure is an error: `raise`.
 */
export function onCandidateError(state: NegotiationState): "swallow" | "raise" {
  return state.ignoreOffer ? "swallow" : "raise";
}

/** The time in the state `new` after which the impolite side makes a new offer, in milliseconds. The wait repeats while the state is `new`. */
export const NEW_WAIT = 5_000;

/** What one side knows of its connection at the end of a wait in the state `new`. */
export interface NewConnection {
  readonly connection: string;
  readonly signaling: SignalingState;
  /** True when the connection has a local description. */
  readonly described: boolean;
  /** True while the relay does not have each signal of this side. */
  readonly sending: boolean;
}

/**
 * This function decides what to do for a connection at the end of `newWait()`.
 * - `stop`: the connection left the state `new`.
 * - `wait`: wait again. A signal of this side is on its way, or this side makes an answer.
 * - `offer`: the offer or its answer is lost. Make an offer again. It has the same ICE names, so a late answer to the first offer is good too.
 * - `restart`: the offer and the answer are set, and no check of a path started. Restart ICE, so new candidates go to the member.
 */
export function onNewWait({ connection, signaling, described, sending }: NewConnection): "stop" | "wait" | "offer" | "restart" {
  if (connection !== "new" || signaling === "closed") return "stop";
  if (sending || signaling === "have-remote-offer") return "wait";
  return signaling === "stable" && described ? "restart" : "offer";
}

/** The wait after the state `disconnected`, in milliseconds. A connection can leave this state alone, for example after a short loss of packets. */
export const DISCONNECTED_WAIT = 1_000;

/** The polite side waits this time more than the impolite side before each restart and each new offer, in milliseconds. */
export const POLITE_RESTART_WAIT = 2_000;

/** This function gives the wait of one side in the state `new`, in milliseconds. The polite side waits longer, so the two new offers have no collision. */
export function newWait(polite: boolean): number {
  return NEW_WAIT + (polite ? POLITE_RESTART_WAIT : 0);
}

/** The waits after a restart before the next restart, in milliseconds. The last wait repeats while the member is in the call. */
export const RESTART_WAITS: readonly number[] = [5_000, 8_000];

/** The state of the restarts of one connection. */
export interface RestartState {
  /** True from the loss of the path until the state `connected`. One wait runs in this time. */
  readonly lost: boolean;
  /** The count of the restarts of the two sides after the loss of the path. */
  readonly restarts: number;
}

/** The state of a connection with no loss of its path. */
export const NO_RESTART: RestartState = { lost: false, restarts: 0 };

/**
 * The decision about a restart.
 * - `none`: a wait that runs goes on.
 * - `clear`: stop the wait.
 * - `wait`: start a wait of `ms` in place of the wait that runs. Call `restartDue()` at its end.
 * - `restart`: restart ICE, and start a wait of `ms` as for `wait`.
 */
export type RestartDecision = { readonly action: "none" } | { readonly action: "clear" } | { readonly action: "wait" | "restart"; readonly ms: number };

/** The next state and the decision. */
export interface RestartStep {
  readonly state: RestartState;
  readonly decision: RestartDecision;
}

/** This function counts a restart, and gives the wait before the next restart. */
function restarted(state: RestartState, polite: boolean, action: "wait" | "restart"): RestartStep {
  const wait = RESTART_WAITS[Math.min(state.restarts, RESTART_WAITS.length - 1)]!;
  return { state: { lost: true, restarts: state.restarts + 1 }, decision: { action, ms: wait + (polite ? POLITE_RESTART_WAIT : 0) } };
}

/** This function decides what to do for a new `connectionState` of a connection. */
export function onConnectionState(state: RestartState, polite: boolean, connection: string): RestartStep {
  switch (connection) {
    case "connected":
    case "closed":
      return { state: NO_RESTART, decision: { action: "clear" } };
    case "disconnected":
      if (state.lost) return { state, decision: { action: "none" } };
      return { state: { lost: true, restarts: 0 }, decision: { action: "wait", ms: DISCONNECTED_WAIT + (polite ? POLITE_RESTART_WAIT : 0) } };
    case "failed":
      // After a restart, the wait for the next restart runs. Thus a connection that fails at once does not restart in a loop.
      if (state.restarts > 0) return { state, decision: { action: "none" } };
      if (!polite) return restarted(state, polite, "restart");
      if (state.lost) return { state, decision: { action: "none" } };
      return { state: { lost: true, restarts: 0 }, decision: { action: "wait", ms: POLITE_RESTART_WAIT } };
    default:
      return { state, decision: { action: "none" } };
  }
}

/** This function decides what to do at the end of a wait. */
export function restartDue(state: RestartState, polite: boolean): RestartStep {
  return state.lost ? restarted(state, polite, "restart") : { state, decision: { action: "none" } };
}

/** This function decides what to do for an accepted offer of the other side. While the path is lost, the offer is a restart of the other side. */
export function onRemoteOffer(state: RestartState, polite: boolean): RestartStep {
  return state.lost ? restarted(state, polite, "wait") : { state, decision: { action: "none" } };
}
