/** The start of the built MCP server over stdio, and the tools of its list, for the tests that pin them. */

import { spawn } from "node:child_process";
import { homedir } from "node:os";
import { createInterface } from "node:readline";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** The folder of this package. */
export const packageDir = join(dirname(fileURLToPath(import.meta.url)), "..");

/** The hints of a tool in the answer of `tools/list`. */
export interface ToolAnnotations {
  readOnlyHint?: boolean;
  destructiveHint?: boolean;
  idempotentHint?: boolean;
  openWorldHint?: boolean;
}

/** One answer of the server. */
export interface RpcResponse {
  result?: {
    tools?: Array<{ name: string; annotations?: ToolAnnotations; inputSchema?: unknown }>;
    nextCursor?: string;
    content?: Array<{ type: string; text: string }>;
    isError?: boolean;
  };
}

/**
 * A schema without the home folder of this machine: a description can name a default path in it
 * (the database of the sqlite tools). The path gets `<home>` and the separator `/`.
 */
export function portable(value: unknown): unknown {
  if (typeof value === "string") {
    return value
      .split(homedir())
      .join("<home>")
      .replace(/<home>[^\s)]*/g, (path) => path.replace(/\\/g, "/"));
  }
  if (Array.isArray(value)) return value.map(portable);
  if (value !== null && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, portable(item)]));
  return value;
}

/** The hints of a tool in words: "read only", or what it does when it changes something. */
export function hintsOf(annotations: ToolAnnotations | undefined): string {
  if (!annotations || Object.keys(annotations).length === 0) return "no hints (its operands decide)";
  if (annotations.readOnlyHint) return annotations.openWorldHint ? "read only, open world" : "read only";
  const parts = [annotations.destructiveHint === false ? "additive" : "destructive"];
  if (annotations.idempotentHint) parts.push("idempotent");
  if (annotations.openWorldHint) parts.push("open world");
  return parts.join(", ");
}

/** This function sends one request to the server, and gives its answer. */
export type ServerRequest = (method: string, params: unknown) => Promise<RpcResponse>;

/**
 * This function starts the built server over stdio, runs `use` with a request function, then
 * stops the server. `env` adds environment variables to the server process.
 */
export async function withServer<T>(
  use: (request: ServerRequest) => Promise<T>,
  env: Record<string, string> = {},
): Promise<T> {
  const child = spawn(process.execPath, [join(packageDir, "dist", "server.js")], {
    stdio: ["pipe", "pipe", "ignore"],
    env: { ...process.env, ...env },
  });
  const pending = new Map<number, (message: RpcResponse) => void>();
  let nextId = 1;
  createInterface({ input: child.stdout }).on("line", (line) => {
    try {
      const message = JSON.parse(line) as { id?: number };
      if (message.id !== undefined) pending.get(message.id)?.(message as RpcResponse);
    } catch {
      // not a JSON-RPC line
    }
  });
  const request = (method: string, params: unknown) =>
    new Promise<RpcResponse>((resolve) => {
      const id = nextId++;
      pending.set(id, resolve);
      child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    });

  try {
    await request("initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "tools-test", version: "0" },
    });
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
    return await use(request);
  } finally {
    child.kill();
  }
}

/** One tool of the list of the server. */
export type ListedTool = NonNullable<NonNullable<RpcResponse["result"]>["tools"]>[number];

/** This function gives each tool of each page of the list, in the order of the names. */
export async function listTools(request: ServerRequest): Promise<ListedTool[]> {
  const tools: ListedTool[] = [];
  let cursor: string | undefined;
  do {
    const response = await request("tools/list", cursor ? { cursor } : {});
    tools.push(...(response.result?.tools ?? []));
    cursor = response.result?.nextCursor;
  } while (cursor);
  // The order of the code units: the same on each machine
  return tools.sort(({ name: a }, { name: b }) => (a < b ? -1 : a > b ? 1 : 0));
}
