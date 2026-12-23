// The actions of the copilot: a tool gives a card, Keep runs its procedure as the person, and Drop changes nothing. The people and the records are made up.
import { narrowCapability, type CapabilityRequest, type Principal } from "@procedures/client";
import { describe, expect, it } from "vitest";
import { KIM, OWNER, PAT, SampleRefusal } from "../test/sample-app.js";
import { all, results, sampleHost, toolAnswer, type SampleEvent } from "../test/sample-host.js";
import { useTelemetry } from "../test/telemetry.js";
import { COPILOT_ACTION_LIMITS, type CopilotAction, type CopilotActResult } from "./actions.js";
import { startToolServer } from "./claude.js";
import { isRuleError } from "./procedure-tools.js";
import { COPILOT_ATTRIBUTES as A, COPILOT_METRICS as M } from "./telemetry.js";

const capture = useTelemetry();

type ToolCall = readonly [name: string, input: unknown];
const NO_PROPOSAL = "00000000-0000-4000-8000-000000000000";

/** A plan of Pat with one note, and a hidden plan. The scripted model calls the tools that the test gives. */
function fixture(now?: () => number) {
  const host = sampleHost({ answer: toolAnswer, scopeMs: 0, ...(now === undefined ? {} : { now }) });
  const { shop } = host;
  const plan = shop.addPlan({ name: "The shed", readers: ["pat"] });
  const hidden = shop.addPlan({ name: "The HIDDENWORD plan" });
  const note = shop.addNote({ title: "The roof", readers: ["pat"], plan });
  /** This function asks a question whose answer makes the tool calls, and gives the cards and the answers of the tools. */
  const propose = async (who: Principal, ...calls: readonly ToolCall[]): Promise<{ cards: CopilotAction[]; told: string[] }> => {
    const events: SampleEvent[] = await all(await host.say({ text: calls.map(([name, input]) => `${name} ${JSON.stringify(input)}`).join("\n") }, who));
    return { cards: events.flatMap((event) => (event.type === "action" ? [event] : [])), told: results(events).map((one) => JSON.stringify(one)) };
  };
  const act = async (who: Principal, card: Pick<CopilotAction, "id">, keep = true, narrow?: CapabilityRequest): Promise<CopilotActResult> =>
    (await host.call("copilot.act", { id: card.id, keep }, who, narrow === undefined ? {} : { capability: narrowCapability(undefined, narrow) })) as CopilotActResult;
  /** All that an action can change. */
  const state = (): string => JSON.stringify([[...shop.notes], [...shop.plans]]);
  const rename = (name: string, id = plan): ToolCall => ["rename_plan", { plan: id, name }];
  const add = (title: string): ToolCall => ["add_note", { title, text: "Make it dry.", plan }];
  return { ...host, plan, hidden, note, propose, act, state, rename, add };
}

