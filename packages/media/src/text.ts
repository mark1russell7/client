/**
 * The entry `./text`: the text of a file in Node.js, for the procedures `media.text` and `media.ref.text`.
 *
 * ```ts
 * createMediaModule({ store, texts: { read: fileTextReader() } });
 * ```
 */

export { fileText, MAX_TEXT_CHARS, officeXmlText, type FileTextOptions } from "./file-text.js";
export { fileTextReader, type FileTextReaderOptions } from "./file-text-reader.js";
export type { FileText, FileTextRead } from "./media-text.js";
