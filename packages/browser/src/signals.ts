/**
 * The traces, the metrics and the log records of the renders and of the sessions. They go through the API of OpenTelemetry, so the
 * host selects the SDK. No signal has an address, a path of a file, an argument or the text of an error.
 */

import { logs, metrics, SeverityNumber, SpanKind, SpanStatusCode, trace, type Attributes, type Counter, type Histogram, type MeterProvider, type Span } from "@opentelemetry/api";
import { BrowserError } from "./errors.js";

/** The name of the tracer, of the meter and of the logger of this package. */
export const BROWSER_TRACER_NAME = "@procedures/browser";

/** The names of the attributes of a render and of a page of a session. */
export const RENDER_ATTRIBUTES = {
  /** The kind of the render: `pdf` or `screenshot`. */
  kind: "browser.render.kind",
  /** The format of the file: `pdf`, `png`, `jpeg` or `webp`. */
  format: "browser.render.format",
  /** The size of the file, in bytes (only on a span). */
  bytes: "browser.render.bytes",
  /** The code of a `BrowserError`, or the name of a different error. */
  errorType: "error.type",
} as const;

/** The names of the metrics of the renders. */
export const RENDER_METRICS = {
  /** The time of each render, from the search to the file, in seconds (histogram). */
  render: "browser.render.duration",
  /** The time of each page of a session, in seconds (histogram). */
  page: "browser.page.duration",
  /** The browsers that ended and made no file (counter). */
  noFile: "browser.render.no_file",
} as const;

/** The kind and the format of a render. */
export interface RenderKind {
  readonly kind: "pdf" | "screenshot";
  readonly format: string;
}

interface Instruments {
  readonly provider: MeterProvider;
  readonly render: Histogram;
  readonly page: Histogram;
  readonly noFile: Counter;
}

let made: Instruments | undefined;

/** This function gives the instruments of the active meter provider. */
function instruments(): Instruments {
  const provider = metrics.getMeterProvider();
  if (made?.provider === provider) return made;
  const meter = provider.getMeter(BROWSER_TRACER_NAME);
  made = {
    provider,
    render: meter.createHistogram(RENDER_METRICS.render, { unit: "s", description: "The time of each render." }),
    page: meter.createHistogram(RENDER_METRICS.page, { unit: "s", description: "The time of each page of a browser session." }),
    noFile: meter.createCounter(RENDER_METRICS.noFile, { unit: "{browser}", description: "The browsers that ended and made no file." }),
  };
  return made;
}

/** This function gives the type of an error for a signal: the code of a `BrowserError`, else the name of the error. */
export function errorType(error: unknown): string {
  if (error instanceof BrowserError) return error.code;
  return error instanceof Error ? error.name : "unknown";
}

/** This function writes one WARN record. The record has the type of the error, and not its text. */
export function warn(body: string, error?: unknown): void {
  const attributes: Attributes = error === undefined ? {} : { [RENDER_ATTRIBUTES.errorType]: errorType(error) };
  logs.getLogger(BROWSER_TRACER_NAME).emit({ severityNumber: SeverityNumber.WARN, severityText: "WARN", body, attributes });
}

/** This function counts a browser that ended and made no file. */
export function countNoFile({ kind, format }: RenderKind): void {
  instruments().noFile.add(1, { [RENDER_ATTRIBUTES.kind]: kind, [RENDER_ATTRIBUTES.format]: format });
}

/** This function does a render, or one page of a session, in its own span, and records its time. */
export function measured<T extends { readonly bytes: number }>(part: "render" | "page", { kind, format }: RenderKind, work: (span: Span) => Promise<T>): Promise<T> {
  const attributes = { [RENDER_ATTRIBUTES.kind]: kind, [RENDER_ATTRIBUTES.format]: format };
  const started = performance.now();
  return trace.getTracer(BROWSER_TRACER_NAME).startActiveSpan(`browser ${part}`, { kind: SpanKind.INTERNAL, attributes }, async (span) => {
    let failed: Attributes = {};
    try {
      const result = await work(span);
      span.setAttribute(RENDER_ATTRIBUTES.bytes, result.bytes);
      return result;
    } catch (error) {
      failed = { [RENDER_ATTRIBUTES.errorType]: errorType(error) };
      span.setAttributes(failed).setStatus({ code: SpanStatusCode.ERROR });
      throw error;
    } finally {
      span.end();
      instruments()[part].record((performance.now() - started) / 1000, { ...attributes, ...failed });
    }
  });
}
