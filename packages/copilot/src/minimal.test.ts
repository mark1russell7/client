// The smallest host: a scripted model, the key of a person and one line of instructions. It has no project, no tool, no file, no draft
// and no rule of its own, so the defaults of the copilot hold.
import { invokeProcedure, type AnyProcedure } from "@procedures/client";
import { describe, expect, it } from "vitest";
import { KIM, OWNER, PAT } from "../test/sample-app.js";
import { all, answerOf, eventOf, type SampleEvent } from "../test/sample-host.js";
import { useTelemetry } from "../test/telemetry.js";
import { CopilotSessions, stopError } from "./broker.js";
import { Copilot, type CopilotOptions } from "./copilot.js";
import { copilotProcedures } from "./procedures.js";
import { CopilotRefusal, CopilotStopped } from "./errors.js";
import { NO_FILES } from "./files.js";
import { fakeEngine, gate, words, type FakeAnswer } from "./testing.js";
import { readTool, TOOL_ANSWER_MAX } from "./tool.js";
import { newTurn, turnStep } from "./turn.js";
import { z } from "zod";

const capture = useTelemetry();

function smallHost(answer: FakeAnswer = () => words("Hello."), more: Partial<CopilotOptions> = {}) {
  const engine = fakeEngine(answer);
  const copilot = new Copilot({ engine, system: () => "You help one person.", people: { keyOf: (who) => who?.id ?? "", nameOf: (who) => who?.id ?? "", isOwner: (who) => who?.id === OWNER.id }, ...more });
  const procedures = copilotProcedures(copilot);
  const procedureOf = (name: string): AnyProcedure | undefined => procedures.find((one) => one.path.join(".") === `copilot.${name}`);
  const say = async (text: string, input: Record<string, unknown> = {}): Promise<SampleEvent[]> => {
    const output = await invokeProcedure(procedureOf("say")!, { text, ...input }, { principal: PAT });
    if (output.kind === "value") throw new Error("the answer is no stream");
    return all(output.items as AsyncIterable<SampleEvent>);
  };
  return { copilot, engine, procedureOf, say };
}

describe("a host with no projects, no tools and no files", () => {
  it("answers a question, keeps the talk and clears it", async () => {
    const { copilot, say } = smallHost();
    expect(answerOf(await say("Hello"))).toBe("Hello.");
    expect((await copilot.talk(PAT)).turns).toMatchObject([{ question: "Hello", answer: "Hello.", state: "done" }]);
    expect((await copilot.talk(KIM)).turns).toEqual([]);
    expect((await copilot.connect(PAT)).usage).toMatchObject({ runs: 1 });
    expect((await copilot.clear(PAT)).turns).toEqual([]);
  });

  it("refuses a project, a file and a draft with words for the person", async () => {
    const { copilot, engine, procedureOf, say } = smallHost();
    await expect(say("Hello", { project: "plan-1" })).rejects.toMatchObject({ code: "UNPROCESSABLE_ENTITY", message: "this host has no projects" });
    await expect(copilot.prestart(PAT, { project: "plan-1" })).rejects.toThrow("this host has no projects");
    await expect(say("Hello", { files: ["0".repeat(64)] })).rejects.toBeInstanceOf(CopilotRefusal);
    expect(await NO_FILES.bytes("0".repeat(64))).toBeUndefined();
    expect(procedureOf("handoff")).toBeUndefined();
    await expect(copilot.handoff({ project: "plan-1", title: "A", text: "B" }, {} as never)).rejects.toThrow("this host takes no drafts");
    expect(engine.sessions).toEqual([]);
  });

  it("refuses the Keep of a procedure that it cannot run, and the card stays open", async () => {
    const { copilot } = smallHost(async function* (_text, { tools }) {
      yield { type: "text", text: await tools.get("propose")!.run({}) };
    }, {
      tools: ({ question }) => [{
        name: "propose", description: "Propose", input: z.object({}),
        run: async () => {
          question().propose({ procedure: "notes.add", what: "Add a note", where: "the notes", changes: [], input: () => ({}), done: () => ({ result: "Done." }) });
          return "{}";
        },
      }],
    });
    const { id } = eventOf(await all(copilot.say(PAT, { text: "Add it" })), "action");
    for (let press = 0; press < 2; press += 1) await expect(copilot.act(PAT, { id, keep: true })).rejects.toThrow("the host has no procedure notes.add");
    expect(await copilot.act(PAT, { id, keep: false })).toMatchObject({ kept: false });
  });

  it("refuses a question after its stop, and wakes and sweeps nothing", async () => {
    const { copilot, say } = smallHost();
    await copilot.stop();
    await expect(say("Hello")).rejects.toThrow();
    await copilot.sweep();
    expect(copilot.size).toBe(0);
  });

  it("gives the fault of the blocks of a host to the reader, records it, and answers the next question", async () => {
    let broken = true;
    const { say } = smallHost(undefined, {
      blocks: async () => {
        if (broken) throw new Error("the search has a fault");
        return [];
      },
    });
    await expect(say("One")).rejects.toThrow("the search has a fault");
    expect((await capture.logRecords()).filter((record) => record.severityText === "ERROR")).toMatchObject([{ body: expect.stringContaining("copilot: an answer failed") }]);
    broken = false;
    expect(answerOf(await say("Two"))).toBe("Hello.");
  });
});

