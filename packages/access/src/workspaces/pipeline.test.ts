// Pipelines of workspaces: the findings, the table, the move of one record, and the plan of the workspaces and grants.
import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  canAccess,
  canFlow,
  modelProblems,
  moveKey,
  PIPELINE_NOTES,
  PIPELINE_PROBLEMS,
  pipelineFindings,
  pipelineMove,
  pipelinePlan,
  pipelineTable,
  withPipelinePlan,
  type Grant,
  type GrantAccess,
  type Pipeline,
  type PipelineMove,
  type Workspace,
  type WorkspaceModel,
} from "./index.js";

const space = (id: string, owner: string, extra: Partial<Workspace> = {}): Workspace => ({ id, title: id, members: [{ person: owner, role: "owner" }], budget: { share: 0 }, ...extra });
const grant = (from: string, to: string, ...access: GrantAccess[]): Grant => ({ from, to, access });

/**
 * A made-up model of a pipeline in four stages and a sub-stage. Ada does the research, Ben the product and the marketing,
 * and Cy the pre-sales. The first move runs in a child of the canonical join of its two stages. The others run in narrow joins.
 */
const MODEL: WorkspaceModel = {
  people: [
    { id: "ada", title: "Ada", identities: ["ada"] },
    { id: "ben", title: "Ben", identities: ["ben"] },
    { id: "cy", title: "Cy", identities: ["cy"] },
  ],
  workspaces: [
    space("research", "ada", { budget: { share: 25 } }),
    space("product", "ada", { members: [{ person: "ada", role: "owner" }, { person: "ben", role: "member" }], budget: { share: 25 } }),
    space("marketing", "ben", { budget: { share: 25 } }),
    space("sales", "ben", { members: [{ person: "ben", role: "owner" }, { person: "cy", role: "reader" }], budget: { share: 25 } }),
    space("pre-sales", "cy", { parent: "sales" }),
    space("vault", "ada"),
    space("research-product", "ada"),
    space("research-to-product", "ada", { parent: "research-product" }),
    space("product-to-marketing", "ben"),
    space("marketing-to-sales", "ben"),
  ],
  grants: [
    grant("research-product", "research", "read", "write"),
    grant("research-product", "product", "read", "write"),
    grant("research-to-product", "research", "read"),
    grant("research-to-product", "product", "write"),
    grant("product-to-marketing", "product", "read"),
    grant("product-to-marketing", "marketing", "write"),
    grant("marketing-to-sales", "marketing", "read"),
    grant("marketing-to-sales", "sales", "write"),
  ],
  labels: { rules: [], fallback: "vault" },
};

const PIPELINE: Pipeline = {
  id: "launch",
  title: "From research to sales",
  stages: [{ workspace: "research" }, { workspace: "product" }, { workspace: "marketing" }, { workspace: "sales" }, { workspace: "pre-sales", parent: "sales" }],
  moves: [
    { from: "research", to: "product", via: "research-to-product", parent: "research-product" },
    { from: "product", to: "marketing", via: "product-to-marketing" },
    { from: "marketing", to: "sales", via: "marketing-to-sales" },
  ],
};

const codes = (model: WorkspaceModel, pipeline: Pipeline): string[] => pipelineFindings(model, pipeline).map((finding) => `${finding.code} ${finding.subject}`);
const withMoves = (moves: readonly PipelineMove[], stages = PIPELINE.stages): Pipeline => ({ ...PIPELINE, stages, moves });

