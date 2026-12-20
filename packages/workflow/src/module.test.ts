/**
 * The tests of the module: the schemas from the table, the catalog of a call, `workflow.create` and `workflow.check`, and
 * the rules for the table of a host.
 */

import { describe, expect, it, vi } from "vitest";
import * as z from "zod";
import { applyOperation, checkWorkflow, newGeneralWorkflow, OPERATIONS, proceduresOfCatalog, type Operation, type OperationResult, type OperationSpec } from "@mark1russell7/workflow";
import { createRegistry, defineModule, defineProcedure, describeRegistry, invokePath, outputValue, PROCEDURE_REGISTRY, ProcedureRegistry, PURE_EFFECTS } from "@procedures/client";
import { ACCEPTED, CATALOG, DOC, OPERATION_IDS } from "../test/fixtures.js";
import * as root from "./index.js";
import { catalogOfCall, createWorkflowModule, createWorkflowProcedures } from "./module.js";
import type { WorkflowCheckOutput, WorkflowCreateOutput } from "./types.js";

const registry = createRegistry(createWorkflowModule({ catalog: CATALOG }));
const call = async <T>(name: string, input: unknown, host: ProcedureRegistry = registry, options: object = {}): Promise<T> =>
  (await outputValue(await invokePath(["workflow", name], input, { registry: host, ...options }))) as T;

/** A module with one procedure that a step can call. */
const greetModule = defineModule("greet", [
  defineProcedure({ path: ["greet", "hello"], input: z.object({ name: z.string() }), output: z.object({ text: z.string() }), metadata: { effects: PURE_EFFECTS }, handler: async () => ({ text: "hello" }) }),
]);

describe("the schemas of the procedures", () => {
  it("takes the description, the fields and the needed fields of each operation from the table", () => {
    const entries = new Map(describeRegistry(registry).procedures.map((entry) => [entry.key, entry]));
    for (const id of OPERATION_IDS) {
      const spec = OPERATIONS[id].input as { readonly properties: object; readonly required: readonly string[] };
      const entry = entries.get(`workflow.${id}`);
      expect(entry?.description, id).toBe(OPERATIONS[id].summary);
      expect(Object.keys((entry?.input?.["properties"] ?? {}) as object), id).toEqual(["doc", ...Object.keys(spec.properties)]);
      expect(entry?.input?.["required"], id).toEqual(["doc", ...spec.required]);
      expect(entry?.input?.["additionalProperties"], id).toBe(false);
      expect(entry?.output, id).toBeDefined();
      expect(entry?.effects?.writes, id).toEqual([]);
    }
  });

  it("gives each input field a description: the text of the table, the text of FIELD_DESCRIPTIONS, or a text from its name", () => {
    const entries = new Map(describeRegistry(registry).procedures.map((entry) => [entry.key, entry]));
    for (const id of OPERATION_IDS) {
      const properties = (entries.get(`workflow.${id}`)?.input?.["properties"] ?? {}) as Record<string, { readonly description?: string }>;
      for (const [name, field] of Object.entries(properties)) expect(field.description, `${id}.${name}`).toMatch(/\S/);
    }
    const host = new Map(
      describeRegistry(createRegistry(createWorkflowModule({ catalog: CATALOG, operations: { keep: { summary: "This operation is a test.", input: { type: "object", properties: { job: { type: "string" }, color: { type: "string" }, size: { type: "integer", description: "The size" } } }, apply: (doc) => ({ ok: true, doc }) } } }))).procedures.map((entry) => [entry.key, entry]),
    );
    const fields = host.get("workflow.keep")?.input?.["properties"] as Record<string, { readonly description?: string }>;
    expect(fields["job"]?.description).toBe(root.FIELD_DESCRIPTIONS["job"]);
    expect(fields["color"]?.description).toBe("The input field color of the operation");
    expect(fields["size"]?.description).toBe("The size");
  });

  it("gives each field of an input and of an object output a text, because an MCP host shows it to a model", () => {
    for (const entry of describeRegistry(registry).procedures) {
      for (const schema of [entry.input, entry.output]) {
        const properties = (schema?.["properties"] ?? {}) as Record<string, { readonly description?: string }>;
        for (const [name, field] of Object.entries(properties)) expect(field.description, `${entry.key}.${name}`).toBeTruthy();
      }
    }
  });

  it("refuses an input that does not fit the schema of the table", async () => {
    await expect(call("addJob", { doc: DOC, color: "red" })).rejects.toThrow();
    await expect(call("setNeed", { doc: DOC, job: "test", need: "main", on: "yes" })).rejects.toThrow();
    await expect(call("removeStep", { doc: DOC, job: "main", index: -1 })).rejects.toThrow();
    await expect(call("removeJob", { job: "main" })).rejects.toThrow();
  });

  it("gives a refusal of an operation as an answer with its reason", async () => {
    expect(await call("removeJob", { doc: DOC, job: "none" })).toEqual({ ok: false, why: "The workflow has no job none." });
  });
});

