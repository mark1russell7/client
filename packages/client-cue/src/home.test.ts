/**
 * The tests of the generated procedures of `@procedures/cue`: the functions of the root entry of
 * `@mark1russell7/cue`. Each procedure gives the value of the function of the home. The property
 * tests compare the two on generated inputs. Their seeds come from `rigor-generators`, so each run
 * checks the same cases. The telemetry test holds the span of a call.
 */

import * as cue from "@mark1russell7/cue";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod } from "@procedures/client";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cueManifest, cueModule } from "./module.js";

const registry = createRegistry(cueModule);
const call = async <T>(name: string, input: unknown): Promise<T> =>
  (await outputValue(await invokePath(["cue", name], input, { registry }), ["cue", name])) as T;

/** The value of a function of the home after JSON, as the output of a call of a host. */
const json = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** The number of runs of each property. */
const RUNS = 100;
/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`cue: ${name}`), numRuns: RUNS });

/** The names of the features of the installed package, and some names that it does not know. */
const FEATURES = Object.keys(cue.readFeatures().features);
const featureNames = fc.oneof(fc.constantFrom(...FEATURES), fc.constantFrom("vite-react", "node-cjs", "unknown", "constructor"), fc.stringMatching(/^[a-z][a-z-]{0,12}$/));

/** A feature manifest with a graph of dependencies between a small set of names, also with cycles. */
const manifests = fc
  .uniqueArray(fc.stringMatching(/^[a-z]{1,6}$/), { minLength: 1, maxLength: 8 })
  .chain((names) =>
    fc.record({
      features: fc.dictionary(fc.constantFrom(...names), fc.record({ dependencies: fc.array(fc.constantFrom(...names), { maxLength: 4 }) })),
      presets: fc.dictionary(fc.constantFrom("lib", "app"), fc.array(fc.constantFrom(...names), { maxLength: 3 })),
    }),
  );

/** The values of the fields of a package.json that the merge treats in its own way, and of other fields. */
const fieldValues = fc.oneof(
  fc.string({ maxLength: 8 }),
  fc.array(fc.constantFrom("dist", "src", "README.md"), { maxLength: 3 }),
  fc.dictionary(fc.constantFrom("build", "test", "typecheck", "vitest"), fc.constantFrom("tsc -b", "tsc --noEmit", "vitest run --passWithNoTests", "^1.0.0")),
);
/** A package.json: the type of the home gives a text to `name` and `version`, and any value to the other fields. */
const packageJsons = fc.record(
  {
    name: fc.string({ maxLength: 8 }),
    version: fc.constantFrom("", "0.1.0", "1.2.3"),
    description: fieldValues,
    scripts: fieldValues,
    devDependencies: fieldValues,
    peerDependencies: fieldValues,
    files: fieldValues,
    type: fc.constantFrom("module", "commonjs"),
    exports: fieldValues,
    main: fieldValues,
    engines: fieldValues,
  },
  { requiredKeys: [] },
);

