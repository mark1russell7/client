// The engine over the Claude CLI with a fake CLI: a Node program that speaks the stream-json of the CLI.
// The fake CLI calls a tool over the MCP server of the engine, as the real one does, so the token and the tool path are real.
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { context, trace } from "@opentelemetry/api";
import { END_GRACE_MS } from "@procedures/shell/command";
import { afterAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { useTelemetry } from "../test/telemetry.js";
import type { EngineEvent } from "./broker.js";
import { claudeEngine, claudeEnvironment, startToolServer } from "./claude.js";
import { COPILOT_SCOPE, copilotTracer } from "./scope.js";
import { COPILOT_STAGE_NAMES } from "./stages.js";
import type { CopilotTool } from "./tool.js";

const capture = useTelemetry();

const base = mkdtempSync(join(tmpdir(), "copilot-claude-"));
afterAll(() => rmSync(base, { recursive: true, force: true }));

/** The fake CLI. It answers each message with its arguments, and the word of the message picks a tool call, a crash or an error result. */
const FAKE = `
import { readFileSync, statSync } from "node:fs";
import { createInterface } from "node:readline";
const args = process.argv.slice(2);
const file = args[args.indexOf("--mcp-config") + 1];
const { url, headers } = JSON.parse(readFileSync(file, "utf8")).mcpServers.copilot;
const mode = (statSync(file).mode & 0o777).toString(8);
const out = (value) => process.stdout.write(JSON.stringify(value) + "\\n");
const event = (value) => out({ type: "stream_event", event: value });
const text = (value) => event({ type: "content_block_delta", delta: { type: "text_delta", text: value } });
const rpc = async (method, params, session) => {
  const answer = await fetch(url, { method: "POST", headers: { ...headers, "content-type": "application/json", accept: "application/json, text/event-stream", ...(session ? { "mcp-session-id": session } : {}) }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  const body = await answer.text();
  return { session: answer.headers.get("mcp-session-id"), result: JSON.parse(body.startsWith("{") ? body : body.split("data: ").at(-1)).result };
};
let total = 0;
for await (const line of createInterface({ input: process.stdin })) {
  const asked = JSON.parse(line).message.content[0].text;
  out({ type: "system", subtype: "init" });
  if (asked === "crash") { process.stderr.write("STDERRWORD", () => process.exit(3)); await new Promise(() => undefined); }
  if (asked === "cost") {
    total += 0.25;
    out({ type: "result", is_error: false, total_cost_usd: total, usage: { input_tokens: 3, output_tokens: 5, cache_read_input_tokens: 700, cache_creation_input_tokens: 20 } });
    continue;
  }
  event({ type: "content_block_start", content_block: { type: "text" } });
  if (asked === "deaf") { process.on("SIGTERM", () => undefined); setInterval(() => undefined, 1000); text("deaf"); }
  if (asked === "limit") { out({ type: "result", is_error: true, result: "SECRETWORD limit" }); continue; }
  if (asked === "args") text(JSON.stringify({ args, mode, cwd: process.cwd(), key: process.env.ANTHROPIC_API_KEY ?? null }));
  if (asked === "tool") {
    text("I look.");
    event({ type: "content_block_start", content_block: { type: "tool_use", name: "mcp__copilot__thread" } });
    const { session } = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "fake", version: "1" } });
    const tools = (await rpc("tools/list", {}, session)).result.tools.map((tool) => tool.name);
    const { result } = await rpc("tools/call", { name: "thread", arguments: { id: "t1" } }, session);
    event({ type: "content_block_start", content_block: { type: "text" } });
    text(tools.join() + ": " + result.content[0].text);
  }
  out({ type: "result", is_error: false });
}
`;
const cli = join(base, "fake-claude.mjs");
writeFileSync(cli, FAKE);

const thread: CopilotTool = { name: "thread", description: "Read one thread", input: z.object({ id: z.string() }), run: async (input) => JSON.stringify({ read: input }) };
const folder = join(base, "copilot");
const engine = claudeEngine({ program: { command: process.execPath, prefix: [cli] }, folder });
const streamedText = async (events: AsyncIterable<EngineEvent>): Promise<string> => {
  let out = "";
  for await (const event of events) out += event.type === "text" ? event.text : event.type === "tool" ? `[${event.name}]` : "";
  return out;
};

describe("the Claude engine", () => {
  it("gives the tokens of each answer, and the cost of one answer from the running total of the process", async () => {
    const session = await engine.start({ system: "SYSTEM", tools: [thread] });
    const usage = { type: "usage", inputTokens: 3, outputTokens: 5, cacheReadTokens: 700, cacheWriteTokens: 20, costUsd: 0.25 };
    expect(await Array.fromAsync(session.ask("cost"))).toEqual([usage]);
    expect(await Array.fromAsync(session.ask("cost"))).toEqual([usage]);
    await session.stop();
  });

  it("starts the CLI with no built-in tool, gives the token only in a private file, and cleans up at the stop", async () => {
    const session = await engine.start({ system: "SYSTEM", tools: [thread] });
    const { args, mode, cwd, key } = JSON.parse(await streamedText(session.ask("args"))) as { args: string[]; mode: string; cwd: string; key: string | null };
    const after = (name: string): string | undefined => args[args.indexOf(name) + 1];
    expect([after("--tools"), after("--allowedTools"), after("--system-prompt"), after("--effort")]).toEqual(["", "mcp__copilot", "SYSTEM", "low"]);
    expect(args).toEqual(expect.arrayContaining(["--strict-mcp-config", "--no-session-persistence", "--include-partial-messages"]));
    expect(args.join(" ")).not.toContain("Bearer");
    if (process.platform !== "win32") expect(mode).toBe("600");
    expect(key).toBeNull();
    expect(readdirSync(cwd)).toEqual([]);
    await expect.poll(() => existsSync(after("--mcp-config")!), { timeout: 5000 }).toBe(false);
    await session.stop();
    await session.ended;
    expect(readdirSync(folder)).toEqual([]);
    expect(() => session.ask("again")).toThrow("The copilot stopped");
  });

  it("gives the text and the tool names, and the tool runs over MCP", async () => {
    const session = await engine.start({ system: "S", tools: [thread] });
    try {
      expect(await streamedText(session.ask("tool"))).toBe('I look.[thread]\n\nthread: {"read":{"id":"t1"}}');
      // The same process answers the next question.
      expect(await streamedText(session.ask("args"))).toContain("--verbose");
    } finally {
      await session.stop();
    }
  });

  it("gives an error with no output of the process, and the session goes on after an error of the model", async () => {
    const session = await engine.start({ system: "S", tools: [thread] });
    await expect(streamedText(session.ask("limit"))).rejects.toThrow("The copilot has no answer at this time");
    expect(await streamedText(session.ask("args"))).toContain("--verbose");
    await expect(streamedText(session.ask("crash"))).rejects.toMatchObject({ message: expect.stringContaining("The copilot stopped before the end of the answer"), cause: { message: "the process of the session ended (exit 3)" } });
    await session.ended;
    expect(readdirSync(folder)).toEqual([]);
  });

  it("gives an error when the program does not exist", async () => {
    const session = await claudeEngine({ program: () => ({ command: join(base, "no-program"), prefix: [] }), folder }).start({ system: "S", tools: [] });
    await session.ended;
    expect(readdirSync(folder)).toEqual([]);
  });

  it("refuses a call of the tools with no token", async () => {
    const server = await startToolServer([thread]);
    try {
      const answer = await fetch(server.url, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "thread", arguments: { id: "t1" } } }) });
      expect(answer.status).toBe(401);
      expect(await answer.text()).not.toContain("t1");
    } finally {
      await server.close();
    }
  });

  it("gives the span of the start of the process in the trace of the question that starts it, from the spawn to the first line", async () => {
    const question = copilotTracer().startSpan("copilot.say");
    const session = await context.with(trace.setSpan(context.active(), question), () => engine.start({ system: "S", tools: [thread] }));
    try {
      expect(await streamedText(session.ask("args"))).toContain("--verbose");
      // The second answer of the same process starts no process.
      await streamedText(session.ask("args"));
    } finally {
      await session.stop();
      question.end();
    }
    const starts = (await capture.spans()).filter((span) => span.name === COPILOT_STAGE_NAMES.processStart);
    expect(starts).toHaveLength(1);
    expect(starts[0]!.parentSpanContext?.spanId).toBe(question.spanContext().spanId);
    expect(starts[0]!.spanContext().traceId).toBe(question.spanContext().traceId);
  });

  it("stops a process that ignores SIGTERM and the end of its input, after the grace", async () => {
    const session = await engine.start({ system: "S", tools: [] });
    expect(await streamedText(session.ask("deaf"))).toBe("deaf");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const stopped = session.stop();
      vi.advanceTimersByTime(END_GRACE_MS);
      await stopped;
    } finally {
      vi.useRealTimers();
    }
    expect(readdirSync(folder)).toEqual([]);
  });

  it("gives a warning with the error output of a process that ended by itself, and none for a stop", async () => {
    // `@procedures/shell` has its own record for the end of each program, also for a stop.
    const copilotRecords = async () => (await capture.logRecords()).filter((record) => record.instrumentationScope.name === COPILOT_SCOPE);
    const stopped = await engine.start({ system: "S", tools: [] });
    await streamedText(stopped.ask("args"));
    await stopped.stop();
    expect(await copilotRecords()).toEqual([]);
    const crashed = await engine.start({ system: "S", tools: [] });
    const error = await streamedText(crashed.ask("crash")).catch((caught: unknown) => caught as Error);
    await crashed.ended;
    // The words of the process go to the record of the host, and not to the reader.
    expect(String(error)).not.toContain("STDERRWORD");
    const [record, ...more] = await copilotRecords();
    expect(more).toEqual([]);
    expect(record).toMatchObject({ severityText: "WARN", body: "copilot: the process of a session ended (exit 3)", attributes: { "process.stderr": "STDERRWORD" } });
  });

  it("cleans the files of a session whose program refuses the start", async () => {
    const refused = claudeEngine({ program: () => { throw new Error("no lease of memory"); }, folder });
    await expect(refused.start({ system: "S", tools: [] })).rejects.toThrow("no lease of memory");
    expect(readdirSync(folder)).toEqual([]);
  });

  it("keeps no API key and no variable of another session in the environment", () => {
    expect(claudeEnvironment({ PATH: "p", ANTHROPIC_API_KEY: "k", CLAUDE_CODE_SESSION: "s", CLAUDECODE: "1", CLAUDE_CONFIG_DIR: "d" })).toEqual({ PATH: "p", CLAUDE_CONFIG_DIR: "d" });
  });
});
