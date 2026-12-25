/**
 * The tests of `@procedures/testkit`. Each procedure gives the value of the function of the home.
 * A property test compares the two, with a seed from `rigor-generators`. The telemetry tests hold
 * the client span and the server span of a call.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fc from "fast-check";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { seedOf } from "@mark1russell7/rigor-generators";
import * as home from "@mark1russell7/rigor-testkit";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod, tracingInterceptor } from "@procedures/client";
import { testkitManifest, testkitModule } from "./module.js";

const registry = createRegistry(testkitModule);
const call = async <T>(name: string, input: unknown): Promise<T> =>
  (await outputValue(await invokePath(["testkit", name], input, { registry }), ["testkit", name])) as T;

/** The value of a function of the home, as a call over HTTP gives it: through JSON, with `null` for `undefined`. */
const asJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value ?? null)) as unknown;

describe("@procedures/testkit", () => {
  it("gives the same value as the functions of the home", async () => {
    const text = "# Title\n\n```ts\nimport { a } from \"pkg\";\n```\n";
    expect(await call("fencedBlocks", { text })).toEqual(asJson(home.fencedBlocks(text)));
    const input = { code: "import { a } from \"pkg\";", imports: { pkg: "./src/index.ts" }, root: "/repo" };
    expect(await call("mapImports", input)).toBe(home.mapImports(input.code, input.imports, input.root));
  });

  it("gives the value of the home for generated inputs", async () => {
    await fc.assert(
      fc.asyncProperty(fc.string(), async (text) => {
        expect(await call("fencedBlocks", { text })).toEqual(asJson(home.fencedBlocks(text)));
      }),
      { seed: seedOf("testkit: generated inputs"), numRuns: 100 },
    );
  });

  it("refuses an input that does not match the schema", async () => {
    const [name, input] = ["fencedBlocks", {}] as const;
    await expect(call(name, input)).rejects.toThrow();
  });

  it("has a procedure or an exemption for each function of the home", () => {
    const classes = new Set<string>(testkitManifest.others.classes);
    const functions = Object.entries(home)
      .filter(([name, value]) => typeof value === "function" && !classes.has(name))
      .map(([name]) => name)
      .sort();
    const named = [...testkitManifest.procedures, ...testkitManifest.exempt].map(({ name }) => name).sort();
    expect(named).toEqual(functions);
  });

  it("keeps each procedure of the root: 2 procedures, 2 exemptions", () => {
    expect(testkitManifest.procedures).toHaveLength(2);
    expect(testkitManifest.exempt.map(({ name }) => name).sort()).toEqual([
      "markdownExamples",
      "rejects",
    ]);
    for (const procedure of testkitManifest.procedures) expect(procedure.path.slice(0, 1)).toEqual(["testkit"]);
  });
});

describe("the telemetry of a call", () => {
  /** A text of the input. No span holds it. */
  const SECRET = "s3cr3t-fixture";
  const INPUT = { text: `\`\`\`ts\n${SECRET}\n\`\`\`` };
  const PATH = ["testkit", "fencedBlocks"];
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;

  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    unregister = capture.register();
  });

  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });

  it("gives a client span and a server span, with no value of the input", async () => {
    const client = new Client({ transport: new LocalTransport({ registry }) });
    await client.call<unknown, unknown>(pathToMethod(PATH), INPUT);
    await outputValue(await invokePath(PATH, INPUT, { registry, interceptors: [tracingInterceptor({ onSpan: () => undefined })] }), PATH);

    const all = await capture.spans();
    const named = all.filter((span) => span.instrumentationScope.name === "@procedures/client" && span.name === "testkit.fencedBlocks");
    for (const kind of [SpanKind.CLIENT, SpanKind.SERVER]) {
      const [span, ...more] = named.filter((one) => one.kind === kind);
      expect(more, SpanKind[kind]).toEqual([]);
      expect(span?.attributes["rpc.method"], SpanKind[kind]).toBe("testkit.fencedBlocks");
    }
    for (const span of all) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    }
  });
});
