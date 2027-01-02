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
import { readFileSync } from "node:fs";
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

/** What the error of the start reads of a `package.json`. */
interface Manifest {
  readonly version?: string;
  readonly peerDependencies?: Readonly<Record<string, string>>;
}

/** The manifest at a URL, or undefined: the text of an error needs no second error. */
function manifestAt(url: URL): Manifest | undefined {
  try {
    return JSON.parse(readFileSync(url, "utf8")) as Manifest;
  } catch {
    return undefined;
  }
}

/** The version of the installed client, from the nearest manifest above its entry file. */
function clientVersion(): string | undefined {
  for (let folder = new URL(".", import.meta.resolve("@procedures/client")); ; folder = new URL("..", folder)) {
    const manifest = manifestAt(new URL("package.json", folder));
    if (manifest?.version !== undefined) return manifest.version;
    if (folder.pathname === new URL("..", folder).pathname) return undefined;
  }
}

/** This function loads the server of the library, which uses the installed client. Its error names the two versions. */
async function libraryServer(): Promise<typeof import("./lean.js")> {
  try {
    return await import("./lean.js");
  } catch (error) {
    const installed = clientVersion() ?? "of no known version";
    const wanted = manifestAt(new URL("../package.json", import.meta.url))?.peerDependencies?.["@procedures/client"] ?? "another version";
    throw new Error(
      `the server does not load with the installed @procedures/client ${installed}. This server is made for ${wanted}: install that version. ${errorMessage(error)}`,
      { cause: error },
    );
  }
}

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { help: { type: "boolean", short: "h" } } });
  if (values.help === true) createPrinter({ out: process.stdout }).line(LEAN_SERVER_HELP);
  else {
    const { runLeanServer } = clientIsInstalled() ? await libraryServer() : await import("./standalone.js");
    await runLeanServer();
  }
}

main().catch((error: unknown) => {
  createPrinter({ out: process.stderr }).line(`[procedures-mcp] ${errorMessage(error)}`);
  process.exit(1);
});
