// The run of a copilot session on a scripted model: the run grows live, only its person and the owner read it, the open run goes to the
// copilot, and each read has its span, its metrics and its log record. The people and the records are made up.
import type { Principal } from "@procedures/client";
import { describe, expect, it } from "vitest";
import { KIM, OWNER, PAT } from "../test/sample-app.js";
import { all, answerOf, sampleHost, type SampleEvent } from "../test/sample-host.js";
import { useTelemetry } from "../test/telemetry.js";
import { readAllRuns, RUNS_REFUSAL, type CopilotRunResult, type CopilotRunsResult } from "./run-procedures.js";
import { COPILOT_RUN_ATTRIBUTES as A, COPILOT_RUN_METRICS as M } from "./run-telemetry.js";
import { CopilotRuns, type CopilotRunDocument } from "./run.js";
import { gate, type FakeAnswer } from "./testing.js";

const capture = useTelemetry();
const TOKEN = `ghp_${"a1B2".repeat(9)}`;

function fixture(answer: FakeAnswer) {
  const host = sampleHost({ answer, scopeMs: 0 });
  const shed = host.shop.addPlan({ name: "The shed", readers: ["pat"] });
  host.shop.addNote({ title: "The roof of the shed", text: "The roof leaks", readers: ["pat"], plan: shed });
  const say = async (who: Principal, text: string, run = false): Promise<AsyncIterator<SampleEvent>> => (await host.say({ project: shed, text, ...(run ? { run } : {}) }, who))[Symbol.asyncIterator]();
  const ask = async (who: Principal, text: string, run = false): Promise<SampleEvent[]> => rest(await say(who, text, run));
  const runOf = async (who: Principal, after?: number): Promise<CopilotRunResult> => (await host.call("copilot.run", after === undefined ? {} : { after }, who)) as CopilotRunResult;
  const runs = async (who: Principal, input: object = {}): Promise<CopilotRunsResult> => (await host.call("copilot.runs", input, who)) as CopilotRunsResult;
  return { ...host, say, ask, runOf, runs };
}

async function rest(events: AsyncIterator<SampleEvent>): Promise<SampleEvent[]> {
  const out: SampleEvent[] = [];
  for (let step = await events.next(); step.done !== true; step = await events.next()) out.push(step.value);
  return out;
}

const shape = (run: CopilotRunDocument | null): unknown[] => (run?.nodes ?? []).map((node) => [node.id, node.state]);
const blockOf = (text: string): string | undefined => /<run>(.*)<\/run>/s.exec(text)?.[1];

/** The scripted model: it runs a search and a call that fails, then waits for the gate, then answers. A question about the run names the failed node. */
function model(hold: { readonly opened: Promise<void> }): FakeAnswer {
  return async function* (text, session) {
    if (text.endsWith("Why did it fail?")) {
      // The model reads the block <run> of its message, as a real model does, and names the failed node with its error.
      const block = blockOf(text);
      const nodes = block === undefined ? [] : (JSON.parse(block) as { nodes: { id: string; title: string; state: string; error?: string }[] }).nodes;
      const failed = nodes.find((node) => node.state === "failed" && node.error !== undefined);
      yield { type: "text", text: failed === undefined ? "I do not see the run." : `${failed.id} (${failed.title}) failed: ${failed.error}` };
      return;
    }
    yield { type: "tool", name: "search" };
    await session.tools.get("search")!.run({ q: `roof ${TOKEN}` });
    if (text.endsWith("Break it.")) throw new Error("The index is not ready");
    yield { type: "tool", name: "note" };
    await session.tools.get("note")!.run({ id: "note-none" });
    yield { type: "text", text: "Looking. " };
    await hold.opened;
    yield { type: "text", text: "The roof leaks." };
  };
}

/** A model whose gate is open. */
function openModel(): FakeAnswer {
  const hold = gate();
  hold.open();
  return model(hold);
}

