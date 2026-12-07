/**
 * Durable events as data: the envelope, the catalog entry of an event type, their checks, the id and the hash.
 *
 * This entry has no I/O, reads no clock and registers nothing. The log itself is not in this entry.
 */

export {
  DATA_CONTENT_TYPE,
  ENVELOPE_FIELDS,
  ENVELOPE_PATTERNS,
  MAX_DATA_BYTES,
  MAX_DATA_DEPTH,
  MAX_TIME_AHEAD_MS,
  SPEC_VERSION,
  decodeEvent,
  eventDecoder,
  type EnvelopePattern,
  type EventDecoderOptions,
  type EventEnvelope,
  type JsonValue,
} from "./envelope.js";
export {
  JSON_SCHEMA_DRAFT,
  KEY_ROOTS,
  SCOPE_KINDS,
  decodeCatalogEntry,
  type EventTypeEntry,
  type Producer,
  type Retention,
  type SchemaVersion,
  type ScopeKind,
  type ScopeRule,
} from "./catalog.js";
export {
  HASH_SKIPPED_FIELDS,
  ID_PREFIX,
  buildEvent,
  checkEventOfType,
  encodeEvent,
  eventHash,
  eventId,
  eventKey,
  parseEvent,
  type EventFact,
  type TypeCheckOptions,
} from "./identity.js";
