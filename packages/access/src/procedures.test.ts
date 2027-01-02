// The procedures access.pipeline.*, access.model.diff and access.flow.check, called through a registry.
import { createRegistry, invokePath, outputValue, PROCEDURE_REGISTRY, type ProcedurePath } from "@procedures/client";
import { describe, expect, it } from "vitest";
import { accessModule } from "./module.js";
import * as root from "./index.js";
import "./register.js";
import { INPUT_LIMITS } from "./schemas.js";
import { MODEL_DECISIONS_MAX, MOVE_REFUSED, type FlowCheckOutput, type ModelDiffOutput, type PipelineCheckOutput, type PipelinePlanOutput } from "./procedures.js";
import type { MoveDecision, Pipeline, Workspace, WorkspaceModel } from "./workspaces/index.js";

const registry = createRegistry(accessModule);
const call = async <T>(name: string, input: unknown, group = "pipeline"): Promise<T> => {
  const path: ProcedurePath = ["access", group, name];
  return (await outputValue(await invokePath(path, input, { registry }), path)) as T;
};

const space = (id: string, owner: string, share: number): Workspace => ({ id, title: id, members: [{ person: owner, role: "owner" }], budget: { share } });

/** A made-up model: Ada does the research, Ben the product, and a join moves the work from the first stage into the second. */
const BEFORE: WorkspaceModel = {
  people: [
    { id: "ada", title: "Ada", identities: ["ada"] },
    { id: "ben", title: "Ben", identities: ["ben"] },
  ],
  workspaces: [space("research", "ada", 50), space("product", "ben", 50), space("vault", "ada", 0)],
  grants: [],
  labels: { rules: [], fallback: "vault" },
};
const MODEL: WorkspaceModel = {
  ...BEFORE,
  workspaces: [...BEFORE.workspaces, space("research-to-product", "ada", 0)],
  grants: [
    { from: "research-to-product", to: "research", access: ["read"] },
    { from: "research-to-product", to: "product", access: ["write"] },
  ],
};
const PIPELINE: Pipeline = { id: "launch", title: "Launch", stages: [{ workspace: "research" }, { workspace: "product" }], moves: [{ from: "research", to: "product", via: "research-to-product" }] };
const WIDENS = { level: "note", code: "widens", subject: "research>product", text: `move "research>product": it shows the data of "research" to ben, who read "product" but not "research". Decide if they can read it.` };

