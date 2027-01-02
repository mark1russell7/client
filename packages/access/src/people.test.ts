// The procedures access.people.*: the calls in process, the store, the event of each change and its span, counts and log records.
import { captureTelemetry, type OwnSdkTelemetryCapture } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { afterEach, describe, expect, it } from "vitest";
import {
  ACCESS_ATTRIBUTES,
  CHANGE_COUNT,
  ACCESS_SCOPE,
  CHANGE_SPAN,
  createPeopleModule,
  PEOPLE_MODULE_NAME,
  PeopleChangeError,
  type PeopleCaller,
  type PeopleChangeOutput,
  type PeopleCommit,
  type PeopleStore,
} from "./index.js";
import { memberships, type WorkspaceModel } from "./workspaces/index.js";

const MODEL: WorkspaceModel = {
  people: [
    { id: "ada", title: "Ada", identities: ["ada"] },
    { id: "ben", title: "Ben", identities: ["ben"] },
    { id: "dot", title: "Dot", identities: ["dot"] },
  ],
  workspaces: [
    { id: "lab", title: "Lab", members: [{ person: "ada", role: "owner" }, { person: "ben", role: "member" }], budget: { share: 100 } },
    { id: "vault", title: "Vault", members: [{ person: "ada", role: "owner" }], budget: { share: 0 } },
  ],
  grants: [],
  labels: { rules: [], fallback: "vault" },
};

const NOW = Date.UTC(2026, 11, 21, 12, 0, 0);

/** A store in memory. `stale` makes the next write fail as if another write came first. */
function memoryStore(model: WorkspaceModel) {
  const state = { model, version: 1, commits: [] as PeopleCommit[], stale: false };
  const store: PeopleStore = {
    read: () => ({ model: state.model, version: String(state.version) }),
    commit: (write) => {
      if (state.stale || write.expected !== String(state.version)) return { ok: false, reason: "stale" };
      state.model = write.model;
      state.version += 1;
      state.commits.push(write);
      return { ok: true, version: String(state.version) };
    },
  };
  return { state, store };
}

/** This function gives the caller `person` with a fresh passkey step-up, or with none. */
function caller(person: string | undefined, stepUp = true): PeopleCaller {
  return { person, ...(stepUp && person !== undefined ? { stepUp: { person, method: "passkey", at: NOW - 1000 } } : {}) };
}

function setup(who: PeopleCaller) {
  const { state, store } = memoryStore(MODEL);
  const registry = createRegistry(createPeopleModule({ store, callerOf: () => who, now: () => NOW }));
  const call = async <T>(path: string, input: unknown): Promise<T> => outputValue((await invokePath(["access", "people", ...path.split(".")], input, { registry })) as never) as Promise<T>;
  return { state, call };
}

const stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const stop of stops.splice(0).reverse()) await stop();
});

/** This function starts the SDK of the test: the capture, its global providers and a context manager. */
function startSdk(): OwnSdkTelemetryCapture {
  const capture = captureTelemetry();
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  const unregister = capture.register();
  stops.push(async () => {
    unregister();
    context.disable();
    await capture.shutdown();
  });
  return capture;
}

describe("the module of the procedures", () => {
  it("has the name of the module and each procedure access.people.*", () => {
    const module = createPeopleModule({ store: memoryStore(MODEL).store, callerOf: () => caller("ada") });
    expect(module.name).toBe(PEOPLE_MODULE_NAME);
    expect(module.procedures.map((item) => item.path.join(".")).sort()).toEqual(
      ["check", "explain", "grant.revoke", "grant.set", "list", "member.remove", "member.set", "role.remove", "role.set"].map((name) => `access.people.${name}`),
    );
  });
});

