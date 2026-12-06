/**
 * The entry `/relay` of `@procedures/rtc`: the relay of the signals of a call, and its procedures for a host.
 * A host makes one `RtcRelay`, gives it a room rule with `rtcRelayProcedures()`, and calls `close()` at its stop.
 */

export * from "./relay-mailbox.js";
export * from "./relay-procedures.js";
