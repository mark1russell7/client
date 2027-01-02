/**
 * The tests of the procedures `apps.*`, and of their telemetry. The telemetry test holds the
 * span of each call, the points of the duration and of the problems, and the log record of a failure.
 */

import { context, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { Client, createProcedure, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod, PURE_EFFECTS } from "@procedures/client";
import { ProcedureServer } from "@procedures/client/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { HEALTH, HOST_PROCEDURES } from "../test/code-samples.js";
import { appOfArtifact, type ArtifactApp } from "./artifact.js";
import { APP_FAMILIES } from "./families.js";
import { checkNeeds, type NeedsCheck } from "./needs.js";
import { appsModule, type AppsApplyChangesOutput, type AppsDiffOutput, type AppsFamiliesOutput, type AppsNextStepsOutput, type AppsRightsOfCallOutput } from "./module.js";
import { APP_CHANGE_LIMIT, APP_LIST_LIMIT } from "./size.js";
import { APPS_DURATION_METRIC, APPS_EXTRA_NEEDS_METRIC, APPS_FAILURE_EVENT, APPS_GAPS_METRIC, APPS_PROBLEMS_METRIC, APPS_SCOPE } from "./telemetry.js";
import type { AppCheck, AppDescription, AppManifest } from "./types.js";

const registry = createRegistry(appsModule);
const call = async <T>(name: string, input: unknown): Promise<T> => (await outputValue(await invokePath(["apps", name], input, { registry }), ["apps", name])) as T;

/** A text that no span, point or log record can hold: the name of the app is a value of the caller. */
const SECRET = "secret-app-name";

/** A manifest with no problem. */
const APP: AppManifest = {
  format: "app/1",
  identity: { name: SECRET, title: "Notes", owner: "someone", version: "1.0.0" },
  shapes: [{ name: "note", kind: "table", version: 1, stored: true, fields: [{ name: "text", type: "text" }] }],
  operations: [{ name: "notes.add", input: "note", writes: ["note"] }],
  access: { roles: [{ name: "owner" }], grants: [{ role: "owner", operations: ["*"] }] },
  needs: { powers: { pages: ["note"], search: ["note"] }, apps: [] },
  history: { keepDays: 30 },
  lifecycle: { upgrades: [], remove: "archive" },
};

/** The manifest with a stream that asks for versions. */
const STREAM = { ...APP, shapes: [...APP.shapes, { name: SECRET, kind: "stream", version: 1 }], needs: { powers: { versions: ["note", SECRET] }, apps: [] } };

/** The manifest with two problems: an unknown power and an unknown shape. */
const BAD = { ...APP, needs: { powers: { teleport: ["note"] }, apps: [] }, operations: [{ name: "notes.add", input: "draft" }] };

/** A made-up `artifact.json` whose values are all secret. Its fields give gaps of two codes. */
const ARTIFACT = { title: SECRET, owner: SECRET, kind: "page", [SECRET]: SECRET, collections: ["notes"], capabilities: { db: { rules: [{ path: "", read: "view", write: "owner" }] } } };

describe("apps.ofArtifact", () => {
  it("gives the result of appOfArtifact, and apps.check accepts its manifest", async () => {
    const app = await call<ArtifactApp>("ofArtifact", { artifact: ARTIFACT, folder: SECRET });
    expect(app).toEqual(appOfArtifact(ARTIFACT, SECRET));
    expect(await call<AppCheck>("check", { manifest: app.manifest })).toEqual({ ok: true, problems: [] });
  });
});

describe("apps.check and apps.describe", () => {
  it("gives the result of checkApp", async () => {
    expect(await call<AppCheck>("check", { manifest: APP })).toEqual({ ok: true, problems: [] });
    const result = await call<AppCheck>("check", { manifest: BAD });
    expect(result.ok).toBe(false);
    expect(result.problems.map((problem) => `${problem.code} ${problem.pointer}`)).toEqual(["unknown-shape /operations/0/input", "unknown-power /needs/powers/teleport"]);
  });

  it("refuses versions of a stream, with the path of the field", async () => {
    const { ok, problems } = await call<AppCheck>("check", { manifest: STREAM });
    expect(ok).toBe(false);
    expect(problems).toEqual([expect.objectContaining({ code: "wrong-shape", path: ["needs", "powers", "versions", 1], pointer: "/needs/powers/versions/1" })]);
  });

  it("reads the other apps for the dependencies", async () => {
    const manifest = { ...APP, needs: { powers: {}, apps: [{ name: "tags", version: "^1.0.0" }] } };
    expect((await call<AppCheck>("check", { manifest })).problems.map((problem) => problem.code)).toEqual(["unknown-app"]);
    const tags = { identity: { name: "tags" }, needs: { apps: [{ name: SECRET }] } };
    expect((await call<AppCheck>("check", { manifest, apps: [tags] })).problems.map((problem) => problem.code)).toEqual(["cycle"]);
  });

  it("checks the code parts with the source and the procedures of the host", async () => {
    const problems = async (input: object): Promise<string[]> => (await call<AppCheck>("check", { manifest: HEALTH, ...input })).problems.map((problem) => `${problem.code} ${problem.pointer}`);
    expect(await problems({})).toEqual([]);
    expect(await problems({ source: "folder", open: [...HOST_PROCEDURES] })).toEqual([]);
    expect(await problems({ source: "saved" })).toEqual(["code-place /components"]);
    expect(await problems({ open: ["datastore.rows"] })).toEqual(["unknown-right /needs/rights/0"]);
    expect(await problems({ open: ["workflows.read"] })).toEqual(["code-needs /procedures/0/calls/0"]);
    await expect(call("check", { manifest: HEALTH, source: "other" })).rejects.toThrow();
    await expect(call("check", { manifest: HEALTH, open: ["host.exec"] })).rejects.toThrow(/No right of an app gives "host.exec"/);
    expect(await call<AppDescription>("describe", { manifest: HEALTH })).toMatchObject({ components: ["health-card"], procedures: ["health.read"] });
  });

  it("describes a manifest, and refuses a manifest with a problem", async () => {
    const description = await call<AppDescription>("describe", { manifest: APP });
    expect(description).toMatchObject({ name: SECRET, operations: ["notes.add"], powers: ["pages", "search"], keepDays: 30 });
    await expect(call("describe", { manifest: BAD })).rejects.toThrow(/INVALID_MANIFEST|2 problems/);
  });
});

describe("apps.diff and apps.applyChanges", () => {
  const RENAMED = { ...APP, identity: { ...APP.identity, title: "Notes and tasks" }, access: { roles: [{ name: "owner" }, { name: "reader" }], grants: [{ role: "owner", operations: ["*"] }] } };

  it("gives the diff of two manifests, and its apply gives the second manifest", async () => {
    const diff = await call<AppsDiffOutput>("diff", { before: APP, after: RENAMED });
    expect(diff).toEqual({
      ok: true,
      changes: [
        { op: "set", field: "title", before: "Notes", after: "Notes and tasks" },
        { op: "add", list: "roles", after: "owner", item: { name: "reader" } },
      ],
      problems: [],
    });
    expect(await call<AppsApplyChangesOutput>("applyChanges", { manifest: APP, changes: diff.changes })).toEqual({ ok: true, manifest: RENAMED, problems: [] });
  });

  it("gives the problems of a bad manifest and of a change that does not fit, with the pointer of the part", async () => {
    const twice = { ...APP, access: { ...APP.access, roles: [{ name: "owner" }, { name: "owner" }] } };
    expect(await call<AppsDiffOutput>("diff", { before: twice, after: { ...APP, format: "app/2" } })).toMatchObject({
      ok: false,
      changes: [],
      problems: [{ pointer: "/before/access/roles/1" }, { pointer: "/after/format" }],
    });
    expect(await call<AppsApplyChangesOutput>("applyChanges", { manifest: APP, changes: [{ op: "set", field: "title", before: "Other", after: "New" }] })).toEqual({
      ok: false,
      manifest: null,
      problems: [{ pointer: "/changes/0", message: expect.stringContaining("does not fit") }],
    });
    expect(await call<AppsApplyChangesOutput>("applyChanges", { manifest: APP, changes: [{ op: "add", list: "tables", after: null, item: {} }] })).toMatchObject({ ok: false, problems: [{ pointer: "/changes/0/list" }] });
    expect(await call<AppsApplyChangesOutput>("applyChanges", { manifest: twice, changes: [] })).toMatchObject({ ok: false, manifest: null, problems: [{ pointer: "/manifest/access/roles/1" }] });
  });
});

describe("apps.nextSteps", () => {
  it("gives the gaps of the app and a saved workflow as asks for an agent", async () => {
    const manifest = { ...APP, shapes: [{ name: "orders", kind: "table", version: 1, stored: true }], operations: [], access: { roles: [{ name: "owner" }], grants: [{ role: "owner", operations: ["*"] }] } };
    const output = await call<AppsNextStepsOutput>("nextSteps", { manifest, workflows: [{ operation: "orders.weekly", title: "Weekly order" }] });
    expect(output).toMatchObject({ ok: true, problems: [] });
    expect(output.steps.map((step) => step.title)).toEqual(["Add a view of orders", "Add a role that only reads", "Use the workflow Weekly order"]);
  });

  it("gives the problems of a manifest that is not app/1, and no step", async () => {
    const output = await call<AppsNextStepsOutput>("nextSteps", { manifest: { ...APP, format: "app/2" } });
    expect(output).toMatchObject({ ok: false, steps: [] });
    expect(output.problems.map((problem) => problem.pointer)).toContain("/manifest/format");
  });
});

describe("apps.checkInstructions", () => {
  it("gives no problem for a good text, and the problem of a bad one in words", async () => {
    expect(await call("checkInstructions", { text: "Give each table a title." })).toEqual({ ok: true, problem: null });
    expect(await call("checkInstructions", { text: " " })).toEqual({ ok: false, problem: "The instructions are a text that is not empty." });
    expect(await call("checkInstructions", { text: "x".repeat(4001) })).toEqual({ ok: false, problem: "The instructions have 4001 characters, and the limit is 4000." });
  });
});

describe("the limits of apps.applyChanges", () => {
  const rename = (index: number) => ({ op: "rename", list: "roles", from: index === 0 ? "owner" : `r${index - 1}`, to: `r${index}` });

  it("accepts changes at the limit, and the input schema refuses one more", async () => {
    const changes = Array.from({ length: APP_CHANGE_LIMIT }, (_, index) => rename(index));
    expect(await call<AppsApplyChangesOutput>("applyChanges", { manifest: APP, changes })).toMatchObject({ ok: true, manifest: { access: { roles: [{ name: `r${APP_CHANGE_LIMIT - 1}` }] } } });
    await expect(call("applyChanges", { manifest: APP, changes: [...changes, rename(APP_CHANGE_LIMIT)] })).rejects.toThrow(/changes/);
  });

  it("refuses a result that readAppDoc refuses for its size", async () => {
    const reads = Array.from({ length: APP_LIST_LIMIT + 1 }, () => "note");
    const grow = [{ op: "add", list: "operations", after: "notes.add", item: { name: "notes.read", reads } }];
    expect(await call<AppsApplyChangesOutput>("applyChanges", { manifest: APP, changes: grow })).toEqual({
      ok: false,
      manifest: null,
      problems: [{ pointer: "/changes", message: `The manifest after the changes is too large. At "/operations/1/reads": This part has ${APP_LIST_LIMIT + 1} items. The limit is ${APP_LIST_LIMIT}.` }],
    });
  });
});

/** A procedure that a package adds after the release of this package. Its metadata carries its right. */
const added = createProcedure()
  .path(["datastore", "fern"])
  .input(z.object({}))
  .output(z.unknown())
  .meta({ description: "A new read", appRight: "tables.read", effects: PURE_EFFECTS })
  .handler(async () => null)
  .build();

describe("a new procedure that carries its right", () => {
  const withAdded = createRegistry(appsModule);
  withAdded.register(added);
  const callAdded = async <T>(name: string, input: unknown): Promise<T> => (await outputValue(await invokePath(["apps", name], input, { registry: withAdded }), ["apps", name])) as T;
  const code = { ...HEALTH, needs: { ...HEALTH.needs, rights: ["workflows.read", "tables.read"] }, procedures: HEALTH.procedures!.map((one) => ({ ...one, calls: [...one.calls, "datastore.fern"] })) };

  it("is in its family, with no change of the list of this package", async () => {
    const { families } = await callAdded<AppsFamiliesOutput>("families", {});
    expect(families.find((family) => family.name === "tables")!.procedures.at(-1)).toMatchObject({ name: "datastore.fern", right: "tables.read", served: true, description: "A new read" });
    expect((await callAdded<AppsRightsOfCallOutput>("rightsOfCall", { needs: { rights: ["tables.read"] }, callerRights: ["tables.read"] })).procedures).toContain("datastore.fern");
    expect((await callAdded<AppsRightsOfCallOutput>("rightsOfCall", { needs: { rights: ["tables.write"] }, callerRights: ["tables.write"] })).procedures).not.toContain("datastore.fern");
  });

  it("is a call that a manifest can name, and a registry without it refuses the call", async () => {
    expect(await callAdded<AppCheck>("check", { manifest: code })).toEqual({ ok: true, problems: [] });
    expect((await call<AppCheck>("check", { manifest: code })).problems.map((problem) => problem.message)).toContain('No right of an app gives "datastore.fern".');
  });

  it("has no name for a caller to whom the host does not expose it", async () => {
    const server = new ProcedureServer({ registry: withAdded, expose: (path) => path[0] === "apps" });
    server.registerFromRegistry();
    const response = await server.handle({ id: "1", method: pathToMethod(["apps", "rightsOfCall"]), payload: { needs: { rights: ["tables.read"] }, callerRights: ["tables.read"] }, metadata: {} });
    expect((response.payload as AppsRightsOfCallOutput).procedures).toContain("datastore.rows");
    expect(JSON.stringify(response.payload)).not.toContain("datastore.fern");
  });
});

describe("apps.families and apps.rightsOfCall", () => {
  it("gives each family, with the schemas of the procedures that the host has", async () => {
    const { families } = await call<AppsFamiliesOutput>("families", {});
    expect(families.map((family) => family.name)).toEqual(APP_FAMILIES.map((family) => family.name));
    const procedures = families.flatMap((family) => family.procedures);
    expect(procedures.filter((procedure) => procedure.served).map((procedure) => procedure.name)).toEqual(["apps.check", "apps.describe", "apps.ofArtifact", "apps.families", "apps.rightsOfCall", "apps.checkNeeds", "apps.diff", "apps.applyChanges", "apps.nextSteps", "apps.checkInstructions"]);
    expect(procedures.find((procedure) => procedure.name === "apps.rightsOfCall")!.input).toMatchObject({ type: "object", required: ["needs", "callerRights"] });
  });

  it("shows no description or schema of a procedure that the host does not expose to the caller", async () => {
    const server = new ProcedureServer({ registry, expose: (path) => path[1] === "families" });
    server.registerFromRegistry();
    const response = await server.handle({ id: "1", method: pathToMethod(["apps", "families"]), payload: {}, metadata: {} });
    const served = (response.payload as AppsFamiliesOutput).families.flatMap((family) => family.procedures).filter((procedure) => procedure.served);
    expect(served.map((procedure) => procedure.name)).toEqual(["apps.families"]);
  });

  it("gives the rights that the app needs and the caller has, with the procedures that they permit", async () => {
    const input = { needs: { ...APP.needs, rights: ["tables.read", "pages.read"] }, callerRights: ["tables.read", "tables.write"] };
    expect(await call<AppsRightsOfCallOutput>("rightsOfCall", input)).toEqual({
      rights: ["tables.read"],
      procedures: [
        "datastore.tables",
        "datastore.rows",
        "datastore.query",
        "datastore.capabilities",
        "datastore.access.check",
        "datastore.access.name",
        "datastore.access.reach",
        "datastore.catalog.check",
        "datastore.catalog.change",
        "datastore.catalog.fromGraphql",
        "datastore.catalog.fromRows",
        "datastore.catalog.fromSchemas",
        "datastore.catalog.fromText",
        "datastore.catalog.needs",
        "datastore.catalog.part",
        "datastore.catalog.tables",
        "datastore.catalog.toSchemas",
        "datastore.catalog.toText",
        "datastore.file.list",
        "datastore.file.read",
        "datastore.query.bind",
        "datastore.query.name",
        "datastore.query.expand",
        "datastore.explain",
        "datastore.fault.list",
        "datastore.data.get",
        "datastore.data.list",
        "datastore.data.stream",
        "datastore.document.indexes",
        "datastore.document.map",
        "datastore.document.query",
        "datastore.document.search",
        "datastore.document.span",
        "datastore.document.toNames",
        "datastore.document.toStored",
        "datastore.document.unmap",
        "datastore.graph.get",
        "datastore.graph.list",
        "datastore.graph.find",
        "datastore.graph.indexes",
        "datastore.key.scan",
        "datastore.bucket.read",
        "datastore.bucket.versions",
        "datastore.feature.list",
        "datastore.search",
        "datastore.graphql.schema",
        "datastore.graphql.query",
      ],
    });
    expect(await call<AppsRightsOfCallOutput>("rightsOfCall", { ...input, needs: APP.needs })).toEqual({ rights: [], procedures: [] });
    await expect(call("rightsOfCall", { ...input, needs: { rights: "tables.read" } })).rejects.toThrow();
  });
});

describe("apps.checkNeeds", () => {
  it("gives the result of checkNeeds, against the needs of the saved app", async () => {
    const needs = { powers: { pages: ["note"], search: ["note"] }, apps: [], rights: ["tables.write"] };
    const saved = { powers: { pages: ["note"] }, apps: [] };
    expect(await call<NeedsCheck>("checkNeeds", { needs, saved })).toEqual(checkNeeds({ needs }, saved));
    expect(await call<NeedsCheck>("checkNeeds", { needs: saved, saved })).toEqual({ ok: true, least: saved, extra: { powers: {}, apps: [], rights: [] } });
    // A new app has no saved needs: each need is extra.
    expect((await call<NeedsCheck>("checkNeeds", { needs: saved })).extra.powers).toEqual({ pages: ["note"] });
  });

  it("refuses a kind of need that it does not know, so the need does not pass", async () => {
    await expect(call("checkNeeds", { needs: { powers: {}, apps: [], secrets: ["all"] } })).rejects.toThrow();
    await expect(call("checkNeeds", { needs: { powers: {}, apps: [{ name: "tags", version: "*", optional: true }] } })).rejects.toThrow();
  });
});

describe("telemetry", () => {
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;
  const client = new Client({ transport: new LocalTransport({ registry }) });

  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    unregister = capture.register();
  });

  beforeEach(async () => {
    await capture.reset();
  });

  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });

  it("gives apps.check a span inside the span of the client, a duration point and a point for each code of problem", async () => {
    await client.call(pathToMethod(["apps", "check"]), { manifest: BAD });

    const spans = await capture.spans();
    const own = spans.filter((span) => span.instrumentationScope.name === APPS_SCOPE && span.name === "apps.check");
    expect(own).toHaveLength(1);
    expect(own[0]!.kind).toBe(SpanKind.INTERNAL);
    expect(own[0]!.attributes).toMatchObject({ "rpc.method": "apps.check", "apps.ok": false, "apps.problem.count": 2 });
    const parent = spans.find((span) => span.name === "apps.check" && span.kind === SpanKind.CLIENT);
    expect(parent).toBeDefined();
    expect(own[0]!.spanContext().traceId).toBe(parent!.spanContext().traceId);
    expect(own[0]!.parentSpanContext?.spanId).toBe(parent!.spanContext().spanId);

    const points = await capture.metricPoints();
    expect(points).toContainEqual(expect.objectContaining({ name: APPS_DURATION_METRIC, attributes: { "rpc.system.name": "procedures", "rpc.method": "apps.check" } }));
    expect(points).toContainEqual(expect.objectContaining({ name: APPS_PROBLEMS_METRIC, attributes: { "rpc.method": "apps.check", "apps.problem.code": "unknown-power" } }));
    expect(points).toContainEqual(expect.objectContaining({ name: APPS_PROBLEMS_METRIC, attributes: { "rpc.method": "apps.check", "apps.problem.code": "unknown-shape" } }));
  });

  it("counts the versions of a stream as one problem wrong-shape", async () => {
    await client.call(pathToMethod(["apps", "check"]), { manifest: STREAM });

    const own = (await capture.spans()).filter((span) => span.instrumentationScope.name === APPS_SCOPE);
    expect(own.map((span) => span.name)).toEqual(["apps.check"]);
    expect(own[0]!.attributes).toMatchObject({ "apps.ok": false, "apps.problem.count": 1 });
    const problems = (await capture.metricPoints()).filter((point) => point.name === APPS_PROBLEMS_METRIC);
    expect(problems).toEqual([{ name: APPS_PROBLEMS_METRIC, attributes: { "rpc.method": "apps.check", "apps.problem.code": "wrong-shape" }, type: "sum", value: 1 }]);
  });

  it("counts each problem of the code parts by its code, with no value of the code parts in a signal", async () => {
    const { data: _data, ...component } = HEALTH.components![0]!;
    const manifest = { ...HEALTH, needs: { powers: {}, apps: [] }, components: [{ ...component, props: {}, title: SECRET, module: `parts/${SECRET}.ts` }] };
    await client.call(pathToMethod(["apps", "check"]), { manifest });

    const spans = await capture.spans();
    expect(spans.find((span) => span.instrumentationScope.name === APPS_SCOPE)!.attributes).toMatchObject({ "apps.ok": false, "apps.problem.count": 2 });
    const points = await capture.metricPoints();
    expect(points.filter((point) => point.name === APPS_PROBLEMS_METRIC).map((point) => point.attributes["apps.problem.code"]).sort()).toEqual(["code-needs", "code-props"]);
    expect(JSON.stringify([spans.map((span) => [span.name, span.attributes, span.events]), points, (await capture.logRecords()).map((log) => [log.body, log.attributes])])).not.toContain(SECRET);
  });

  it("gives a failure of apps.describe the status ERROR, error.type on the span and the point, and one log record in the trace", async () => {
    await expect(client.call(pathToMethod(["apps", "describe"]), { manifest: { ...BAD, identity: { ...APP.identity, title: SECRET } } })).rejects.toThrow();

    const own = (await capture.spans()).filter((span) => span.instrumentationScope.name === APPS_SCOPE);
    expect(own.map((span) => span.name)).toEqual(["apps.describe"]);
    expect(own[0]!.status.code).toBe(SpanStatusCode.ERROR);
    expect(own[0]!.attributes["error.type"]).toBe("INVALID_MANIFEST");

    const points = await capture.metricPoints();
    expect(points).toContainEqual(expect.objectContaining({ name: APPS_DURATION_METRIC, attributes: { "rpc.system.name": "procedures", "rpc.method": "apps.describe", "error.type": "INVALID_MANIFEST" } }));

    const records = (await capture.logRecords()).filter((record) => record.instrumentationScope.name === APPS_SCOPE);
    expect(records).toHaveLength(1);
    expect(records[0]!.eventName).toBe(APPS_FAILURE_EVENT);
    expect(records[0]!.spanContext?.spanId).toBe(own[0]!.spanContext().spanId);
  });

  it("gives apps.checkNeeds a span, and a point for each kind of extra need, with no name of a need", async () => {
    await client.call(pathToMethod(["apps", "checkNeeds"]), { needs: { powers: { search: [SECRET, "note"] }, apps: [{ name: SECRET, version: "*" }], rights: [] } });

    const spans = await capture.spans();
    const own = spans.filter((span) => span.instrumentationScope.name === APPS_SCOPE);
    expect(own.map((span) => span.name)).toEqual(["apps.checkNeeds"]);
    expect(own[0]!.attributes).toMatchObject({ "apps.ok": false, "apps.need.extra.count": 3 });
    const parent = spans.find((span) => span.name === "apps.checkNeeds" && span.kind === SpanKind.CLIENT);
    expect(own[0]!.parentSpanContext?.spanId).toBe(parent!.spanContext().spanId);

    const points = await capture.metricPoints();
    expect(points.filter((point) => point.name === APPS_EXTRA_NEEDS_METRIC).map((point) => point.attributes["apps.need.kind"])).toEqual(["power", "app"]);
    expect(JSON.stringify([own[0]!.attributes, points])).not.toContain(SECRET);
  });

  it("gives apps.ofArtifact a span inside the span of the client, a duration point and a point for each code of gap", async () => {
    await client.call(pathToMethod(["apps", "ofArtifact"]), { artifact: ARTIFACT, folder: "notes" });

    const spans = await capture.spans();
    const own = spans.filter((span) => span.instrumentationScope.name === APPS_SCOPE);
    expect(own.map((span) => span.name)).toEqual(["apps.ofArtifact"]);
    expect(own[0]!.attributes).toMatchObject({ "rpc.method": "apps.ofArtifact", "apps.gap.count": 4, "apps.shape.count": 1, "apps.operation.count": 2 });
    const parent = spans.find((span) => span.name === "apps.ofArtifact" && span.kind === SpanKind.CLIENT);
    expect(own[0]!.parentSpanContext?.spanId).toBe(parent!.spanContext().spanId);

    const points = await capture.metricPoints();
    expect(points).toContainEqual(expect.objectContaining({ name: APPS_DURATION_METRIC, attributes: { "rpc.system.name": "procedures", "rpc.method": "apps.ofArtifact" } }));
    expect(points).toContainEqual(expect.objectContaining({ name: APPS_GAPS_METRIC, attributes: { "rpc.method": "apps.ofArtifact", "apps.gap.code": "missing" } }));
    expect(points).toContainEqual(expect.objectContaining({ name: APPS_GAPS_METRIC, attributes: { "rpc.method": "apps.ofArtifact", "apps.gap.code": "no-place" } }));
  });

  it("gives apps.checkInstructions a span, a duration point and a count of its problem, with no part of the text", async () => {
    await client.call(pathToMethod(["apps", "checkInstructions"]), { text: SECRET.repeat(4001) });
    const own = (await capture.spans()).filter((span) => span.instrumentationScope.name === APPS_SCOPE);
    expect(own.map((span) => span.name)).toEqual(["apps.checkInstructions"]);
    expect(own[0]!.attributes).toMatchObject({ "rpc.method": "apps.checkInstructions", "apps.ok": false, "apps.problem.count": 1 });
    expect(JSON.stringify(own[0]!.attributes)).not.toContain(SECRET);
    const points = await capture.metricPoints();
    expect(points).toContainEqual(expect.objectContaining({ name: APPS_DURATION_METRIC, attributes: { "rpc.system.name": "procedures", "rpc.method": "apps.checkInstructions" } }));
    expect(points).toContainEqual(expect.objectContaining({ name: APPS_PROBLEMS_METRIC, attributes: { "rpc.method": "apps.checkInstructions", "apps.problem.code": "instructions" } }));
  });

  it("gives apps.diff and apps.applyChanges a span with counts inside the span of the client, and a duration point", async () => {
    await client.call(pathToMethod(["apps", "diff"]), { before: APP, after: { ...APP, identity: { ...APP.identity, title: SECRET } } });
    await client.call(pathToMethod(["apps", "applyChanges"]), { manifest: APP, changes: [{ op: "set", field: "title", before: SECRET, after: "x" }] });
    await client.call(pathToMethod(["apps", "nextSteps"]), { manifest: APP, workflows: [{ operation: SECRET, title: SECRET }] });

    const spans = await capture.spans();
    const own = spans.filter((span) => span.instrumentationScope.name === APPS_SCOPE);
    expect(own.map((span) => span.name)).toEqual(["apps.diff", "apps.applyChanges", "apps.nextSteps"]);
    expect(own[2]!.attributes).toMatchObject({ "rpc.method": "apps.nextSteps", "apps.ok": true, "apps.step.count": 3 });
    expect(own[0]!.attributes).toMatchObject({ "rpc.method": "apps.diff", "apps.ok": true, "apps.change.count": 1 });
    expect(own[1]!.attributes).toMatchObject({ "rpc.method": "apps.applyChanges", "apps.ok": false, "apps.problem.count": 1 });
    for (const span of own) {
      const parent = spans.find((one) => one.name === span.name && one.kind === SpanKind.CLIENT);
      expect(span.parentSpanContext?.spanId).toBe(parent!.spanContext().spanId);
      // No attribute holds a value of a manifest or of a change.
      expect(JSON.stringify(span.attributes)).not.toContain(SECRET);
    }
    const points = await capture.metricPoints();
    expect(points).toContainEqual(expect.objectContaining({ name: APPS_DURATION_METRIC, attributes: { "rpc.system.name": "procedures", "rpc.method": "apps.diff" } }));
    expect(points).toContainEqual(expect.objectContaining({ name: APPS_DURATION_METRIC, attributes: { "rpc.system.name": "procedures", "rpc.method": "apps.applyChanges" } }));
  });

  it("counts each problem of a manifest with the code manifest, and the problem of the changes with the code change", async () => {
    /** The values of the problem counter after the last collection, by procedure and code. */
    const counts = async (): Promise<Record<string, unknown>> => {
      const own = (await capture.metricPoints()).filter((point) => point.name === APPS_PROBLEMS_METRIC);
      return Object.fromEntries(own.map((point) => [`${String(point.attributes["rpc.method"])} ${String(point.attributes["apps.problem.code"])}`, point.value]));
    };
    const twice = { ...APP, access: { ...APP.access, roles: [{ name: "owner" }, { name: "owner" }] } };
    await client.call(pathToMethod(["apps", "diff"]), { before: APP, after: APP });
    await client.call(pathToMethod(["apps", "applyChanges"]), { manifest: APP, changes: [] });
    expect(await counts()).toEqual({});

    // The first manifest has one problem. The second one has two faults of form, so one refused manifest adds 2.
    const twoFaults = { ...APP, format: "app/2", identity: { ...APP.identity, owner: "" } };
    await client.call(pathToMethod(["apps", "diff"]), { before: twice, after: twoFaults });
    await client.call(pathToMethod(["apps", "applyChanges"]), { manifest: twoFaults, changes: [] });
    // Two changes do not fit. The first one stops the apply, so the call adds 1.
    const misfit = { op: "set", field: "title", before: "Other", after: "x" };
    await client.call(pathToMethod(["apps", "applyChanges"]), { manifest: APP, changes: [misfit, misfit] });
    expect(await counts()).toEqual({ "apps.diff manifest": 3, "apps.applyChanges manifest": 2, "apps.applyChanges change": 1 });
  });

  it("gives apps.families and apps.rightsOfCall a span with counts inside the span of the client, and a duration point", async () => {
    await client.call(pathToMethod(["apps", "families"]), {});
    await client.call(pathToMethod(["apps", "rightsOfCall"]), { needs: { rights: ["tables.read", "pages.read"] }, callerRights: ["tables.read"] });

    const spans = await capture.spans();
    const own = spans.filter((span) => span.instrumentationScope.name === APPS_SCOPE);
    expect(own.map((span) => span.name)).toEqual(["apps.families", "apps.rightsOfCall"]);
    expect(own[0]!.attributes).toMatchObject({ "apps.family.count": APP_FAMILIES.length, "apps.procedure.served": 10 });
    expect(own[1]!.attributes).toMatchObject({ "apps.need.count": 2, "apps.right.count": 1, "apps.procedure.count": 47 });
    for (const span of own) {
      const parent = spans.find((other) => other.name === span.name && other.kind === SpanKind.CLIENT);
      expect(span.parentSpanContext?.spanId).toBe(parent!.spanContext().spanId);
    }
    const points = await capture.metricPoints();
    for (const method of ["apps.families", "apps.rightsOfCall"]) expect(points).toContainEqual(expect.objectContaining({ name: APPS_DURATION_METRIC, attributes: { "rpc.system.name": "procedures", "rpc.method": method } }));
  });

  it("puts no value of the manifest in a span, a point or a log record", async () => {
    await client.call(pathToMethod(["apps", "ofArtifact"]), { artifact: ARTIFACT, folder: SECRET });
    await client.call(pathToMethod(["apps", "check"]), { manifest: APP });
    await client.call(pathToMethod(["apps", "check"]), { manifest: STREAM });
    await client.call(pathToMethod(["apps", "describe"]), { manifest: APP });
    await client.call(pathToMethod(["apps", "rightsOfCall"]), { needs: { rights: [SECRET] }, callerRights: [SECRET] });
    await expect(client.call(pathToMethod(["apps", "describe"]), { manifest: BAD })).rejects.toThrow();
    for (const span of await capture.spans()) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    }
    expect(JSON.stringify(await capture.metricPoints())).not.toContain(SECRET);
    for (const record of await capture.logRecords()) expect(JSON.stringify({ body: record.body, attributes: record.attributes })).not.toContain(SECRET);
  });
});