describe("the catalog of a call", () => {
  it("is the registry of the call by default, with only the procedures that the host exposes", async () => {
    const host = createRegistry(greetModule, createWorkflowModule());
    const input = { doc: DOC, job: "main", procedure: "greet.hello" };
    const result = await call<OperationResult>("addProcedureStep", input, host);
    expect(result).toEqual(applyOperation(DOC, { op: "addProcedureStep", job: "main", procedure: "greet.hello" }, { catalog: await catalogOfCall({ registry: host } as never) }));
    expect(result.ok).toBe(true);
    const hidden = await catalogOfCall({ registry: host, expose: (path: readonly string[]) => path[0] !== "greet" } as never);
    expect(hidden.entries.map((entry) => entry.key)).not.toContain("greet.hello");
    expect(hidden.entries.map((entry) => entry.key)).toContain("workflow.addJob");
  });

  it("is the global registry for a call with no registry", async () => {
    expect((await catalogOfCall()).entries).toHaveLength(PROCEDURE_REGISTRY.getAll().length);
  });

  it("loads a lazy registry first", async () => {
    const loadAll = vi.fn(async () => undefined);
    await catalogOfCall({ registry: { lazy: true, loadAll, getAll: () => [] } } as never);
    expect(loadAll).toHaveBeenCalledTimes(1);
  });

  it("comes from the host only for an operation that reads it", async () => {
    const catalog = vi.fn(async () => CATALOG);
    const host = createRegistry(createWorkflowModule({ catalog }));
    const readers: string[] = [];
    for (const id of OPERATION_IDS) {
      catalog.mockClear();
      const { op: _op, ...fields } = ACCEPTED[id];
      await call(id, { doc: DOC, ...fields }, host);
      if (catalog.mock.calls.length > 0) readers.push(id);
      expect(catalog.mock.calls.length, id).toBeLessThanOrEqual(1);
    }
    expect(readers).toEqual(["addProcedureStep", "takeOutput"]);
  });
});

describe("workflow.create and workflow.check", () => {
  it("creates the new workflow of the builder", async () => {
    expect(await call<WorkflowCreateOutput>("create", {})).toEqual({ ok: true, doc: newGeneralWorkflow(CATALOG) });
  });

  it("gives the issues of checkWorkflow, with the procedures of the catalog", async () => {
    const good = await call<WorkflowCheckOutput>("check", { doc: DOC });
    const issues = checkWorkflow(DOC, { procedures: proceduresOfCatalog(CATALOG) });
    expect(good).toEqual({ ok: issues.every((issue) => issue.level !== "error"), issues });

    const changed = (operation: Operation): unknown => {
      const result = applyOperation(DOC, operation);
      if (!result.ok) throw new Error(result.why);
      return result.doc;
    };
    // A procedure that the catalog does not have is a warning: the workflow can run on a host that has it
    const unknown = await call<WorkflowCheckOutput>("check", { doc: changed({ op: "addStep", job: "main", step: { type: "step", value: { id: "x", do: { type: ["procedure", "none", "such"], value: {} } } } }) });
    expect(unknown.ok).toBe(true);
    expect(unknown.issues.map((issue) => `${issue.level} ${issue.code}`)).toContain("warning procedure-unknown");
    // A need of a job that does not exist is an error
    const bad = await call<WorkflowCheckOutput>("check", { doc: changed({ op: "set", at: ["value", "jobs", "main", "value", "needs"], value: ["none"] }) });
    expect(bad.ok).toBe(false);
    expect(bad.issues.filter((issue) => issue.level === "error")).toMatchObject([{ code: "needs-unknown", at: ["value", "jobs", "main", "value", "needs", 0] }]);
    expect((await call<WorkflowCheckOutput>("check", { doc: 3 })).issues.map((issue) => issue.code)).toEqual(["workflow-form"]);
  });

  it("uses the check options of the host", async () => {
    const host = createRegistry(createWorkflowModule({ catalog: CATALOG, check: { starts: [], unknownStart: "error" } }));
    const codes = (result: WorkflowCheckOutput) => result.issues.map((issue) => `${issue.level} ${issue.code}`);
    const expected = checkWorkflow(DOC, { procedures: proceduresOfCatalog(CATALOG), starts: [], unknownStart: "error" }).map((issue) => `${issue.level} ${issue.code}`);
    expect(codes(await call("check", { doc: DOC }, host))).toEqual(expected);
    expect(expected).not.toEqual(codes(await call("check", { doc: DOC })));
  });

  it("builds a workflow with calls only, and the check finds no error", async () => {
    let { doc } = await call<WorkflowCreateOutput>("create", {});
    const apply = async (name: string, fields: object) => {
      const result = await call<OperationResult>(name, { doc, ...fields });
      if (!result.ok) throw new Error(`${name}: ${result.why}`);
      doc = result.doc;
      return result.created;
    };
    await apply("setName", { name: "Nightly" });
    expect(await apply("addJob", { base: "test" })).toBe("test");
    await apply("addProcedureStep", { job: "test", procedure: "shell.exec" });
    await apply("set", { at: ["value", "jobs", "main", "value", "steps", 0, "value", "do", "value", "url"], value: "https://example.org/a.git" });
    await apply("takeOutput", { at: ["value", "jobs", "test", "value", "steps", 0, "value", "do", "value", "command"], label: "needs.main.outputs.folder" });
    const checked = await call<WorkflowCheckOutput>("check", { doc });
    expect(checked.issues.filter((issue) => issue.level === "error")).toEqual([]);
    expect(checked.ok).toBe(true);
  });
});

