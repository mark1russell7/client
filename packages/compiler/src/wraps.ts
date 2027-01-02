// The wraps gate: the manifest of a wrap is current, and each function with no procedure
// names an item. It starts the generator, so it runs in Node only. The bin is `procedures-wraps`.
export {
  coverageKey,
  coverageOf,
  countFell,
  declarationsOf,
  entryFileOf,
  importOf,
  itemOf,
  ITEM_ID,
  manifestSource,
  parseUnwrapped,
  prunedUnwrapped,
  raisedRatchet,
  typesFileOf,
  typesOf,
  undescribedOutputFields,
  undescribedRose,
  unwrappedProblems,
  UNWRAPPED_FILE,
  wrapEntriesOf,
  WRAPS_GENERATE_COMMAND,
} from "./exports/wraps.js";
export type {
  Coverage,
  ExemptFunction,
  HomeExempt,
  KindDecision,
  UnwrappedEntry,
  UnwrappedList,
  WrapEntry,
  WrapFile,
  WrapsMessageOptions,
} from "./exports/wraps.js";
export { checkWrap, homeDirOf, readWrapPackage, wrapEntryState, wrapManifest, wrapsItself, writeWrap, writeWrapEntry } from "./exports/wrap-files.js";
export type { WrapEntryState, WrapFilesOptions, WrapPackage, WrapWrite } from "./exports/wrap-files.js";
