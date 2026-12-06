/**
 * The procedures of the relay of a call, for a host of procedures (`@procedures/peer`).
 *
 * - `rtc.join` puts the caller into a room and gives its peer id. `rtc.signal` sends a signal body to a member.
 *   `rtc.wait` is the long poll of the events of a peer. `rtc.leave` takes the peer out.
 * - The host gives the room rule: who the caller is (`person`), and if that person can be in a room (`allows`).
 *   Each call examines the rule again, so a change of the rights ends the place of a peer at its next call.
 * - A peer id belongs to the person that joined with it. A call with the peer id of another person gets `NOT_FOUND`.
 * - The relay keeps no record on disk. The procedures declare the resource `rtc-relay`.
 */

import { createProcedure, defineModule, ServerError, type AnyProcedure, type ProcedureContext, type ProcedureModule } from "@procedures/client";
import * as z from "zod";
import { RelayRefusal, type JoinAnswer, type RtcRelay, type WaitAnswer } from "./relay-mailbox.js";
import { decodeBody, PEER_ID_PATTERN, type SignalBody } from "./signal.js";

/** The resource of the relay procedures, for the effects of a host. */
export const RTC_EFFECT = "rtc-relay";

/** The test of a room name: 1 to 128 characters of letters, digits, `.`, `_`, `:` and `-`. */
export const ROOM_PATTERN: RegExp = /^[A-Za-z0-9._:-]{1,128}$/;

/** The person of a caller: its key, and the label that the other members see. */
export interface RoomPerson {
  readonly person: string;
  readonly label: string;
}

/** The room rule of a host. */
export interface RoomRule {
  /** This function gives the person of the caller, or `undefined` when the caller is not a person that can call. */
  person(ctx: ProcedureContext | undefined): RoomPerson | undefined;
  /** This function tells if a person can be in a room. `consent` is true when the caller agreed to the terms of the room at its join. */
  allows(room: string, person: RoomPerson, ctx: ProcedureContext | undefined, consent: boolean): boolean;
}

const Peer = z.string().regex(PEER_ID_PATTERN);
const Body = z.custom<SignalBody>((value) => decodeBody(value).tag === "ok", { message: "The body is not a signal body." });
const JoinInput = z.object({ room: z.string().regex(ROOM_PATTERN), consent: z.boolean().optional() }).strict();
const SignalInput = z.object({ peer: Peer, to: Peer, body: Body }).strict();
const WaitInput = z.object({ peer: Peer, after: z.number().int().min(0) }).strict();
const LeaveInput = z.object({ peer: Peer }).strict();

/** This function gives the procedures of a relay under a room rule. */
export function rtcRelayProcedures(relay: RtcRelay, rule: RoomRule): AnyProcedure[] {
  /** This function runs a step of the relay, and gives each refusal of the relay its wire code. */
  const run = <T>(step: () => T): T => {
    try {
      return step();
    } catch (error) {
      if (error instanceof RelayRefusal) throw new ServerError(error.message, error.code, error.code === "RATE_LIMITED");
      throw error;
    }
  };
  const personOf = (ctx: ProcedureContext | undefined): RoomPerson => {
    const person = rule.person(ctx);
    if (person === undefined) throw new ServerError("Only a person can be in a call.", "FORBIDDEN");
    return person;
  };
  /** This function gives the room of a peer of the caller. When the rule refuses the person, it takes the peer out of the room. */
  const roomOf = (peer: string, person: RoomPerson, ctx: ProcedureContext | undefined): string => {
    const room = relay.roomOf(peer, person.person);
    if (room === undefined) throw new ServerError("The peer is not in a room: join again.", "NOT_FOUND");
    if (!rule.allows(room, person, ctx, true)) {
      relay.leave(peer, person.person);
      throw new ServerError("You are not a member of this room now.", "FORBIDDEN");
    }
    return room;
  };

  const join = createProcedure()
    .path(["rtc", "join"])
    .input(JoinInput)
    .output(z.custom<JoinAnswer>())
    .meta({ description: "Join the call of a room: give a new peer id and the other members", args: ["room"], output: "json", effects: { reads: [RTC_EFFECT], writes: [RTC_EFFECT], destructive: false } })
    .handler(async (input: z.infer<typeof JoinInput>, ctx?: ProcedureContext): Promise<JoinAnswer> => {
      const person = personOf(ctx);
      if (!rule.allows(input.room, person, ctx, input.consent === true)) throw new ServerError("You cannot join this room.", "FORBIDDEN");
      return run(() => relay.join(input.room, person.person, person.label));
    })
    .build() as AnyProcedure;

  const signal = createProcedure()
    .path(["rtc", "signal"])
    .input(SignalInput)
    .output(z.object({ sent: z.literal(true) }))
    .meta({ description: "Send one signal body to a member of the room of a peer", args: ["peer", "to"], output: "json", effects: { reads: [RTC_EFFECT], writes: [RTC_EFFECT], destructive: false } })
    .handler(async (input: z.infer<typeof SignalInput>, ctx?: ProcedureContext): Promise<{ sent: true }> => {
      const person = personOf(ctx);
      roomOf(input.peer, person, ctx);
      run(() => relay.send(input.peer, person.person, input.to, input.body));
      return { sent: true };
    })
    .build() as AnyProcedure;

  const wait = createProcedure()
    .path(["rtc", "wait"])
    .input(WaitInput)
    .output(z.custom<WaitAnswer>())
    .meta({ description: "Read the events of a peer after a sequence number: at once, or when one comes, or after the time limit", args: ["peer", "after"], output: "json", effects: { reads: [RTC_EFFECT], writes: [], destructive: false } })
    .handler(async (input: z.infer<typeof WaitInput>, ctx?: ProcedureContext): Promise<WaitAnswer> => {
      const person = personOf(ctx);
      roomOf(input.peer, person, ctx);
      return run(() => relay.wait(input.peer, person.person, input.after));
    })
    .build() as AnyProcedure;

  const leave = createProcedure()
    .path(["rtc", "leave"])
    .input(LeaveInput)
    .output(z.object({ left: z.boolean() }))
    .meta({ description: "Take a peer out of its room", args: ["peer"], output: "json", effects: { reads: [RTC_EFFECT], writes: [RTC_EFFECT], destructive: false } })
    .handler(async (input: z.infer<typeof LeaveInput>, ctx?: ProcedureContext): Promise<{ left: boolean }> => {
      const person = personOf(ctx);
      if (relay.roomOf(input.peer, person.person) === undefined) return { left: false };
      run(() => relay.leave(input.peer, person.person));
      return { left: true };
    })
    .build() as AnyProcedure;

  return [join, signal, wait, leave];
}

/** This function gives the module of the relay procedures of a host: `createRegistry(createRtcModule(relay, rule))`. */
export function createRtcModule(relay: RtcRelay, rule: RoomRule): ProcedureModule {
  return defineModule("@procedures/rtc", rtcRelayProcedures(relay, rule));
}
