/**
 * The settings that each MCP server of this repository reads from its environment: the listing and
 * the time limit of a call. `lean.ts` and `@procedures/mcp-dev-tools` use them.
 */

import type { McpToolListing } from "./transport/search-listing.js";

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
