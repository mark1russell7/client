/**
 * The host policy of a browser. The browser sends each request through a policy proxy of `@procedures/http`, and the proxy applies
 * the policy to each request. One render and one session use the same gate.
 *
 * The import of `@procedures/http` occurs at the first gate, so a caller with no host policy does not load it.
 */

import type { HostPolicy, ProxyRefusal } from "@procedures/http";
import { BrowserError } from "./errors.js";
import { warn } from "./signals.js";

/** The options of the host policy. */
export interface HostPolicyOptions {
  /**
   * The host policy of each request of the browser. With it, each request goes through a policy
   * proxy, also each redirect and each resource of the page. The proxy gives the status 403 to
   * each host that the policy refuses.
   */
  readonly hostPolicy?: HostPolicy | undefined;
  /** This function gets each request that the host policy refused. It needs `hostPolicy`. */
  readonly onHostRefusal?: ((refusal: ProxyRefusal) => void) | undefined;
}

/**
 * The switches that the flags of the policy proxy set, and the switches that can undo these flags.
 * With a host policy, the run refuses each of them in `args`.
 */
const POLICY_SWITCHES: ReadonlySet<string> = new Set([
  "proxy-server",
  "proxy-bypass-list",
  "no-proxy-server",
  "proxy-pac-url",
  "proxy-auto-detect",
  "use-system-proxy-resolver",
  "winhttp-proxy-resolver",
  "enable-quic",
  "origin-to-force-quic-on",
  "force-webrtc-ip-handling-policy",
  "host-resolver-rules",
  "host-rules",
]);

/**
 * This function gives the flags that send each request of the browser through the proxy at
 * `proxyUrl`, and that close the paths around the proxy.
 *
 * - `--proxy-server` sends each `http:`, `https:`, `ws:` and `wss:` request to the proxy. The proxy
 *   resolves each name, not the browser.
 * - `--proxy-bypass-list=<-loopback>` removes the default bypass of `localhost`, of the loopback
 *   addresses and of the link-local addresses. Thus these requests also go to the proxy.
 * - `--disable-quic` stops the QUIC protocol, so no request goes over UDP around the proxy.
 * - `--force-webrtc-ip-handling-policy=disable_non_proxied_udp` stops the UDP of WebRTC, and shows no
 *   local address.
 * - `--host-resolver-rules` stops each DNS look-up of the browser. The only exception is the address
 *   of the proxy.
 */
export function policyProxyArgs(proxyUrl: string): string[] {
  const { hostname } = new URL(proxyUrl);
  return [
    `--proxy-server=${proxyUrl}`,
    "--proxy-bypass-list=<-loopback>",
    "--disable-quic",
    "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
    `--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE ${hostname}`,
  ];
}

/**
 * This function gives the name of the switch of a flag, or undefined for a value that is not a
 * switch. The browser takes the prefixes `--`, `-` and, on Windows, `/`. Windows ignores the case of
 * the name. Thus the function takes each prefix, and gives the name in lower case.
 */
function switchName(arg: string): string | undefined {
  const match = /^(?:--|-|\/)([^=]+)/.exec(arg);
  return match?.[1]?.toLowerCase();
}

/**
 * This function throws when the options of the host policy do not agree with the other options. It refuses a flag with white space
 * at its start or its end, because the browser removes that space and then reads the flag.
 */
export function checkPolicyOptions(options: HostPolicyOptions & { readonly args?: readonly string[] | undefined }): void {
  if (options.hostPolicy === undefined) {
    if (options.onHostRefusal !== undefined) throw new Error("The option onHostRefusal needs the option hostPolicy");
    return;
  }
  for (const arg of options.args ?? []) {
    if (arg !== arg.trim()) throw new Error("With the option hostPolicy, a flag of args cannot start or end with white space");
    const name = switchName(arg);
    if (name !== undefined && POLICY_SWITCHES.has(name)) {
      throw new Error(`The option hostPolicy sets the proxy flags of the browser, so args cannot have the flag --${name}`);
    }
  }
}

/** The gate of one browser: its flags, the check of a page and the stop of the proxy. */
export interface PolicyGate {
  /** The flags of the browser. Put them before the other flags, because a `--` ends the switches of the browser. */
  readonly args: readonly string[];
  /**
   * This function throws after the load of a web page when the proxy got no request at all. A policy of Chrome or Edge can replace
   * the flag `--proxy-server`, and the browser gives no error. A web page sends at least one request, so the run is not a pass.
   */
  check(page: string): void;
  /** This function stops the proxy. */
  close(): Promise<void>;
}

/** This function starts the proxy of a host policy, and gives its gate. With no host policy, the gate does nothing. */
export async function openPolicyGate(options: HostPolicyOptions): Promise<PolicyGate> {
  if (options.hostPolicy === undefined) return { args: [], check: () => undefined, close: async () => undefined };
  const { startPolicyProxy } = await import("@procedures/http");
  const proxy = await startPolicyProxy({ policy: options.hostPolicy, onRefusal: options.onHostRefusal });
  return {
    args: policyProxyArgs(proxy.url),
    check: (page) => {
      if (!/^https?:/i.test(page) || proxy.requests > 0) return;
      const error = new BrowserError(
        "POLICY_BYPASSED",
        `The browser sent no request through the policy proxy, so the host policy did not apply. A Chrome or Edge policy (ProxySettings or ProxyMode) can replace the flag --proxy-server.`,
        { address: page },
      );
      warn("The browser sent no request through the policy proxy.", error);
      throw error;
    },
    close: () => proxy.close(),
  };
}
