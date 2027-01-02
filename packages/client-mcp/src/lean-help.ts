/** The help of the bin `procedures-mcp`. It is a file of its own, so `--help` loads no server. */

import { DEFAULT_LEAN_NAME, DEFAULT_SERVER_VERSION, DEFAULT_TOOL_TIMEOUT_MS } from "./server-config.js";

/** The text of `procedures-mcp --help`. */
export const LEAN_SERVER_HELP: string = [
  "procedures-mcp: an MCP server over stdio for the procedures of your bundles.",
  "",
  "Settings, from the environment:",
  "  MCP_BUNDLES          the bundles, with a comma between them: a package with a module entry or the path of a module file. No default",
  "  MCP_LISTING          each: one tool for each procedure (the default). search: three tools that find, describe and call the others",
  "  MCP_READ_ONLY        true or 1: only the procedures that change nothing. Default: false",
  `  MCP_TOOL_TIMEOUT_MS  the time limit of one call, in milliseconds. 0: no limit. Default: ${String(DEFAULT_TOOL_TIMEOUT_MS)}`,
  `  MCP_SERVER_NAME      the name of the server in the handshake. Default: ${DEFAULT_LEAN_NAME}`,
  `  MCP_SERVER_VERSION   the version of the server in the handshake. Default: ${DEFAULT_SERVER_VERSION}`,
  "  MCP_DEBUG            true or 1: more messages on stderr. Default: false",
  "",
  "An empty value is the default.",
].join("\n");
