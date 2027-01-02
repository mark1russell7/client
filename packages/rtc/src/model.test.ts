import { describe, expect, it } from "vitest";
import { NEW_NEGOTIATION, NEW_WAIT, POLITE_RESTART_WAIT, isPolite, newWait, offerEnded, offerStarted, onCandidateError, onDescription, onNewWait, remoteAnswerSet } from "./negotiation.js";
import { applyEvent, applyEvents, joinView } from "./room.js";
import { MAX_SDP_CHARS, decodeBody, decodeCandidate, decodeDescription, decodeEvent, decodeMember, isPeerId, type RoomMember } from "./signal.js";

const ana: RoomMember = { peer: "a1", person: "ana", label: "Ana" };
const ben: RoomMember = { peer: "b2", person: "ben", label: "Ben" };

describe("signal decoders", () => {
  it("takes each kind of body", () => {
    expect(decodeBody({ kind: "hello" })).toEqual({ tag: "ok", value: { kind: "hello" } });
    expect(decodeBody({ kind: "bye" })).toEqual({ tag: "ok", value: { kind: "bye" } });
    expect(decodeBody({ kind: "candidate", candidate: null })).toEqual({ tag: "ok", value: { kind: "candidate", candidate: null } });
    expect(decodeBody({ kind: "description", description: { type: "offer", sdp: "v=0" } })).toEqual({
      tag: "ok",
      value: { kind: "description", description: { type: "offer", sdp: "v=0" } },
    });
  });

  it("fills the absent fields of a candidate with null", () => {
    expect(decodeCandidate({ candidate: "candidate:1 1 udp 1 10.0.0.1 5000 typ host" })).toEqual({
      tag: "ok",
      value: { candidate: "candidate:1 1 udp 1 10.0.0.1 5000 typ host", sdpMid: null, sdpMLineIndex: null, usernameFragment: null },
    });
    // The decoder keeps the end line break of the SDP text: WebRTC refuses an SDP text without it.
    expect(decodeDescription({ type: "answer", sdp: "v=0\r\n" })).toEqual({ tag: "ok", value: { type: "answer", sdp: "v=0\r\n" } });
    expect(decodeCandidate({ candidate: "", sdpMid: "0", sdpMLineIndex: 0, usernameFragment: "u" }).tag).toBe("ok");
  });

  it("refuses each value outside the model", () => {
    const bad: unknown[] = [
      null,
      { kind: "shout" },
      { kind: "description", description: { type: "pranswer", sdp: "v=0" } },
      { kind: "description", description: { type: "offer", sdp: "" } },
      { kind: "description", description: { type: "offer", sdp: "x".repeat(MAX_SDP_CHARS + 1) } },
      { kind: "candidate", candidate: { candidate: 5 } },
      { kind: "candidate", candidate: { candidate: "c", sdpMLineIndex: -1 } },
      { kind: "candidate", candidate: { candidate: "c", sdpMLineIndex: 1.5 } },
      { kind: "candidate", candidate: { candidate: "c", sdpMid: 3 } },
    ];
    for (const value of bad) expect(decodeBody(value).tag, JSON.stringify(value)?.slice(0, 80)).toBe("err");
  });

  it("decodes room events and members", () => {
    expect(decodeEvent({ seq: 1, kind: "joined", member: ana })).toEqual({ tag: "ok", value: { seq: 1, kind: "joined", member: ana } });
    expect(decodeEvent({ seq: 2, kind: "left", peer: "a1" }).tag).toBe("ok");
    expect(decodeEvent({ seq: 3, kind: "signal", from: "a1", body: { kind: "hello" } }).tag).toBe("ok");
    expect(decodeEvent({ seq: 0, kind: "left", peer: "a1" }).tag).toBe("err");
    expect(decodeEvent({ seq: 1, kind: "left", peer: "a b" }).tag).toBe("err");
    expect(decodeEvent({ seq: 1, kind: "signal", from: "a1", body: { kind: "x" } }).tag).toBe("err");
    expect(decodeMember({ ...ana, person: "" }).tag).toBe("err");
    expect(isPeerId("x".repeat(65))).toBe(false);
  });
});

