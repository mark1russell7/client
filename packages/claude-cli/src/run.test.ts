/**
 * The run of the CLI: a fake streamer for the options, and a real Node process in place of the
 * `claude` program for the stdin, the time limit, the abort signal and the span of the command.
 */

import { fileURLToPath } from "node:url";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { COMMAND_SPAN_ATTRIBUTES, SHELL_TRACER_NAME, type CommandStreamItem, type StreamCommandOptions } from "@procedures/shell/command";
import { readFileSync } from "node:fs";
import { claudeRunCommand, runClaude, runClaudeToEnd, type ClaudeRunItem, type CommandStreamer } from "./run.js";

const FIXTURE = fileURLToPath(new URL("../test/fixtures/run-success.ndjson", import.meta.url));
const FIXTURE_LINES = readFileSync(FIXTURE, "utf8").trimEnd().split("\n");
const PROMPT = "Read the README and say what it holds";

/** A fake streamer: it records the call, and gives the lines of the fixture, one stderr line and the exit. */
function fakeStreamer(exit: Partial<Extract<CommandStreamItem, { type: "exit" }>> = {}) {
  const calls: { command: string; options: StreamCommandOptions }[] = [];
  let closed = false;
  const streamer: CommandStreamer = async function* (command, options) {
    calls.push({ command, options });
    try {
      for (const line of FIXTURE_LINES) yield { type: "stdout", line };
      yield { type: "stderr", line: "warning: a slow MCP server" };
      yield { type: "exit", exitCode: 0, duration: 5, ...exit };
    } finally {
      closed = true;
    }
  };
  return { streamer, calls, closed: () => closed };
}

async function collect(items: AsyncIterable<ClaudeRunItem>): Promise<ClaudeRunItem[]> {
  const out: ClaudeRunItem[] = [];
  for await (const item of items) out.push(item);
  return out;
}

