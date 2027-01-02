/**
 * The settings that each MCP server of this repository reads from its environment: the listing, the
 * switches and the time limit of a call. `lean.ts` and `@procedures/mcp-dev-tools` use them.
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

/** The texts of a switch that is on, and of a switch that is off. */
const SWITCH_ON = ["true", "1", "yes", "on"];
const SWITCH_OFF = ["false", "0", "no", "off"];

/**
 * This function reads a switch from its environment variable, for example `MCP_READ_ONLY`. The case
 * and the spaces at the ends do not count. A missing or an empty value gives the default. Each other
 * text is an error: without it, a mistake in a safety switch starts a server that can write.
 */
export function parseSwitch(name: string, value: string | undefined, fallback: boolean = false): boolean {
  const text = value?.trim().toLowerCase() ?? "";
  if (text === "") return fallback;
  if (SWITCH_ON.includes(text)) return true;
  if (SWITCH_OFF.includes(text)) return false;
  throw new Error(`${name} is one of ${[...SWITCH_ON, ...SWITCH_OFF].join(", ")}, not "${value}"`);
}

/** The time limit from its environment variable. A value that is not a number gives the default. */
export function parseTimeout(value: string | undefined): number {
  if (value === undefined || value.trim() === "") return DEFAULT_TOOL_TIMEOUT_MS;
  const ms = Number(value);
  return Number.isFinite(ms) && ms >= 0 ? ms : DEFAULT_TOOL_TIMEOUT_MS;
}