describe("the findings of a pipeline", () => {
  it("gives no problem for a good pipeline, and a note for each move that shows data to new people", () => {
    expect(modelProblems(MODEL)).toEqual([]);
    expect(pipelineFindings(MODEL, PIPELINE)).toEqual([
      { level: "note", code: "widens", subject: "research>product", text: `move "research>product": it shows the data of "research" to ben, who read "product" but not "research". Decide if they can read it.` },
      { level: "note", code: "widens", subject: "marketing>sales", text: `move "marketing>sales": it shows the data of "marketing" to cy, who read "sales" but not "marketing". Decide if they can read it.` },
    ]);
  });

  it("names each problem of the pipeline and of its stages by its code", () => {
    expect(codes(MODEL, { id: "Bad id", title: "x", stages: [], moves: [] })).toEqual(["pipeline-id Bad id", "no-stage Bad id"]);
    const stages = [{ workspace: "research" }, { workspace: "research" }, { workspace: "nowhere" }, { workspace: "product", parent: "product" }, { workspace: "marketing", parent: "elsewhere" }, { workspace: "pre-sales", parent: "research" }];
    expect(codes(MODEL, withMoves([], stages))).toEqual(["stage-twice research", "stage-missing nowhere", "stage-parent product", "stage-parent marketing", "stage-parent pre-sales", "stage-alone nowhere"]);
    expect(pipelineFindings(MODEL, withMoves([], stages)).find((finding) => finding.subject === "pre-sales")?.text).toBe(
      `stage "pre-sales": the workspace has the parent "sales", not "research". Give the workspace the parent of the stage.`,
    );
    expect(pipelineFindings(MODEL, withMoves([], [{ workspace: "research", parent: "product" }, { workspace: "product" }])).map((finding) => finding.text)).toEqual([
      `stage "research": the workspace has no parent, not "product". Give the workspace the parent of the stage.`,
    ]);
  });

  it("names each problem of a move by its code", () => {
    const moves: PipelineMove[] = [
      { from: "research", to: "nowhere", via: "research-to-product" },
      { from: "research", to: "research", via: "research-to-product" },
      { from: "product", to: "marketing", via: "sales" },
      { from: "marketing", to: "sales", via: "no-join" },
      { from: "product", to: "sales", via: "product-to-marketing" },
      { from: "product", to: "sales", via: "marketing-to-sales" },
    ];
    expect(codes(MODEL, withMoves(moves))).toEqual([
      "move-stage research>nowhere",
      "move-self research>research",
      "via-stage product>marketing",
      "via-missing marketing>sales",
      "no-flow product>sales",
      "move-twice product>sales",
      "via-wider product-to-marketing",
    ]);
    expect(pipelineFindings(MODEL, withMoves(moves)).find((finding) => finding.code === "no-flow")?.text).toBe(
      `move "product>sales": the join "product-to-marketing" cannot move data from "product" into "sales". "product-to-marketing" has no grant in "sales". Give the join a grant that reads the source and a grant that writes the target.`,
    );
  });

  it("gives no flow check for a move whose stage is not a workspace, as the missing stage is the problem", () => {
    const stages = [...PIPELINE.stages, { workspace: "nowhere" }];
    expect(codes(MODEL, withMoves([{ from: "nowhere", to: "sales", via: "marketing-to-sales" }], stages))).toEqual(["stage-missing nowhere", "stage-alone research", "stage-alone product", "stage-alone marketing"]);
  });

  it("notes a move back into an earlier stage, a join that reaches more than its moves, and a stage with no move", () => {
    const model: WorkspaceModel = { ...MODEL, grants: [...MODEL.grants, grant("product-to-marketing", "sales", "read"), grant("sales-to-product", "sales", "read"), grant("sales-to-product", "product", "write")], workspaces: [...MODEL.workspaces, space("sales-to-product", "ben")] };
    const pipeline = withMoves([...PIPELINE.moves.slice(1), { from: "sales", to: "product", via: "sales-to-product" }]);
    expect(codes(model, pipeline)).toEqual(["widens marketing>sales", "widens sales>product", "back-move sales>product", "via-wider product-to-marketing", "stage-alone research"]);
    expect(pipelineFindings(model, pipeline).find((finding) => finding.code === "via-wider")?.text).toBe(
      `join "product-to-marketing": it also reaches sales, which no move of the pipeline needs. Remove those grants, or give the moves a narrow child join.`,
    );
  });

  it("gives no stage-alone note for a pipeline of one stage", () => {
    expect(codes(MODEL, withMoves([], [{ workspace: "research" }]))).toEqual([]);
  });

  it("keeps the codes of the problems and of the notes apart", () => {
    expect(PIPELINE_PROBLEMS.filter((code) => (PIPELINE_NOTES as readonly string[]).includes(code))).toEqual([]);
    expect(moveKey({ from: "a", to: "b" })).toBe("a>b");
  });
});

