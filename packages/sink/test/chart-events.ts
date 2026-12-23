/**
 * The fixtures of the events of the charts and of the note writes: the answers of `GET /api/chart-events` in the shape
 * of `AnnotationAnswer` of `@mark1russell7/otel-sink`, and a fake sink on the loopback with the note rules of the sink.
 *
 * The fake sink keeps the rules of the annotations API of the sink: a write needs the type `application/json` (else
 * 415) and a request hook that knows the person (else 403). A change or a delete of an unknown id gets 404 with a JSON
 * message. The silence writes keep the same rules, and the error of a refusal is in the field `error` or `problems`. An
 * old sink answers each new route with 404 and the text `Not Found`, as the HTTP server of the service.
 */

import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { ChartEventView, SinkChartEventsOutput, SinkSilenceOutput } from "../src/types.js";

/** An event record of a deploy: a region from its time to its end, with a link and tags */
export const DEPLOY: ChartEventView = {
  id: null,
  kind: "deploy",
  timeMs: 1_764_000_000_000,
  timeEndMs: 1_764_000_090_000,
  text: "shop 2.4.1",
  tags: ["deploy", "prod"],
  service: "shop",
  url: "https://ci.example/runs/42",
  traceId: "0af7651916cd43dd8448eb211c80319c",
  spanId: "b7ad6b7169203331",
  login: null,
  attributes: { "annotation.time_end": 1_764_000_090_000, "annotation.tags": ["prod"], "annotation.url": "https://ci.example/runs/42" },
  createdMs: 1_764_000_000_000,
  updatedMs: 1_764_000_000_000,
};

/** A note of a person: a mark with no service and no attributes */
export const NOTE: ChartEventView = {
  id: 7,
  kind: "note",
  timeMs: 1_764_000_120_000,
  timeEndMs: null,
  text: "The cache was cold",
  tags: ["note", "cache"],
  service: null,
  url: null,
  traceId: null,
  spanId: null,
  login: "ana",
  attributes: {},
  createdMs: 1_764_000_130_000,
  updatedMs: 1_764_000_140_000,
};

/** One answer of `GET /api/chart-events`: the newest first, with the count of each kind */
export const CHART_ANSWER: SinkChartEventsOutput = {
  annotations: [NOTE, DEPLOY],
  kinds: [
    { kind: "deploy", count: 3 },
    { kind: "note", count: 1 },
  ],
  truncated: true,
};

/** One request that the fake sink got */
export interface SeenRequest {
  readonly method: string;
  readonly url: string;
  readonly headers: IncomingMessage["headers"];
  readonly body: string;
}

/** The settings of the fake sink */
export interface FakeSinkOptions {
  /** True for a sink older than the events of the charts: each new route gets 404 `Not Found` */
  readonly old?: boolean | undefined;
  /** The token of the request hook. A write with another `authorization` gets 403. */
  readonly token?: string | undefined;
  /** This function runs in each request, before the answer: the propagation gate reads the context here. */
  readonly onRequest?: ((req: IncomingMessage) => Promise<void>) | undefined;
}

/** A fake sink on the loopback */
export interface FakeSink {
  readonly baseUrl: string;
  readonly port: number;
  readonly seen: SeenRequest[];
  /** The notes of the sink, by id */
  readonly notes: Map<number, { timeMs: number; timeEndMs: number | null; text: string; tags: string[] }>;
  /** The silences of the sink, by id. An ended silence stays with its new end. */
  readonly silences: Map<string, SinkSilenceOutput>;
  close(): Promise<void>;
}

/** The time of the fake sink, in milliseconds since the epoch */
export const SINK_NOW = 1_764_000_000_000;

/** This function reads the body of a request as text. */
async function bodyOf(req: IncomingMessage): Promise<string> {
  const parts: Buffer[] = [];
  for await (const part of req as AsyncIterable<Buffer>) parts.push(part);
  return Buffer.concat(parts).toString("utf8");
}

