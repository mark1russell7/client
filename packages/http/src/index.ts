// The root registers nothing: import "<package>/register", or give the module to createRegistry()
export * from "./module.js";
export * from "./types.js";
export { httpRequest, httpJson, httpNdjson, httpSse } from "./procedures/http/index.js";
// The host policy (roadmap R38)
export { HOST_NOT_ALLOWED, DEFAULT_HOST_POLICY, createHostPolicy, checkHost, hostOf, portOf, isHostNotAllowed, MAX_LOOPBACK_WAIT_MS, systemResolver } from "./policy.js";
// A fetch for GET requests, and for a POST that only reads, through the host policy, for the procedures of other packages (O55)
export { createHostFetch, type HostFetch, type HostFetchCheck, type HostFetchInit, type HostFetchOptions, type HostFetchResponse } from "./host-fetch.js";
// A fetch with no time limit for the answer, for the address of a peer in the configuration of a host
export { longFetch } from "./long-fetch.js";
export type { AllowedTarget, AllowEntry, HostCheckOptions, HostPolicy, HostPolicyOptions, HostResolver, ResolvedAddress } from "./policy.js";
// A local forward proxy that applies the host policy to each request of another program, for example a headless browser
export { MAX_PROXY_REFUSALS, PROXY_HOST, startPolicyProxy, type PolicyProxy, type PolicyProxyOptions, type ProxyRefusal } from "./proxy.js";
export { isLocalName, isPublicAddress, parseAddress, specialClass, type AddressBytes, type AddressRange } from "./address.js";
export type { ScopeContext } from "./scope.js";
export { HttpError, type HttpErrorCode, type HttpErrorOptions } from "./errors.js";
export { DEFAULT_MAX_BYTES, DEFAULT_ITEM_BYTES, DEFAULT_TIMEOUT_MS, DEFAULT_SETTINGS, type HttpSettings } from "./exchange.js";
export { ndjsonLines, sseEvents, type NdjsonLine, type ServerSentEvent } from "./parsers.js";
// The frame rules of a response: frame-ancestors of CSP3 and X-Frame-Options
export { frameRefusal, parseCsp, sourceAllows, sourceListAllows } from "./frame.js";
export type { CspPolicy, FrameOrigins, FrameRefusal, HeaderSource } from "./frame.js";