describe("the procedures of a pipeline", () => {
  it("are in the module and, after the import of the register entry, in the global registry", () => {
    expect(accessModule.procedures.map((procedure) => procedure.path.join("."))).toEqual(["access.pipeline.check", "access.pipeline.plan", "access.pipeline.move", "access.model.diff", "access.flow.check"]);
    for (const procedure of accessModule.procedures) expect(PROCEDURE_REGISTRY.get(procedure.path)?.path).toEqual(procedure.path);
  });

  it("check gives the problems of the model, the findings of the pipeline and a row for each move", async () => {
    const output = await call<PipelineCheckOutput>("check", { model: MODEL, pipeline: PIPELINE });
    expect(output.modelProblems).toEqual([]);
    expect(output.findings).toEqual([WIDENS]);
    expect(output.rows.map((row) => [row.move.via, row.flow.ok, row.widens, row.back])).toEqual([["research-to-product", true, ["ben"], false]]);
  });

  it("check keeps a custom role of the model, so a member with it is not refused and the role is not dropped", async () => {
    const withRole: WorkspaceModel = {
      ...MODEL,
      memberRoles: [{ id: "editor", title: "Editor", rights: ["read", "write"] }],
      workspaces: MODEL.workspaces.map((workspace) => (workspace.id === "research" ? { ...workspace, members: [...workspace.members, { person: "ben", role: "editor" }] } : workspace)),
    };
    const output = await call<PipelineCheckOutput>("check", { model: withRole, pipeline: PIPELINE });
    expect(output.modelProblems).toEqual([]);
    // A custom role that the model does not name is a problem of the model: the schema does not hide it
    const unknown = { ...withRole, memberRoles: [] };
    expect((await call<PipelineCheckOutput>("check", { model: unknown, pipeline: PIPELINE })).modelProblems.length).toBeGreaterThan(0);
  });

  it("plan gives the missing join and its grants, and the checks of the model with them, and changes no data", async () => {
    const output = await call<PipelinePlanOutput>("plan", { model: BEFORE, pipeline: PIPELINE, members: [{ person: "ada", role: "owner" }] });
    expect(output.plan.workspaces).toEqual([{ id: "research-to-product", title: "research to product", members: [{ person: "ada", role: "owner" }], budget: { share: 0 } }]);
    expect(output.plan.grants.map((grant) => `${grant.from} ${grant.to} ${grant.access.join("+")}`)).toEqual(["research-to-product research read", "research-to-product product write"]);
    expect(output.model.workspaces.map((workspace) => workspace.id)).toEqual(["research", "product", "vault", "research-to-product"]);
    expect(output.modelProblems).toEqual([]);
    expect(output.findings).toEqual([WIDENS]);
    expect(BEFORE.grants).toEqual([]);
  });

  it("move lets the join move a record of the source stage into the next stage", async () => {
    const decision = await call<MoveDecision>("move", { model: MODEL, pipeline: PIPELINE, from: "research", to: "product", labels: ["research"] });
    expect(decision).toMatchObject({ ok: true, via: "research-to-product", labels: ["product"], widens: ["ben"] });
    expect(decision.why).toBe(`The join "research-to-product" reads "research" and writes "product".`);
  });

  it("move refuses with an error by default, so the run stops before it writes", async () => {
    const why = `The record is not of the stage "research": its labels are product.`;
    await expect(call("move", { model: MODEL, pipeline: PIPELINE, from: "research", to: "product", labels: ["product"] })).rejects.toMatchObject({ code: MOVE_REFUSED, message: why });
    const decision = await call<MoveDecision>("move", { model: MODEL, pipeline: PIPELINE, from: "research", to: "product", labels: ["product"], require: false });
    expect(decision).toMatchObject({ ok: false, why, labels: [], widens: [] });
  });

  it("move refuses each move on a model or a pipeline with a problem, and names each problem", async () => {
    const bad: WorkspaceModel = { ...MODEL, workspaces: [space("research", "ada", 40), ...MODEL.workspaces.slice(1)] };
    const decision = await call<MoveDecision>("move", { model: bad, pipeline: { ...PIPELINE, id: "Bad id" }, from: "research", to: "product", labels: ["research"], require: false });
    expect(decision).toEqual({
      ok: false,
      why: `No move runs on a model or a pipeline with a problem. The shares add up to 90, not 100. Change the shares. pipeline "Bad id": the id must be small letters, digits and "-", 1 to 40 characters.`,
      labels: [],
      widens: [],
    });
    await expect(call("move", { model: bad, pipeline: PIPELINE, from: "research", to: "product", labels: ["research"] })).rejects.toMatchObject({ code: MOVE_REFUSED });
  });

  it("refuses an input that is not a model", async () => {
    await expect(call("move", { model: { people: [] }, pipeline: PIPELINE, from: "research", to: "product", labels: ["research"] })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });
});

describe("the limits of an input", () => {
  it("refuses a model with too many entries in one list, before the check of the model", async () => {
    const people = Array.from({ length: INPUT_LIMITS.people + 1 }, (_, at) => ({ id: `p${at}`, title: "P", identities: [] }));
    await expect(call("check", { model: { ...MODEL, people }, pipeline: PIPELINE })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    const moves = Array.from({ length: INPUT_LIMITS.moves + 1 }, () => PIPELINE.moves[0]);
    await expect(call("check", { model: MODEL, pipeline: { ...PIPELINE, moves } })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    const one = { workspace: "research", why: "x", when: { type: "doc" } };
    const many = { workspace: "research", why: "x", when: { type: "doc", folder: Array.from({ length: INPUT_LIMITS.patterns }, () => "a") } };
    const rules = (...list: object[]) => ({ model: { ...MODEL, labels: { ...MODEL.labels, rules: list } }, pipeline: PIPELINE });
    expect((await call<PipelineCheckOutput>("check", rules(one))).modelProblems).toEqual([]);
    await expect(call("check", rules(many))).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    const labels = Array.from({ length: INPUT_LIMITS.labels + 1 }, () => "research");
    await expect(call("move", { model: MODEL, pipeline: PIPELINE, from: "research", to: "product", labels })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });
});

describe("the package root", () => {
  it("gives the codes and the limits of the procedures, so that a caller copies no text", () => {
    expect(root.MOVE_REFUSED).toBe(MOVE_REFUSED);
    expect(root.MODEL_DECISIONS_MAX).toBe(MODEL_DECISIONS_MAX);
  });
});

describe("access.model.diff", () => {
  const withGrant: WorkspaceModel = { ...MODEL, grants: [...MODEL.grants, { from: "vault", to: "product", access: ["read"] }] };

  it("gives each decision that a new grant changes, and no change for a model of another form with the same rights", async () => {
    const output = await call<ModelDiffOutput>("diff", { before: MODEL, after: withGrant }, "model");
    expect(output.same).toBe(false);
    expect(output.changes).toEqual([
      { decision: "move as vault: product to vault", before: false, after: true },
      { decision: "workspace vault: read in product", before: false, after: true },
    ]);
    // 2 people and 2 probes on 4 workspaces with 4 rights, 4 workspaces on 4 with 4 rights, and 4 x 4 x 4 moves.
    expect(output.decisions).toEqual({ before: 192, after: 192 });
    const renamed = { ...MODEL, workspaces: MODEL.workspaces.map((workspace) => ({ ...workspace, title: `The ${workspace.title}` })) };
    expect(await call<ModelDiffOutput>("diff", { before: MODEL, after: renamed }, "model")).toMatchObject({ same: true, changes: [] });
  });

  it("refuses a model with a problem and a model with too many decisions, so no answer comes from a bad base", async () => {
    const bad = { ...MODEL, grants: [{ from: "nowhere", to: "product", access: ["read"] }] };
    await expect(call("diff", { before: MODEL, after: bad }, "model")).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    // The count comes before the check of the model, so a large model with a problem gives the line of the count
    const wide = { ...bad, workspaces: [...BEFORE.workspaces, ...Array.from({ length: 200 }, (_, at) => space(`wide-${at}`, "ada", 0))] };
    await expect(call("diff", { before: MODEL, after: wide }, "model")).rejects.toMatchObject({ message: expect.stringContaining("decisions") });
    const large: WorkspaceModel = { ...BEFORE, workspaces: [...BEFORE.workspaces, ...Array.from({ length: Math.ceil(Math.cbrt(MODEL_DECISIONS_MAX)) }, (_, at) => space(`space-${at}`, "ada", 0))] };
    await expect(call("diff", { before: MODEL, after: large }, "model")).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });
});

describe("access.flow.check", () => {
  it("gives each workspace that can move the data, and the people who then see more", async () => {
    const output = await call<FlowCheckOutput>("check", { model: MODEL, from: "research", to: "product" }, "flow");
    expect(output).toMatchObject({ ok: true, paths: [{ ok: true, via: "research-to-product" }], widens: ["ben"] });
    expect(await call<FlowCheckOutput>("check", { model: MODEL, from: "product", to: "research" }, "flow")).toEqual({ ok: false, paths: [], widens: ["ada"] });
  });

  it("refuses a workspace that is not in the model, and names it", async () => {
    for (const input of [{ from: "gone", to: "product" }, { from: "research", to: "gone" }, { from: "research", to: "product", via: "gone" }]) {
      await expect(call("check", { model: MODEL, ...input }, "flow")).rejects.toMatchObject({ code: "VALIDATION_ERROR", message: expect.stringContaining('"gone" is not a workspace of the model') });
    }
  });

  it("gives the reason when the named workspace cannot move the data", async () => {
    const output = await call<FlowCheckOutput>("check", { model: MODEL, from: "research", to: "product", via: "vault" }, "flow");
    expect(output.ok).toBe(false);
    expect(output.paths.map((path) => [path.via, path.read.why])).toEqual([["vault", `"vault" has no grant in "research".`]]);
  });
});