describe("the table of a pipeline", () => {
  it("gives the flow check, the new readers and the direction of each move", () => {
    const rows = pipelineTable(MODEL, withMoves([...PIPELINE.moves, { from: "sales", to: "nowhere", via: "marketing-to-sales" }]));
    expect(rows.map((row) => [moveKey(row.move), row.flow.ok, row.widens, row.back])).toEqual([
      ["research>product", true, ["ben"], false],
      ["product>marketing", true, [], false],
      ["marketing>sales", true, ["cy"], false],
      ["sales>nowhere", false, [], false],
    ]);
    expect(pipelineTable(MODEL, withMoves([{ from: "sales", to: "research", via: "marketing-to-sales" }]))[0]?.back).toBe(true);
  });
});

describe("the move of one record", () => {
  it("lets the join move a record of the source stage, and labels the new record with the target stage", () => {
    const decision = pipelineMove(MODEL, PIPELINE, "marketing", "sales", ["marketing"]);
    expect(decision).toEqual({ ok: true, why: `The join "marketing-to-sales" reads "marketing" and writes "sales".`, via: "marketing-to-sales", flow: canFlow(MODEL, "marketing-to-sales", "marketing", "sales"), labels: ["sales"], widens: ["cy"] });
  });

  it("refuses a move that the pipeline does not have", () => {
    expect(pipelineMove(MODEL, PIPELINE, "research", "sales", ["research"])).toEqual({ ok: false, why: `The pipeline "launch" has no move from "research" into "sales".`, labels: [], widens: [] });
  });

  it("refuses a move whose join is a stage", () => {
    const decision = pipelineMove(MODEL, withMoves([{ from: "product", to: "marketing", via: "sales" }]), "product", "marketing", ["product"]);
    expect(decision).toMatchObject({ ok: false, via: "sales", labels: [], widens: [] });
    expect(decision.why).toBe(`The join "sales" of the move is a stage of the pipeline, so no automation of the pipeline runs in it.`);
  });

  it("refuses a record that is not of the source stage", () => {
    expect(pipelineMove(MODEL, PIPELINE, "product", "marketing", []).why).toBe(`The record is not of the stage "product": its labels are none.`);
    expect(pipelineMove(MODEL, PIPELINE, "product", "marketing", ["sales"])).toMatchObject({ ok: false, via: "product-to-marketing", why: `The record is not of the stage "product": its labels are sales.` });
  });

  it("refuses a move whose join cannot read the source or write the target, and names each missing grant", () => {
    const model: WorkspaceModel = { ...MODEL, grants: MODEL.grants.filter((one) => one.from !== "product-to-marketing") };
    const decision = pipelineMove(model, PIPELINE, "product", "marketing", ["product"]);
    expect(decision.ok).toBe(false);
    expect(decision.flow?.ok).toBe(false);
    expect(decision.why).toBe(`The join "product-to-marketing" cannot move data from "product" into "marketing". "product-to-marketing" has no grant in "product". "product-to-marketing" has no grant in "marketing".`);
  });

  it("refuses a record with a second label that the join does not read (the intersection rule)", () => {
    const decision = pipelineMove(MODEL, PIPELINE, "product", "marketing", ["product", "vault", "product"]);
    expect(decision).toMatchObject({ ok: false, via: "product-to-marketing", labels: [], widens: [] });
    expect(decision.flow?.ok).toBe(true);
    expect(decision.why).toBe(`The join "product-to-marketing" does not read vault, so it cannot read the record.`);
  });

  it("names as new readers each reader of the target who does not read each label of the record", () => {
    const model: WorkspaceModel = { ...MODEL, grants: [...MODEL.grants, grant("product-to-marketing", "research", "read")] };
    expect(pipelineMove(model, PIPELINE, "product", "marketing", ["product", "research"]).widens).toEqual(["ben"]);
  });
});

