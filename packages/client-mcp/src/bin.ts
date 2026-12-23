#!/usr/bin/env node
/**
 * The `procedures-mcp` executable: the lean MCP server of `lean.ts`. With `--help` it prints its use
 * and starts no server. A flag that it does not know, or an error of the start, goes to stderr, and the exit code is 1.
 * The parser is the one of Node, so the start loads no command-line package.
 *
 * An install of this package alone has no other package, and the start uses the server in one file.
 * With `@procedures/client` next to this package, the start uses the server of the library. Then the
 * tools and the server use one copy of the client: a mark of an untrusted text is in the memory of one copy.
 */
import { parseArgs } from "node:util";
import { errorMessage } from "@mark1russell7/text";
import { createPrinter } from "@mark1russell7/text/print";
import { LEAN_SERVER_HELP } from "./lean-help.js";

/** This function tells if Node.js finds `@procedures/client` from this file. */
function clientIsInstalled(): boolean {
  try {
    import.meta.resolve("@procedures/client");
    return true;
  } catch {
    return false;
  }
}

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { help: { type: "boolean", short: "h" } } });
  if (values.help === true) createPrinter({ out: process.stdout }).line(LEAN_SERVER_HELP);
  else {
    const { runLeanServer } = clientIsInstalled() ? await import("./lean.js") : await import("./standalone.js");
    await runLeanServer();
  }
}

main().catch((error: unknown) => {
  createPrinter({ out: process.stderr }).line(`[procedures-mcp] ${errorMessage(error)}`);
  process.exit(1);
});
