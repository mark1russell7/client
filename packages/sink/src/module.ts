/**
 * The procedures of @procedures/sink as data. An import of this file registers nothing.
 *
 * Each query procedure reads one query route of the OTLP sink over HTTP. It changes nothing in the sink. The three
 * note procedures add, change and delete a note of a person on the time charts of the sink. The two silence procedures
 * add and end a silence of its alerts.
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
import { defaultSinkFetch, defaultSinkWriteFetch, type SinkContext, type SinkFetch, type SinkWriteFetch } from "./call.js";
import type { SinkNoteWrite } from "./notes.js";
import type { SinkSilenceWrite } from "./silences.js";
import { sinkChartEvents } from "./procedures/sink/chart-events.js";
import { sinkAddNote, sinkChangeNote, sinkDeleteNote, type SinkNoteContext } from "./procedures/sink/notes.js";
import { sinkAddSilence, sinkEndSilence, type SinkSilenceContext } from "./procedures/sink/silences.js";
import { sinkErrors } from "./procedures/sink/errors.js";
import { sinkEvents } from "./procedures/sink/events.js";
import { sinkLinks } from "./procedures/sink/links.js";
import { sinkLogql } from "./procedures/sink/logql.js";
import { sinkLogs } from "./procedures/sink/logs.js";
import { sinkLogsPage } from "./procedures/sink/logs-page.js";
import { sinkMetrics } from "./procedures/sink/metrics.js";
import { sinkNames } from "./procedures/sink/names.js";
import { sinkPoints } from "./procedures/sink/points.js";
import { sinkFlame } from "./procedures/sink/flame.js";
import { sinkFlameSpans } from "./procedures/sink/flame-spans.js";
import { sinkProfiles } from "./procedures/sink/profiles.js";
import { sinkPromql } from "./procedures/sink/promql.js";
import { sinkTraceql } from "./procedures/sink/traceql.js";
import { sinkServices } from "./procedures/sink/services.js";
import { sinkSlo } from "./procedures/sink/slo.js";
import { sinkSlowest } from "./procedures/sink/slowest.js";
import { sinkStats } from "./procedures/sink/stats.js";
import { sinkTrace } from "./procedures/sink/trace.js";
import { sinkStitchedTrace } from "./procedures/sink/stitched-trace.js";
import { sinkTraces } from "./procedures/sink/traces.js";
import { sinkTracesPage } from "./procedures/sink/traces-page.js";
import { sinkTraceShape } from "./procedures/sink/trace-shape.js";
import { sinkTraceShapeRatchet } from "./procedures/sink/trace-shape-ratchet.js";
import { sinkServiceGraph } from "./procedures/sink/service-graph.js";
import { sinkAlerts } from "./procedures/sink/alerts.js";
import { sinkCoverage } from "./procedures/sink/coverage.js";
import { sinkCoverageFloors } from "./procedures/sink/coverage-floors.js";
import { sinkCardinality } from "./procedures/sink/cardinality.js";
import { sinkExemplars } from "./procedures/sink/exemplars.js";
import { sinkRetiredServices } from "./procedures/sink/retired-services.js";
import { sinkRetireService } from "./procedures/sink/retire-service.js";
import {
  SinkErrorsInputSchema,
  SinkErrorsOutputSchema,
  SinkEventsInputSchema,
  SinkEventsOutputSchema,
  SinkPointsInputSchema,
  SinkPointsOutputSchema,
  SinkLogqlInputSchema,
  SinkLogqlOutputSchema,
  SinkPromqlInputSchema,
  SinkPromqlOutputSchema,
  SinkTraceqlInputSchema,
  SinkTraceqlOutputSchema,
  SinkProfilesInputSchema,
  SinkProfilesOutputSchema,
  SinkFlameInputSchema,
  SinkFlameOutputSchema,
  SinkFlameSpansInputSchema,
  SinkFlameSpansOutputSchema,
  SinkLogsInputSchema,
  SinkLogsOutputSchema,
  SinkLogsPageInputSchema,
  SinkLogsPageOutputSchema,
  SinkSloInputSchema,
  SinkSloOutputSchema,
  SinkMetricsInputSchema,
  SinkMetricsOutputSchema,
  SinkLinksInputSchema,
  SinkLinksOutputSchema,
  SinkNamesInputSchema,
  SinkNamesOutputSchema,
  SinkTracesInputSchema,
  SinkTracesOutputSchema,
  SinkTracesPageInputSchema,
  SinkTracesPageOutputSchema,
  SinkServicesInputSchema,
  SinkServicesOutputSchema,
  SinkSlowestInputSchema,
  SinkSlowestOutputSchema,
  SinkStatsInputSchema,
  SinkStatsOutputSchema,
  SinkTraceInputSchema,
  SinkTraceOutputSchema,
  SinkStitchedTraceInputSchema,
  SinkStitchedTraceOutputSchema,
  SinkTraceShapeInputSchema,
  SinkTraceShapeOutputSchema,
  SinkTraceShapeRatchetInputSchema,
  SinkTraceShapeRatchetOutputSchema,
  type SinkErrorsInput,
  type SinkErrorsOutput,
  type SinkEventsInput,
  type SinkEventsOutput,
  type SinkPointsInput,
  type SinkPointsOutput,
  type SinkLogqlInput,
  type SinkLogqlOutput,
  type SinkPromqlInput,
  type SinkPromqlOutput,
  type SinkTraceqlInput,
  type SinkTraceqlOutput,
  type SinkProfilesInput,
  type SinkProfilesOutput,
  type SinkFlameInput,
  type SinkFlameOutput,
  type SinkFlameSpansInput,
  type SinkFlameSpansOutput,
  type SinkLogsInput,
  type SinkLogsOutput,
  type SinkLogsPageInput,
  type SinkLogsPageOutput,
  type SinkSloInput,
  type SinkSloOutput,
  type SinkMetricsInput,
  type SinkMetricsOutput,
  type SinkLinksInput,
  type SinkLinksOutput,
  type SinkNamesInput,
  type SinkNamesOutput,
  type SinkTracesInput,
  type SinkTracesOutput,
  type SinkTracesPageInput,
  type SinkTracesPageOutput,
  type SinkServicesInput,
  type SinkServicesOutput,
  type SinkSlowestInput,
  type SinkSlowestOutput,
  type SinkStatsInput,
  type SinkStatsOutput,
  type SinkTraceInput,
  type SinkTraceOutput,
  type SinkStitchedTraceInput,
  type SinkStitchedTraceOutput,
  type SinkTraceShapeInput,
  type SinkTraceShapeOutput,
  type SinkTraceShapeRatchetInput,
  type SinkTraceShapeRatchetOutput,
  SinkChartEventsInputSchema,
  SinkChartEventsOutputSchema,
  SinkAddNoteInputSchema,
  SinkChangeNoteInputSchema,
  SinkDeleteNoteInputSchema,
  SinkNoteOutputSchema,
  type SinkChartEventsInput,
  type SinkChartEventsOutput,
  type SinkAddNoteInput,
  type SinkChangeNoteInput,
  type SinkDeleteNoteInput,
  type SinkNoteOutput,
  SinkAlertsInputSchema,
  SinkAlertsOutputSchema,
  SinkServiceGraphInputSchema,
  SinkServiceGraphOutputSchema,
  type SinkAlertsInput,
  type SinkAlertsOutput,
  SinkAddSilenceInputSchema,
  SinkSilenceOutputSchema,
  SinkEndSilenceInputSchema,
  SinkEndSilenceOutputSchema,
  type SinkAddSilenceInput,
  type SinkSilenceOutput,
  type SinkEndSilenceInput,
  type SinkEndSilenceOutput,
  type SinkServiceGraphInput,
  type SinkServiceGraphOutput,
  SinkCoverageInputSchema,
  SinkCoverageOutputSchema,
  type SinkCoverageInput,
  type SinkCoverageOutput,
  SinkCoverageFloorsInputSchema,
  SinkCoverageFloorsOutputSchema,
  type SinkCoverageFloorsInput,
  type SinkCoverageFloorsOutput,
  SinkCardinalityInputSchema,
  SinkCardinalityOutputSchema,
  type SinkCardinalityInput,
  type SinkCardinalityOutput,
  SinkExemplarsInputSchema,
  SinkExemplarsOutputSchema,
  type SinkExemplarsInput,
  type SinkExemplarsOutput,
  SinkRetiredServicesInputSchema,
  SinkRetiredServicesOutputSchema,
  type SinkRetiredServicesInput,
  type SinkRetiredServicesOutput,
  SinkRetireServiceInputSchema,
  SinkRetireServiceOutputSchema,
  type SinkRetireServiceInput,
  type SinkRetireServiceOutput,
} from "./types.js";

/** The name of the module */
const NAME = "@procedures/sink";

