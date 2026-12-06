/**
 * Perfect negotiation of WebRTC as pure decisions (W3C WebRTC 1.0, section 10.7, "Perfect negotiation example").
 *
 * - Each side of a connection can make an offer at each time. Two offers at the same time are a collision.
 * - In a collision, the polite peer drops its own offer and takes the offer of the other peer. The impolite peer ignores the other offer.
 * - `isPolite()` gives the role of each side from the two peer ids. The two sides always agree, and exactly one side is polite.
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
 * - `ignore`: the impolite side ignores an offer in a collision.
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
