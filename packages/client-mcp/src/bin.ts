#!/usr/bin/env node
/**
 * The `procedures-mcp` executable: the lean MCP server of `lean.ts`. An error of the start goes to
 * stderr, and the exit code is 1.
 */
import { errorMessage } from "@mark1russell7/text";
import { createPrinter } from "@mark1russell7/text/print";
import { runLeanServer } from "./lean.js";

runLeanServer().catch((error: unknown) => {
  createPrinter({ out: process.stderr }).line(`[procedures-mcp] ${errorMessage(error)}`);
  process.exit(1);
});
