/**
 * The procedures of @procedures/sink as data. An import of this file registers nothing.
 *
 * Each procedure reads one query route of the OTLP sink over HTTP. It changes nothing in the sink.
 */

import {
  createProcedure,
  defineModule,
  registerModules,
  PROCEDURE_REGISTRY,
  type AnyProcedure,
  type Effects,
  type ProcedureContext,
  type ProcedureModule,
  type ProcedureRegistry,
} from "@procedures/client";
import { defaultSinkFetch, type SinkContext, type SinkFetch } from "./call.js";
import { sinkErrors } from "./procedures/sink/errors.js";
import { sinkServices } from "./procedures/sink/services.js";
import { sinkSlowest } from "./procedures/sink/slowest.js";
import { sinkStats } from "./procedures/sink/stats.js";
import { sinkTrace } from "./procedures/sink/trace.js";
import {
  SinkErrorsInputSchema,
  SinkErrorsOutputSchema,
  SinkServicesInputSchema,
  SinkServicesOutputSchema,
  SinkSlowestInputSchema,
  SinkSlowestOutputSchema,
  SinkStatsInputSchema,
  SinkStatsOutputSchema,
  SinkTraceInputSchema,
  SinkTraceOutputSchema,
  type SinkErrorsInput,
  type SinkErrorsOutput,
  type SinkServicesInput,
  type SinkServicesOutput,
  type SinkSlowestInput,
  type SinkSlowestOutput,
  type SinkStatsInput,
  type SinkStatsOutput,
  type SinkTraceInput,
  type SinkTraceOutput,
} from "./types.js";

/** The name of the module */
const NAME = "@procedures/sink";

/** The effects of each procedure: a read over the network, and no write. The sink is idempotent for each query. */
export const SINK_EFFECTS: Effects = { reads: ["network"], writes: [], idempotent: true };

/** The settings of the host for the procedures of this package. The procedure input cannot change them. */
export interface SinkProceduresOptions {
  /**
   * The function that sends the request. The default is `defaultSinkFetch()`: only the sink on the loopback
   * addresses, at port 4328. A host with a sink on another port gives `createHostFetch({ allow: ["127.0.0.1:4400"],
   * publicHosts: false })`.
   */
  readonly fetch?: SinkFetch | undefined;
}

/** This function gives the procedures of this package with the settings of the host. */
export function createSinkProcedures(options: SinkProceduresOptions = {}): AnyProcedure[] {
  const fetch = options.fetch ?? defaultSinkFetch();
  const context = (ctx: ProcedureContext | undefined): SinkContext => ({ fetch, signal: ctx?.signal });

  const slowest = createProcedure()
    .path(["sink", "slowest"])
    .input(SinkSlowestInputSchema)
    .output(SinkSlowestOutputSchema)
    .meta({
      description: "Give the slowest spans of a window from the OTLP sink, the slowest first",
      output: "json",
      effects: SINK_EFFECTS,
    })
    .handler(async (input: SinkSlowestInput, ctx?: ProcedureContext): Promise<SinkSlowestOutput> => sinkSlowest(input, context(ctx)))
    .build();

  const errors = createProcedure()
    .path(["sink", "errors"])
    .input(SinkErrorsInputSchema)
    .output(SinkErrorsOutputSchema)
    .meta({
      description: "Give the failed spans and the error logs of a window from the OTLP sink, the newest first",
      output: "json",
      effects: SINK_EFFECTS,
    })
    .handler(async (input: SinkErrorsInput, ctx?: ProcedureContext): Promise<SinkErrorsOutput> => sinkErrors(input, context(ctx)))
    .build();

  const services = createProcedure()
    .path(["sink", "services"])
    .input(SinkServicesInputSchema)
    .output(SinkServicesOutputSchema)
    .meta({
      description: "Give the span counts and the error rate of each service in a window from the OTLP sink",
      output: "json",
      effects: SINK_EFFECTS,
    })
    .handler(async (input: SinkServicesInput, ctx?: ProcedureContext): Promise<SinkServicesOutput> => sinkServices(input, context(ctx)))
    .build();

  const trace = createProcedure()
    .path(["sink", "trace"])
    .input(SinkTraceInputSchema)
    .output(SinkTraceOutputSchema)
    .meta({
      description: "Give the spans and the logs of one trace from the OTLP sink, in the order of their times",
      args: ["id"],
      output: "json",
      effects: SINK_EFFECTS,
    })
    .handler(async (input: SinkTraceInput, ctx?: ProcedureContext): Promise<SinkTraceOutput> => sinkTrace(input, context(ctx)))
    .build();

  const stats = createProcedure()
    .path(["sink", "stats"])
    .input(SinkStatsInputSchema)
    .output(SinkStatsOutputSchema)
    .meta({
      description: "Give how much telemetry the OTLP sink stores: the rows and bytes of each signal, the file size and the retention rules",
      output: "json",
      effects: SINK_EFFECTS,
    })
    .handler(async (input: SinkStatsInput, ctx?: ProcedureContext): Promise<SinkStatsOutput> => sinkStats(input, context(ctx)))
    .build();

  return [slowest, errors, services, trace, stats];
}

export const sinkModule: ProcedureModule = defineModule(NAME, createSinkProcedures());

export default sinkModule;

/**
 * This function gives the module with the settings of the host: the `fetch` of the requests. Without options, it
 * gives `sinkModule`.
 */
export function createSinkModule(options: SinkProceduresOptions = {}): ProcedureModule {
  if (options.fetch === undefined) return sinkModule;
  return defineModule(NAME, createSinkProcedures(options));
}

/**
 * This function registers the procedures of @procedures/sink in a registry. The default is the global registry.
 */
export function registerSinkProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [sinkModule]);
}