/** The effects of each procedure: a read over the network, and no write. The sink is idempotent for each query. */
export const SINK_EFFECTS: Effects = { reads: ["network"], writes: [], idempotent: true };

/** The effects of `sink.addNote`: a write over the network. A retry adds a second note. It changes no other note. */
export const SINK_ADD_NOTE_EFFECTS: Effects = { reads: ["network"], writes: ["network"], idempotent: false, destructive: false };

/** The effects of `sink.changeNote` and `sink.deleteNote`: a write over the network that changes or removes a note */
export const SINK_NOTE_EFFECTS: Effects = { reads: ["network"], writes: ["network"], idempotent: true, destructive: true };

/** The effects of `sink.retireService`: a write over the network. A retry adds a second record. It removes no reading. */
export const SINK_RETIRE_EFFECTS: Effects = { reads: ["network"], writes: ["network"], idempotent: false, destructive: false };

/** The effects of `sink.addSilence`: a write over the network. A retry adds a second silence. It ends no other silence. */
export const SINK_ADD_SILENCE_EFFECTS: Effects = { reads: ["network"], writes: ["network"], idempotent: false, destructive: false };

/** The effects of `sink.endSilence`: a write over the network that ends a silence. A second end changes nothing. */
export const SINK_END_SILENCE_EFFECTS: Effects = { reads: ["network"], writes: ["network"], idempotent: true, destructive: true };

