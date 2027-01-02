import { context, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { fakeLauncher } from "../test/fake-cdp.js";
import { scratch } from "../test/scratch.js";
import { pipeLauncher, type BrowserLauncher } from "./cdp.js";
import { renderPdf } from "./pdf.js";
import { renderScreenshot } from "./screenshot.js";
import { withBrowserSession } from "./session.js";
import { RENDER_ATTRIBUTES, RENDER_METRICS } from "./signals.js";

const SECRET = "secret-value";
const URL_WITH_SECRET = `https://site.example/page?token=${SECRET}`;

describe("the signals of the renders", () => {
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;
  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    unregister = capture.register();
  });
  afterEach(() => capture.reset());
  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });

  const ours = async () => (await capture.spans()).filter((span) => span.instrumentationScope.name === "@procedures/browser");

  it("gives one span for a render and a child for its page, with the kind, the format and the size, and no address", async () => {
    const host = trace.getTracer("test").startSpan("host");
    const { bytes } = await context.with(trace.setSpan(context.active(), host), () =>
      renderPdf({ url: URL_WITH_SECRET, executable: "/browser", launcher: fakeLauncher().launcher, folder: scratch() }),
    );
    host.end();
    const spans = await ours();
    const render = spans.find((span) => span.name === "browser render")!;
    const page = spans.find((span) => span.name === "browser page")!;
    expect(render.parentSpanContext?.spanId).toBe(host.spanContext().spanId);
    expect(page.parentSpanContext?.spanId).toBe(render.spanContext().spanId);
    for (const span of [render, page]) expect(span.attributes).toMatchObject({ [RENDER_ATTRIBUTES.kind]: "pdf", [RENDER_ATTRIBUTES.format]: "pdf", [RENDER_ATTRIBUTES.bytes]: bytes });
    expect(JSON.stringify(spans.map(({ name, attributes, events, status }) => ({ name, attributes, events, status })))).not.toContain(SECRET);
  });

  it("gives the page the code TIMEOUT when the time limit of its render ends it", async () => {
    const { launcher } = fakeLauncher({ hang: new Set(["Page.navigate"]) });
    await expect(renderPdf({ url: URL_WITH_SECRET, executable: "/browser", launcher, folder: scratch(), timeout: 150 })).rejects.toMatchObject({ code: "TIMEOUT" });
    const codes = (await ours()).filter(({ name }) => name === "browser render" || name === "browser page").map(({ attributes }) => attributes[RENDER_ATTRIBUTES.errorType]);
    expect(codes).toEqual(["TIMEOUT", "TIMEOUT"]);
    const points = (await capture.metricPoints()).filter(({ name }) => name === RENDER_METRICS.page);
    expect(points.map(({ attributes }) => attributes[RENDER_ATTRIBUTES.errorType])).toEqual(["TIMEOUT"]);
  });

  it("gives the time of each render and of each page, with the code of the error of a render that failed", async () => {
    const good = fakeLauncher().launcher;
    const bad = fakeLauncher({ navigationError: () => "net::ERR_NAME_NOT_RESOLVED" }).launcher;
    await renderScreenshot({ url: URL_WITH_SECRET, executable: "/browser", launcher: good, folder: scratch() });
    await expect(renderPdf({ url: URL_WITH_SECRET, executable: "/browser", launcher: bad, folder: scratch() })).rejects.toMatchObject({ code: "NOT_LOADED" });
    const all = await capture.metricPoints();
    const points = (name: string) => all.filter((point) => point.name === name).map((point) => point.attributes);
    const expected = [
      { [RENDER_ATTRIBUTES.kind]: "screenshot", [RENDER_ATTRIBUTES.format]: "png" },
      { [RENDER_ATTRIBUTES.kind]: "pdf", [RENDER_ATTRIBUTES.format]: "pdf", [RENDER_ATTRIBUTES.errorType]: "NOT_LOADED" },
    ];
    expect(points(RENDER_METRICS.render)).toEqual(expected);
    expect(points(RENDER_METRICS.page)).toEqual(expected);
  });

  it("counts a browser that made no file, and writes one WARN record with no path and no text of the error", async () => {
    const programs = ["/usr/bin/chromium", "/usr/bin/microsoft-edge"];
    const works = fakeLauncher().launcher;
    const launcher: BrowserLauncher = (program, args) => (program === programs[0] ? pipeLauncher(process.execPath, ["-e", "process.exit(3)"]) : works(program, args));
    const host = { platform: "linux", env: { PATH: "/usr/bin" }, exists: (path: string) => programs.includes(path), realPath: (path: string) => path } as const;
    const result = await renderPdf({ url: URL_WITH_SECRET, ...host, launcher, folder: scratch() });
    expect(result.noFileFrom).toBe(programs[0]);
    const counted = (await capture.metricPoints()).filter((point) => point.name === RENDER_METRICS.noFile);
    expect(counted.map(({ value, attributes }) => [value, attributes])).toEqual([[1, { [RENDER_ATTRIBUTES.kind]: "pdf", [RENDER_ATTRIBUTES.format]: "pdf" }]]);
    const records = await capture.logRecords();
    expect(records.map(({ severityText, body, attributes }) => ({ severityText, body, attributes }))).toEqual([
      { severityText: "WARN", body: "A browser made no file, so the next found browser starts.", attributes: { [RENDER_ATTRIBUTES.errorType]: "EXITED" } },
    ]);
  });

  it("gives one span for each page of a session", async () => {
    const folder = scratch();
    await withBrowserSession({ executable: "/browser", launcher: fakeLauncher().launcher }, async (session) => {
      await session.printPdf({ html: "<p>1</p>" }, `${folder}/1.pdf`);
      await session.screenshot({ html: "<p>2</p>" }, `${folder}/2.png`);
    });
    const pages = (await ours()).filter((span) => span.name === "browser page");
    expect(pages.map((span) => span.attributes[RENDER_ATTRIBUTES.kind])).toEqual(["pdf", "screenshot"]);
  });
});
