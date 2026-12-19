/**
 * Durable events as data: the envelope, the catalog entry of an event type, their checks, the id, the hash and the log.
 *
 * This entry reads no clock and registers nothing. The log works on a SQLite connection of the caller, and the caller gives
 * the clock, the catalog and the access rule.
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
export { CURSOR_UNKNOWN, cursorPosition, decodeCursor, encodeCursor, type CursorValue } from "./cursor.js";
export {
  DEFAULT_DAILY_BYTES,
  DEFAULT_READ_EVENTS,
  LOG_FIELDS,
  MAX_APPEND_EVENTS,
  MAX_READ_EVENTS,
  openLog,
  sequenceText,
  type AppendResult,
  type Appender,
  type ConsumerPosition,
  type Log,
  type LogOptions,
  type ReadPage,
  type ReadRequest,
  type RefusedCode,
  type Topic,
} from "./log.js";
export {
  DOCUMENT_CHANGED,
  DOCUMENT_CHANGED_KEY,
  DOCUMENT_CHANGED_RETENTION,
  DOCUMENT_CHANGED_SCHEMA,
  DOCUMENT_CHANGED_VERSION,
  changedRows,
  documentChangedData,
  documentChangedEntry,
  documentChangedFact,
  type ChangedRow,
  type DocumentChangedData,
  type DocumentChangedEntryOptions,
  type DocumentFactOptions,
  type DocumentWrite,
} from "./documents.js";
export { followStep, type FollowRequest, type FollowStep } from "./follow.js";
export { EVENTLOG_ATTRIBUTES, EVENTLOG_SCOPE, FOLLOW_DURATION, FOLLOW_FAILURE_EVENT, FOLLOW_SPAN } from "./telemetry.js";
