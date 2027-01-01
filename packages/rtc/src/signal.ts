/**
 * The signal model of a call: the messages that two peers send through a relay before their media flows directly.
 *
 * - A peer is one browser tab in a room. The relay gives each peer an id when it joins.
 * - A signal body is `hello`, `description` (an offer or an answer), `candidate` or `bye`. The relay adds the sender.
 * - A room event is what a peer reads from the relay: a signal from a peer, or the join or the leave of a peer.
 * - Each decoder refuses a value outside the model. Thus a bad relay or a bad peer cannot give a page a bad value.
 * This module has no browser and no Node import.
 */

import { err, ok, type Result } from "@mark1russell7/optional";
import { isRecord, readNumber } from "@mark1russell7/optional/read";

/** The id of a peer: 1 to 64 characters of letters, digits, `_` and `-`. The relay makes it. */
export type PeerId = string;

/** The test of a peer id. */
export const PEER_ID_PATTERN: RegExp = /^[A-Za-z0-9_-]{1,64}$/;

/** The most characters of the SDP text of a description. */
export const MAX_SDP_CHARS = 65_536;

/** The most characters of the text of an ICE candidate. */
export const MAX_CANDIDATE_CHARS = 2_048;

/** The most characters of a person key or a person label in a room event. */
export const MAX_LABEL_CHARS = 128;

/** A session description of WebRTC: an offer or an answer, with its SDP text. */
export interface SessionDescription {
  readonly type: "offer" | "answer";
  readonly sdp: string;
}

/** An ICE candidate of WebRTC. The `null` fields are absent in the source. */
export interface IceCandidate {
  readonly candidate: string;
  readonly sdpMid: string | null;
  readonly sdpMLineIndex: number | null;
  readonly usernameFragment: string | null;
}

/**
 * The body of a signal.
 * - `hello`: the sender is in the room and wants a connection.
 * - `description`: an offer or an answer. `offer` is the number of the offer of its sender, from 1. An answer has the number of the
 *   offer that it answers, so the sender of two offers knows an answer to the first one. An older page gives no number.
 * - `candidate`: one ICE candidate. `null` tells that the sender has no more candidates.
 * - `bye`: the sender closes its connection to the receiver.
 */
export type SignalBody =
  | { readonly kind: "hello" }
  | { readonly kind: "description"; readonly description: SessionDescription; readonly offer?: number | undefined }
  | { readonly kind: "candidate"; readonly candidate: IceCandidate | null }
  | { readonly kind: "bye" };

/** A member of a room: its peer id, the key of its person and the label that the room shows. */
export interface RoomMember {
  readonly peer: PeerId;
  readonly person: string;
  readonly label: string;
}

/**
 * An event that a peer reads from the relay. `seq` counts the events of that peer, from 1.
 * - `signal`: a signal body from the peer `from`.
 * - `joined`: a member came into the room.
 * - `left`: a member went out of the room, or the relay removed it after its time limit.
 */
export type RoomEvent =
  | { readonly seq: number; readonly kind: "signal"; readonly from: PeerId; readonly body: SignalBody }
  | { readonly seq: number; readonly kind: "joined"; readonly member: RoomMember }
  | { readonly seq: number; readonly kind: "left"; readonly peer: PeerId };

/**
 * This function gives a string as it is. A value that is not a string gives `undefined`.
 * The decoders do not use `readText`: it trims, and the SDP text ends with a line break that WebRTC needs.
 */
