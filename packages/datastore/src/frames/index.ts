/**
 * The entry `@procedures/datastore/frames`: the frames of the answers of a store. A frame has a part of an answer, for example
 * one page of a list, and it tells if there is more.
 *
 * The functions are plain and operate in a browser. They load no schema and no adapter.
 */

export { changedFields, entryFault, writeEach, writtenText, type EntryFault, type EntryValue, type WrittenEntries } from "./entries.js";
export { cappedQuery, cutPage, failureCode, fileBytes, type CappedAnswer, type FileBytes, type Page } from "./answers.js";
export { eventValue, typeTables, type TypeTable } from "./tables.js";
