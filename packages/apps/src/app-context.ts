/**
 * The app of a call, in the one context of `@mark1russell7/otel-ts`.
 *
 * `asApp` puts the name of an app in the context. Then the starts of otel-ts copy the name to each span and each log
 * record of the call, as the attribute `apps.app.name`. No metric gets it, because the number of apps has no limit.
 *
 * The name goes across a process in the W3C baggage of an internal call. A server of `@procedures/client` reads the
 * baggage only from a trusted caller. The receiver must also import this module, because it defines the key.
 *
 * The name is for telemetry only. Do not use it to decide a right: take the app of a call from a checked source.
 */

import { contextValue, defineContextKeys, withContext } from "@mark1russell7/otel-ts/context";
import { AppsError } from "./errors.js";
import { APP_NAME_PATTERN } from "./schema.js";

/** The context key and the attribute of the name of the app of a call. */
export const APP_NAME_KEY = "apps.app.name";

defineContextKeys({ [APP_NAME_KEY]: { cardinality: "high", propagate: "internal", maxLength: 64 } });

const APP_NAME = new RegExp(APP_NAME_PATTERN);

/**
 * This function runs `run` as a call of an app: each span and each log record in it has the name of the app. A call of an
 * app in `run` replaces the name for that call.
 *
 * @param app - The name of the app, as in the identity of its manifest.
 * @throws AppsError with the code `INVALID_APP_NAME` when the name does not have the form of the name of an app.
 */
export function asApp<T>(app: string, run: () => T): T {
  // The message does not hold the name: the text can come from a caller, and a failure goes to the telemetry.
  if (!APP_NAME.test(app)) throw new AppsError("INVALID_APP_NAME", "The name of the app has a bad form: it has lowercase letters, digits and hyphens, and 64 characters or fewer.");
  return withContext({ [APP_NAME_KEY]: app }, run);
}

/** This function gives the name of the app of the active call, or undefined for a call with no app. It is for telemetry only. */
export function appOfContext(): string | undefined {
  return contextValue(APP_NAME_KEY);
}