/** The headers of a silence write, for the request hook of the sink: for example an `authorization` header */
export type SinkSilenceHeaders = (write: SinkSilenceWrite) => Readonly<Record<string, string>> | Promise<Readonly<Record<string, string>>>;

/** The headers of a note write, for the request hook of the sink: for example an `authorization` header */
export type SinkNoteHeaders = (write: SinkNoteWrite) => Readonly<Record<string, string>> | Promise<Readonly<Record<string, string>>>;

/** The settings of the host for the procedures of this package. The procedure input cannot change them. */
export interface SinkProceduresOptions {
  /**
   * The function that sends the request. The default is `defaultSinkFetch()`: only the sink on the loopback
   * addresses, at port 4328. A host with a sink on another port gives `createHostFetch({ allow: ["127.0.0.1:4400"],
   * publicHosts: false, requestSpans: false })`. The procedures make the client span, so the fetch makes none.
   */
  readonly fetch?: SinkFetch | undefined;
  /**
   * The function that sends the note writes, the silence writes and the retires. The default is `defaultSinkWriteFetch()`: only the sink on the loopback
   * addresses, at port 4328. The read fetch of `createHostFetch()` sends no `PATCH` and no `DELETE`.
   */
  readonly writeFetch?: SinkWriteFetch | undefined;
  /**
   * The headers of each note write. The request hook of the sink reads them to find the person. A sink with no hook
   * refuses each note write. The procedure input cannot give a header.
   */
  readonly noteHeaders?: SinkNoteHeaders | undefined;
  /**
   * The headers of each silence write. The request hook of the sink reads them to find the writer. A sink with no hook
   * refuses each silence write. The procedure input cannot give a header.
   */
  readonly silenceHeaders?: SinkSilenceHeaders | undefined;
}

