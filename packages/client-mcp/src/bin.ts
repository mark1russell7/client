#!/usr/bin/env node
/**
 * The `procedures-mcp` executable: the lean MCP server of `lean.ts`. With `--help` it prints its use
 * and starts no server. A flag that it does not know, or an error of the start, goes to stderr, and the exit code is 1.
 * The parser is the one of Node, so the start loads no command-line package.
 */
import { parseArgs } from "node:util";
import { errorMessage } from "@mark1russell7/text";
import { createPrinter } from "@mark1russell7/text/print";
import { LEAN_SERVER_HELP, runLeanServer } from "./lean.js";

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { help: { type: "boolean", short: "h" } } });
  if (values.help === true) createPrinter({ out: process.stdout }).line(LEAN_SERVER_HELP);
  else await runLeanServer();
}

main().catch((error: unknown) => {
  createPrinter({ out: process.stderr }).line(`[procedures-mcp] ${errorMessage(error)}`);
  process.exit(1);
});