describe("a proposal of the copilot", () => {
  it("is a card in the stream with what, where and the changes in plain words, and it changes nothing", async () => {
    const { propose, state, rename, add, plan, note } = fixture();
    const before = state();
    const { cards, told } = await propose(PAT, rename("The garden shed"), add("Fix the roof"), ["tag_note", { note, tag: "wet" }]);
    expect(state()).toBe(before);
    expect(cards.map(({ procedure, what, where, changes }) => ({ procedure, what, where, changes }))).toEqual([
      { procedure: "plans.rename", what: "Rename a plan", where: "The shed", changes: ["Name: The shed → The garden shed"] },
      { procedure: "notes.add", what: "Add a note", where: plan, changes: ["Title: Fix the roof", "Text: Make it dry."] },
      { procedure: "note tag", what: "Tag a note", where: "The roof", changes: ["Tag: wet"] },
    ]);
    expect(new Set(cards.map((card) => card.id)).size).toBe(3);
    // The model hears that nothing changed. It gets no id of a proposal, because only the person decides.
    expect(told).toHaveLength(3);
    for (const [n, text] of told.entries()) {
      expect(text).toContain("Nothing changed");
      expect(text).not.toContain(cards[n]!.id);
    }
  });

  it("is not possible for a record that the person does not read, with the words of no record", async () => {
    const { propose, hidden, rename } = fixture();
    const { cards, told } = await propose(PAT, rename("Seen", hidden), rename("Seen", "plan-none"));
    expect(cards).toEqual([]);
    expect(told.map((text) => text.replace(hidden, "<id>").replace("plan-none", "<id>"))).toEqual(Array(2).fill('{"problem":"there is no plan <id>"}'));
    // The control: the owner reads the plan.
    expect((await propose(OWNER, rename("Seen", hidden))).cards).toHaveLength(1);
  });

  it("tells the model the problem of a wrong input, and shows no card", async () => {
    const { propose, rename, plan } = fixture();
    const { cards, told } = await propose(PAT, rename("x".repeat(81)), rename(""), ["rename_plan", { plan }], ["add_note", { title: "A", text: "b", more: true }], ["add_note", { title: "A", text: "b", marks: [{ word: "b", at: { line: "one" } }] }]);
    expect(cards).toEqual([]);
    expect(told).toHaveLength(5);
    for (const text of told) expect(text).toContain("problem");
    expect(told[2]).toContain("name: ");
    expect(told[4]).toContain("marks.0.at.line: ");
  });

  it("gives a fault of the host to the engine, and does not hide it as a problem of the input", async () => {
    const { propose, rename, shop, sessions } = fixture();
    await propose(PAT, rename("One"));
    const tool = sessions[0]!.tools.get("rename_plan")!;
    // No question runs now, so the tool has no person.
    await expect(Promise.resolve().then(() => tool.run({ plan: "x", name: "y" }))).rejects.toThrow("no question is open");
    expect([...shop.plans.values()].map((one) => one.name)).toEqual(["The shed", "The HIDDENWORD plan"]);
  });
});

