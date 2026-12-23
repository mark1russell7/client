/**
 * The names of the resources of an effect, and their order.
 *
 * Most names are equal or different. The name `network` also has parts: `network:<origin>` is one
 * origin outside the host, for example `network:api.example.com`. The wide name covers each of its
 * parts, so `network` permits `network:api.example.com`, and not the other way round.
 *
 * This order gives each comparison of the capabilities:
 * - `coversResource(a, b)`: a permit of `a` also permits `b`.
 * - `meetResource(a, b)`: the name that two permits both permit, for a narrowing.
 * - `joinResource(a, b)`: the narrowest name that covers the two, for the common effect of two branches.
 *
 * Only `network` has parts. A name of an application with a colon, for example `collection:items`,
 * stays one name: a host that permits `collection` does not get it by accident.
 *
 * An origin has no wildcard and no subdomain rule. A name that is not in the canonical form of
 * `networkResource()` fits no permit of an origin, so it fails closed. This file imports nothing.
 */

/** The resource names that have parts, each with a colon after it. */
const WIDE = ["network"] as const;

/** The default port of each protocol that `networkResource()` reads, and the port that a name leaves out. */
const PORTS: Readonly<Record<string, string>> = { "https:": "", "wss:": "", "http:": ":80", "ws:": ":80" };

/** The wide name of a part (`network` for `network:api.example.com`), or undefined for each other name. */
function wideOf(name: string): string | undefined {
  return WIDE.find((wide) => name.length > wide.length + 1 && name.startsWith(`${wide}:`));
}

/** True when a permit of the resource `wide` also permits the resource `name`. */
export function coversResource(wide: string, name: string): boolean {
  return wide === name || wideOf(name) === wide;
}

/** True when one name of a permit covers the resource `name`. */
export function permitsResource(permit: readonly string[], name: string): boolean {
  return permit.some((wide) => coversResource(wide, name));
}

/** The resource that `a` and `b` both cover, or undefined when they have none in common. */
export function meetResource(a: string, b: string): string | undefined {
  if (coversResource(a, b)) return b;
  return coversResource(b, a) ? a : undefined;
}

/** The narrowest resource that covers `a` and `b`, or undefined when no resource covers the two. */
export function joinResource(a: string, b: string): string | undefined {
  if (coversResource(a, b)) return a;
  if (coversResource(b, a)) return b;
  const wide = wideOf(a);
  return wide !== undefined && wide === wideOf(b) ? wide : undefined;
}

/** True when a change of the resource `a` can change what a read of the resource `b` gives. */
export function overlapsResource(a: string, b: string): boolean {
  return meetResource(a, b) !== undefined;
}

/**
 * This function gives the resource name of the origin of a URL: `network:` and the host in
 * lowercase. The port follows when it is not 443. Thus `http://api.example.com` gives
 * `network:api.example.com:80`, and a permit of the encrypted origin does not permit it.
 *
 * It throws for a URL that is not `https:`, `http:`, `wss:` or `ws:`. The message does not show the URL,
 * because a URL can hold a credential.
 */
export function networkResource(url: string | URL): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("networkResource: the text is not a URL");
  }
  const port = PORTS[parsed.protocol];
  if (port === undefined) throw new Error(`networkResource: the protocol ${parsed.protocol} has no origin. Use https:, http:, wss: or ws:`);
  return `network:${parsed.host}${parsed.port === "" ? port : ""}`;
}