describe("a round of another agent", () => {
  it("does not reach the engine when its signal ends while it waits for the session", async () => {
    const more = gate();
    const { copilot, engine } = smallHost(async function* () {
      await more.opened;
      yield { type: "text", text: "Hello." };
    });
    const question = all(copilot.say(PAT, { text: "The question of the person" }));
    await expect.poll(() => engine.sessions[0]?.asked.length).toBe(1);
    const left = new AbortController();
    const round = copilot.round(PAT, { prompt: "ROUNDWORD", timeoutMs: 60_000, signal: left.signal });
    left.abort();
    more.open();
    await expect(round).rejects.toMatchObject({ name: "AbortError" });
    await question;
    expect(engine.sessions.flatMap((session) => session.asked).join()).not.toContain("ROUNDWORD");
    // The session is free again.
    expect(answerOf(await all(copilot.say(PAT, { text: "One more" })) as SampleEvent[])).toBe("Hello.");
  });
});

describe("the broker", () => {
  const broker = (start: Parameters<typeof fakeEngine>[0] = () => words("Hello."), opened?: Promise<void>) => {
    const engine = fakeEngine(start);
    const sessions = new CopilotSessions<string>({
      system: "S", tools: () => [], permits: async () => true,
      engine: { start: async (options) => {
        const session = await engine.start(options);
        await opened;
        return session;
      } },
    });
    return { engine, sessions };
  };

  it("stops the process of a session that ended during its start, for a question and for a start before it", async () => {
    for (const early of [false, true]) {
      const booted = gate();
      const { engine, sessions } = broker(undefined, booted.opened);
      const start = early ? sessions.prestart("pat") : sessions.take("pat", "q").then(() => "taken", (error: unknown) => error);
      await expect.poll(() => engine.sessions.length).toBe(1);
      const stop = sessions.stop();
      booted.open();
      const result = await start;
      if (early) expect(result).toBe(false);
      else expect(result).toBeInstanceOf(CopilotStopped);
      await stop;
      expect([engine.sessions[0]!.stopped, sessions.size]).toEqual([true, 0]);
      await expect(sessions.take("pat", "q")).rejects.toBeInstanceOf(CopilotStopped);
    }
  });

  it("names the cause of each stop", () => {
    const fault = new Error("the pipe broke");
    expect(stopError("shutdown", fault)).toMatchObject({ code: "UNAVAILABLE", retryable: true, cause: fault });
    expect(stopError("stuck", fault)).toMatchObject({ message: expect.stringContaining("took too long"), cause: fault });
    expect(stopError("ended", fault)).toBe(fault);
  });
});

describe("the small parts", () => {
  it("cuts an answer of a tool that is too long, and gives null for no value", async () => {
    const tool = (value: unknown) => readTool("read", "Read", z.object({}), () => undefined, () => value as object);
    const cut = JSON.parse(await tool({ text: "x".repeat(TOOL_ANSWER_MAX) }).run({})) as { cut: boolean; start: string };
    expect([cut.cut, cut.start.length]).toEqual([true, TOOL_ANSWER_MAX / 2]);
    expect(await tool(undefined).run({})).toBe("null");
  });

  it("changes no turn for an event that is not whole", () => {
    const turn = newTurn("Hello");
    for (const event of [undefined, "text", { type: "text" }, { type: "draft", title: "A" }, { type: "other" }]) expect(turnStep(turn, event)).toBe(turn);
  });
});
