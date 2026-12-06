import { fakeClock } from "@mark1russell7/algebra/clock";
import { createRegistry, ServerError, type ProcedureContext } from "@procedures/client";
import { describe, expect, it } from "vitest";
import { RelayRefusal, RtcRelay, createRtcModule, randomPeerId, type RoomRule } from "./relay.js";

function relayWith(options: { ttlMs?: number; waitMs?: number; maxMembers?: number; maxQueue?: number; maxRooms?: number } = {}) {
  const clock = fakeClock(0);
  let next = 0;
  const relay = new RtcRelay({ clock, newId: () => `p${++next}`, ...options });
  return { clock, relay };
}

describe("RtcRelay", () => {
  it("tells the members of each join and relays a signal", async () => {
    const { relay } = relayWith();
    const a = relay.join("room", "ana", "Ana");
    expect(a).toEqual({ peer: "p1", room: "room", members: [] });
    const b = relay.join("room", "ben", "Ben");
    expect(b.members).toEqual([{ peer: "p1", person: "ana", label: "Ana" }]);
    expect(await relay.wait("p1", "ana", 0)).toEqual({ events: [{ seq: 1, kind: "joined", member: { peer: "p2", person: "ben", label: "Ben" } }] });
    relay.send("p2", "ben", "p1", { kind: "hello" });
    expect((await relay.wait("p1", "ana", 1)).events).toEqual([{ seq: 2, kind: "signal", from: "p2", body: { kind: "hello" } }]);
  });

  it("holds a wait until an event comes, or until the time limit", async () => {
    const { clock, relay } = relayWith({ waitMs: 1_000 });
    relay.join("room", "ana", "Ana");
    const open = relay.wait("p1", "ana", 0);
    relay.join("room", "ben", "Ben");
    expect((await open).events).toHaveLength(1);
    const empty = relay.wait("p1", "ana", 1);
    await clock.advance(1_000);
    expect(await empty).toEqual({ events: [] });
  });

  it("ends the first wait of a peer when a second wait comes", async () => {
    const { relay } = relayWith();
    relay.join("room", "ana", "Ana");
    const first = relay.wait("p1", "ana", 0);
    const second = relay.wait("p1", "ana", 0);
    expect(await first).toEqual({ events: [] });
    relay.join("room", "ben", "Ben");
    expect((await second).events).toHaveLength(1);
  });

  it("refuses the peer of another person, and a receiver outside the room", () => {
    const { relay } = relayWith();
    relay.join("room", "ana", "Ana");
    relay.join("other", "ben", "Ben");
    expect(() => relay.send("p1", "ben", "p2", { kind: "hello" })).toThrow(RelayRefusal);
    expect(() => relay.send("p1", "ana", "p2", { kind: "hello" })).toThrow(/not a member/);
    expect(() => relay.send("p1", "ana", "p1", { kind: "hello" })).toThrow(/not a member/);
    expect(() => relay.wait("p2", "ana", 0)).toThrow(/join again/);
    expect(relay.roomOf("p2", "ana")).toBeUndefined();
  });

  it("tells the others of a leave, and of a peer with no wait for the time limit", async () => {
    const { clock, relay } = relayWith({ ttlMs: 100 });
    relay.join("room", "ana", "Ana");
    relay.join("room", "ben", "Ben");
    relay.join("room", "cy", "Cy");
    relay.leave("p3", "cy");
    void relay.wait("p1", "ana", 3); // Ana keeps an open wait. Ben has none.
    await clock.advance(101);
    expect(relay.members("room").map((member) => member.peer)).toEqual(["p1"]);
    // The wait after 3 acknowledged the leave of Cy. The time limit of Ben came after it.
    expect((await relay.wait("p1", "ana", 3)).events).toEqual([{ seq: 4, kind: "left", peer: "p2" }]);
  });

  it("removes an empty room, and holds the limits", () => {
    const { relay } = relayWith({ maxMembers: 1, maxQueue: 1, maxRooms: 1 });
    relay.join("room", "ana", "Ana");
    expect(() => relay.join("room", "ben", "Ben")).toThrow(/1 members/);
    expect(() => relay.join("other", "ben", "Ben")).toThrow(/1 rooms/);
    relay.leave("p1", "ana");
    expect(relay.members("room")).toEqual([]);
    relay.join("other", "ben", "Ben");
    const full = relayWith({ maxQueue: 1 }).relay;
    full.join("room", "ana", "Ana");
    full.join("room", "ben", "Ben");
    expect(() => full.send("p2", "ben", "p1", { kind: "hello" })).toThrow(expect.objectContaining({ code: "RATE_LIMITED" }));
  });

  it("forgets each room at a close, and ends the open waits", async () => {
    const { relay } = relayWith();
    relay.join("room", "ana", "Ana");
    const open = relay.wait("p1", "ana", 0);
    relay.close();
    expect(await open).toEqual({ events: [] });
    expect(() => relay.wait("p1", "ana", 0)).toThrow(expect.objectContaining({ code: "NOT_FOUND" }));
  });

  it("makes random peer ids of 22 characters", () => {
    expect(randomPeerId()).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(randomPeerId()).not.toBe(randomPeerId());
  });
});

