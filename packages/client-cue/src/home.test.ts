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
import { exportsModule, type ExportsManifest } from "@procedures/compiler";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cueManifest, cueModule } from "./module.js";

/**
 * A fixture operator for the sub-program `has` of `cue.cueFiles`: `fixture.listed` is true when a
 * list of files has the file. A sub-program calls only the pure procedures of exports manifests.
 */
const FIXTURE_MANIFEST: ExportsManifest = {
  format: "procedures-exports/1",
  package: "fixture",
  entry: ".",
  namespace: ["fixture"],
  $defs: {},
  procedures: [
    {
      name: "listed",
      path: ["fixture", "listed"],
      params: ["file", "files"],
      input: {
        type: "object",
        properties: { file: { type: "string" }, files: { type: "array", items: { type: "string" } } },
        required: ["file", "files"],
        additionalProperties: false,
      },
      output: { type: "boolean" },
      effects: { reads: [], writes: [] },
    },
  ],
  exempt: [],
  others: { classes: [], values: 0, types: 0 },
};
const fixtureModule = exportsModule(FIXTURE_MANIFEST, { listed: (file: string, files: readonly string[]) => files.includes(file) }, { name: "fixture" });

/** The sub-program `has` of `cue.cueFiles` that is true for each file of a list. */
const listedIn = (files: readonly string[]) => ({ $proc: ["fixture", "listed"], input: { file: { $ref: "file" }, files: { $literal: files } }, $when: "$never" });

const registry = createRegistry(cueModule, fixtureModule);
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

  it("resolves the presets of each manifest as the home resolves them, also with cycles and unknown names", async () => {
    await fc.assert(
      fc.asyncProperty(manifests, fc.constantFrom("lib", "app"), async (manifest, preset) => {
        if (!Object.hasOwn(manifest.presets, preset)) {
          expect(() => cue.presetFeatures(preset, manifest)).toThrow(/Unknown preset/);
          await expect(call("presetFeatures", { preset, manifest })).rejects.toThrow(/Unknown preset/);
          return;
        }
        expect(await call("presetFeatures", { preset, manifest })).toEqual(cue.presetFeatures(preset, manifest));
      }),
      params("resolve"),
    );
  });

  it("resolves the dependencies of each list of features as the home does, and refuses the callback", async () => {
    await fc.assert(
      fc.asyncProperty(manifests, fc.array(fc.stringMatching(/^[a-z]{1,6}$/), { maxLength: 4 }), async (manifest, extra) => {
        const requested = [...Object.keys(manifest.features).slice(0, 2), ...extra];
        expect(await call("resolveFeatures", { requested, manifest })).toEqual(cue.resolveFeatures(requested, manifest));
      }),
      params("resolve features"),
    );
    await expect(call("resolveFeatures", { requested: [], manifest: cue.readFeatures(), onUnknown: listedIn([]) })).rejects.toThrow(/onUnknown/);
  });

  it("gives the CUE files of the home, with a sub-program as the test of each file", async () => {
    const features = ["ts", "node", "vite-react"];
    const files = [cue.cueFileOf("ts", "package"), cue.cueFileOf("vite-react", "package")];
    expect(await call("cueFiles", { resolvedFeatures: features, target: "package", has: listedIn(files) })).toEqual(cue.cueFiles(features, "package", (file) => files.includes(file)));
    expect(await call("cueFiles", { resolvedFeatures: features, target: "ignore", has: listedIn([]) })).toEqual(["base.cue"]);

    const sets = fc.uniqueArray(featureNames, { maxLength: 6 }).chain((names) => fc.tuple(fc.constant(names), fc.subarray(names)));
    await fc.assert(
      fc.asyncProperty(sets, fc.constantFrom("package" as const, "ignore" as const), async ([resolved, present], target) => {
        const listed = present.map((feature) => cue.cueFileOf(feature, target));
        expect(await call("cueFiles", { resolvedFeatures: resolved, target, has: listedIn(listed) })).toEqual(cue.cueFiles(resolved, target, (file) => listed.includes(file)));
      }),
      params("cue files"),
    );
  });

  it("refuses a sub-program that calls a procedure with effects, or that is not data", async () => {
    const input = { resolvedFeatures: ["ts"], target: "package" };
    await expect(call("cueFiles", { ...input, has: { $proc: ["cue", "readFeatures"], input: {}, $when: "$never" } })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(call("cueFiles", { ...input, has: { ...listedIn([]), $when: "$now" } })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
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
    await expect(call("featureToFieldName", { feature: 3 })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(call("cueEvalArgs", { files: ["base.cue"], target: "other" })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(call("gitignoreText", {})).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("gives the home error for an unknown preset", async () => {
    expect(() => cue.presetFeatures("no-such-preset")).toThrow(/Unknown preset 'no-such-preset'/);
    await expect(call("presetFeatures", { preset: "no-such-preset" })).rejects.toThrow(/Unknown preset 'no-such-preset'/);
  });

  it("has a procedure for each function of the root entry, and only the reads of the package files", () => {
    const names = cueManifest.procedures.map((procedure) => procedure.name);
    const expected = ["featureToFieldName", "cueFileOf", "cueFiles", "cueEvalArgs", "mergePackageJson", "tsconfigPresetOf", "generateTsconfigFiles", "gitignoreText", "dependenciesJsonText", "generateFiles", "readFeatures", "presetFeatures", "tsconfigPresetPath", "resolveFeatures"];
    expect([...names].sort()).toEqual([...expected].sort());
    expect(cueManifest.exempt).toEqual([]);
    // The optional callback onUnknown gives no value, so a sub-program cannot give it
    expect(cueManifest.procedures.find((procedure) => procedure.name === "resolveFeatures")?.omitted).toEqual(["onUnknown"]);
    for (const procedure of cueManifest.procedures) {
      const reads = procedure.name === "readFeatures" || procedure.name === "presetFeatures" ? ["fs"] : [];
      expect(procedure.effects?.reads, procedure.name).toEqual(reads);
      expect(procedure.effects?.writes, procedure.name).toEqual([]);
    }
  });

  it("keeps the hand-written procedures next to the generated ones", () => {
    const paths = cueModule.procedures.map((procedure) => procedure.path.join("."));
    for (const path of ["cue.init", "cue.add", "cue.remove", "cue.generate", "cue.validate", "cue.cueFiles", "cue.generateFiles", "cue.resolveFeatures"]) expect(paths).toContain(path);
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
