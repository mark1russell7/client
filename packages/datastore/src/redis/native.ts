/**
 * The texts of a person on a Redis or a Valkey server: scripts in Lua. The command `EVAL_RO` is a session that reads, so the server refuses
 * each command of the script that writes. A script gets its values in `ARGV`, and it names its keys itself.
 */

import type { NativeValue, StoreNative, StoreNativeAnswer } from "../contract/native.js";
import { refusedWrite } from "../contract/refusal.js";

/** The words of the server for a write in a script that only reads. */
const REFUSED = "Write commands are not allowed from read-only scripts";

/** This function gives the two sessions of a server. A list is one row for each part, and a number is also the count of the changes. */
export function redisNative(send: (words: readonly string[]) => Promise<unknown>): StoreNative {
  const session = (command: string) => async (text: string, values: readonly NativeValue[], most: number): Promise<StoreNativeAnswer> => {
    try {
      const reply = await send([command, text, "0", ...values.map((value) => String(value ?? ""))]);
      const rows = [reply ?? []].flat().slice(0, most).map((value) => ({ value }));
      return { rows, changes: command === "EVAL" && typeof reply === "number" ? reply : 0 };
    } catch (error) {
      const { code, message } = error as Error & { readonly code?: unknown };
      if (message.includes(REFUSED)) throw refusedWrite();
      // The clients give only the message of the server. Its first word is the code, for example WRONGTYPE.
      throw code === undefined ? Object.assign(error as Error, { code: /^([A-Z]+) /.exec(message)?.[1] }) : error;
    }
  };
  return { read: session("EVAL_RO"), write: session("EVAL") };
}
