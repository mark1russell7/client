/**
 * The procedures of `@procedures/rtc` as data. An import of this file registers nothing.
 *
 * The relay procedures need a relay and a room rule of the host, so `rtcModule` has none. A host gives them to
 * `createRtcModule()` of the entry `./relay`:
 *
 * ```ts
 * import { RtcRelay, createRtcModule } from "@procedures/rtc/relay";
 * createRegistry(createRtcModule(new RtcRelay(), rule));
 * ```
 */

import { defineModule, type ProcedureModule } from "@procedures/client";

/** The module of `@procedures/rtc` with no procedure. The relay procedures come from `createRtcModule()`. */
export const rtcModule: ProcedureModule = defineModule("@procedures/rtc", []);

export default rtcModule;