function readText(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

/** This function tells if a value is a peer id. */
export function isPeerId(value: unknown): value is PeerId {
  return typeof value === "string" && PEER_ID_PATTERN.test(value);
}

/** This function reads a text field that can be `null` or absent. A wrong type gives `undefined`. */
function nullableText(value: unknown, max: number): string | null | undefined {
  if (value === null || value === undefined) return null;
  const text = readText(value);
  return text !== undefined && text.length <= max ? text : undefined;
}

/** This function decodes a session description. */
export function decodeDescription(value: unknown): Result<SessionDescription, string> {
  if (!isRecord(value)) return err("description: not an object");
  const type = value["type"];
  if (type !== "offer" && type !== "answer") return err("description.type: not offer or answer");
  const sdp = readText(value["sdp"]);
  if (sdp === undefined || sdp.length === 0 || sdp.length > MAX_SDP_CHARS) return err(`description.sdp: not a text of 1 to ${MAX_SDP_CHARS} characters`);
  return ok({ type, sdp });
}

/** This function decodes an ICE candidate. */
export function decodeCandidate(value: unknown): Result<IceCandidate, string> {
  if (!isRecord(value)) return err("candidate: not an object");
  const candidate = readText(value["candidate"]);
  if (candidate === undefined || candidate.length > MAX_CANDIDATE_CHARS) return err(`candidate.candidate: not a text of at most ${MAX_CANDIDATE_CHARS} characters`);
  const sdpMid = nullableText(value["sdpMid"], 64);
  if (sdpMid === undefined) return err("candidate.sdpMid: not a short text or null");
  const usernameFragment = nullableText(value["usernameFragment"], 256);
  if (usernameFragment === undefined) return err("candidate.usernameFragment: not a short text or null");
  const rawIndex = value["sdpMLineIndex"];
  const index = rawIndex === null || rawIndex === undefined ? null : readNumber(rawIndex);
  if (index === undefined || (index !== null && (!Number.isInteger(index) || index < 0 || index > 1024))) return err("candidate.sdpMLineIndex: not an integer from 0 to 1024 or null");
  return ok({ candidate, sdpMid, sdpMLineIndex: index, usernameFragment });
}

/** This function decodes a signal body. */
export function decodeBody(value: unknown): Result<SignalBody, string> {
  if (!isRecord(value)) return err("body: not an object");
  switch (value["kind"]) {
    case "hello":
      return ok({ kind: "hello" });
    case "bye":
      return ok({ kind: "bye" });
    case "description": {
      const description = decodeDescription(value["description"]);
      if (description.tag !== "ok") return description;
      if (value["offer"] === undefined) return ok({ kind: "description", description: description.value });
      const offer = readNumber(value["offer"]);
      if (offer === undefined || !Number.isSafeInteger(offer) || offer < 1) return err("body.offer: not a positive integer");
      return ok({ kind: "description", description: description.value, offer });
    }
    case "candidate": {
      if (value["candidate"] === null) return ok({ kind: "candidate", candidate: null });
      const candidate = decodeCandidate(value["candidate"]);
      return candidate.tag === "ok" ? ok({ kind: "candidate", candidate: candidate.value }) : candidate;
    }
    default:
      return err("body.kind: not hello, description, candidate or bye");
  }
}

/** This function decodes a member of a room. */
export function decodeMember(value: unknown): Result<RoomMember, string> {
  if (!isRecord(value)) return err("member: not an object");
  if (!isPeerId(value["peer"])) return err("member.peer: not a peer id");
  const person = readText(value["person"]);
  const label = readText(value["label"]);
  if (person === undefined || person === "" || person.length > MAX_LABEL_CHARS) return err("member.person: not a text of 1 to 128 characters");
  if (label === undefined || label.length > MAX_LABEL_CHARS) return err("member.label: not a text of at most 128 characters");
  return ok({ peer: value["peer"], person, label });
}

/** This function decodes a room event. */
export function decodeEvent(value: unknown): Result<RoomEvent, string> {
  if (!isRecord(value)) return err("event: not an object");
  const seq = readNumber(value["seq"]);
  if (seq === undefined || !Number.isSafeInteger(seq) || seq < 1) return err("event.seq: not a positive integer");
  switch (value["kind"]) {
    case "signal": {
      if (!isPeerId(value["from"])) return err("event.from: not a peer id");
      const body = decodeBody(value["body"]);
      return body.tag === "ok" ? ok({ seq, kind: "signal", from: value["from"], body: body.value }) : body;
    }
    case "joined": {
      const member = decodeMember(value["member"]);
      return member.tag === "ok" ? ok({ seq, kind: "joined", member: member.value }) : member;
    }
    case "left":
      return isPeerId(value["peer"]) ? ok({ seq, kind: "left", peer: value["peer"] }) : err("event.peer: not a peer id");
    default:
      return err("event.kind: not signal, joined or left");
  }
}