/** This function starts a fake sink on a free port of the loopback. */
export async function startFakeSink(options: FakeSinkOptions = {}): Promise<FakeSink> {
  const seen: SeenRequest[] = [];
  const notes: FakeSink["notes"] = new Map();
  const silences: FakeSink["silences"] = new Map();
  let next = 1;
  const server: Server = createServer((req, res) => {
    void (async () => {
      const body = await bodyOf(req);
      seen.push({ method: req.method ?? "GET", url: req.url ?? "/", headers: req.headers, body });
      await options.onRequest?.(req);
      const reply = (status: number, value: unknown): void => {
        res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(value));
      };
      const path = new URL(req.url ?? "/", "http://sink").pathname;
      const isNew = path === "/api/chart-events" || path === "/api/annotations" || path.startsWith("/api/annotations/") || path.startsWith("/api/alerts/silences");
      if (isNew && options.old === true) {
        res.writeHead(404, { "content-type": "text/plain" }).end("Not Found");
        return;
      }
      if (req.method === "GET" && path === "/api/chart-events") return reply(200, CHART_ANSWER);
      if (path.startsWith("/api/alerts/silences")) {
        if (options.token === undefined || req.headers.authorization !== `Bearer ${options.token}`) return reply(403, { error: "This sink takes no write of a silence from this request" });
        const silence = silences.get(path.split("/")[4] ?? "");
        if (req.method === "DELETE") {
          if (silence === undefined) return reply(404, { error: "the sink has no silence of a person with this id" });
          silences.set(silence.id, { ...silence, endsMs: Math.min(silence.endsMs, SINK_NOW) });
          return reply(200, { id: silence.id });
        }
        if (req.headers["content-type"] !== "application/json") return reply(415, { error: "a silence must be a JSON body with the type application/json" });
        const given = JSON.parse(body) as Pick<SinkSilenceOutput, "matchers" | "endsMs"> & { startsMs?: number; comment?: string };
        if (given.endsMs <= SINK_NOW) return reply(400, { problems: ["endsMs must be after the time of the write"] });
        const added: SinkSilenceOutput = { startsMs: SINK_NOW, ...given, id: `00000000-0000-4000-8000-${String(silences.size + 1).padStart(12, "0")}`, createdBy: "ops", createdMs: SINK_NOW };
        silences.set(added.id, added);
        return reply(200, added);
      }
      if (!path.startsWith("/api/annotations")) {
        res.writeHead(404, { "content-type": "text/plain" }).end("Not Found");
        return;
      }
      if (options.token === undefined || req.headers.authorization !== `Bearer ${options.token}`) {
        return reply(403, { message: "The request has no right to this change of a note" });
      }
      const id = Number(path.split("/")[3]);
      if (req.method === "DELETE") return notes.delete(id) ? reply(200, { message: "Annotation deleted" }) : reply(404, { message: "Annotation not found" });
      if (req.headers["content-type"] !== "application/json") return reply(415, { message: "a note must be a JSON body with the type application/json" });
      const note = JSON.parse(body) as { time?: number; timeEnd?: number | null; text?: string; tags?: string[] };
      if (req.method === "POST") {
        if (typeof note.time !== "number" || typeof note.text !== "string") return reply(400, { message: "time must be a time in milliseconds from 0; text must have from 1 to 4000 characters" });
        const added = next++;
        notes.set(added, { timeMs: note.time, timeEndMs: note.timeEnd ?? null, text: note.text, tags: note.tags ?? [] });
        return reply(200, { message: "Annotation added", id: added });
      }
      const old = notes.get(id);
      if (old === undefined) return reply(404, { message: "Annotation not found" });
      notes.set(id, {
        timeMs: note.time ?? old.timeMs,
        timeEndMs: note.timeEnd === undefined ? old.timeEndMs : note.timeEnd,
        text: note.text ?? old.text,
        tags: note.tags ?? old.tags,
      });
      return reply(200, { message: "Annotation patched" });
    })().catch((error: unknown) => {
      res.writeHead(500, { "content-type": "text/plain" }).end(String(error));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    port,
    seen,
    notes,
    silences,
    close: async () => {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