describe("perfect negotiation", () => {
  it("makes exactly one side polite", () => {
    expect(isPolite("a1", "b2")).toBe(true);
    expect(isPolite("b2", "a1")).toBe(false);
    expect(() => isPolite("a1", "a1")).toThrow(RangeError);
  });

  it("accepts an offer in the stable state and makes an answer", () => {
    const { decision, state } = onDescription(NEW_NEGOTIATION, false, "stable", { type: "offer" });
    expect(decision).toEqual({ action: "accept", answer: true });
    expect(state.ignoreOffer).toBe(false);
  });

  it("in a collision, the impolite side ignores the offer and the polite side takes it", () => {
    const making = offerStarted(NEW_NEGOTIATION);
    const impolite = onDescription(making, false, "have-local-offer", { type: "offer" });
    expect(impolite.decision).toEqual({ action: "ignore" });
    expect(onCandidateError(impolite.state)).toBe("swallow");
    const polite = onDescription(offerEnded(making), true, "have-local-offer", { type: "offer" });
    expect(polite.decision).toEqual({ action: "accept", answer: true });
    expect(onCandidateError(polite.state)).toBe("raise");
  });

  it("ignores an answer with no open offer, and keeps the state", () => {
    for (const polite of [true, false]) expect(onDescription(NEW_NEGOTIATION, polite, "stable", { type: "answer" })).toEqual({ state: NEW_NEGOTIATION, decision: { action: "ignore" } });
  });

  it("decides what a connection does at the end of a wait in the state `new`", () => {
    const lost = { connection: "new", signaling: "have-local-offer", described: true, sending: false } as const;
    expect(onNewWait(lost)).toBe("offer");
    expect(onNewWait({ ...lost, signaling: "stable", described: false })).toBe("offer");
    expect(onNewWait({ ...lost, signaling: "stable" })).toBe("restart");
    expect(onNewWait({ ...lost, signaling: "have-remote-offer" })).toBe("wait");
    expect(onNewWait({ ...lost, sending: true })).toBe("wait");
    expect(onNewWait({ ...lost, signaling: "closed" })).toBe("stop");
    for (const connection of ["connecting", "connected", "disconnected", "failed", "closed"]) expect(onNewWait({ ...lost, connection })).toBe("stop");
    expect(newWait(false)).toBe(NEW_WAIT);
    expect(newWait(true)).toBe(NEW_WAIT + POLITE_RESTART_WAIT);
  });

  it("accepts an answer with no answer back, and marks the set of the remote answer", () => {
    const { decision, state } = onDescription(NEW_NEGOTIATION, false, "have-local-offer", { type: "answer" });
    expect(decision).toEqual({ action: "accept", answer: false });
    expect(state.settingRemoteAnswer).toBe(true);
    // An offer that comes while the remote answer is set is no collision.
    expect(onDescription(state, false, "have-local-offer", { type: "offer" }).decision).toEqual({ action: "accept", answer: true });
    expect(remoteAnswerSet(state).settingRemoteAnswer).toBe(false);
  });
});

describe("room view", () => {
  it("connects to each other member at the join", () => {
    const { view, actions } = joinView("c3", [ana, ben, { peer: "c3", person: "cy", label: "Cy" }]);
    expect([...view.members.keys()]).toEqual(["a1", "b2"]);
    expect(actions.map((action) => action.kind)).toEqual(["connect", "connect"]);
  });

  it("connects, delivers and disconnects, and drops copies and strangers", () => {
    const start = joinView("c3", []).view;
    const step = applyEvents(start, [
      { seq: 2, kind: "signal", from: "a1", body: { kind: "hello" } },
      { seq: 1, kind: "joined", member: ana },
      { seq: 3, kind: "signal", from: "zz", body: { kind: "hello" } },
      { seq: 4, kind: "left", peer: "a1" },
    ]);
    expect(step.actions).toEqual([
      { kind: "connect", member: ana },
      { kind: "deliver", from: "a1", body: { kind: "hello" } },
      { kind: "disconnect", peer: "a1" },
    ]);
    expect(step.view.seq).toBe(4);
    expect(step.view.members.size).toBe(0);
    expect(applyEvent(step.view, { seq: 1, kind: "joined", member: ana }).actions).toEqual([]);
    expect(applyEvent(step.view, { seq: 5, kind: "left", peer: "a1" })).toMatchObject({ actions: [], view: { seq: 5 } });
  });
});
