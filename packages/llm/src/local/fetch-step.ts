/**
 * The rule of the download of a model file on a device: the next step for a model, from the facts of the connection.
 *
 * - A file that the device keeps needs no network: the step is `"use"`.
 * - An offline device gets no file: the step is `"offline"`.
 * - A file with the rule `"tap"`, or a file of more than `AUTO_FETCH_MAX_BYTES`, waits for a tap: the step is `"wait-tap"`.
 * - A metered network gets no model file, also after a tap: the step is `"wait-network"`. Mobile data and the save-data wish are metered.
 * - Else the device gets the file: the step is `"fetch"`.
 *
 * Each function has no I/O. The entry `./browser` reads the facts from the browser.
 */
import { formatOnScale, quantity, type Scale } from "@mark1russell7/quantity";
import type { FetchRule, LocalModel } from "./models.js";

/** The facts of the connection of a device. Only some browsers give them, so each field can be absent. */
export interface ConnectionFacts {
  /** False when the browser is offline (`navigator.onLine`). */
  readonly online?: boolean | undefined;
  /** The type of the network (`navigator.connection.type`), for example `"wifi"`, `"cellular"` or `"ethernet"`. */
  readonly type?: string | undefined;
  /** True when the reader asks to save data (`navigator.connection.saveData`). */
  readonly saveData?: boolean | undefined;
}

/** The types of a network that usually has a data limit: mobile data, and a phone that shares its mobile data. */
export const METERED_TYPES: ReadonlySet<string> = new Set(["cellular", "bluetooth", "wimax"]);

/** The largest file that comes with no tap: 64 MiB. A larger file waits for a tap, also with the rule `"auto"`. */
export const AUTO_FETCH_MAX_BYTES: number = 64 * 1024 * 1024;

/**
 * The steps of a model file: use the kept file, or get the file.
 * Or wait for a tap, for a network with no data limit, or for a network.
 */
export type FetchStepKind = "use" | "fetch" | "wait-tap" | "wait-network" | "offline";

/** The step of a model file, with the reason in plain words. */
export interface FetchStep {
  readonly step: FetchStepKind;
  readonly reason: string;
}

/** The state of a model file on a device: the device keeps it, and the reader tapped to get it. */
export interface FetchState {
  readonly kept: boolean;
  readonly tapped: boolean;
}

/** This function tells if the network has a data limit: mobile data, a shared phone connection, or the save-data wish. */
export function metered(facts: ConnectionFacts): boolean {
  return facts.saveData === true || (facts.type !== undefined && METERED_TYPES.has(facts.type));
}

/** This function tells if the device is offline. */
export function offline(facts: ConnectionFacts): boolean {
  return facts.online === false || facts.type === "none";
}

/** This function tells if a model file waits for a tap: the rule `"tap"`, or a file of more than `AUTO_FETCH_MAX_BYTES`. */
export function needsTap(model: { readonly fetch: FetchRule; readonly bytes: number }): boolean {
  return model.fetch === "tap" || model.bytes > AUTO_FETCH_MAX_BYTES;
}

/** The scale of a model file: megabytes with one decimal place, also for a large file. */
const MEGABYTES: Scale = { steps: [{ unit: "MB", digits: 1, fixed: true }] };

/** This function gives a size in megabytes with one decimal, for example `491.4 MB`. */
export function megabytes(bytes: number): string {
  return formatOnScale(quantity(bytes, "B"), MEGABYTES);
}

/**
 * This function gives the next step of a model file on a device.
 *
 * @param model - The record of the model.
 * @param facts - The facts of the connection.
 * @param state - The device keeps the file, and the reader tapped to get it.
 * @returns The step and its reason.
 */
export function fetchStep(model: Pick<LocalModel, "fetch" | "bytes">, facts: ConnectionFacts, state: FetchState): FetchStep {
  if (state.kept) return { step: "use", reason: "The device keeps the file." };
  if (offline(facts)) return { step: "offline", reason: "The device is offline. The file comes when the device is online." };
  if (needsTap(model) && !state.tapped) return { step: "wait-tap", reason: `The file is ${megabytes(model.bytes)}. It comes only after a tap.` };
  if (metered(facts)) {
    return { step: "wait-network", reason: `The device uses mobile data or asks to save data. The file of ${megabytes(model.bytes)} comes on a network with no data limit.` };
  }
  return { step: "fetch", reason: "The device gets the file." };
}
