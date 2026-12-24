import { fakeClock } from "@mark1russell7/algebra/clock";
import { describe, expect, it } from "vitest";
import { OFFER_WAIT, REJOIN_WAITS, SIGNAL_WAITS, startCall, type RelayCalls } from "./browser.js";
import { RelayRefusal, RtcRelay } from "./relay-mailbox.js";
import type { SignalBody } from "./signal.js";
import { FakeConnection, call, localStream, reset, settle, type SendFault } from "../test/fake-call.js";

describe("startCall", () => {
  it("connects two peers", async () => {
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
    // The two connections end stable, each with the candidates of the other side.
    expect(FakeConnection.all.every((pc) => pc.signalingState === "stable")).toBe(true);
    expect(FakeConnection.all.every((pc) => pc.candidates.length > 0)).toBe(true);

    ana.handle.setMuted(true);
    expect(ana.local.track.enabled).toBe(false);
    expect(ana.handle.state().muted).toBe(true);

    await ben.handle.leave();
    await settle();
    expect(ana.handle.state().members).toEqual([]);
    expect(ben.handle.state().status).toBe("closed");
    relay.close();
  });

  // In the first connection of a page, Chromium can lose its gathering in a rollback, and the connection stays `new`.
  it.each([[["a", "b"], "ben"], [["b", "a"], "ana"]] as const)("starts with one offer, from the impolite side, so no side rolls back (ids %s)", async (ids, impolite) => {
    FakeConnection.all = [];
    const clock = fakeClock(0);
    const left = [...ids];
    const relay = new RtcRelay({ clock, newId: () => left.shift()! });
    const sent: string[] = [];
    const watch: SendFault = (who, body) => {
      if (body.kind === "description") sent.push(`${body.description.type} of ${who}`);
      return undefined;
    };
    const ana = call(() => relay, "ana", clock, watch);
    await settle();
    const ben = call(() => relay, "ben", clock, watch);
    await settle();
    await clock.advance(OFFER_WAIT * 2);
    await settle();
    expect(sent).toEqual([`offer of ${impolite}`, `answer of ${impolite === "ana" ? "ben" : "ana"}`]);
    expect(FakeConnection.all.map((pc) => pc.rollbacks)).toEqual([0, 0]);
    for (const side of [ana, ben]) expect(side.handle.state().members.map((member) => member.connection)).toEqual(["connected"]);
    await ana.handle.leave();
    await ben.handle.leave();
    relay.close();
  });

  it("offers from the polite side after a wait, when the impolite side has no track", async () => {
    FakeConnection.all = [];
    const clock = fakeClock(0);
    let n = 0;
    const relay = new RtcRelay({ clock, newId: () => `p${++n}` });
    const ana = call(() => relay, "ana", clock);
    await settle();
    const ben = call(() => relay, "ben", clock, undefined, false);
    await settle();
    await clock.advance(OFFER_WAIT - 1);
    await settle();
    expect(FakeConnection.all.map((pc) => pc.signalingState)).toEqual(["stable", "stable"]);
    expect(ana.handle.state().members[0]!.connection).toBe("new");
    await clock.advance(1);
    await settle();
    for (const side of [ana, ben]) expect(side.handle.state().members.map((member) => member.connection)).toEqual(["connected"]);
    await ana.handle.leave();
    await ben.handle.leave();
    relay.close();
  });

  it("makes no offer after the wait, when the member left before its end", async () => {
    FakeConnection.all = [];
    const clock = fakeClock(0);
    let n = 0;
    const relay = new RtcRelay({ clock, newId: () => `p${++n}` });
    const ana = call(() => relay, "ana", clock);
    await settle();
    const ben = call(() => relay, "ben", clock, undefined, false);
    await settle();
    await ben.handle.leave();
    await settle();
    await clock.advance(OFFER_WAIT);
    await settle();
    expect(FakeConnection.all.map((pc) => pc.localDescription)).toEqual([null, null]);
    expect(ana.handle.state().error).toBeUndefined();
    await ana.handle.leave();
    relay.close();
  });

  it("connects after a collision, when the offer of the impolite side comes after the wait", async () => {
    FakeConnection.all = [];
    const clock = fakeClock(0);
    let n = 0;
    const relay = new RtcRelay({ clock, newId: () => `p${++n}` });
    const ana = call(() => relay, "ana", clock);
    await settle();
    const ben = call(() => relay, "ben", clock, (_, body) => {
      if (body.kind === "description" && clock.now() <= OFFER_WAIT) throw reset();
      return undefined;
    });
    await settle();
    for (const wait of SIGNAL_WAITS) {
      await clock.advance(wait);
      await settle();
    }
    expect(Object.fromEntries(FakeConnection.all.map((pc) => [pc.owner, pc.rollbacks]))).toEqual({ ana: 1, ben: 0 });
    for (const side of [ana, ben]) {
      expect(side.handle.state().members.map((member) => member.connection)).toEqual(["connected"]);
      expect(side.handle.state().error).toBeUndefined();
    }
    await ana.handle.leave();
    await ben.handle.leave();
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
    // The second id is the impolite side. It sends the one offer, and the other side sends the one answer.
    const impolite = person === (ids[0] === "a" ? "ben" : "ana");
    expect(cuts).toBe((word === "offer" && !impolite) || (word === "answer" && impolite) ? 0 : 1);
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