describe("rtcRelayProcedures", () => {
  type Ctx = { person?: string; rooms?: string[] };
  const rule: RoomRule = {
    person: (ctx) => {
      const person = (ctx as unknown as { metadata?: Ctx } | undefined)?.metadata?.person;
      return person === undefined ? undefined : { person, label: person.toUpperCase() };
    },
    allows: (room, _person, ctx, consent) => consent && ((ctx as unknown as { metadata?: Ctx } | undefined)?.metadata?.rooms ?? []).includes(room),
  };

  function host() {
    const { relay } = relayWith();
    const registry = createRegistry(createRtcModule(relay, rule));
    const call = async (path: string, input: unknown, metadata: Ctx): Promise<unknown> => {
      const procedure = registry.get(["rtc", path]);
      if (procedure?.handler === undefined) throw new Error(`no procedure rtc.${path}`);
      return procedure.handler(input as never, { metadata } as unknown as ProcedureContext);
    };
    return { relay, call };
  }

  it("joins, signals, waits and leaves under the room rule", async () => {
    const { call } = host();
    const ana = { person: "ana", rooms: ["global"] };
    const ben = { person: "ben", rooms: ["global"] };
    expect(await call("join", { room: "global", consent: true }, ana)).toMatchObject({ peer: "p1", members: [] });
    expect(await call("join", { room: "global", consent: true }, ben)).toMatchObject({ peer: "p2", members: [{ label: "ANA" }] });
    expect(await call("signal", { peer: "p2", to: "p1", body: { kind: "hello" } }, ben)).toEqual({ sent: true });
    expect(await call("wait", { peer: "p1", after: 1 }, ana)).toMatchObject({ events: [{ seq: 2, kind: "signal", from: "p2" }] });
    expect(await call("leave", { peer: "p2" }, ben)).toEqual({ left: true });
    expect(await call("leave", { peer: "p2" }, ben)).toEqual({ left: false });
  });

  it("refuses a caller with no person, no consent or no right, and ends a peer that lost its right", async () => {
    const { call, relay } = host();
    await expect(call("join", { room: "global", consent: true }, {})).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(call("join", { room: "global" }, { person: "ana", rooms: ["global"] })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(call("join", { room: "secret", consent: true }, { person: "ana", rooms: ["global"] })).rejects.toBeInstanceOf(ServerError);
    await call("join", { room: "global", consent: true }, { person: "ana", rooms: ["global"] });
    await expect(call("wait", { peer: "p1", after: 0 }, { person: "ana", rooms: [] })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(relay.members("global")).toEqual([]);
    await expect(call("wait", { peer: "p1", after: 0 }, { person: "ana", rooms: ["global"] })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("gives the wire code of a refusal of the relay", async () => {
    const { call } = host();
    await call("join", { room: "global", consent: true }, { person: "ana", rooms: ["global"] });
    await expect(call("signal", { peer: "p1", to: "p9", body: { kind: "hello" } }, { person: "ana", rooms: ["global"] })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