describe("the tool host of the real engine", () => {
  it("gives the model each tool with the schema of its input, and runs it", async () => {
    const { propose, rename, sessions } = fixture();
    await propose(PAT, rename("One"));
    const asked: unknown[] = [];
    const [first] = sessions;
    const tools = [...first!.tools.values()].map((tool) => (tool.name === "rename_plan" ? { ...tool, run: async (value: unknown) => {
      asked.push(value);
      return '{"proposed":true}';
    } } : tool));
    const server = await startToolServer(tools);
    try {
      let session: string | null = null;
      const rpc = async (method: string, params: unknown): Promise<string> => {
        const headers = { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${server.token}`, ...(session === null ? {} : { "mcp-session-id": session }) };
        const answer = await fetch(server.url, { method: "POST", headers, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
        session ??= answer.headers.get("mcp-session-id");
        return answer.text();
      };
      await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1.0.0" } });
      const listed = await rpc("tools/list", {});
      expect(tools.length).toBeGreaterThan(5);
      for (const { name } of tools) expect(listed).toContain(`"name":"${name}"`);
      // The nested fields of an input are in the schema, so the model can write them.
      for (const field of ["marks", "at", "line"]) expect(listed).toContain(`"${field}":{`);
      expect(await rpc("tools/call", { name: "rename_plan", arguments: { plan: "a", name: "b" } })).toContain("proposed");
      expect(asked).toEqual([{ plan: "a", name: "b" }]);
      // A caller with no token gets no tool.
      expect((await fetch(server.url, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })).status).toBe(401);
    } finally {
      await server.close();
    }
  });
});

describe("Keep", () => {
  it("runs the call of each card at its own press, as the person", async () => {
    const { propose, act, rename, add, plan, note, shop } = fixture();
    const { cards } = await propose(PAT, rename("The garden shed"), add("Fix the roof"), ["tag_note", { note, tag: "wet" }]);
    expect(await act(PAT, cards[0]!)).toEqual({ kept: true, procedure: "plans.rename", result: "The plan has the name The garden shed.", url: `/plans/${plan}` });
    expect([shop.plans.get(plan)!.name, shop.notes.size]).toEqual(["The garden shed", 1]);
    const { url } = await act(PAT, cards[1]!);
    expect(shop.notes.get(url!.replace("/notes/", ""))).toMatchObject({ title: "Fix the roof", text: "Make it dry.", by: "pat", plan });
    expect(shop.notes.get(note)!.tags).toEqual([]);
    expect(await act(PAT, cards[2]!)).toEqual({ kept: true, procedure: "note tag", result: "The note has the tag wet." });
    expect(shop.notes.get(note)!.tags).toEqual(["wet"]);
  });

  it("makes the change one time, also with two presses at one time and a later press", async () => {
    const { propose, act, add, shop } = fixture();
    const { cards } = await propose(PAT, add("Fix the roof"));
    const [one, two] = await Promise.all([act(PAT, cards[0]!), act(PAT, cards[0]!)]);
    expect([two, await act(PAT, cards[0]!)]).toEqual([one, one]);
    expect([shop.notes.size, shop.ran.filter((path) => path === "notes.add").length]).toEqual([2, 1]);
    // A Drop after a Keep does not tell that nothing changed.
    await expect(act(PAT, cards[0]!, false)).rejects.toThrow("kept");
  });

  it("uses the rights of the person at the press: a person who only reads now gets the refusal, and nothing changes", async () => {
    const { propose, act, state, rename, add, shop } = fixture();
    const { cards } = await propose(PAT, rename("Mine"), add("Mine"));
    shop.onlyRead.add("pat");
    const before = state();
    for (const card of cards) await expect(act(PAT, card)).rejects.toMatchObject({ code: "FORBIDDEN", message: "you only read this workshop" });
    expect(state()).toBe(before);
  });

  it("gives the card of another person the words of no proposal", async () => {
    const { propose, act, state, hidden, rename } = fixture();
    const { cards } = await propose(OWNER, rename("Seen", hidden));
    const before = state();
    const wordsOf = (who: Principal, id: string, keep = true): Promise<string> => act(who, { id }, keep).then(() => "passed", (error: unknown) => (error as Error).message);
    const none = await wordsOf(PAT, NO_PROPOSAL);
    expect(none).toContain("Ask the copilot again");
    expect([await wordsOf(PAT, cards[0]!.id), await wordsOf(KIM, cards[0]!.id, false)]).toEqual([none, none]);
    expect(state()).toBe(before);
    expect(await wordsOf(OWNER, cards[0]!.id)).toBe("passed");
  });

  it("holds the capability of the press: a narrowed call cannot write, and the card stays open", async () => {
    const { propose, act, state, rename, note, shop } = fixture();
    const { cards } = await propose(PAT, rename("Narrow"), ["tag_note", { note, tag: "wet" }]);
    const before = state();
    for (const narrow of [{ effects: { writes: [] } }, { effects: { writes: ["another place"] } }] satisfies CapabilityRequest[]) {
      expect(await act(PAT, cards[0]!, true, narrow).catch((error: unknown) => error)).toMatchObject({ code: "FORBIDDEN", reason: "effects-exceeded" });
      await expect(act(PAT, cards[1]!, true, narrow)).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(state()).toBe(before);
    }
    // A refusal of the capability counts as the refusal of a rule, and not as a fault of the host.
    expect(isRuleError(Object.assign(new Error("no"), { code: "FORBIDDEN" }))).toBe(true);
    // A narrowing that has the effect of the write lets it pass.
    const narrow = { effects: { writes: ["workshop"] } };
    expect(await act(PAT, cards[0]!, true, narrow)).toMatchObject({ kept: true });
    expect(await act(PAT, cards[1]!, true, narrow)).toMatchObject({ kept: true });
    expect(shop.notes.get(note)!.tags).toEqual(["wet"]);
  });

  it("can pass after a failure, because a failed call leaves the card open", async () => {
    const { propose, act, rename, plan, shop } = fixture();
    const { cards } = await propose(PAT, rename("The garden shed"));
    const record = shop.plans.get(plan)!;
    shop.plans.delete(plan);
    await expect(act(PAT, cards[0]!)).rejects.toThrow(SampleRefusal);
    shop.plans.set(plan, record);
    expect(await act(PAT, cards[0]!)).toMatchObject({ kept: true, result: "The plan has the name The garden shed." });
    expect(record.name).toBe("The garden shed");
  });
});

describe("Drop", () => {
  it("changes nothing, for each action, and a later Keep does not pass", async () => {
    const { propose, act, state, rename, add, note } = fixture();
    const before = state();
    const { cards } = await propose(PAT, rename("Dropped"), add("Dropped"), ["tag_note", { note, tag: "dropped" }]);
    expect(cards).toHaveLength(3);
    for (const card of cards) {
      expect(await act(PAT, card, false)).toEqual({ kept: false, procedure: card.procedure, result: "Dropped. Nothing changed." });
      await expect(act(PAT, card)).rejects.toThrow("dropped");
    }
    expect(state()).toBe(before);
  });
});

describe("the limits of the proposals", () => {
  it("holds the last proposals of a person, and each one for a limited time", async () => {
    let now = 1_000_000;
    const { propose, act, rename } = fixture(() => now);
    const { cards } = await propose(PAT, ...Array.from({ length: COPILOT_ACTION_LIMITS.open + 1 }, (_, index) => rename(`Name ${index}`)));
    await expect(act(PAT, cards[0]!, false)).rejects.toThrow("Ask the copilot again");
    expect(await act(PAT, cards[1]!, false)).toMatchObject({ kept: false });
    now += COPILOT_ACTION_LIMITS.ms;
    await expect(act(PAT, cards[2]!)).rejects.toThrow("Ask the copilot again");
  });
});

describe("the telemetry of the actions", () => {
  it("gives a span copilot.action with the procedure and the outcome, a count, and a log record in its trace, with no words of a person", async () => {
    const { propose, act, rename, add, note, plan, shop } = fixture();
    const { cards } = await propose(PAT, rename("SECRETWORD"), add("SECRETWORD"), ["tag_note", { note, tag: "SECRETWORD" }]);
    await act(PAT, cards[0]!);
    await act(PAT, cards[1]!, false);
    shop.notes.delete(note);
    await expect(act(PAT, cards[2]!)).rejects.toThrow();
    await expect(act(PAT, { id: NO_PROPOSAL })).rejects.toThrow();
    const actions = (await capture.spans()).filter((span) => span.name === "copilot.action");
    const pairs = [["plans.rename", "ok"], ["notes.add", "dropped"], ["note tag", "refused"], ["other", "refused"]];
    expect(actions.map((span) => [span.attributes[A.procedure], span.attributes[A.outcome]])).toEqual(pairs);
    // The procedure ran in the trace of the action.
    expect(shop.traces[shop.ran.lastIndexOf("plans.rename")]).toBe(actions[0]!.spanContext().traceId);
    const words = new RegExp(`SECRETWORD|shed|${note}|${plan}`, "i");
    expect(JSON.stringify(actions.map((span) => [span.attributes, span.events]))).not.toMatch(words);
    const points = (await capture.points()).filter((point) => point.name === M.actions);
    const proposed = ["plans.rename", "notes.add", "note tag"].map((name) => [name, "proposed"]);
    expect(points.map((point) => [point.attributes[A.procedure], point.attributes[A.outcome]]).sort()).toEqual([...pairs, ...proposed].sort());
    expect(points.map((point) => point.value)).toEqual(Array(7).fill(1));
    // Each press is an event in the log with its trace. A failure is an error record with its id, and it does not have the words of the refusal.
    const records = (await capture.logRecords()).filter((record) => record.attributes[A.call] === "copilot.act");
    expect(records.map((record) => [record.severityText, record.attributes[A.procedure], record.attributes[A.outcome]])).toEqual(pairs.map((pair) => [pair[1] === "refused" ? "ERROR" : "INFO", ...pair]));
    expect(records.map((record) => record.spanContext?.traceId)).toEqual(actions.map((span) => span.spanContext().traceId));
    for (const record of records.slice(2)) expect(record.attributes["error.record.id"]).toEqual(expect.any(String));
    expect(JSON.stringify(records.map((record) => [record.body, record.attributes]))).not.toMatch(words);
  });
});