describe("runClaude with a fake streamer", () => {
  it("starts the program with argv, the prompt on stdin and the limits, and gives the events then the record", async () => {
    const fake = fakeStreamer();
    const controller = new AbortController();
    const items = await collect(
      runClaude({ prompt: PROMPT, executable: "/opt/claude", model: "opus", maxTurns: 5, env: { A_FLAG: "1" }, cwd: "/work", timeoutMs: 1000, signal: controller.signal, streamer: fake.streamer })
    );
    expect(fake.calls).toHaveLength(1);
    const call = fake.calls[0]!;
    expect(call.command).toBe("/opt/claude");
    expect(call.options).toMatchObject({
      args: ["-p", "--output-format", "stream-json", "--verbose", "--model", "opus", "--max-turns", "5"],
      env: { A_FLAG: "1" },
      cwd: "/work",
      input: PROMPT,
      timeout: 1000,
      signal: controller.signal,
    });
    // The prompt is never an argument
    expect(call.options.args).not.toContain(PROMPT);
    expect(items.at(-1)?.type).toBe("record");
    expect(items.filter((item) => item.type === "record")).toHaveLength(1);
    const events = items.flatMap((item) => (item.type === "event" ? [item.event] : []));
    expect(events.at(-1)).toEqual({ type: "log", text: "warning: a slow MCP server" });
    const record = (items.at(-1) as Extract<ClaudeRunItem, { type: "record" }>).record;
    expect(record).toMatchObject({ exitCode: 0, finished: true, isError: false, turns: 7, logs: ["warning: a slow MCP server"] });
    expect(record.refusals).toHaveLength(2);
  });

  it("gives the time-out and the signal of the exit in the record", async () => {
    const { record } = await runClaudeToEnd({ prompt: PROMPT, executable: "/opt/claude", streamer: fakeStreamer({ exitCode: 1, signal: "SIGTERM", timedOut: true }).streamer });
    expect(record).toMatchObject({ exitCode: 1, signal: "SIGTERM", timedOut: true, isError: true });
  });

  it("stops the program when the reader stops early", async () => {
    const fake = fakeStreamer();
    for await (const item of runClaude({ prompt: PROMPT, executable: "/opt/claude", streamer: fake.streamer })) {
      if (item.type === "event") break;
    }
    expect(fake.closed()).toBe(true);
  });

  it.each([
    ["print mode off", { print: false }, /print mode/],
    ["another output format", { outputFormat: "json" as const }, /stream-json/],
    ["no --verbose", { verbose: false }, /--verbose/],
    ["an empty prompt", { prompt: "  " }, /prompt/],
  ])("refuses %s before a start", async (_name, options, error) => {
    const fake = fakeStreamer();
    await expect(collect(runClaude({ prompt: PROMPT, executable: "/opt/claude", streamer: fake.streamer, ...options }))).rejects.toThrow(error);
    expect(fake.calls).toHaveLength(0);
  });

  it("drops a blank line of stderr, and gives a record when the lines end with no exit item", async () => {
    const streamer: CommandStreamer = async function* () {
      yield { type: "stderr", line: "   " };
    };
    const { record, events } = await runClaudeToEnd({ prompt: PROMPT, executable: "/opt/claude", streamer });
    expect(events).toEqual([]);
    expect(record).toMatchObject({ exitCode: 1, finished: false, isError: true, logs: [] });
  });

  it("refuses a host with no claude program", () => {
    for (const [name, text] of Object.entries({ CLAUDE_BIN: "", PATH: "", Path: "", HOME: "/no-such-home", USERPROFILE: "/no-such-home" })) vi.stubEnv(name, text);
    try {
      expect(() => claudeRunCommand({})).toThrow(/was not found.*CLAUDE_BIN/);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("refuses a batch file on Windows, because it does not start without a shell", () => {
    const platform = Object.getOwnPropertyDescriptor(process, "platform")!;
    Object.defineProperty(process, "platform", { ...platform, value: "win32" });
    try {
      expect(() => claudeRunCommand({ executable: "D:\\tools\\claude.CMD" })).toThrow(/batch file/);
      expect(claudeRunCommand({ executable: "D:\\tools\\claude.exe" }).command).toBe("D:\\tools\\claude.exe");
    } finally {
      Object.defineProperty(process, "platform", platform);
    }
  });

  it("puts the arguments of the program before the flags", () => {
    expect(claudeRunCommand({ executable: "node", executableArgs: ["/opt/cli.js"], effort: "low" })).toEqual({
      command: "node",
      args: ["/opt/cli.js", "-p", "--output-format", "stream-json", "--verbose", "--effort", "low"],
      env: {},
    });
  });
});

/** A Node program in place of `claude`: it reads the prompt on stdin, writes the fixture and the prompt, and one stderr line. */
const FAKE_CLAUDE = [
  "let input = '';",
  "process.stdin.setEncoding('utf8');",
  "process.stdin.on('data', (chunk) => { input += chunk; });",
  "process.stdin.on('end', () => {",
  "  const lines = require('node:fs').readFileSync(process.env.FIXTURE, 'utf8').trimEnd().split('\\n');",
  "  const result = lines.pop();",
  "  for (const line of lines) process.stdout.write(line + '\\n');",
  "  process.stdout.write(JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: 'prompt: ' + input + ' args: ' + process.argv.slice(1).join(' ') }] } }) + '\\n');",
  "  process.stderr.write('a warning\\n');",
  "  process.stdout.write(result);",
  "});",
].join("\n");

/** A Node program in place of `claude` that never ends. */
const HANGING_CLAUDE = "setInterval(() => {}, 1000);";

const capture = captureTelemetry();

beforeAll(() => {
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
});

afterAll(async () => {
  await capture.shutdown();
  context.disable();
});

describe("runClaude with a real process", () => {
  let unregister: () => void = () => undefined;
  beforeAll(() => {
    unregister = capture.register();
  });
  afterAll(() => unregister());
  afterEach(async () => {
    await capture.reset();
  });

  it("gives the prompt on stdin, the flags as argv and the environment, and records the run", async () => {
    const { record, events } = await runClaudeToEnd({
      prompt: PROMPT,
      executable: process.execPath,
      executableArgs: ["-e", FAKE_CLAUDE, "--"],
      model: "opus",
      env: { FIXTURE },
    });
    expect(events).toContainEqual({ type: "text", text: `prompt: ${PROMPT} args: -p --output-format stream-json --verbose --model opus` });
    expect(events).toContainEqual({ type: "log", text: "a warning" });
    expect(record).toMatchObject({ exitCode: 0, finished: true, isError: false, sessionId: "5362494e-a534-412f-b12d-b6a15d5f39b1", logs: ["a warning"] });
  });

  it("makes one span of the command with the process attributes, and no prompt in it", async () => {
    await runClaudeToEnd({ prompt: PROMPT, executable: process.execPath, executableArgs: ["-e", FAKE_CLAUDE, "--"], env: { FIXTURE } });
    const spans = (await capture.spans()).filter((span) => span.instrumentationScope.name === SHELL_TRACER_NAME);
    expect(spans).toHaveLength(1);
    const span = spans[0]!;
    expect(span.attributes[COMMAND_SPAN_ATTRIBUTES.exitCode]).toBe(0);
    expect(typeof span.attributes[COMMAND_SPAN_ATTRIBUTES.pid]).toBe("number");
    expect(String(span.attributes[COMMAND_SPAN_ATTRIBUTES.executableName])).toMatch(/^node/);
    expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events })).not.toContain(PROMPT);
  });

  it("stops the process tree at the time limit", async () => {
    const { record } = await runClaudeToEnd({ prompt: PROMPT, executable: process.execPath, executableArgs: ["-e", HANGING_CLAUDE, "--"], timeoutMs: 300 });
    expect(record).toMatchObject({ timedOut: true, finished: false, isError: true });
  });

  it("stops the process tree when the signal aborts", async () => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 300);
    const { record } = await runClaudeToEnd({ prompt: PROMPT, executable: process.execPath, executableArgs: ["-e", HANGING_CLAUDE, "--"], signal: controller.signal });
    expect(record).toMatchObject({ aborted: true, finished: false, isError: true });
  });
});
