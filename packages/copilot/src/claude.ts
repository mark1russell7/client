/**
 * The engine of the copilot over the Claude CLI: one headless process for each session, with stream-json input and output.
 *
 * - The host gives the program, so a host can start it through a lease of memory. The session has no built-in tool, no setting of a
 *   user and no session file. It has only the tools of the copilot, over MCP. No tool writes a record: a tool reads, or it proposes a change.
 * - The MCP host listens on the loopback address, at a port of the system. It has one random token for each session. The token goes to the
 *   process in a file of mode 600, not in the arguments, and the engine deletes the file after the start.
 * - The process runs on the login of this computer. The engine reads no login file, and it removes the API keys from the environment.
 * - An error that a reader sees has no output of the process. The end of that output goes to the log record.
 * - `@procedures/claude-cli` runs one detached turn. This engine keeps one warm process for many questions, so it writes the input lines
 *   and reads the output lines itself.
 */
import { randomBytes } from "node:crypto";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { createProcedure, createRegistry, ms, zodAdapter, type AnyProcedure } from "@procedures/client";
import { createMcpHost, type McpHost } from "@procedures/mcp-server";
import { createLineSplitter, endCommand, spawnProgram } from "@procedures/shell/command";
import { z } from "zod";
import { processStartSpan } from "./stages.js";
import type { CopilotEngine, EngineEvent, EngineFile, EngineSession } from "./broker.js";
import { COPILOT_ATTRIBUTES, copilotRecords } from "./telemetry.js";
import type { CopilotTool } from "./tool.js";

/** The name of the MCP server of the copilot, which the names of its tools have as a prefix. */
const SERVER = "copilot";
const TOOL_PREFIX = `mcp__${SERVER}__`;

/** A program with the arguments that come before the arguments of the CLI, for example a lease of memory. */
export interface ClaudeProgram {
  readonly command: string;
  readonly prefix: readonly string[];
}

/** The options of the engine. */
export interface ClaudeEngineOptions {
  /** The program that takes the arguments of the Claude CLI. A function gives it at each start of a session, so it can refuse the start. */
  readonly program: ClaudeProgram | (() => ClaudeProgram);
  /** The folder for the files of the sessions. The engine makes it with the mode 0700. */
  readonly folder: string;
  /** The model. The default is `sonnet`. */
  readonly model?: string | undefined;
}

/** This function gives the arguments of the CLI for one session. */
export function claudeArguments(options: { readonly model: string; readonly config: string; readonly system: string }): string[] {
  return [
    "-p", "--verbose", "--model", options.model, "--effort", "low",
    "--input-format", "stream-json", "--output-format", "stream-json", "--include-partial-messages",
    "--setting-sources", "project", "--strict-mcp-config", "--mcp-config", options.config,
    "--tools", "", "--allowedTools", `mcp__${SERVER}`, "--no-session-persistence", "--system-prompt", options.system,
  ];
}

/** This function gives the environment of the process, with no API key and no variable of another Claude session. The folder of the login stays. */
export function claudeEnvironment(env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  return Object.fromEntries(Object.entries(env).filter(([name]) => name === "CLAUDE_CONFIG_DIR" || !/^(CLAUDE|ANTHROPIC)/i.test(name)));
}

/** A read-only tool as a procedure, for the MCP host. The tool checks its input again. */
function toolProcedure(tool: CopilotTool): AnyProcedure {
  return createProcedure()
    .path([SERVER, tool.name])
    .input(zodAdapter(tool.input))
    .output(zodAdapter(z.string()))
    .meta({ description: tool.description, output: "text", effects: { reads: [SERVER], writes: [], destructive: false } })
    .handler(async (input: unknown) => tool.run(input))
    .build() as AnyProcedure;
}

interface ToolServer {
  readonly url: string;
  readonly token: string;
  close(): Promise<void>;
}

