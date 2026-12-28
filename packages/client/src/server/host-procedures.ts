/**
 * The procedures of a host (roadmap R19): `host.health`, `host.info` and `host.metrics`.
 *
 * Before, a peer gave its health only as an Express route (`/health`), and the counts of
 * `metricsInterceptor` had no way out. A host pins these procedures on its `ProcedureServer`
 * (`registerProcedures(procedures, { alwaysOn: true })`), so they do not change the registry that
 * the host serves. They are always on: the expose rule of the host does not hide them (CLI-47). A
 * call needs the token of the host, as each other call does. The `/health` route stays for the
 * checks that have no token.
 */

import * as z from "zod";
import { createProcedure } from "../procedures/define.js";
import { lazySchema } from "../procedures/lazy-schema.js";
import { PURE_EFFECTS } from "../procedures/effects.js";
import type { AnyProcedure } from "../procedures/types.js";
import type { MetricsInterceptor } from "../procedures/interceptors.js";
import type { ProcedureServer } from "./procedure-server.js";

/** What a host tells about itself. */
export interface HostSource {
  /** The id of the host (the peer id). */
  readonly id: string;
  /** The time at which the host started, from `Date.now()`. */
  readonly startedAt: number;
  /** The server of the host. */
  readonly server: ProcedureServer;
  /** The endpoints of the host, when it has network transports. */
  readonly endpoints?: (() => ReadonlyArray<{ type: string; address: string }>) | undefined;
  /** The metrics interceptor of the host, when it counts its calls. */
  readonly metrics?: MetricsInterceptor | undefined;
}

const healthOutput = lazySchema(() => z.object({
  status: z.enum(["ok", "stopping"]).describe("ok, or stopping while the host waits for its calls in flight"),
  uptimeMs: z.number().describe("The time since the start of the host, in milliseconds"),
  procedures: z.number().describe("The number of procedures that the host serves"),
  callsInFlight: z.number().describe("The calls that run now, streams included"),
  peerId: z.string().describe("The id of the host"),
}));

const infoOutput = lazySchema(() => z.object({
  peerId: z.string().describe("The id of the host"),
  startedAt: z.string().describe("The start time of the host (ISO 8601)"),
  endpoints: z.array(z.object({ type: z.string(), address: z.string() })).describe("The network endpoints of the host"),
  runtime: z.string().describe("The runtime of the host, for example node 24.1.0"),
}));

const metricsOutput = lazySchema(() => z.object({
  procedures: z
    .record(
      z.string(),
      z.object({
        calls: z.number(),
        errors: z.number(),
        totalMs: z.number(),
        maxMs: z.number(),
        requests: z
          .object({
            calls: z.number(),
            totalMs: z.number().describe("The sum of the durations, in milliseconds"),
            maxMs: z.number(),
            waitMs: z.number().optional().describe("The part of totalMs in which the event loop had no work, in milliseconds"),
          })
          .optional()
          .describe("The calls that came from a caller of the host, without the nested calls"),
        steps: z
          .object({ total: z.number().describe("The sum of the steps of each call"), max: z.number().describe("The steps of the longest program") })
          .optional()
          .describe("The lengths of the programs of client.chain"),
      }),
    )
    .describe("The calls, the errors and the time of each procedure since the start, by key"),
}));

/** The input of each procedure of a host: no field. */
const noInput = lazySchema(() => z.object({}));

/** The runtime of this process: its name and version. */
function runtimeOf(): string {
  const process = (globalThis as { process?: { versions?: { node?: string } } }).process;
  if (process?.versions?.node) return `node ${process.versions.node}`;
  const navigator = (globalThis as { navigator?: { userAgent?: string } }).navigator;
  return navigator?.userAgent ?? "unknown";
}

/** This function gives the procedures of a host: `host.health`, `host.info` and `host.metrics`. */
export function hostProcedures(source: HostSource): AnyProcedure[] {
  const health = createProcedure()
    .path(["host", "health"])
    .input(noInput)
    .output(healthOutput)
    .meta({ description: "The health of the host: its state, its uptime and its calls in flight", effects: PURE_EFFECTS })
    .handler(async () => {
      // A lazy registry loads each package first: the count has each procedure (roadmap O93)
      await source.server.loadAll();
      return {
        status: source.server.stopping ? ("stopping" as const) : ("ok" as const),
        uptimeMs: Date.now() - source.startedAt,
        procedures: source.server.procedureCount,
        callsInFlight: source.server.inFlight(),
        peerId: source.id,
      };
    })
    .build();

  const info = createProcedure()
    .path(["host", "info"])
    .input(noInput)
    .output(infoOutput)
    .meta({ description: "The identity of the host: its id, its start time, its endpoints and its runtime", effects: PURE_EFFECTS })
    .handler(async () => ({
      peerId: source.id,
      startedAt: new Date(source.startedAt).toISOString(),
      endpoints: [...(source.endpoints?.() ?? [])],
      runtime: runtimeOf(),
    }))
    .build();

  const metrics = createProcedure()
    .path(["host", "metrics"])
    .input(noInput)
    .output(metricsOutput)
    .meta({ description: "The calls, the errors and the time of each procedure since the start of the host", effects: PURE_EFFECTS })
    .handler(async () => ({ procedures: source.metrics?.snapshot() ?? {} }))
    .build();

  return [health, info, metrics] as AnyProcedure[];
}