describe("the procedures access.people.*", () => {
  it("sets a member, writes the model and the event in one commit, and gives the event", async () => {
    const { state, call } = setup(caller("ada"));
    const output = await call<PeopleChangeOutput>("member.set", { workspace: "lab", person: "dot", role: "reader" });
    expect(output).toMatchObject({ changed: true, version: "2", event: { type: "access.member.set", workspace: "lab", actor: "ada", before: null, time: "2026-12-21T12:00:00.000Z" } });
    expect(state.commits).toHaveLength(1);
    expect(state.commits[0]?.event).toEqual(output.event);
    expect(memberships(state.model, "dot").get("lab")).toBe("reader");
  });

  it("writes nothing for a change with no effect", async () => {
    const { state, call } = setup(caller("ada"));
    expect(await call("member.set", { workspace: "lab", person: "ben", role: "member" })).toEqual({ changed: false, version: "1", event: null });
    expect(await call("grant.revoke", { from: "lab", to: "vault" })).toEqual({ changed: false, version: "1", event: null });
    expect(state.commits).toEqual([]);
  });

  it("refuses a member who raises their own role, and writes nothing", async () => {
    const { state, call } = setup(caller("ben"));
    const refused = call("member.set", { workspace: "lab", person: "ben", role: "owner" });
    await expect(refused).rejects.toBeInstanceOf(PeopleChangeError);
    await expect(refused).rejects.toMatchObject({ refusal: "self-raise", code: "FORBIDDEN" });
    expect(state.commits).toEqual([]);
  });

  it("refuses a change with no step-up, and the removal of the last owner", async () => {
    await expect(setup(caller("ada", false)).call("member.remove", { workspace: "lab", person: "ben" })).rejects.toMatchObject({ refusal: "step-up", code: "UNAUTHORIZED" });
    await expect(setup(caller("ada")).call("member.remove", { workspace: "lab", person: "ada" })).rejects.toMatchObject({ refusal: "model", code: "FORBIDDEN", problems: ['workspace "lab": give the workspace at least one owner.'] });
    await expect(setup(caller(undefined)).call("grant.set", { from: "lab", to: "vault", access: ["read"] })).rejects.toMatchObject({ refusal: "actor" });
  });

  it("refuses a stale write, so the caller sends the change again", async () => {
    const { state, call } = setup(caller("ada"));
    state.stale = true;
    await expect(call("member.set", { workspace: "lab", person: "dot", role: "reader" })).rejects.toMatchObject({ refusal: "stale", code: "VERSION_CONFLICT", retryable: true });
  });

  it("refuses a bad input before the guard", async () => {
    const { call } = setup(caller("ada"));
    await expect(call("member.set", { workspace: "lab", person: "dot", role: "" })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(call("grant.set", { from: "lab", to: "vault", access: [] })).rejects.toThrow();
  });

  it("gives a member a role that the model defines, and refuses a role that no one defines", async () => {
    const { state, call } = setup(caller("ada"));
    const given = { workspace: "lab", person: "dot", role: "auditor" };
    await expect(call("member.set", given)).rejects.toMatchObject({ refusal: "model", code: "FORBIDDEN", problems: [expect.stringContaining("auditor")] });
    await call("role.set", { workspace: "lab", role: { id: "auditor", title: "Auditor", rights: ["read"], workspaces: ["lab"] } });
    expect(await call("check", { kind: "member.set", ...given })).toMatchObject({ ok: true, changed: true });
    expect(await call("member.set", given)).toMatchObject({ changed: true, event: { type: "access.member.set", change: { role: "auditor" } } });
    expect(memberships(state.model, "dot").get("lab")).toBe("auditor");
  });

  it("removes a member that is the priority of the workspace and has the home there, and tells it", async () => {
    const { state, call } = setup(caller("ada"));
    state.model = { ...MODEL, people: MODEL.people.map((person) => (person.id === "ben" ? { ...person, home: "lab" } : person)), workspaces: MODEL.workspaces.map((workspace) => (workspace.id === "lab" ? { ...workspace, priority: "ben" } : workspace)) };
    const leaver = { workspace: "lab", person: "ben" };
    expect(await call("check", { kind: "member.remove", ...leaver })).toEqual({ ok: true, changed: true, workspace: "lab", right: "admin", cleared: ["priority", "home"] });
    const output = await call<PeopleChangeOutput>("member.remove", leaver);
    expect(output.event).toMatchObject({ type: "access.member.remove", before: { person: "ben", role: "member" }, cleared: ["priority", "home"] });
    expect(state.commits[0]?.event).toEqual(output.event);
    expect(state.model.workspaces[0]).not.toHaveProperty("priority");
    expect(state.model.people.some((person) => person.home !== undefined)).toBe(false);
  });

  it("defines a role, changes it and removes it, each with its event", async () => {
    const { state, call } = setup(caller("ada"));
    const role = { id: "auditor", title: "Auditor", rights: ["read"], workspaces: ["lab", "vault"] };
    const output = await call<PeopleChangeOutput>("role.set", { workspace: "lab", role });
    expect(output).toMatchObject({ changed: true, version: "2", event: { type: "access.role.set", workspace: "lab", workspaces: ["lab", "vault"], actor: "ada", before: null } });
    expect(state.model.memberRoles).toEqual([role]);
    expect(await call("role.set", { workspace: "lab", role })).toEqual({ changed: false, version: "2", event: null });
    // The event of the removal names the workspaces that the role had
    expect(await call("role.remove", { workspace: "lab", role: "auditor" })).toMatchObject({ changed: true, version: "3", event: { type: "access.role.remove", workspaces: ["lab", "vault"], before: role } });
    expect(state.model.memberRoles).toEqual([]);
    // A second call has no effect, so a caller can send it again
    expect(await call("role.remove", { workspace: "lab", role: "auditor" })).toEqual({ changed: false, version: "3", event: null });
  });

  it("refuses a role change of a member, one with no step-up, and one with a bad input", async () => {
    const role = { id: "auditor", title: "Auditor", rights: ["read"], workspaces: ["lab"] };
    const ben = setup(caller("ben"));
    await expect(ben.call("role.set", { workspace: "lab", role })).rejects.toMatchObject({ refusal: "right", code: "FORBIDDEN" });
    await expect(ben.call("role.remove", { workspace: "lab", role: "auditor" })).rejects.toMatchObject({ refusal: "right" });
    await expect(setup(caller("ada", false)).call("role.set", { workspace: "lab", role })).rejects.toMatchObject({ refusal: "step-up", code: "UNAUTHORIZED" });
    await expect(setup(caller("ada")).call("role.set", { workspace: "lab", role: { ...role, rights: ["fly"] } })).rejects.toThrow();
    expect(ben.state.commits).toEqual([]);
    expect(await setup(caller("ada")).call("check", { kind: "role.set", workspace: "lab", role })).toEqual({ ok: true, changed: true, workspace: "lab", right: "admin" });
    expect(await ben.call("check", { kind: "role.remove", workspace: "lab", role: "auditor" })).toMatchObject({ ok: false, code: "right" });
  });

  it("lists, explains and checks for the caller", async () => {
    const { call } = setup(caller("ben", false));
    expect(await call("list", {})).toMatchObject({ workspaces: [{ id: "lab", canAdmin: false }], people: [{ id: "ada" }, { id: "ben" }] });
    expect(await call("explain", { right: "write", workspace: "lab" })).toMatchObject({ person: "ben", ok: true, role: "member" });
    expect(await call("explain", { person: "ada", right: "admin", workspace: "lab" })).toMatchObject({ ok: true, role: "owner" });
    // Ben does not read the vault, so he cannot ask about the rights of Ada there
    await expect(call("explain", { person: "ada", right: "read", workspace: "vault" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(await call("check", { kind: "member.set", workspace: "lab", person: "ben", role: "owner" })).toMatchObject({ ok: false, code: "self-raise" });
    expect(await setup(caller("ada", false)).call("check", { kind: "member.set", workspace: "lab", person: "dot", role: "reader" })).toMatchObject({ ok: false, code: "step-up" });
    expect(await setup(caller("ada")).call("check", { kind: "member.set", workspace: "lab", person: "dot", role: "reader" })).toEqual({ ok: true, changed: true, workspace: "lab", right: "admin" });
  });

  it("refuses to explain a workspace that the caller does not read, also for the rights of the caller", async () => {
    const ben = setup(caller("ben", false));
    // Ben does not read the vault: he learns nothing about it, not even that he has no right there
    await expect(ben.call("explain", { right: "read", workspace: "vault" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(ben.call("explain", { person: "ben", right: "read", workspace: "vault" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    // A workspace that is not in the model gets the same answer, so a caller cannot find the ids of the model
    await expect(ben.call("explain", { right: "read", workspace: "nowhere" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    // Dot reads no workspace, and an anonymous caller reads nothing
    await expect(setup(caller("dot", false)).call("explain", { right: "read", workspace: "lab" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(setup(caller(undefined)).call("explain", { person: "ada", right: "read", workspace: "lab" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    // Ada reads the vault, so she can ask about Ben there
    expect(await setup(caller("ada", false)).call("explain", { person: "ben", right: "read", workspace: "vault" })).toMatchObject({ ok: false, person: "ben" });
  });
});

describe("the telemetry of a change", () => {
  it("gives each change a span, a count and an event with the trace of the span", async () => {
    const capture = startSdk();
    const { state, call } = setup(caller("ada"));
    await call("member.set", { workspace: "lab", person: "dot", role: "reader" });
    const spans = (await capture.spans()).filter((span) => span.name === CHANGE_SPAN);
    expect(spans).toHaveLength(1);
    const span = spans[0]!;
    expect(span.attributes).toMatchObject({ [ACCESS_ATTRIBUTES.kind]: "member.set", [ACCESS_ATTRIBUTES.outcome]: "applied" });
    const { traceId, spanId } = span.spanContext();
    expect(state.commits[0]?.event.traceparent).toBe(`00-${traceId}-${spanId}-01`);
    const points = (await capture.metricPoints()).filter((point) => point.name === CHANGE_COUNT);
    expect(points.map((point) => point.attributes)).toEqual([{ [ACCESS_ATTRIBUTES.kind]: "member.set", [ACCESS_ATTRIBUTES.outcome]: "applied" }]);
    // No span, point or record holds a person or a workspace
    expect(JSON.stringify([span.attributes, points])).not.toMatch(/ada|dot|lab/u);
  });

  it("gives a change of a role its span and its count, with no name of the role", async () => {
    const capture = startSdk();
    const { call } = setup(caller("ada"));
    await call("role.set", { workspace: "lab", role: { id: "auditor", title: "Auditor", rights: ["read"], workspaces: ["lab"] } });
    const span = (await capture.spans()).find((item) => item.name === CHANGE_SPAN);
    expect(span?.attributes).toMatchObject({ [ACCESS_ATTRIBUTES.kind]: "role.set", [ACCESS_ATTRIBUTES.outcome]: "applied" });
    const points = (await capture.metricPoints()).filter((point) => point.name === CHANGE_COUNT);
    expect(points.map((point) => point.attributes)).toEqual([{ [ACCESS_ATTRIBUTES.kind]: "role.set", [ACCESS_ATTRIBUTES.outcome]: "applied" }]);
    expect(JSON.stringify([span?.attributes, points])).not.toMatch(/auditor|lab/u);
  });

  it("gives a refused change an error span and a log record with its trace link", async () => {
    const capture = startSdk();
    const { call } = setup(caller("ben"));
    await expect(call("member.set", { workspace: "lab", person: "ben", role: "owner" })).rejects.toBeInstanceOf(PeopleChangeError);
    const span = (await capture.spans()).find((item) => item.name === CHANGE_SPAN);
    expect(span?.status.code).toBe(SpanStatusCode.ERROR);
    expect(span?.attributes).toMatchObject({ [ACCESS_ATTRIBUTES.outcome]: "refused", [ACCESS_ATTRIBUTES.errorType]: "self-raise" });
    // The record comes from the diagnostics of otel-ts: the logger of the package, severity WARN, in the context of the span
    const records = (await capture.logRecords()).filter((record) => record.instrumentationScope.name === ACCESS_SCOPE);
    expect(records).toHaveLength(1);
    expect(records[0]?.severityText).toBe("WARN");
    expect(records[0]?.spanContext?.traceId).toBe(span?.spanContext().traceId);
    expect(records[0]?.attributes).toMatchObject({ [ACCESS_ATTRIBUTES.errorType]: "self-raise", [ACCESS_ATTRIBUTES.kind]: "member.set" });
    const points = (await capture.metricPoints()).filter((point) => point.name === CHANGE_COUNT);
    expect(points.map((point) => point.attributes[ACCESS_ATTRIBUTES.outcome])).toEqual(["refused"]);
  });

  it("gives a failure of the store an error log record", async () => {
    const capture = startSdk();
    const store: PeopleStore = { read: () => ({ model: MODEL, version: "1" }), commit: () => Promise.reject(new RangeError("disk full")) };
    const registry = createRegistry(createPeopleModule({ store, callerOf: () => caller("ada"), now: () => NOW }));
    await expect(invokePath(["access", "people", "member", "set"], { workspace: "lab", person: "dot", role: "reader" }, { registry })).rejects.toThrow();
    const span = (await capture.spans()).find((item) => item.name === CHANGE_SPAN);
    expect(span?.attributes).toMatchObject({ [ACCESS_ATTRIBUTES.outcome]: "error", [ACCESS_ATTRIBUTES.errorType]: "RangeError" });
    // The failure is an error record of otel-ts: its class, its id and the trace link of the span
    const records = (await capture.logRecords()).filter((record) => record.instrumentationScope.name === ACCESS_SCOPE);
    expect(records).toHaveLength(1);
    expect(records[0]?.severityText).toBe("ERROR");
    expect(records[0]?.attributes).toMatchObject({ "exception.type": "RangeError", "error.record.id": expect.any(String) });
    expect(records[0]?.spanContext?.traceId).toBe(span?.spanContext().traceId);
  });
});
