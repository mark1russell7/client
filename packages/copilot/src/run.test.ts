// The run of a copilot session: the nodes and edges, the cut of the step text, the digest for the copilot, and the runs of the people.
// The questions, the tools and the secrets here are made up.
import { seedOf, seedsFrom } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { CopilotRun, CopilotRuns, nameOfKey, redactRunText, RUN_HEAD, RUN_STEPS_MAX, RUN_TOOLS_MAX, runDigest, stepText, type CopilotRunDocument, type Redactor } from "./run.js";

const SEEDS = seedsFrom(process.env["SEED"], [seedOf("copilot-run") | 0]);
const AT = "2026-12-19T10:00:00.000Z";
const TOKEN = `ghp_${"a1B2".repeat(9)}`;
/** The redactor of a host that also cuts its private addresses. */
const withAddresses: Redactor = (text) => redactRunText(text).replaceAll(/\b192\.168\.\d+\.\d+\b/g, "[address]");

/** This function checks the shape of a run document. Each parent and each end of an edge is a node, and each id is one node. */
function wellFormed(doc: CopilotRunDocument): void {
  const ids = doc.nodes.map((node) => node.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const node of doc.nodes) if (node.parent !== null) expect(ids).toContain(node.parent);
  for (const edge of doc.edges) expect([ids.includes(edge.from), ids.includes(edge.to)]).toEqual([true, true]);
}

describe("the run of a copilot session", () => {
  it("grows with each step and tool call, with an edge from each step to the next and from each tool call to the next", () => {
    const run = new CopilotRun("s1", AT);
    const seqs = [run.seq];
    const one = run.ask("What is open?", "trace-1", AT);
    seqs.push(run.seq);
    const search = run.tool(one, "search", { q: "roof" }, AT)!;
    seqs.push(run.seq);
    run.toolEnd(search, { result: "Two threads" }, AT);
    seqs.push(run.seq);
    const thread = run.tool(one, "thread", { id: "x" }, AT)!;
    run.toolEnd(thread, { error: "No such thread" }, AT);
    run.answer(one, "The roof ");
    run.answer(one, "leaks.");
    run.end(one, "done", AT);
    const two = run.ask("Why did the thread fail?", "trace-2", AT);
    seqs.push(run.seq);
    expect(seqs).toEqual([...seqs].sort((a, b) => a - b));
    expect(new Set(seqs).size).toBe(seqs.length);
    const doc = run.document();
    wellFormed(doc);
    expect(doc.nodes.map((node) => [node.id, node.kind, node.parent, node.state])).toEqual([
      ["session", "session", null, "running"],
      ["step-1", "step", "session", "done"],
      ["step-1.tool-1", "tool", "step-1", "done"],
      ["step-1.tool-2", "tool", "step-1", "failed"],
      ["step-2", "step", "session", "running"],
    ]);
    expect(doc.edges).toEqual([{ from: "step-1.tool-1", to: "step-1.tool-2" }, { from: "step-1", to: "step-2" }]);
    expect(doc.nodes[1]!.texts.map((text) => [text.label, text.text])).toEqual([["Question", "What is open?"], ["Answer", "The roof leaks."]]);
    expect(doc.nodes[3]!.texts.map((text) => [text.label, text.text])).toEqual([["Input", '{"id":"x"}'], ["Error", "No such thread"]]);
    expect(doc.nodes[1]!.trace).toBe("trace-1");
    expect(two).toBe(2);
  });

  it("ends the tool calls that run with the step, and a second end changes nothing", () => {
    const run = new CopilotRun("s1", AT);
    const n = run.ask("Q", null, AT);
    run.tool(n, "search", {}, AT);
    run.end(n, "failed", AT, "the session ended");
    const seq = run.seq;
    run.end(n, "done", AT);
    expect(run.seq).toBe(seq);
    const doc = run.document();
    expect(doc.nodes.slice(1).map((node) => node.state)).toEqual(["failed", "failed"]);
    expect(doc.nodes[1]!.texts.at(-1)).toEqual({ label: "Error", text: "the session ended", more: false });
  });

  it("keeps the last steps and the first tool calls of a step, and tells the gaps", () => {
    const run = new CopilotRun("s1", AT);
    for (let i = 0; i < RUN_STEPS_MAX + 3; i++) run.end(run.ask(`Q${i}`, null, AT), "done", AT);
    const last = run.ask("many tools", null, AT);
    for (let i = 0; i < RUN_TOOLS_MAX + 2; i++) run.tool(last, "search", {}, AT);
    const doc = run.document();
    wellFormed(doc);
    expect(doc.nodes.filter((node) => node.kind === "step")).toHaveLength(RUN_STEPS_MAX);
    expect(doc.nodes.filter((node) => node.kind === "tool")).toHaveLength(RUN_TOOLS_MAX);
    expect(doc.gaps).toHaveLength(2);
    expect(doc.gaps[0]).toContain("Steps 1 to 4 left it");
  });

  it("cuts the secrets of each text before the head, also at the end of a long text, and what the redactor of the host cuts", () => {
    expect(stepText(`token ${TOKEN}`).text).not.toContain("ghp_");
    expect(stepText(`token ${TOKEN} at 192.168.1.20`, RUN_HEAD, withAddresses).text).not.toMatch(/ghp_|192\.168/);
    const ofHost = new CopilotRuns(undefined, withAddresses).start("pat", "s1", AT, 1);
    ofHost.ask(`the server ${TOKEN} at 192.168.1.20`, null, AT);
    expect(JSON.stringify(ofHost.document())).not.toMatch(/ghp_|192\.168/);
    const long = `${"x".repeat(RUN_HEAD - 10)} ${TOKEN} ${"y".repeat(RUN_HEAD * 20)}`;
    const cut = stepText(long);
    expect(cut.more).toBe(true);
    expect(cut.text.length).toBeLessThanOrEqual(RUN_HEAD);
    expect(cut.text).not.toContain("ghp_");
    expect(cut.text).not.toContain("a1B2a1B2");
    const run = new CopilotRun("s1", AT);
    const n = run.ask(`my key is ${TOKEN}`, null, AT);
    run.toolEnd(run.tool(n, "file", { key: TOKEN }, AT)!, { result: `found ${TOKEN}` }, AT);
    expect(JSON.stringify(run.document())).not.toContain("a1B2a1B2");
  });

  it("keeps each document well formed and each seq new for each order of the changes", () => {
    type Op = { kind: "ask" } | { kind: "tool"; step: number } | { kind: "toolEnd"; tool: number; fail: boolean } | { kind: "end"; step: number; state: "done" | "failed" | "stopped" } | { kind: "answer"; step: number };
    const op: fc.Arbitrary<Op> = fc.oneof(
      fc.constant({ kind: "ask" } as const),
      fc.record({ kind: fc.constant("tool" as const), step: fc.nat(8) }),
      fc.record({ kind: fc.constant("toolEnd" as const), tool: fc.nat(20), fail: fc.boolean() }),
      fc.record({ kind: fc.constant("end" as const), step: fc.nat(8), state: fc.constantFrom("done" as const, "failed" as const, "stopped" as const) }),
      fc.record({ kind: fc.constant("answer" as const), step: fc.nat(8) }),
    );
    for (const seed of SEEDS) {
      fc.assert(
        fc.property(fc.array(op, { maxLength: 60 }), (ops) => {
          const run = new CopilotRun("s", AT);
          const tools: string[] = [];
          let last = run.seq;
          for (const one of ops) {
            if (one.kind === "ask") run.ask("Q", null, AT);
            if (one.kind === "tool") {
              const id = run.tool(one.step, "search", {}, AT);
              if (id !== undefined) tools.push(id);
            }
            if (one.kind === "toolEnd" && tools[one.tool] !== undefined) run.toolEnd(tools[one.tool]!, one.fail ? { error: "e" } : { result: "r" }, AT);
            if (one.kind === "end") run.end(one.step, one.state, AT);
            if (one.kind === "answer") run.answer(one.step, "a");
            expect(run.seq).toBeGreaterThanOrEqual(last);
            last = run.seq;
          }
          const doc = run.document();
          wellFormed(doc);
          // A step that ended has no tool call that still runs.
          for (const step of doc.nodes.filter((node) => node.kind === "step" && node.state !== "running")) {
            expect(doc.nodes.filter((node) => node.parent === step.id && node.state === "running")).toEqual([]);
          }
        }),
        { seed, numRuns: 200 },
      );
    }
  });
});