describe("the parent of a move", () => {
  it("gives a note when the parent is not in the model, is not the parent of the join, or the join has none", () => {
    const first = PIPELINE.moves[0] as PipelineMove;
    const notes = (parent: string, via = first.via) => pipelineFindings(MODEL, withMoves([{ ...first, via, parent }])).filter((finding) => finding.code === "move-parent");
    expect(PIPELINE_NOTES).toContain("move-parent");
    expect(notes("research-product")).toEqual([]);
    expect(notes("gone").map((finding) => finding.text)).toEqual([expect.stringContaining('the parent "gone" is not a workspace')]);
    expect(notes("product").map((finding) => finding.text)).toEqual([expect.stringContaining('has the parent "research-product", not "product"')]);
    expect(notes("product", "research-product").map((finding) => finding.text)).toEqual([expect.stringContaining('the join "research-product" has no parent')]);
  });
});

describe("the plan for a model that has joins", () => {
  const MEMBERS = [{ person: "ada", role: "owner" }] as const;
  const stages = [{ workspace: "research" }, { workspace: "product" }];
  const base: WorkspaceModel = { ...MODEL, workspaces: MODEL.workspaces.filter((one) => !one.id.includes("-") || one.id === "pre-sales"), grants: [] };

  it("gives an old join its parent, so that the sides keep one top-level join", () => {
    const old: WorkspaceModel = { ...base, workspaces: [...base.workspaces, space("old-join", "ada")], grants: [grant("old-join", "research", "read"), grant("old-join", "product", "write")] };
    expect(modelProblems(old)).toEqual([]);
    const pipeline: Pipeline = { id: "p", title: "P", stages, moves: [{ from: "research", to: "product", via: "old-join", parent: "both" }] };
    const plan = pipelinePlan(old, pipeline, { members: MEMBERS });
    expect(plan.parents).toEqual([{ workspace: "old-join", parent: "both" }]);
    const next = withPipelinePlan(old, plan);
    expect(modelProblems(next)).toEqual([]);
    expect(codes(next, pipeline).filter((code) => code.startsWith("move-parent"))).toEqual([]);
    expect(pipelinePlan(next, pipeline, { members: MEMBERS })).toEqual({ workspaces: [], grants: [] });
  });

  it("nests a new join under an old join of the same sides, and gives the old join the access", () => {
    const old: WorkspaceModel = { ...base, workspaces: [...base.workspaces, space("a-join", "ada")], grants: [grant("a-join", "research", "read"), grant("a-join", "product", "read")] };
    expect(modelProblems(old)).toEqual([]);
    const pipeline: Pipeline = { id: "p", title: "P", stages, moves: [{ from: "research", to: "product", via: "new-join" }] };
    const next = withPipelinePlan(old, pipelinePlan(old, pipeline, { members: MEMBERS }));
    expect(modelProblems(next)).toEqual([]);
    expect(canFlow(next, "new-join", "research", "product").ok).toBe(true);
  });

  it("gives the parents of an old join the access that the join gets", () => {
    const old: WorkspaceModel = {
      ...base,
      workspaces: [...base.workspaces, space("top", "ada"), space("child", "ada", { parent: "top" })],
      grants: [grant("top", "research", "read"), grant("top", "product", "read"), grant("child", "research", "read")],
    };
    expect(modelProblems(old)).toEqual([]);
    const pipeline: Pipeline = { id: "p", title: "P", stages, moves: [{ from: "research", to: "product", via: "child" }] };
    const next = withPipelinePlan(old, pipelinePlan(old, pipeline, { members: MEMBERS }));
    expect(modelProblems(next)).toEqual([]);
    expect(canAccess(next, "top", "write", "product").ok).toBe(true);
  });

  it("keeps a good model good, and lets each move flow, for random old joins and random moves", () => {
    const sides = ["research", "product", "marketing", "sales"] as const;
    const joins = ["j1", "j2", "j3"] as const;
    const accesses = fc.subarray(["read", "write"] as GrantAccess[], { minLength: 1 });
    const grants = fc.uniqueArray(fc.record({ from: fc.constantFrom(...joins), to: fc.constantFrom(...sides), access: accesses }), { maxLength: 9, selector: (one) => `${one.from} ${one.to}` });
    const parents = fc.record({ j2: fc.constantFrom(undefined, "j1"), j3: fc.constantFrom(undefined, "j1", "j2") });
    const moves = fc.array(
      fc.record({ from: fc.constantFrom(...sides), to: fc.constantFrom(...sides), via: fc.constantFrom(...joins, "n1", "n2"), parent: fc.constantFrom(undefined, ...joins, "n3") }),
      { minLength: 1, maxLength: 4 },
    );
    let good = 0;
    fc.assert(
      fc.property(grants, parents, moves, (list, up, some) => {
        const nest = (id: string, parent: string | undefined): Workspace => space(id, "ada", parent === undefined ? {} : { parent });
        const old: WorkspaceModel = { ...base, workspaces: [...base.workspaces, nest("j1", undefined), nest("j2", up.j2), nest("j3", up.j3)], grants: list };
        const pipeline: Pipeline = { id: "p", title: "P", stages: sides.map((workspace) => ({ workspace })), moves: some.map(({ parent, ...move }) => ({ ...move, ...(parent === undefined ? {} : { parent }) })) };
        if (modelProblems(old).length > 0 || pipelineFindings(old, pipeline).some((finding) => finding.code.startsWith("move-") && finding.level === "problem" && !finding.code.includes("missing"))) return;
        good += 1;
        const next = withPipelinePlan(old, pipelinePlan(old, pipeline, { members: MEMBERS }));
        expect(modelProblems(next)).toEqual([]);
        for (const move of pipeline.moves) if (move.from !== move.to) expect(canFlow(next, move.via, move.from, move.to).ok).toBe(true);
      }),
      { seed: seedOf("access pipeline plan keeps a good model"), numRuns: 1000 },
    );
    expect(good).toBeGreaterThan(50);
  });
});

