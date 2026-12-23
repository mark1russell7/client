/** The help of the bin `procedures-mcp`. It is a file of its own, so `--help` loads no server. */

/** The text of `procedures-mcp --help`. */
export const LEAN_SERVER_HELP: string = [
  "procedures-mcp: an MCP server over stdio for the procedures of your bundles.",
  "",
  "Settings, from the environment:",
  "  MCP_BUNDLES          the bundles, with a comma between them: a package with a module entry or the path of a module file",
  "  MCP_LISTING          the form of the tool list",
  "  MCP_READ_ONLY        true: only the procedures that change nothing",
  "  MCP_TOOL_TIMEOUT_MS  the time limit of one call, in milliseconds",
  "  MCP_SERVER_NAME      the name of the server in the handshake",
  "  MCP_SERVER_VERSION   the version of the server in the handshake",
  "  MCP_DEBUG            true: more messages on stderr",
].join("\n");
