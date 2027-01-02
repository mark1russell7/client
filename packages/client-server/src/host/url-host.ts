/**
 * The name of a listener in a URL. `host.info`, the probes, the error of a listen and the lockfile of a server use this one rule.
 */

/**
 * This function gives a host as a URL needs it: an IPv6 address in brackets, and `localhost` for a listener of all interfaces.
 * A URL takes no zone of an IPv6 address, so the zone goes away.
 *
 * @example
 * ```typescript
 * urlHost("::1"); // "[::1]"
 * urlHost("fe80::1%eth0"); // "[fe80::1]"
 * urlHost("0.0.0.0"); // "localhost"
 * ```
 */
export function urlHost(host: string): string {
  if (host === "0.0.0.0" || host === "::") return "localhost";
  return bracketed(host.includes(":") ? host.replace(/%[^\]]*/, "") : host);
}

/** This function puts brackets around an IPv6 address. Another host stays as it is. */
export function bracketed(host: string): string {
  return host.includes(":") && !host.startsWith("[") ? `[${host}]` : host;
}
