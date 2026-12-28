// The propagation gate of the log: a producer appends an event with its trace, and a consumer keeps the link to that trace.
// The span of a consumer has a parent of its own, so the gate runs its handler in the trace of the link of that span.
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { ROOT_CONTEXT, context, propagation, trace, type Context, type Link, type TextMapPropagator } from "@opentelemetry/api";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { formatPropagationReport, propagationGate, type PropagationTransport } from "@mark1russell7/rigor-testkit/propagation";
import { describe, expect, it } from "vitest";
import { consumeStep } from "./index.js";
import { SITE, doc, testLog } from "../test/logs.js";

/** This function gives the traceparent of the span of a context. */
function traceparentOf(of: Context): string | undefined {
  const span = trace.getSpanContext(of);
  return span && `00-${span.traceId}-${span.spanId}-${span.traceFlags.toString(16).padStart(2, "0")}`;
}

/** The propagator of the program under test. The log takes no header, so the gate only writes one. */
const PROPAGATOR: TextMapPropagator = {
  inject: (of, carrier, setter) => {
    const parent = traceparentOf(of);
    if (parent !== undefined) setter.set(carrier, "traceparent", parent);
  },
  extract: (of) => of,
  fields: () => ["traceparent"],
};

/** The transport: one append and one step of a consumer. `carried` tells if the event has the trace of its producer. */
function logTransport(carried: boolean): PropagationTransport {
  let count = 0;
  const { log } = testLog();
  return {
    name: carried ? "eventlog" : "eventlog with no trace",
    async call(handler) {
      count += 1;
      log.append([carried ? { ...doc(count), traceparent: traceparentOf(context.active())! } : doc(count)], SITE);
      // The consumer runs at a later time, with no context of the producer.
      const report = await context.with(ROOT_CONTEXT, () =>
        consumeStep({
          log,
          consumer: "indexer",
          topic: { types: ["*"] },
          readable: "all",
          handle: () => {
            const { links } = trace.getActiveSpan() as unknown as { readonly links: readonly Link[] };
            const [producer] = links;
            return context.with(producer === undefined ? ROOT_CONTEXT : trace.setSpanContext(ROOT_CONTEXT, producer.context), handler);
          },
        }),
      );
      if (report.handled !== 1) throw new Error("The consumer did not get the event.");
    },
  };
}

async function gateOf(transport: PropagationTransport) {
  const capture = captureTelemetry();
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  propagation.setGlobalPropagator(PROPAGATOR);
  const unregister = capture.register();
  try {
    return await propagationGate({ key: "trace", baggage: "none", transports: [transport], capture });
  } finally {
    unregister();
    propagation.disable();
    context.disable();
    await capture.shutdown();
  }
}

describe("the propagation gate of the event log", () => {
  it("keeps the trace of the producer over one append and one consume", async () => {
    const report = await gateOf(logTransport(true));
    expect(report.ok, formatPropagationReport(report)).toBe(true);
    expect(report.lines.map((line) => line.verdict)).toEqual(["pass"]);
  });

  it("fails for an event that has no trace", async () => {
    expect((await gateOf(logTransport(false))).lines.map((line) => line.verdict)).toEqual(["fail"]);
  });
});
