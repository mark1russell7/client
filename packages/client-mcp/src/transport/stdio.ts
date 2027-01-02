/**
 * Stdio Transport Wrapper
 *
 * Creates an MCP stdio transport for CLI usage.
 */

import type { Readable, Writable } from "node:stream";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

/** The streams that a running stdio face uses. The protocol permits one server for each stream. */
const streamsInUse = new WeakSet<object>();

/** This function tells if a running stdio face uses the stdin or the stdout of the process. */
export function processStdioInUse(): boolean {
  return streamsInUse.has(process.stdin) || streamsInUse.has(process.stdout);
}

/**
 * This function takes the two streams for one stdio face, and gives the function that frees them. It throws when
 * another face uses one of them: two servers on one stream give each request two answers.
 */
export function claimStdio(stdin: Readable, stdout: Writable): () => void {
  const streams: readonly object[] = [stdin, stdout];
  if (streams.some((stream) => streamsInUse.has(stream))) throw new Error("An MCP server uses this stdio already: stop it first, or give other streams");
  for (const stream of streams) streamsInUse.add(stream);
  return () => {
    for (const stream of streams) streamsInUse.delete(stream);
  };
}

/**
 * Create a stdio transport for MCP server.
 *
 * Stdio transport uses standard input/output for communication,
 * suitable for CLI tools and desktop app integrations. A test or an embedding gives other
 * streams: the defaults are `process.stdin` and `process.stdout`.
 *
 * @returns MCP stdio transport instance
 */
export function createStdioTransport(stdin?: Readable, stdout?: Writable): StdioServerTransport {
  return new StdioServerTransport(stdin, stdout);
}
