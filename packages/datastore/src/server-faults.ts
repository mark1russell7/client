/**
 * The errors of an adapter whose server it calls through a `fetch` function. The first error can have the address of the
 * server, so the caller gets a new one. Its field `code` is a code of a `StoreFault`, and the core gives the reason and the
 * next step for it.
 */

import { storeFaultCode, type StoreFaultCode } from "./contract/faults.js";

/**
 * The codes of the statuses of a server that did not do the full request. A proxy gives these statuses for its server. A
 * server also gives 503 after its own time limit, and then a write can be in the store.
 */
const STATUSES: ReadonlyMap<number, StoreFaultCode> = new Map([[502, "STORE_CUT"], [503, "STORE_TIMEOUT"], [504, "STORE_TIMEOUT"]]);

/** This function makes an error with the code of a fault. An error with no code is not a fault of the connection. */
const errorOf = (message: string, code: StoreFaultCode | undefined): Error => Object.assign(new Error(message), code === undefined ? {} : { code });

/** This function makes the error of a request with no answer. The reason gives the code only, and the error does not have it. */
export const noAnswer = (message: string, reason: unknown): Error => errorOf(message, storeFaultCode(reason) ?? "STORE_CUT");

/** This function tells if a status is a fault of the connection, and not an answer of the store. */
export const isFaultStatus = (status: number): boolean => STATUSES.has(status);

/** This function makes the error of an answer with a wrong status. */
export const badStatus = (message: string, status: number): Error => errorOf(message, STATUSES.get(status));