/** This function gives the procedures of this package with the settings of the host. */
export function createSinkProcedures(options: SinkProceduresOptions = {}): AnyProcedure[] {
  const fetch = options.fetch ?? defaultSinkFetch();
  const context = (ctx: ProcedureContext | undefined): SinkContext => ({ fetch, signal: ctx?.signal });
  const writeFetch = options.writeFetch ?? defaultSinkWriteFetch();
  const noteContext = async (ctx: ProcedureContext | undefined, write: SinkNoteWrite): Promise<SinkNoteContext> => ({
    fetch: writeFetch,
    signal: ctx?.signal,
    headers: options.noteHeaders === undefined ? undefined : await options.noteHeaders(write),
  });
  const silenceContext = async (ctx: ProcedureContext | undefined, write: SinkSilenceWrite): Promise<SinkSilenceContext> => ({
    fetch: writeFetch,
    signal: ctx?.signal,
    headers: options.silenceHeaders === undefined ? undefined : await options.silenceHeaders(write),
  });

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

  const stitchedTrace = createProcedure()
    .path(["sink", "stitchedTrace"])
    .input(SinkStitchedTraceInputSchema)
    .output(SinkStitchedTraceOutputSchema)
    .meta({
      description:
        "Give one trace from the OTLP sink with each trace that continues its work, for example the runs of a queue or a batch: the traces by their depth, each with its spans and its logs, the junctions between them with their states, and the junctions from its callers. The input hidden is the access rule of the caller: the answer has no span and no log record of these services.",
      args: ["id"],
      output: "json",
      effects: SINK_EFFECTS,
    })
    .handler(async (input: SinkStitchedTraceInput, ctx?: ProcedureContext): Promise<SinkStitchedTraceOutput> => sinkStitchedTrace(input, context(ctx)))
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

  const events = createProcedure()
    .path(["sink", "events"])
    .input(SinkEventsInputSchema)
    .output(SinkEventsOutputSchema)
    .meta({
      description: "Give the event records whose name matches from the OTLP sink, the newest first. With order, the events with the largest numbers of that attribute come first, each with its number in rank.",
      args: ["name"],
      output: "json",
      effects: SINK_EFFECTS,
    })
    .handler(async (input: SinkEventsInput, ctx?: ProcedureContext): Promise<SinkEventsOutput> => sinkEvents(input, context(ctx)))
    .build();

  const points = createProcedure()
    .path(["sink", "points"])
    .input(SinkPointsInputSchema)
    .output(SinkPointsOutputSchema)
    .meta({
      description: "Give the metric points whose name matches from the OTLP sink, the newest first",
      args: ["name"],
      output: "json",
      effects: SINK_EFFECTS,
    })
    .handler(async (input: SinkPointsInput, ctx?: ProcedureContext): Promise<SinkPointsOutput> => sinkPoints(input, context(ctx)))
    .build();

  const logs = createProcedure()
    .path(["sink", "logs"])
    .input(SinkLogsInputSchema)
    .output(SinkLogsOutputSchema)
    .meta({
      description: "Give the log records and the event records of a window from the OTLP sink, the newest first",
      output: "json",
      effects: SINK_EFFECTS,
    })
    .handler(async (input: SinkLogsInput, ctx?: ProcedureContext): Promise<SinkLogsOutput> => sinkLogs(input, context(ctx)))
    .build();

  const slo = createProcedure()
    .path(["sink", "slo"])
    .input(SinkSloInputSchema)
    .output(SinkSloOutputSchema)
    .meta({
      description: "Give the error budget and the burn rates of each SLO of the OTLP sink",
      output: "json",
      effects: SINK_EFFECTS,
    })
    .handler(async (input: SinkSloInput, ctx?: ProcedureContext): Promise<SinkSloOutput> => sinkSlo(input, context(ctx)))
    .build();

  const metrics = createProcedure()
    .path(["sink", "metrics"])
    .input(SinkMetricsInputSchema)
    .output(SinkMetricsOutputSchema)
    .meta({
      description: "Give the readings of the metrics of the OTLP sink itself: its rows, its bytes and its deletions",
      output: "json",
      effects: SINK_EFFECTS,
    })
    .handler(async (input: SinkMetricsInput, ctx?: ProcedureContext): Promise<SinkMetricsOutput> => sinkMetrics(input, context(ctx)))
    .build();

  const logsPage = createProcedure()
    .path(["sink", "logsPage"])
    .input(SinkLogsPageInputSchema)
    .output(SinkLogsPageOutputSchema)
    .meta({
      description:
        "Give one page of the log records of a window in the OTLP sink, the newest first, with the count of all the matches and the cursor of the next page",
      output: "json",
      effects: SINK_EFFECTS,
    })
    .handler(async (input: SinkLogsPageInput, ctx?: ProcedureContext): Promise<SinkLogsPageOutput> => sinkLogsPage(input, context(ctx)))
    .build();

  const links = createProcedure()
    .path(["sink", "links"])
    .input(SinkLinksInputSchema)
    .output(SinkLinksOutputSchema)
    .meta({
      description: "Give the links between the signals of the OTLP sink, with the key and the state of each link",
      output: "json",
      effects: SINK_EFFECTS,
    })
    .handler(async (input: SinkLinksInput, ctx?: ProcedureContext): Promise<SinkLinksOutput> => sinkLinks(input, context(ctx)))
    .build();

  const traces = createProcedure()
    .path(["sink", "traces"])
    .input(SinkTracesInputSchema)
    .output(SinkTracesOutputSchema)
    .meta({
      description:
        "Search the traces of a window in the OTLP sink: the traces with a span that matches the span name, the least duration and the status, the newest first",
      output: "json",
      effects: SINK_EFFECTS,
    })
    .handler(async (input: SinkTracesInput, ctx?: ProcedureContext): Promise<SinkTracesOutput> => sinkTraces(input, context(ctx)))
    .build();

  const tracesPage = createProcedure()
    .path(["sink", "tracesPage"])
    .input(SinkTracesPageInputSchema)
    .output(SinkTracesPageOutputSchema)
    .meta({
      description:
        "Give one page of a search of the traces of a window in the OTLP sink, the newest first, with the count of all the matches and the cursor of the next page",
      output: "json",
      effects: SINK_EFFECTS,
    })
    .handler(async (input: SinkTracesPageInput, ctx?: ProcedureContext): Promise<SinkTracesPageOutput> => sinkTracesPage(input, context(ctx)))
    .build();

  const names = createProcedure()
    .path(["sink", "names"])
    .input(SinkNamesInputSchema)
    .output(SinkNamesOutputSchema)
    .meta({
      description: "Give the names of the metrics, the spans or the events of a window in the OTLP sink, with the count, the newest time and the services of each name",
      output: "json",
      effects: SINK_EFFECTS,
    })
    .handler(async (input: SinkNamesInput, ctx?: ProcedureContext): Promise<SinkNamesOutput> => sinkNames(input, context(ctx)))
    .build();

  const logql = createProcedure()
    .path(["sink", "logql"])
    .input(SinkLogqlInputSchema)
    .output(SinkLogqlOutputSchema)
    .meta({
      description:
        "Query the log records of a window in the OTLP sink with LogQL: a log query gives the records, and a metric query gives series on a step. The sink supports stream selectors, |= != |~ !~ filters, json, logfmt, label filters, count_over_time, rate, bytes_over_time, and sum, avg or max by labels.",
      output: "json",
      effects: SINK_EFFECTS,
    })
    .handler(async (input: SinkLogqlInput, ctx?: ProcedureContext): Promise<SinkLogqlOutput> => sinkLogql(input, context(ctx)))
    .build();

  const promql = createProcedure()
    .path(["sink", "promql"])
    .input(SinkPromqlInputSchema)
    .output(SinkPromqlOutputSchema)
    .meta({
      description:
        "Query the metric points of a window in the OTLP sink with PromQL: a range query gives series on a step, and an instant query at a time gives one point for each series. The sink supports selectors, rate, irate, increase, sum, avg, min, max, count, histogram_quantile, offset, and operators with a number.",
      output: "json",
      effects: SINK_EFFECTS,
    })
    .handler(async (input: SinkPromqlInput, ctx?: ProcedureContext): Promise<SinkPromqlOutput> => sinkPromql(input, context(ctx)))
    .build();

  const traceql = createProcedure()
    .path(["sink", "traceql"])
    .input(SinkTraceqlInputSchema)
    .output(SinkTraceqlOutputSchema)
    .meta({
      description:
        "Query the spans of a window in the OTLP sink with TraceQL: the traces with a span set, the newest first, each with the first spans of its set. The sink supports span sets with conditions on resource.service.name, name, status, statusMessage, kind, duration and attributes, &&, || and ! in a set, &&, || and the child operator > between sets, and select. The input hidden is the access rule of the caller: the query does not see the spans of these services.",
      output: "json",
      effects: SINK_EFFECTS,
    })
    .handler(async (input: SinkTraceqlInput, ctx?: ProcedureContext): Promise<SinkTraceqlOutput> => sinkTraceql(input, context(ctx)))
    .build();

  const traceShape = createProcedure()
    .path(["sink", "traceShape"])
    .input(SinkTraceShapeInputSchema)
    .output(SinkTraceShapeOutputSchema)
    .meta({
      description:
        "Give the shape of the traces of each service of a window from the OTLP sink: the spans of each trace, the deep traces, the traces across services, the spans with a lost parent, the spans with the semantic conventions, and the strings with the shape of a token",
      output: "json",
      effects: SINK_EFFECTS,
    })
    .handler(async (input: SinkTraceShapeInput, ctx?: ProcedureContext): Promise<SinkTraceShapeOutput> => sinkTraceShape(input, context(ctx)))
    .build();

  const traceShapeRatchet = createProcedure()
    .path(["sink", "traceShapeRatchet"])
    .input(SinkTraceShapeRatchetInputSchema)
    .output(SinkTraceShapeRatchetOutputSchema)
    .meta({
      description:
        "Give the ratchet of each measure of the shape of the traces of each service over the daily checks of the OTLP sink: the newest value, the level and the state of each measure, the time of the newest check, and the losses",
      output: "json",
      effects: SINK_EFFECTS,
    })
    .handler(
      async (input: SinkTraceShapeRatchetInput, ctx?: ProcedureContext): Promise<SinkTraceShapeRatchetOutput> => sinkTraceShapeRatchet(input, context(ctx)),
    )
    .build();

  const profiles = createProcedure()
    .path(["sink", "profiles"])
    .input(SinkProfilesInputSchema)
    .output(SinkProfilesOutputSchema)
    .meta({
      description: "Give the profiles that start in a window from the OTLP sink, the newest first, each with its service, its type of values, its counts and the sum of its samples",
      output: "json",
      effects: SINK_EFFECTS,
    })
    .handler(async (input: SinkProfilesInput, ctx?: ProcedureContext): Promise<SinkProfilesOutput> => sinkProfiles(input, context(ctx)))
    .build();

  const flame = createProcedure()
    .path(["sink", "flame"])
    .input(SinkFlameInputSchema)
    .output(SinkFlameOutputSchema)
    .meta({
      description:
        "Give the flame graph of the profiles of a window from the OTLP sink: the samples of each profile with the type and the unit, merged by the path of functions from the root, each node with its self and total values",
      output: "json",
      effects: SINK_EFFECTS,
    })
    .handler(async (input: SinkFlameInput, ctx?: ProcedureContext): Promise<SinkFlameOutput> => sinkFlame(input, context(ctx)))
    .build();

  const flameSpans = createProcedure()
    .path(["sink", "flameSpans"])
    .input(SinkFlameSpansInputSchema)
    .output(SinkFlameSpansOutputSchema)
    .meta({
      description:
        "Give the spans of one function of the flame graph of a window from the OTLP sink: the spans that the samples of the function name, or the spans that ran at the time of its profiles when no sample has a span",
      args: ["name"],
      output: "json",
      effects: SINK_EFFECTS,
    })
    .handler(async (input: SinkFlameSpansInput, ctx?: ProcedureContext): Promise<SinkFlameSpansOutput> => sinkFlameSpans(input, context(ctx)))
    .build();

  const alerts = createProcedure()
    .path(["sink", "alerts"])
    .input(SinkAlertsInputSchema)
    .output(SinkAlertsOutputSchema)
    .meta({
      description:
        "Give the alert rules of the OTLP sink: each rule with the time of its last evaluation and the state, the value, the silences and the contact points of each instance, and the silences, the contact points and the policy tree",
      output: "json",
      effects: SINK_EFFECTS,
    })
    .handler(async (input: SinkAlertsInput, ctx?: ProcedureContext): Promise<SinkAlertsOutput> => sinkAlerts(input, context(ctx)))
    .build();

  const serviceGraph = createProcedure()
    .path(["sink", "serviceGraph"])
    .input(SinkServiceGraphInputSchema)
    .output(SinkServiceGraphOutputSchema)
    .meta({
      description:
        "Give the service graph of a window of at most 24 hours from the OTLP sink: the services, and the calls between two services, each edge with its calls, rate, errors, p50 and p95",
      output: "json",
      effects: SINK_EFFECTS,
    })
    .handler(async (input: SinkServiceGraphInput, ctx?: ProcedureContext): Promise<SinkServiceGraphOutput> => sinkServiceGraph(input, context(ctx)))
    .build();

  const chartEvents = createProcedure()
    .path(["sink", "chartEvents"])
    .input(SinkChartEventsInputSchema)
    .output(SinkChartEventsOutputSchema)
    .meta({
      description:
        "Give the events of the time charts of a window from the OTLP sink, the newest first: the event records of the logs (deploys, restarts, CI runs, alerts) and the notes of persons, each a mark or a region, with the count of each kind",
      output: "json",
      effects: SINK_EFFECTS,
    })
    .handler(async (input: SinkChartEventsInput, ctx?: ProcedureContext): Promise<SinkChartEventsOutput> => sinkChartEvents(input, context(ctx)))
    .build();

  const coverage = createProcedure()
    .path(["sink", "coverage"])
    .input(SinkCoverageInputSchema)
    .output(SinkCoverageOutputSchema)
    .meta({
      description:
        "Give how many records carry each attribute key in a window of the OTLP sink: the count and the share of each key for each service and each signal (spans, logs, metrics), and trace_id for the trace id",
      output: "json",
      effects: SINK_EFFECTS,
    })
    .handler(async (input: SinkCoverageInput, ctx?: ProcedureContext): Promise<SinkCoverageOutput> => sinkCoverage(input, context(ctx)))
    .build();

  const coverageFloors = createProcedure()
    .path(["sink", "coverageFloors"])
    .input(SinkCoverageFloorsInputSchema)
    .output(SinkCoverageFloorsOutputSchema)
    .meta({
      description:
        "Give the gate of the coverage of the OTLP sink: the floors, the budgets of the series, and the newest check with the floors that break and the metrics over their budget",
      output: "json",
      effects: SINK_EFFECTS,
    })
    .handler(async (input: SinkCoverageFloorsInput, ctx?: ProcedureContext): Promise<SinkCoverageFloorsOutput> => sinkCoverageFloors(input, context(ctx)))
    .build();

  const cardinality = createProcedure()
    .path(["sink", "cardinality"])
    .input(SinkCardinalityInputSchema)
    .output(SinkCardinalityOutputSchema)
    .meta({
      description:
        "Give the count of the series and the points of each metric of each service in a window of the OTLP sink, the most series first",
      output: "json",
      effects: SINK_EFFECTS,
    })
    .handler(async (input: SinkCardinalityInput, ctx?: ProcedureContext): Promise<SinkCardinalityOutput> => sinkCardinality(input, context(ctx)))
    .build();

  const exemplars = createProcedure()
    .path(["sink", "exemplars"])
    .input(SinkExemplarsInputSchema)
    .output(SinkExemplarsOutputSchema)
    .meta({
      description:
        "Give the exemplars of the series that a PromQL query reads in the OTLP sink: sample measurements, each with its time, its value, its trace id and its span id",
      output: "json",
      effects: SINK_EFFECTS,
    })
    .handler(async (input: SinkExemplarsInput, ctx?: ProcedureContext): Promise<SinkExemplarsOutput> => sinkExemplars(input, context(ctx)))
    .build();

  const retiredServices = createProcedure()
    .path(["sink", "retiredServices"])
    .input(SinkRetiredServicesInputSchema)
    .output(SinkRetiredServicesOutputSchema)
    .meta({
      description:
        "Give the services that a person retired from the checks of the shape of the traces of the OTLP sink, each with the time and the reason",
      output: "json",
      effects: SINK_EFFECTS,
    })
    .handler(async (input: SinkRetiredServicesInput, ctx?: ProcedureContext): Promise<SinkRetiredServicesOutput> => sinkRetiredServices(input, context(ctx)))
    .build();

  const addNote = createProcedure()
    .path(["sink", "addNote"])
    .input(SinkAddNoteInputSchema)
    .output(SinkNoteOutputSchema)
    .meta({
      description: "Add a note of a person to the time charts of the OTLP sink: a mark at a time, or a region to an end, with a text and tags. Give the id of the note.",
      args: ["text"],
      output: "json",
      effects: SINK_ADD_NOTE_EFFECTS,
    })
    .handler(async (input: SinkAddNoteInput, ctx?: ProcedureContext): Promise<SinkNoteOutput> => sinkAddNote(input, await noteContext(ctx, "addNote")))
    .build();

  const changeNote = createProcedure()
    .path(["sink", "changeNote"])
    .input(SinkChangeNoteInputSchema)
    .output(SinkNoteOutputSchema)
    .meta({
      description: "Change a note of the OTLP sink: the fields that the input gives change, and the other fields and the author stay",
      args: ["id"],
      output: "json",
      effects: SINK_NOTE_EFFECTS,
    })
    .handler(async (input: SinkChangeNoteInput, ctx?: ProcedureContext): Promise<SinkNoteOutput> => sinkChangeNote(input, await noteContext(ctx, "changeNote")))
    .build();

  const deleteNote = createProcedure()
    .path(["sink", "deleteNote"])
    .input(SinkDeleteNoteInputSchema)
    .output(SinkNoteOutputSchema)
    .meta({
      description: "Delete a note of the OTLP sink. An event record of the logs is not a note, and this procedure cannot delete it.",
      args: ["id"],
      output: "json",
      effects: SINK_NOTE_EFFECTS,
    })
    .handler(async (input: SinkDeleteNoteInput, ctx?: ProcedureContext): Promise<SinkNoteOutput> => sinkDeleteNote(input, await noteContext(ctx, "deleteNote")))
    .build();

  const retire = createProcedure()
    .path(["sink", "retireService"])
    .input(SinkRetireServiceInputSchema)
    .output(SinkRetireServiceOutputSchema)
    .meta({
      description:
        "Retire a service that stops on purpose from the checks of the shape of the traces of the OTLP sink, with a reason. The gate then does not report its silence as a loss. A later span brings the service back.",
      args: ["service", "reason"],
      output: "json",
      effects: SINK_RETIRE_EFFECTS,
    })
    .handler(async (input: SinkRetireServiceInput, ctx?: ProcedureContext): Promise<SinkRetireServiceOutput> => sinkRetireService(input, { fetch: writeFetch, signal: ctx?.signal }))
    .build();

  const addSilence = createProcedure()
    .path(["sink", "addSilence"])
    .input(SinkAddSilenceInputSchema)
    .output(SinkSilenceOutputSchema)
    .meta({
      description:
        "Add a silence to the alerts of the OTLP sink: from its start to its end, the sink sends no notice of an alert instance whose labels fit each matcher. Give the silence with its id and its writer.",
      output: "json",
      effects: SINK_ADD_SILENCE_EFFECTS,
    })
    .handler(async (input: SinkAddSilenceInput, ctx?: ProcedureContext): Promise<SinkSilenceOutput> => sinkAddSilence(input, await silenceContext(ctx, "addSilence")))
    .build();

  const endSilence = createProcedure()
    .path(["sink", "endSilence"])
    .input(SinkEndSilenceInputSchema)
    .output(SinkEndSilenceOutputSchema)
    .meta({
      description: "End a silence that a person added to the alerts of the OTLP sink. A second end changes nothing. A silence of the settings of the sink stays.",
      args: ["id"],
      output: "json",
      effects: SINK_END_SILENCE_EFFECTS,
    })
    .handler(async (input: SinkEndSilenceInput, ctx?: ProcedureContext): Promise<SinkEndSilenceOutput> => sinkEndSilence(input, await silenceContext(ctx, "endSilence")))
    .build();

  return [
    slowest,
    errors,
    services,
    trace,
    stitchedTrace,
    events,
    points,
    stats,
    metrics,
    slo,
    alerts,
    logs,
    logsPage,
    links,
    traces,
    tracesPage,
    names,
    logql,
    promql,
    traceql,
    traceShape,
    traceShapeRatchet,
    serviceGraph,
    profiles,
    flame,
    flameSpans,
    chartEvents,
    coverage,
    coverageFloors,
    cardinality,
    exemplars,
    retiredServices,
    addNote,
    changeNote,
    deleteNote,
    retire,
    addSilence,
    endSilence,
  ];
}

export const sinkModule: ProcedureModule = defineModule(NAME, createSinkProcedures());

export default sinkModule;

/**
 * This function gives the module with the settings of the host. The settings are the `fetch` of the queries, the
 * `writeFetch` of the writes, and the headers of the note writes and the silence writes. Without options, it gives `sinkModule`.
 */
export function createSinkModule(options: SinkProceduresOptions = {}): ProcedureModule {
  if (Object.values(options).every((value) => value === undefined)) return sinkModule;
  return defineModule(NAME, createSinkProcedures(options));
}

/**
 * This function registers the procedures of @procedures/sink in a registry. The default is the global registry.
 */
export function registerSinkProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [sinkModule]);
}
