import type { RestReply } from "./rest.js";

/** This function gives one header of a reply with its name in lowercase, or `undefined`. */
export function header(reply: RestReply, name: string): string | undefined {
  for (const [key, value] of Object.entries(reply.headers)) {
    if (key.toLowerCase() !== name) continue;
    return typeof value === "string" ? value : value.join(", ");
  }
  return undefined;
}
