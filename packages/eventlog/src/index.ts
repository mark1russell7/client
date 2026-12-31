/**
 * Durable events as data: the envelope, the catalog entry of an event type, their checks, the id, the hash and the log.
 *
 * This entry registers nothing. The log works on a SQLite connection of the caller, and the caller gives the clock, the
 * catalog and the access rule. The procedures are in the entry `@procedures/eventlog/procedures`.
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
  type AppendResult,
  type Appender,
  type ConsumerPosition,
  type Log,
  type LogOptions,
  type PrunedRange,
  type ReadPage,
  type ReadRequest,
  type RefusedCode,
  type SweepReport,
  type Topic,
} from "./log.js";
export { sequenceText } from "./admission.js";
export { SUPERSEDED, type ArchiveBatch } from "./log.js";
export { archiveStep, type ArchiveSource, type ArchiveStore, type ArchivedBatch } from "./archive.js";
export {
  MEMORY_SUPPORT,
  REPLICATED_SUPPORT,
  SQLITE_SUPPORT,
  backendProblems,
  type Awaitable,
  type BackendDeadLetters,
  type BackendSupport,
  type EventBackend,
} from "./backend.js";
export { openMemoryLog, type MemoryLogOptions } from "./memory-log.js";
export { createMemoryBroker, type Broker, type BrokerRecord, type BrokerTopic, type BrokerTopicName, type PublishResult } from "./broker.js";
export { brokerSupport, openBrokerLog, type BrokerLogOptions } from "./broker-log.js";
export {
  REPLICA_BATCH,
  REPLICA_BYTES,
  ReplicaError,
  openReplica,
  openReplicatedLog,
  type Replica,
  type ReplicaAnswer,
  type ReplicaBatch,
  type LetterKey,
  type ReplicaChange,
  type ReplicaErrorCode,
  type ReplicaOptions,
  type ReplicaPort,
  type ReplicaRow,
  type ReplicatedLog,
  type ReplicatedLogOptions,
} from "./replica.js";
export {
  DEFAULT_LANE,
  OPTIONS_SPACE,
  OPTIONS_SPACE_NAME,
  SWITCHES,
  SWITCH_NAMES,
  SWITCH_RULES,
  compactOptions,
  decodeEventOptions,
  entryOptions,
  optionsConfig,
  optionsId,
  optionsProblems,
  optionsSettings,
  previewOptions,
  promiseText,
  promisesOf,
  settingsOf,
  type EntryOptions,
  type EventOptions,
  type EventPromises,
  type EventSettings,
  type LossCause,
  type OptionsPreview,
  type OptionsProblem,
  type SwitchInfo,
  type SwitchName,
  type SwitchRule,
  type SwitchValue,
  type SwitchValueId,
  type SwitchValueIds,
} from "./options.js";
export {
  openSubscription,
  type DeliveryCounts,
  type RunOptions,
  type StepReport,
  type Subscription,
  type SubscriptionOptions,
  type Upcaster,
} from "./subscription.js";
export {
  promiseBreaks,
  simulate,
  type AcceptedEvent,
  type CallFault,
  type ConformanceAdapter,
  type ConformanceTarget,
  type History,
  type PlanEvent,
  type PlanStep,
  type SimulationInput,
  type WorkCall,
} from "./conformance.js";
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
export {
  CROSSING_STATES,
  SLO_QUERY_PREFIX,
  THRESHOLD_CROSSED,
  THRESHOLD_CROSSED_KEY,
  THRESHOLD_CROSSED_SCHEMA,
  THRESHOLD_CROSSED_VERSION,
  THRESHOLD_PROCEDURE,
  alertState,
  crossingLine,
  crossingLineOf,
  parseThresholdRule,
  thresholdCrossedEntry,
  thresholdCrossedFact,
  type AlertCrossing,
  type AlertState,
  type CrossingLine,
  type CrossingState,
  type ThresholdCrossedEntryOptions,
  type ThresholdRule,
  type ThresholdRuleCheck,
} from "./threshold.js";
export { CURSOR_PRUNED, followBackendStep, followStep, type FollowRequest, type FollowStep } from "./follow.js";
export { LOOKUP_LIMIT, LOOKUP_TRACES, openLookup, type EventKey, type EventLookup, type LookupAnswer, type LookupOptions } from "./lookup.js";
export { createDoorbell, type Doorbell, type WaitOptions } from "./doorbell.js";
export { FOLLOW_BACKSTOP_MS, FOLLOW_JOIN_MS, FOLLOW_SLOW_MS, FollowError, followEvents, type FollowItem, type FollowOptions } from "./follow-stream.js";
export { DEFAULT_TRIES, consumeStep, type ConsumeOptions, type ConsumeReport } from "./consume.js";
export { MAX_DEAD_LETTERS, type DeadLetter, type DeadLetterInput, type DeadLetterKind, type DeadLetters } from "./dead-letters.js";
export { openProcessed, type Processed, type ProcessedOptions } from "./processed.js";
export { DEFAULT_OUTBOX_KEEP, DEFAULT_SEND_EVENTS, openOutbox, type FlushReport, type Outbox, type OutboxDeadLetter, type OutboxOptions, type SendEvents } from "./outbox.js";
export { DEFAULT_SWEEP_LIMIT, archiveLoop, outboxLoop, replicaLoop, sweepLoop, type LogLoopOptions } from "./loops.js";
export {
  BROKER_ATTRIBUTES,
  BROKER_DURATION,
  DELIVERIES,
  DOORBELL_RINGS,
  EVENTLOG_ATTRIBUTES,
  EVENTLOG_SCOPE,
  FOLLOW_CLIENT_ATTEMPT_ATTRIBUTE,
  FOLLOW_CLIENT_CALLS,
  FOLLOW_CLIENT_FAILURE_EVENT,
  FOLLOW_CLIENT_RETRY_EVENT,
  FOLLOW_CLIENT_SPAN,
  FOLLOW_DURATION,
  FOLLOW_FAILURE_EVENT,
  FOLLOW_SPAN,
  OPERATION_ATTRIBUTE,
  OPERATION_DURATION,
  OPERATION_FAILURE_EVENT,
  type DeliveryOutcome,
  type FollowClientOutcome,
} from "./telemetry.js";