describe("the plan of a pipeline", () => {
  /** The model before the pipeline: two of the stages, the vault, and a join of today with only a read grant. */
  const BEFORE: WorkspaceModel = {
    people: MODEL.people,
    workspaces: [space("research", "ada", { budget: { share: 50 } }), space("product", "ada", { budget: { share: 50 } }), space("vault", "ada"), space("product-to-marketing", "ben")],
    grants: [{ from: "product-to-marketing", to: "product", access: ["read"], why: "A join of today." }, grant("product-to-marketing", "research", "read", "write")],
    labels: { rules: [], fallback: "vault" },
  };
  const MEMBERS = [{ person: "ada", role: "owner" }, { person: "ben", role: "member" }] as const;

  it("adds each missing stage and join with the members of the caller and a share of 0, and each grant that a join needs", () => {
    const plan = pipelinePlan(BEFORE, PIPELINE, { members: MEMBERS });
    expect(plan.workspaces.map((one) => [one.id, one.title, one.parent, one.budget.share])).toEqual([
      ["marketing", "marketing", undefined, 0],
      ["sales", "sales", undefined, 0],
      ["pre-sales", "pre-sales", "sales", 0],
      ["research-product", "research and product", undefined, 0],
      ["research-to-product", "research to product", "research-product", 0],
      ["marketing-to-sales", "marketing to sales", undefined, 0],
    ]);
    expect(plan.workspaces.every((one) => JSON.stringify(one.members) === JSON.stringify(MEMBERS))).toBe(true);
    expect(plan.grants.map((one) => `${one.from} ${one.to} ${one.access.join("+")}`)).toEqual([
      "research-to-product research read",
      "research-to-product product write",
      "research-product research read+write",
      "research-product product read+write",
      "product-to-marketing marketing write",
      "marketing-to-sales marketing read",
      "marketing-to-sales sales write",
    ]);
    expect(plan.grants.find((one) => one.from === "marketing-to-sales")?.why).toBe(`The moves of the pipeline "launch" through "marketing-to-sales".`);
  });

  it("gives a model with no problem and a pipeline with no problem, and then an empty plan", () => {
    const after = withPipelinePlan(BEFORE, pipelinePlan(BEFORE, PIPELINE, { members: MEMBERS }));
    expect(modelProblems(after)).toEqual([]);
    expect(pipelineFindings(after, PIPELINE).filter((finding) => finding.level === "problem")).toEqual([]);
    expect(pipelinePlan(after, PIPELINE, { members: MEMBERS })).toEqual({ workspaces: [], grants: [] });
    expect(after.grants.filter((one) => one.from === "product-to-marketing")).toEqual([{ from: "product-to-marketing", to: "product", access: ["read"], why: "A join of today." }, grant("product-to-marketing", "research", "read", "write"), { from: "product-to-marketing", to: "marketing", access: ["write"], why: `The moves of the pipeline "launch" through "product-to-marketing".` }]);
  });

  it("widens a grant of a pair that the model has, and keeps its access and its reason", () => {
    const pipeline = withMoves([{ from: "product", to: "research", via: "product-to-marketing" }], [{ workspace: "research" }, { workspace: "product" }]);
    const writeOnly: WorkspaceModel = { ...BEFORE, grants: [{ from: "product-to-marketing", to: "product", access: ["write"], why: "Old." }] };
    const plan = pipelinePlan(writeOnly, pipeline, { members: MEMBERS, budget: { share: 0, flex: 5 } });
    expect(plan).toEqual({
      workspaces: [],
      grants: [
        { from: "product-to-marketing", to: "product", access: ["read", "write"], why: "Old." },
        { from: "product-to-marketing", to: "research", access: ["write"], why: `The moves of the pipeline "launch" through "product-to-marketing".` },
      ],
    });
    expect(withPipelinePlan(writeOnly, plan).grants).toEqual(plan.grants);
  });

  it("uses the budget and the titles of the caller, and gives no grant from a workspace into itself", () => {
    const pipeline: Pipeline = { id: "loop", title: "Loop", stages: [{ workspace: "one", title: "One" }, { workspace: "two" }], moves: [{ from: "one", to: "two", via: "one", title: "Self" }, { from: "two", to: "one", via: "join", title: "Back", parent: "two" }] };
    const plan = pipelinePlan(BEFORE, pipeline, { members: MEMBERS, budget: { share: 0, flex: 10 } });
    expect(plan.workspaces.map((one) => [one.id, one.title, one.parent, one.budget.flex])).toEqual([
      ["one", "One", undefined, 10],
      ["two", "two", undefined, 10],
      ["join", "Back", "two", 10],
    ]);
    expect(plan.grants.map((one) => `${one.from} ${one.to} ${one.access.join("+")}`)).toEqual(["one two write", "join two read", "join one write", "two one read+write"]);
  });
});

