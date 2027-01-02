// The root registers nothing: give createMediaModule() to createRegistry()
export * from "./module.js";
export * from "./types.js";

// The pure core of media documents. It has no Node.js import, so it runs in a browser too.
export {
  MEDIA_STATES,
  assertMediaDocument,
  checkMediaDocument,
  isMediaId,
  isMediaType,
  isMediaUrl,
  MediaDocumentError,
  type MediaDocument,
  type MediaEntry,
  type MediaEntryBase,
  type MediaIssue,
  type MediaIssueCode,
  type MediaState,
  type MediaTable,
} from "./document.js";
export {
  DEFAULT_MAX_EMBEDDED_BYTES,
  addMedia,
  embedMedia,
  isStored,
  linkMedia,
  mediaIds,
  missingIds,
  stripMedia,
  withReceived,
  type EmbedOptions,
  type NewMedia,
  type StrippedMedia,
} from "./transfer.js";
export { addRange, isByteRange, missingRanges, normalizeRanges, planChunks, rangeBytes, type ByteRange } from "./ranges.js";
export { base64Size, decodeBase64, encodeBase64 } from "@mark1russell7/text/base64";

// Media references: the one shape of a stored file in any document, and the read through a holding document.
export {
  findMediaRefs,
  isJsonPointer,
  isMediaRefValue,
  MAX_REF_DEPTH,
  MAX_REF_NAME,
  MEDIA_REF_KEY,
  mediaRefAt,
  mediaRefValue,
  referencedIds,
  type MediaRef,
  type MediaRefIssue,
  type MediaRefIssueCode,
  type MediaRefValue,
} from "./reference.js";
export { readAllMedia, readMediaFile } from "./media-bytes.js";
export { MAX_TEXT_FILE_BYTES, storedText, type FileText, type FileTextRead, type MediaTexts } from "./media-text.js";
export { holderOf, readMediaRef, readMediaRefText, type MediaHolder, type MediaHolders, type MediaRefHost } from "./ref-read.js";
export {
  MEDIA_ATTRIBUTES,
  MEDIA_COPY_DURATION,
  MEDIA_DURATION,
  MEDIA_DURATION_BUCKETS,
  MEDIA_FAILURE_EVENT,
  MEDIA_JOURNAL_EVENT,
  MEDIA_SCOPE,
  MEDIA_TIMEOUT_EVENT,
  MEDIA_UPLOAD_BUCKETS,
  MEDIA_UPLOAD_BYTES,
  MEDIA_UPLOAD_DURATION,
  MEDIA_UPLOAD_TIMEOUTS,
  type MediaOutcome,
} from "./telemetry.js";

// The interface of the store of the procedures. The entry ./store has the store over a blob store of backup.
export {
  createOwnerToken,
  isMediaName,
  isMediaStoreError,
  isOwnerToken,
  MAX_READ_BYTES,
  MediaStoreError,
  type CheckedMediaStore,
  type HostMediaStore,
  type ManagedMediaStore,
  type MediaChunkResult,
  type MediaDropResult,
  type MediaFileStatus,
  type MediaPutOptions,
  type MediaPutResult,
  type MediaReadResult,
  type MediaStatusResult,
  type MediaStore,
  type MediaStoreErrorCode,
  type MediaSweepResult,
  type ReadableMediaStore,
} from "./media-store.js";