describe("the digest of the open run for the copilot", () => {
  it("has the earlier steps with their tool calls and errors, and not the question that the copilot answers now", () => {
    const run = new CopilotRun("s1", AT);
    const one = run.ask("Find the roof", null, AT);
    run.toolEnd(run.tool(one, "search", { q: "roof" }, AT)!, { error: "The index is not ready" }, AT);
    run.end(one, "failed", AT, "The answer stopped");
    const two = run.ask("Why did it fail?", null, AT);
    const digest = runDigest(run.document(), `step-${two}`);
    const data = JSON.parse(digest) as { nodes: { id: string; error?: string }[]; edges: unknown[] };
    expect(data.nodes.map((node) => node.id)).toEqual(["step-1", "step-1.tool-1"]);
    expect(data.nodes[1]!.error).toBe("The index is not ready");
    expect(digest).not.toContain("<");
    expect(runDigest(new CopilotRun("s2", AT).document())).toBe("");
  });
});

describe("the runs of the people", () => {
  it("keeps one run for each person, and a new session starts a new run and stops the steps of the old one", () => {
    const runs = new CopilotRuns(2);
    const pat = JSON.stringify(["login", "pat@example.org"]);
    const first = runs.start(pat, "s1", AT, 1);
    expect(runs.start(pat, "s1", AT, 2)).toBe(first);
    const n = first.ask("Q", null, AT);
    const second = runs.start(pat, "s2", AT, 3);
    expect(second).not.toBe(first);
    expect(first.document().nodes.find((node) => node.id === `step-${n}`)!.state).toBe("stopped");
    runs.start("b", "s3", AT, 4);
    runs.start("c", "s4", AT, 5);
    expect(runs.get(pat)).toBeUndefined();
    expect(runs.list().map((one) => one.person)).toEqual(["c", "b"]);
    expect(nameOfKey(pat)).toBe("pat@example.org");
  });
});
