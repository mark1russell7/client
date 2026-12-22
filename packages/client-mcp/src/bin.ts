#!/usr/bin/env node
/**
 * The `procedures-mcp` executable: the lean MCP server of `lean.ts`. An error of the start goes to
 * stderr, and the exit code is 1.
 */
import { runLeanServer } from "./lean.js";

runLeanServer().catch((error: unknown) => {
  console.error("[procedures-mcp]", error instanceof Error ? error.message : error);
  process.exit(1);
});