/** This function starts the MCP host of one session on the loopback address. */
export async function startToolServer(tools: readonly CopilotTool[]): Promise<ToolServer> {
  const token = randomBytes(32).toString("base64url");
  const registry = createRegistry();
  for (const tool of tools) registry.register(toolProcedure(tool));
  // A registry has the procedures of the core too, for example `chain`. The surface gives only the tools of the copilot.
  const host: McpHost = createMcpHost({ registry, surface: [`${SERVER}.*`], readOnly: true, policy: { token }, name: SERVER, toolName: (path) => path.at(-1) ?? "", json: "compact", faces: { http: { path: "/mcp" } } });
  await host.start();
  const server: Server = createServer((req, res) => {
    if (!host.handleHttp(req, res)) res.writeHead(404).end();
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  server.unref();
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`,
    token,
    close: async () => {
      server.close();
      server.closeAllConnections();
      await host.stop({ grace: ms(0) });
    },
  };
}

/** One answer that comes: a queue of events with an end. */
class Answer implements AsyncIterable<EngineEvent> {
  private readonly events: EngineEvent[] = [];
  private end: { readonly error?: Error } | undefined;
  private wake: () => void = () => undefined;
  /** True after the first text block, so the next block starts a new paragraph. */
  texts = false;

  push(event: EngineEvent): void {
    this.events.push(event);
    this.wake();
  }

  finish(error?: Error): void {
    this.end ??= error === undefined ? {} : { error };
    this.wake();
  }

  async *[Symbol.asyncIterator](): AsyncGenerator<EngineEvent, void, undefined> {
    for (;;) {
      const event = this.events.shift();
      if (event !== undefined) yield event;
      else if (this.end?.error !== undefined) throw this.end.error;
      else if (this.end !== undefined) return;
      else await new Promise<void>((resolve) => (this.wake = resolve));
    }
  }
}

/** The fields that the engine reads of one line of the CLI. */
interface ClaudeLine {
  readonly type?: string;
  readonly subtype?: string;
  readonly is_error?: boolean;
  /** The tokens of one answer. */
  readonly usage?: Readonly<Partial<Record<"input_tokens" | "output_tokens" | "cache_read_input_tokens" | "cache_creation_input_tokens", number>>>;
  /** The estimated cost of all the answers of the process so far. */
  readonly total_cost_usd?: number;
  readonly event?: { readonly type?: string; readonly content_block?: { readonly type?: string; readonly name?: string }; readonly delta?: { readonly type?: string; readonly text?: string } };
}

/** This function gives the tokens and the cost of one answer from its result line. `before` is the cost of the process before the answer. */
function usageOf({ usage, total_cost_usd: total }: ClaudeLine, before: number): EngineEvent {
  return {
    type: "usage", inputTokens: usage?.input_tokens ?? 0, outputTokens: usage?.output_tokens ?? 0,
    cacheReadTokens: usage?.cache_read_input_tokens ?? 0, cacheWriteTokens: usage?.cache_creation_input_tokens ?? 0, costUsd: Math.max(0, (total ?? before) - before),
  };
}

/** This function puts one line of the CLI into the current answer. It gives true at the end of the answer. */
function readLine(line: ClaudeLine, answer: Answer, costBefore: number): boolean {
  if (line.type === "result") {
    if (line.usage !== undefined || line.total_cost_usd !== undefined) answer.push(usageOf(line, costBefore));
    answer.finish(line.is_error === true ? new Error("The copilot has no answer at this time. Ask again.") : undefined);
    return true;
  }
  const event = line.type === "stream_event" ? line.event : undefined;
  if (event?.type === "content_block_start" && event.content_block?.type === "tool_use") answer.push({ type: "tool", name: (event.content_block.name ?? "").replace(TOOL_PREFIX, "") });
  if (event?.type === "content_block_start" && event.content_block?.type === "text") {
    if (answer.texts) answer.push({ type: "text", text: "\n\n" });
    answer.texts = true;
  }
  if (event?.type === "content_block_delta" && event.delta?.type === "text_delta" && event.delta.text) answer.push({ type: "text", text: event.delta.text });
  return false;
}

function parsed(line: string): ClaudeLine | undefined {
  try {
    return JSON.parse(line) as ClaudeLine;
  } catch {
    return undefined;
  }
}

/** This function makes the real engine. It starts no process before the first question. */
export function claudeEngine(options: ClaudeEngineOptions): CopilotEngine {
  return {
    start: async ({ system, tools }) => {
      const program = typeof options.program === "function" ? options.program() : options.program;
      const { folder } = options;
      await mkdir(folder, { recursive: true, mode: 0o700 });
      const home = await mkdtemp(join(folder, "session-"));
      const server = await startToolServer(tools);
      // The process works in an empty folder, next to the file with the token. The file goes away at the first output.
      const work = join(home, "work");
      const config = join(home, "mcp.json");
      const clean = async (): Promise<void> => {
        await server.close();
        await rm(home, { recursive: true, force: true });
      };
      try {
        await mkdir(work);
        await writeFile(config, JSON.stringify({ mcpServers: { [SERVER]: { type: "http", url: server.url, headers: { Authorization: `Bearer ${server.token}` } } } }), { mode: 0o600 });
        return claudeSession(program, claudeArguments({ model: options.model ?? "sonnet", config, system }), work, config, clean);
      } catch (error) {
        await clean();
        throw error;
      }
    },
  };
}

/** This function gives the content block of an image or a PDF: the file goes as base64, before the text of the question. */
export function fileBlock(file: EngineFile): Record<string, unknown> {
  const source = { type: "base64", media_type: file.type, data: file.data };
  return file.kind === "image" ? { type: "image", source } : { type: "document", source, title: file.name };
}

function claudeSession(program: ClaudeProgram, args: readonly string[], cwd: string, config: string, clean: () => Promise<void>): EngineSession {
  // The span of the start of the process: from the spawn to the first line, in the trace of the question that starts it.
  let booting = processStartSpan();
  const booted = (): void => {
    booting?.end();
    booting = undefined;
  };
  const child = spawnProgram(program.command, [...program.prefix, ...args], { cwd, env: claudeEnvironment(), stdio: ["pipe", "pipe", "pipe"], windowsHide: true, detached: process.platform !== "win32" });
  let answer: Answer | undefined;
  let over = false;
  let stopped = false;
  let cost = 0;
  let tail = "";
  const lines = createLineSplitter();
  child.stdout!.on("data", (chunk: Buffer) => {
    for (const text of lines.push(chunk)) {
      const line = parsed(text);
      if (line === undefined) continue;
      booted();
      if (line.type === "system" && line.subtype === "init") void rm(config, { force: true });
      if (answer !== undefined && readLine(line, answer, cost)) answer = undefined;
      if (line.type === "result") cost = line.total_cost_usd ?? cost;
    }
  });
  child.stderr!.on("data", (chunk: Buffer) => (tail = `${tail}${chunk.toString("utf8")}`.slice(-2_000)));
  // A write to a process that ended gives an error here. The end of the process has the cause.
  child.stdin!.on("error", () => undefined);
  let noEnd = (): void => undefined;
  const ended = new Promise<void>((resolve) => {
    const end = (cause: string): void => {
      if (over) return;
      over = true;
      booted();
      if (!stopped) copilotRecords.warn(`copilot: the process of a session ended (${cause})`, { [COPILOT_ATTRIBUTES.cause]: "ended", "process.stderr": tail });
      // The cause names the exit only. The error output can hold words of the person, so it stays in the warning.
      answer?.finish(new Error("The copilot stopped before the end of the answer. Ask again.", { cause: new Error(`the process of the session ended (${cause})`) }));
      answer = undefined;
      void clean().catch((error: unknown) => void copilotRecords.error("copilot: the files of a session stay", error)).then(() => resolve());
    };
    noEnd = () => end("no end after SIGKILL");
    child.once("error", (error) => end(error.message));
    child.once("close", (code, signal) => end(signal ?? `exit ${String(code)}`));
  });
  return {
    ended,
    ask: (text, files = []) => {
      if (over) throw new Error("The copilot stopped. Ask again.");
      const next = new Answer();
      answer = next;
      child.stdin!.write(`${JSON.stringify({ type: "user", message: { role: "user", content: [...files.map(fileBlock), { type: "text", text }] } })}\n`);
      return next;
    },
    stop: async () => {
      if (!over) {
        stopped = true;
        child.stdin!.end();
        // A process that ignores SIGTERM, or a descendant that keeps its pipes, does not hold the stop
        endCommand(child, { noEnd });
      }
      await ended;
    },
  };
}
