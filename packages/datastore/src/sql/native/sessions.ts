/** The two sessions of a store for a text, from the one function of a driver that does a text. */

import type { NativeValue, StoreNative, StoreNativeAnswer } from "../../contract/native.js";
import { refusedWrite } from "../../contract/refusal.js";
import type { SqlCell } from "../program.js";

/** This function does a text of a person in a session that reads or in one transaction. */
export type SessionText = (mode: "read" | "write", text: string, values: readonly SqlCell[], most: number) => Promise<StoreNativeAnswer>;

/** This function gives the two sessions. A write in a session of reads is a refusal. */
export function sessionsOf(run: SessionText, isWrite: (error: unknown) => boolean): StoreNative {
  const session = (mode: "read" | "write") => (text: string, values: readonly NativeValue[], most: number): Promise<StoreNativeAnswer> =>
    run(mode, text, values.map((value) => (typeof value === "boolean" ? Number(value) : value)), most).catch((error: unknown) => {
      if (mode === "read" && isWrite(error)) throw refusedWrite();
      throw error;
    });
  return { read: session("read"), write: session("write") };
}
