/**
 * Procedure: server.close
 * Stops a peer that server.create started in this process
 */

import { createProcedure, type Effects, type Procedure } from "@procedures/client";
import { wrapSchema } from "../schema.js";
import { ServerCloseOutputSchema } from "../output-schemas.js";
import { serverCloseInputSchema } from "../input-schemas.js";
import type { ServerCloseInput, ServerCloseOutput } from "../types.js";
import { closePeer } from "./server.create.js";

const serverCloseOutputSchema = wrapSchema<ServerCloseOutput>(ServerCloseOutputSchema);

/**
 * This procedure stops a peer of `server.create` and closes its endpoints. The background server of the `mark` CLI has its own
 * procedure, `server.stop` of `@procedures/server`.
 */
export const serverCloseProcedure: Procedure<
  ServerCloseInput,
  ServerCloseOutput,
  { description: string; effects: Effects; args: string[] }
> = createProcedure()
  .path(["server", "close"])
  .input(serverCloseInputSchema)
  .output(serverCloseOutputSchema)
  .meta({
    description: "Stop a peer that server.create started",
    effects: { reads: ["server"], writes: ["network", "server"], idempotent: true },
    args: ["serverId"],
  })
  .handler(async (input: ServerCloseInput) => ({ success: await closePeer(input.serverId) }))
  .build();

export type { ServerCloseInput, ServerCloseOutput };