describe("the laws of a pipeline", () => {
  const IDS = ["a", "b", "c", "d", "e", "f"] as const;
  const id = fc.constantFrom(...IDS);
  const access = fc.subarray<GrantAccess>(["read", "write"], { minLength: 1 });
  const workspace = fc
    .record({ id, members: fc.array(fc.record({ person: fc.constantFrom("p", "q"), role: fc.constantFrom("owner" as const, "member" as const, "reader" as const) }), { maxLength: 2 }), parent: fc.option(id, { nil: undefined }) })
    .map(({ id: workspaceId, members, parent }): Workspace => ({ id: workspaceId, title: workspaceId, members, budget: { share: 0 }, parent }));
  const models = fc.record({ workspaces: fc.array(workspace, { maxLength: 5 }), grants: fc.array(fc.record({ from: id, to: id, access }), { maxLength: 8 }) }).map(
    ({ workspaces, grants }): WorkspaceModel => ({
      people: [
        { id: "p", title: "P", identities: ["p"] },
        { id: "q", title: "Q", identities: ["q"] },
      ],
      workspaces,
      grants,
      labels: { rules: [], fallback: "a" },
    }),
  );
  const pipelines = fc
    .record({
      stages: fc.uniqueArray(fc.record({ workspace: id, parent: fc.option(id, { nil: undefined }) }), { selector: (stage) => stage.workspace, maxLength: 4 }),
      moves: fc.array(fc.record({ from: id, to: id, via: id, parent: fc.option(id, { nil: undefined }) }), { maxLength: 4 }),
    })
    .map(({ stages, moves }): Pipeline => ({ id: "flow", title: "Flow", stages, moves }));
  const labels = fc.array(id, { maxLength: 3 });

  it("moves a record only when the join reads the source, writes the target and reads each label", () => {
    fc.assert(
      fc.property(models, pipelines, id, id, labels, (model, pipeline, from, to, recordLabels) => {
        const decision = pipelineMove(model, pipeline, from, to, recordLabels);
        if (!decision.ok) return decision.labels.length === 0 && decision.widens.length === 0;
        const via = decision.via as string;
        return (
          canFlow(model, via, from, to).ok &&
          recordLabels.includes(from) &&
          recordLabels.every((label) => canAccess(model, via, "read", label).ok) &&
          !pipeline.stages.some((stage) => stage.workspace === via) &&
          JSON.stringify(decision.labels) === JSON.stringify([to])
        );
      }),
      { seed: seedOf("access pipeline move is sound"), numRuns: 400 },
    );
  });

  it("gives a plan after which each move flows, and after which the plan is empty", () => {
    fc.assert(
      fc.property(models, pipelines, (model, pipeline) => {
        const after = withPipelinePlan(model, pipelinePlan(model, pipeline, { members: [{ person: "p", role: "owner" }] }));
        const left = pipelineFindings(after, pipeline).filter((finding) => ["stage-missing", "via-missing", "no-flow"].includes(finding.code));
        const again = pipelinePlan(after, pipeline, { members: [{ person: "p", role: "owner" }] });
        return left.length === 0 && again.workspaces.length === 0 && again.grants.length === 0;
      }),
      { seed: seedOf("access pipeline plan is complete"), numRuns: 400 },
    );
  });

  it("gives the same findings for a model whose grants come in another order, when each pair has one grant", () => {
    fc.assert(
      fc.property(models, pipelines, (model, pipeline) => {
        const pairs = new Set<string>();
        const grants = model.grants.filter((one) => !pairs.has(`${one.from}>${one.to}`) && pairs.add(`${one.from}>${one.to}`) !== undefined);
        const sorted = (list: readonly { readonly code: string; readonly subject: string }[]): string[] => list.map((one) => `${one.code} ${one.subject}`).sort();
        const before = pipelineFindings({ ...model, grants }, pipeline);
        const after = pipelineFindings({ ...model, grants: [...grants].reverse() }, pipeline);
        return JSON.stringify(sorted(before)) === JSON.stringify(sorted(after));
      }),
      { seed: seedOf("access pipeline findings ignore grant order"), numRuns: 200 },
    );
  });
});
