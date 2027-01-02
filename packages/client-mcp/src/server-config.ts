/**
 * The settings that each MCP server of this repository reads from its environment: the listing and
 * the time limit of a call. `lean.ts` and `@procedures/mcp-dev-tools` use them.
 */

import type { McpToolListing } from "./transport/search-listing.js";

/** The name of a server in the MCP handshake, when its host gives none. */
export const DEFAULT_SERVER_NAME = "procedure-server";

/** The name of the lean server (`procedures-mcp`) in the MCP handshake, when its environment gives none. */
export const DEFAULT_LEAN_NAME = "procedures-mcp";

/** The version of a server in the MCP handshake, when its host gives none. */
export const DEFAULT_SERVER_VERSION = "1.0.0";

/** The default time limit of a tool call: a build or a test run can take minutes. */
export const DEFAULT_TOOL_TIMEOUT_MS = 600_000;

/**
 * The listing from its environment variable. A value that is not a listing is an error: without
 * this check, a mistake gives each tool to the context of the model.
 */
export function parseListing(value: string | undefined): McpToolListing | undefined {
  if (value === undefined || value.trim() === "") return undefined;
  const listing = value.trim();
  if (listing !== "each" && listing !== "search") throw new Error(`MCP_LISTING is "each" or "search", not "${listing}"`);
  return listing;
}

/** The time limit from its environment variable. A value that is not a number gives the default. */
export function parseTimeout(value: string | undefined): number {
  if (value === undefined || value.trim() === "") return DEFAULT_TOOL_TIMEOUT_MS;
  const ms = Number(value);
  return Number.isFinite(ms) && ms >= 0 ? ms : DEFAULT_TOOL_TIMEOUT_MS;
}

/**
 * The time limit from its environment variable. An empty value gives the default. A value that is
 * not a number of zero or more is an error: without it, a mistake gives a limit that nobody asked for.
 */
export function timeoutSetting(value: string | undefined): number {
  const text = value?.trim() ?? "";
  if (text === "") return DEFAULT_TOOL_TIMEOUT_MS;
  const ms = Number(text);
  if (!Number.isFinite(ms) || ms < 0) throw new Error(`MCP_TOOL_TIMEOUT_MS is a number of milliseconds of zero or more, not "${text}"`);
  return ms;
}

/** A text setting without the spaces at its ends. An empty value gives the default. */
export function textSetting(value: string | undefined, fallback: string): string {
  const text = value?.trim() ?? "";
  return text === "" ? fallback : text;
}