describe("the table of a host", () => {
  const spec = (properties: object): OperationSpec => ({ summary: "This operation is a test.", input: { type: "object", properties, required: [], additionalProperties: false }, apply: (doc) => ({ ok: true, doc }) });

  it("gives a procedure for each operation of the table", async () => {
    const host = createRegistry(createWorkflowModule({ catalog: CATALOG, operations: { ...OPERATIONS, keep: spec({}) } }));
    expect(await call("keep", { doc: DOC }, host)).toEqual({ ok: true, doc: DOC });
  });

  it("keeps the text of a field from the table, and gives a field with no known text a text from its name", () => {
    const changed = { ...OPERATIONS, removeJob: { ...OPERATIONS.removeJob, input: { ...OPERATIONS.removeJob.input, properties: { job: { type: "string", description: "The text of the table" }, force: { type: "boolean" } } } }, keep: spec({ note: { type: "string" } }) };
    const entries = new Map(describeRegistry(createRegistry(createWorkflowModule({ operations: changed }))).procedures.map((entry) => [entry.key, entry.input?.["properties"] as Record<string, object>]));
    expect(entries.get("workflow.removeJob")?.["job"]).toMatchObject({ description: "The text of the table" });
    expect(entries.get("workflow.removeJob")?.["force"]).toMatchObject({ description: "The input field force of the operation" });
    expect(entries.get("workflow.keep")?.["note"]).toMatchObject({ description: "The input field note of the operation" });
  });

  it("keeps the schema of a field that is not an object, because JSON Schema permits a boolean schema", () => {
    const schema = root.operationInputSchema("keep", spec({ any: true }));
    expect((schema["properties"] as Record<string, unknown>)["any"]).toBe(true);
  });

  it("refuses an id or a field that the package owns", () => {
    for (const id of ["create", "outputChoices", "check"]) expect(() => createWorkflowProcedures({ operations: { [id]: spec({}) } })).toThrow(`the operation ${id}`);
    for (const field of root.RESERVED_FIELDS) expect(() => createWorkflowProcedures({ operations: { keep: spec({ [field]: {} }) } })).toThrow(`the input field ${field}`);
  });
});

describe("registration", () => {
  it("registers nothing on an import of the root, and registers the procedures on an import of ./register", async () => {
    const paths = createWorkflowProcedures().map((procedure) => procedure.path);
    for (const path of paths) expect(PROCEDURE_REGISTRY.get(path)).toBeUndefined();
    const own = new ProcedureRegistry();
    root.registerWorkflowProcedures(own);
    for (const path of paths) expect(own.get(path)).toBeDefined();
    await import("./register.js");
    for (const path of paths) expect(PROCEDURE_REGISTRY.get(path)).toBeDefined();
  });
});
