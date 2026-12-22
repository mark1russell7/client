#!/usr/bin/env node
/**
 * The `procedures-mcp` executable: the lean MCP server of `lean.ts`. With `--help` it prints its use
 * and starts no server. An error of the start goes to stderr, and the exit code is 1.
 */
import { errorMessage } from "@mark1russell7/text";
import { createPrinter } from "@mark1russell7/text/print";
import { LEAN_SERVER_HELP, runLeanServer } from "./lean.js";

if (process.argv.slice(2).some((arg) => arg === "--help" || arg === "-h")) {
  createPrinter({ out: process.stdout }).line(LEAN_SERVER_HELP);
} else {
  runLeanServer().catch((error: unknown) => {
    createPrinter({ out: process.stderr }).line(`[procedures-mcp] ${errorMessage(error)}`);
    process.exit(1);
  });
}