describe("the generated procedures of @mark1russell7/cue", () => {
  it("gives the same value as the function of the home", async () => {
    expect(await call("featureToFieldName", { feature: "vite-react" })).toBe("viteReact");
    expect(await call("featureToFieldName", { feature: "node" })).toBe(cue.featureToFieldName("node"));
    expect(await call("cueFileOf", { feature: "node-cjs", target: "package" })).toBe(cue.cueFileOf("node-cjs", "package"));
    expect(await call("cueFileOf", { feature: "node-cjs", target: "ignore" })).toBe("node-cjs.cue");
    expect(await call("cueEvalArgs", { files: ["base.cue", "ts.cue"], target: "package" })).toEqual(cue.cueEvalArgs(["base.cue", "ts.cue"], "package"));
    expect(await call("tsconfigPresetOf", { resolvedFeatures: ["ts", "node"] })).toBe("node");
    expect(await call("generateTsconfigFiles", { resolvedFeatures: ["ts", "node", "test"] })).toEqual(cue.generateTsconfigFiles(["ts", "node", "test"]));
    expect(await call("gitignoreText", { patterns: ["dist", "node_modules"] })).toBe("dist\nnode_modules\n");
    expect(await call("dependenciesJsonText", { dependencies: ["ts", "node"] })).toBe(cue.dependenciesJsonText(["ts", "node"]));
  });

  it("gives the features and the presets of the installed package", async () => {
    expect(await call("readFeatures", {})).toEqual(json(cue.readFeatures()));
    expect(await call("presetFeatures", { preset: "lib" })).toEqual(cue.presetFeatures("lib"));
    expect(await call("tsconfigPresetPath", { name: "node" })).toBe(cue.tsconfigPresetPath("node"));
  });

  it("gives the files of a generate as the home gives them", async () => {
    const output = { packageJson: { name: "generated", type: "module", scripts: { build: "tsc -b" } }, patterns: ["dist", ".tsbuildinfo"] };
    const existing = { name: "existing", version: "1.2.3", scripts: { test: "vitest run --passWithNoTests" } };
    const features = cue.presetFeatures("lib");
    expect(await call("generateFiles", { resolvedFeatures: features, cue: output, existingPkg: existing })).toEqual(cue.generateFiles(features, output, existing));
    expect(await call("generateFiles", { resolvedFeatures: features, cue: output, existingPkg: null })).toEqual(cue.generateFiles(features, output, null));
  });

  it("gives the same field name and file name as the home for each feature name", async () => {
    await fc.assert(
      fc.asyncProperty(featureNames, fc.constantFrom("package" as const, "ignore" as const), async (feature, target) => {
        expect(await call("featureToFieldName", { feature })).toBe(cue.featureToFieldName(feature));
        expect(await call("cueFileOf", { feature, target })).toBe(cue.cueFileOf(feature, target));
      }),
      params("file names"),
    );
  });

  it("resolves the same features as the home for each manifest, also with cycles and unknown names", async () => {
    await fc.assert(
      fc.asyncProperty(manifests, fc.array(featureNames, { maxLength: 4 }), async (manifest, requested) => {
        expect(await call("resolveFeatures", { requested, manifest })).toEqual(cue.resolveFeatures(requested, manifest));
      }),
      params("resolve"),
    );
  });

  it("merges a package.json as the home merges it", async () => {
    await fc.assert(
      fc.asyncProperty(packageJsons, fc.option(packageJsons, { nil: null }), async (generated, existing) => {
        expect(await call("mergePackageJson", { generated, existingPkg: existing })).toEqual(json(cue.mergePackageJson(generated, existing)));
      }),
      params("merge"),
    );
  });

  it("gives the same tsconfig files and texts as the home for each set of features", async () => {
    const sets = fc.uniqueArray(fc.constantFrom(...FEATURES), { maxLength: FEATURES.length });
    const lines = fc.array(fc.string({ maxLength: 12 }), { maxLength: 5 });
    await fc.assert(
      fc.asyncProperty(sets, lines, async (features, patterns) => {
        expect(await call("tsconfigPresetOf", { resolvedFeatures: features })).toBe(cue.tsconfigPresetOf(features));
        expect(await call("generateTsconfigFiles", { resolvedFeatures: features })).toEqual(cue.generateTsconfigFiles(features));
        expect(await call("dependenciesJsonText", { dependencies: features })).toBe(cue.dependenciesJsonText(features));
        expect(await call("gitignoreText", { patterns })).toBe(cue.gitignoreText(patterns));
      }),
      params("texts"),
    );
  });

  it("refuses an input that is not in the schema", async () => {
    await expect(call("featureToFieldName", { feature: 3 })).rejects.toThrow();
    await expect(call("cueEvalArgs", { files: ["base.cue"], target: "other" })).rejects.toThrow();
    await expect(call("gitignoreText", {})).rejects.toThrow();
  });

  it("gives the home error for an unknown preset", async () => {
    expect(() => cue.presetFeatures("no-such-preset")).toThrow(/Unknown preset/);
    await expect(call("presetFeatures", { preset: "no-such-preset" })).rejects.toThrow();
  });

  it("has a procedure for each function of the root entry, and only the reads of the package files", () => {
    const names = cueManifest.procedures.map((procedure) => procedure.name);
    for (const name of ["featureToFieldName", "cueFileOf", "cueEvalArgs", "mergePackageJson", "tsconfigPresetOf", "generateTsconfigFiles", "gitignoreText", "dependenciesJsonText", "generateFiles", "resolveFeatures", "readFeatures", "presetFeatures", "tsconfigPresetPath"]) {
      expect(names).toContain(name);
    }
    for (const procedure of cueManifest.procedures) {
      const reads = procedure.name === "readFeatures" || procedure.name === "presetFeatures" ? ["fs"] : [];
      expect(procedure.effects?.reads, procedure.name).toEqual(reads);
      expect(procedure.effects?.writes, procedure.name).toEqual([]);
    }
  });

  it("keeps the hand-written procedures next to the generated ones", () => {
    const paths = cueModule.procedures.map((procedure) => procedure.path.join("."));
    for (const path of ["cue.init", "cue.add", "cue.remove", "cue.generate", "cue.validate", "cue.resolveFeatures", "cue.generateFiles"]) expect(paths).toContain(path);
    expect(new Set(paths).size).toBe(paths.length);
  });
});

describe("the telemetry of a call", () => {
  /** A text of the input. No span can hold it. */
  const SECRET = "s3cr3t-fixture";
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

  it("gives one client span for each call, with the RPC attributes and no value of the input", async () => {
    const client = new Client({ transport: new LocalTransport({ registry }) });
    const out = await client.call<unknown, unknown>(pathToMethod(["cue", "gitignoreText"]), { patterns: [SECRET] });
    expect(out).toBe(cue.gitignoreText([SECRET]));

    const spans = (await capture.spans()).filter((span) => span.instrumentationScope.name === "@procedures/client");
    const calls = spans.filter((span) => span.name === "cue.gitignoreText" && span.kind === SpanKind.CLIENT);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.attributes["rpc.method"]).toBe("cue.gitignoreText");
    expect(calls[0]?.attributes["rpc.system.name"]).toBe("procedures");
    for (const span of await capture.spans()) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    }
  });
});
