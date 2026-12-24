/**
 * A text in the language of the store. A read runs in a session that the store holds to reads, so the store refuses a write in it.
 * A write needs the right of the host and a second call with the confirm text. The host gets a record of each run.
 */

import { canonicalHash } from "@mark1russell7/rigor-generators";
import { encodeBase64 } from "@procedures/media";
import { DatastoreRefusal } from "./refusal.js";

/** A value of a mark in a text. */
export type NativeValue = string | number | boolean | null;

/** A row of a store with cells of JSON. */
export type NativeRow = Readonly<Record<string, unknown>>;

/** The answer of a store to a text. */
export interface StoreNativeAnswer {
  readonly rows: readonly NativeRow[];
  /** The count of the rows that the text wrote. */
  readonly changes: number;
}

/** The two sessions of a store for a text. */
export interface StoreNative {
  /** This method does a text in a session of reads, and gives `most` rows at most. A write is a refusal with the code `READ_ONLY`. */
  read(text: string, values: readonly NativeValue[], most: number): Promise<StoreNativeAnswer>;
  /** This method does a text in one transaction. Redis does it as one step, and it keeps the writes before an error. */
  write(text: string, values: readonly NativeValue[], most: number): Promise<StoreNativeAnswer>;
}

/** The record of one run. A write has two records: one before it starts, and one after its end. */
export interface NativeRun {
  /** The start of the run, in milliseconds. */
  readonly at: number;
  /** The caller, as the call names it. */
  readonly by?: string;
  readonly system: string;
  readonly mode: "read" | "write";
  readonly text: string;
  readonly values: readonly NativeValue[];
  /** `started` is the record before a write. A write with no later record has an unknown end. */
  readonly outcome: "started" | "ok" | "refused" | "error";
  /** The code or the class of an error. */
  readonly error?: string;
  /** The count of the rows of the answer, or of the rows that a write changed. */
  readonly rows: number;
  /** The duration, in milliseconds. */
  readonly ms: number;
}

/** The right to give the store a text. */
export interface NativeOptions {
  /** This function keeps the record of a run. A run with no record is refused, so an error of this function goes to the caller. */
  readonly record: (run: NativeRun) => void | Promise<void>;
  /** True: the callers can write too, after they confirm the text. */
  readonly writes?: boolean;
}

/** The options of a text. */
export interface NativeCall {
  /** The values of the marks, in their order. */
  readonly values?: readonly NativeValue[] | undefined;
  /** The caller, for the record of the run. */
  readonly by?: string | undefined;
  /** The most rows of the answer. The default is `NATIVE_ROWS`. */
  readonly limit?: number | undefined;
}

/** The rows of a text. */
export interface NativeAnswer {
  readonly rows: readonly NativeRow[];
  /** True: the text has more rows than the limit. */
  readonly more: boolean;
}

/** The answer of a write: the text to confirm, or the result. */
export type NativeWriteAnswer = { readonly done: false; readonly confirm: string } | (NativeAnswer & { readonly done: true; readonly changes: number });

/** The texts in the language of the store. */
export interface Native {
  /**
   * This method does a text that reads.
   *
   * @throws DatastoreRefusal with the code `READ_ONLY` when the store refuses a write in the text
   */
  read(text: string, options?: NativeCall): Promise<NativeAnswer>;
  /**
   * This method does a text that writes. The first call changes nothing, and gives the confirm text. The second call has it.
   * The store holds its own rules for the write. The rules that only the core holds do not check it.
   *
   * @throws DatastoreRefusal with the code `NO_RIGHT` when the host gives no right to write
   */
  write(text: string, options?: NativeCall & { readonly confirm?: string | undefined }): Promise<NativeWriteAnswer>;
}

/** The default of the most rows of an answer. */
export const NATIVE_ROWS = 1000;

/** The most rows of an answer. */
export const NATIVE_ROWS_LIMIT = 10_000;