describe("the run of a copilot session", () => {
  it("grows during the answer: the step and its tool calls show before the answer ends", async () => {
    const hold = gate();
    const { say, runOf } = fixture(model(hold));
    expect(await runOf(PAT)).toEqual({ seq: 0, changed: true, run: null });
    expect(await runOf(PAT, 0)).toEqual({ seq: 0, changed: false, run: null });
    const events = await say(PAT, "What is open?");
    for (let step = 0; step < 4; step++) await events.next();
    // The answer still runs, and the run has the step and its two tool calls.
    const during = await runOf(PAT);
    expect(shape(during.run)).toEqual([["session", "running"], ["step-1", "running"], ["step-1.tool-1", "done"], ["step-1.tool-2", expect.stringMatching(/done|failed/)]]);
    expect(await runOf(PAT, during.seq)).toEqual({ seq: during.seq, changed: false, run: null });
    hold.open();
    await rest(events);
    const after = await runOf(PAT, during.seq);
    expect(after.changed).toBe(true);
    expect(after.seq).toBeGreaterThan(during.seq);
    expect(shape(after.run)[1]).toEqual(["step-1", "done"]);
    const step = after.run!.nodes[1]!;
    expect(step.texts.map((text) => text.label)).toEqual(["Question", "Answer"]);
    expect(step.texts[1]!.text).toBe("Looking. The roof leaks.");
    expect(step.trace).toMatch(/^[0-9a-f]{32}$/);
    // No secret is in the document of a run.
    expect(JSON.stringify(after.run)).not.toContain("a1B2a1B2");
  });

  it("shows a step that the person stopped as stopped, not as failed", async () => {
    const hold = gate();
    const { say, runOf } = fixture(model(hold));
    const events = await say(PAT, "What is open?");
    for (let step = 0; step < 4; step++) await events.next();
    // The reader leaves in the middle of the answer: the engine ends, and its end is no fault of the step.
    const pending = events.next();
    await events.return!();
    await pending.catch(() => undefined);
    await expect.poll(async () => shape((await runOf(PAT)).run)[1], { interval: 5 }).toEqual(["step-1", "stopped"]);
    hold.open();
  });

  it("gives the steps of a session only to its person and to the owner: another person gets no step", async () => {
    const { ask, call, runOf, runs, say, shop } = fixture(openModel());
    await ask(PAT, "What is open?");
    expect(shape((await runOf(PAT)).run)).toContainEqual(["step-1", "done"]);
    expect((await runOf(KIM)).run).toBeNull();
    const list = await runs(OWNER);
    expect(list).toMatchObject({ runs: [{ name: "pat", steps: 1 }], run: null });
    // The schema refuses the field `person`, so no input of copilot.run names the run of another person.
    await expect(call("copilot.run", { person: list.runs[0]!.person }, KIM)).rejects.toThrow(/Unrecognized key/);
    for (const who of [KIM, PAT]) await expect(runs(who, { person: list.runs[0]!.person })).rejects.toMatchObject({ code: "FORBIDDEN", message: RUNS_REFUSAL });
    expect(shape((await runs(OWNER, { person: list.runs[0]!.person })).run)).toContainEqual(["step-1", "done"]);
    expect((await runs(OWNER, { person: "nobody" })).run).toBeNull();
    // Kim asks too, on a page with no project, and gets the own run with one step, not the step of Pat.
    await expect(say(KIM, "And for me?")).rejects.toThrow("there is no plan");
    await all(await sampleSay(call, KIM, "And for me?"));
    const kims = (await runOf(KIM)).run!;
    expect(kims.nodes.find((node) => node.id === "step-1")!.title).toBe("And for me?");
    expect(JSON.stringify(kims)).not.toContain("What is open?");
    expect(shop.plans.size).toBe(1);
  });

  it("refuses the list of the runs on a host with no owner", () => {
    expect(() => readAllRuns(new CopilotRuns(), { keyOf: () => "one" }, OWNER, {})).toThrow(RUNS_REFUSAL);
  });

  it("gives the open run to the copilot, so an answer about the run names the failed node", async () => {
    const { ask, sessions } = fixture(openModel());
    await expect(ask(PAT, "Break it.")).rejects.toThrow("The index is not ready");
    // With the Run view closed, the copilot gets no run.
    expect(answerOf(await ask(PAT, "Why did it fail?"))).toBe("I do not see the run.");
    expect(answerOf(await ask(PAT, "Why did it fail?", true))).toBe("step-1 (Break it.) failed: The index is not ready");
    const block = blockOf(sessions.at(-1)!.asked.at(-1)!);
    // The block has the earlier steps only, not the question that the copilot answers now.
    expect(block).toContain("step-1");
    expect(block).not.toContain("step-3");
  });

  it("gives a span, the metrics and a log record with the trace for each read, and no key of a person", async () => {
    const { ask, runOf, runs } = fixture(openModel());
    await ask(PAT, "What is open?");
    const first = await runOf(PAT);
    await runOf(PAT, first.seq);
    await expect(runs(KIM)).rejects.toThrow(RUNS_REFUSAL);
    await runs(OWNER);
    const spans = (await capture.spans()).filter((span) => span.name === "copilot.run" || span.name === "copilot.runs");
    expect(spans.map((span) => [span.name, span.attributes[A.outcome], span.attributes[A.changed]])).toEqual([
      ["copilot.run", "ok", true],
      ["copilot.run", "ok", false],
      ["copilot.runs", "refused", undefined],
      ["copilot.runs", "ok", undefined],
    ]);
    expect(JSON.stringify(spans.map((span) => span.attributes))).not.toMatch(/\bpat\b/);
    const points = await capture.points();
    const calls = points.filter((point) => point.name === M.calls).map((point) => [point.attributes[A.call], point.attributes[A.outcome], point.value]);
    expect(calls.sort()).toEqual([["copilot.run", "ok", 2], ["copilot.runs", "ok", 1], ["copilot.runs", "refused", 1]]);
    expect(points.filter((point) => point.name === M.duration).map((point) => [point.attributes[A.call], point.value]).sort()).toEqual([["copilot.run", 2], ["copilot.runs", 2]]);
    expect(points.filter((point) => point.name === M.nodes).map((point) => [point.attributes[A.kind], point.attributes[A.state]])).toEqual(expect.arrayContaining([["step", "done"], ["tool", "done"]]));
    expect(JSON.stringify(points.map((point) => point.attributes))).not.toMatch(/\bpat\b/);
    const refusals = (await capture.logRecords()).filter((record) => String(record.body).startsWith("copilot: a read of a run was refused"));
    expect(refusals.map((record) => record.spanContext?.traceId)).toEqual([spans[2]!.spanContext().traceId]);
  });

  it("gives a fault of a read as an error of the span and an error record", async () => {
    const people = { keyOf: () => { throw new Error("the key is broken"); }, isOwner: () => { throw new Error("the key is broken"); } };
    expect(() => readAllRuns(new CopilotRuns(), people, OWNER, {})).toThrow("the key is broken");
    const [span] = await capture.spans();
    expect([span!.name, span!.attributes[A.outcome], span!.status.code]).toEqual(["copilot.runs", "error", 2]);
    const [record] = await capture.logRecords();
    expect([record!.severityText, record!.body, record!.spanContext?.traceId]).toEqual(["ERROR", "copilot: a read of a run failed (copilot.runs)", span!.spanContext().traceId]);
  });
});

/** This function asks a question on a page with no project. */
const sampleSay = async (call: ReturnType<typeof fixture>["call"], who: Principal, text: string): Promise<AsyncIterable<SampleEvent>> => (await call("copilot.say", { text }, who)) as AsyncIterable<SampleEvent>;
