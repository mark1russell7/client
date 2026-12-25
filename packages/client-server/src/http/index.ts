/**
 * `@procedures/peer/http`: small parts for a handler that a host writes itself, for example a webhook, a wrapper of a face or
 * a forwarder. The entry has only `node:` modules, so a small process loads it with no other part of the package.
 */

export { readBody, readBytes, sendJson, type BodyFault, type BodyRead, type BytesRead } from "./body.js";
export { keepStage, stageOf } from "./stage.js";
export { FORWARD_RETRY_BODY_MAX, FORWARD_RETRY_CONNECT_MS, keepBody, limitConnect, staleCheck, type KeptBody } from "./forward-retry.js";