/** This function gives a cell as JSON. A number that JSON does not hold becomes a text, and bytes become base64 text. */
export function cellOfStore(value: unknown): unknown {
  if (value === undefined || value === null) return null;
  if (typeof value === "bigint") return Number.isSafeInteger(Number(value)) ? Number(value) : String(value);
  if (typeof value === "number") return Number.isFinite(value) ? value : String(value);
  if (typeof value !== "object") return value;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  if (value instanceof Uint8Array) return encodeBase64(value);
  if (Array.isArray(value)) return value.map(cellOfStore);
  return Object.fromEntries(Object.entries(value).map(([name, one]) => [name, cellOfStore(one)]));
}

/** This function gives the text that confirms a write. A different text, value or store gives a different one. */
export const confirmOf = (system: string, text: string, values: readonly NativeValue[]): string => canonicalHash([system, text, values]);

/** The parts of an open datastore that the texts use. */
export interface NativeHost {
  readonly system: string;
  /** This function sends a text to the store. */
  readonly send: (mode: "read" | "write", ...call: Parameters<StoreNative["read"]>) => Promise<StoreNativeAnswer>;
  readonly options: NativeOptions | undefined;
  /** This function refuses a call that the store cannot do. */
  readonly check: (mode: "read" | "write") => void;
  /** This function observes one run. */
  readonly observe: <T>(mode: "read" | "write", run: () => Promise<T>, rows: (value: T) => number) => Promise<T>;
  readonly isRefusal: (error: unknown) => boolean;
  readonly now: () => number;
}

/** This function makes the texts of an open datastore. */
export function nativeOf({ system, send, options, check, observe, isRefusal, now }: NativeHost): Native {
  const rightOf = (mode: "read" | "write"): NativeOptions => {
    if (options === undefined || (mode === "write" && options.writes !== true)) throw new DatastoreRefusal("NO_RIGHT", `The host gives no right to ${mode} in the language of the store`, { capability: `native-${mode}` });
    return options;
  };
  /** This function does one run with its records. */
  const run = async (mode: "read" | "write", text: string, { values = [], by, limit = NATIVE_ROWS }: NativeCall): Promise<StoreNativeAnswer & NativeAnswer> => {
    const { record } = rightOf(mode);
    const most = Math.min(Math.max(1, Math.trunc(limit)), NATIVE_ROWS_LIMIT);
    const at = now();
    const own = { at, ...(by === undefined ? {} : { by }), system, mode, text, values };
    const end = (outcome: NativeRun["outcome"], rows: number, error?: string): void | Promise<void> => record({ ...own, outcome, rows, ms: now() - at, ...(error === undefined ? {} : { error }) });
    if (mode === "write") await end("started", 0);
    let answer: StoreNativeAnswer;
    try {
      // One row more than the limit tells that the text has more rows.
      answer = await send(mode, text, values, most + 1);
    } catch (error) {
      const { code, name } = error as { readonly code?: unknown; readonly name?: unknown };
      await end(isRefusal(error) ? "refused" : "error", 0, String(code ?? name ?? "_OTHER"));
      throw error;
    }
    const rows = answer.rows.slice(0, most).map((row) => cellOfStore(row) as NativeRow);
    await end("ok", mode === "write" ? answer.changes : rows.length);
    return { rows, more: answer.rows.length > most, changes: answer.changes };
  };
  return {
    read: (text, call = {}) =>
      observe(
        "read",
        async () => {
          check("read");
          const { rows, more } = await run("read", text, call);
          return { rows, more };
        },
        ({ rows }) => rows.length,
      ),
    write: (text, { confirm, ...call } = {}) =>
      observe<NativeWriteAnswer>(
        "write",
        async () => {
          check("write");
          rightOf("write");
          const wanted = confirmOf(system, text, call.values ?? []);
          if (confirm !== wanted) return { done: false, confirm: wanted };
          return { done: true, ...(await run("write", text, call)) };
        },
        (answer) => (answer.done ? answer.changes : 0),
      ),
  };
}
