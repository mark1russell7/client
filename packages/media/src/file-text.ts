/**
 * The text of a stored file, for a search or a sort: the text layer only, with no model and no OCR.
 *
 * - A PDF: its text layer, with `extractText` of `unpdf`. The package `unpdf` is an optional peer. A PDF of scanned pages
 *   has no text layer, so its state is `none`. `@procedures/ocr` reads such a page.
 * - A Word, PowerPoint, Excel or OpenDocument file: a zip of XML. The reader takes only the parts with text.
 * - A web page and an SVG file: the text with no tags.
 * - A text file: UTF-8, or UTF-16 with a mark. A `.txt` or `.csv` file that is not UTF-8 reads as windows-1252.
 *
 * A bad document can use much time or memory. Thus a host reads a file from outside with `fileTextReader()`, which has a
 * worker thread with limits. This file has no import of a file of the package, so Node can start its source in the worker.
 */

import { listZipEntries, streamZipEntry } from "@mark1russell7/files/archive";
import { plainText } from "@mark1russell7/text/plain-text";
import { decodeReferences } from "@mark1russell7/text/references";
import type { FileText } from "./media-text.js";

/** The most characters of a text when the caller gives no limit. */
export const MAX_TEXT_CHARS = 1_000_000;

/** The options of `fileText()`. */
export interface FileTextOptions {
  /** The most characters of the text. A longer text is cut there, and `cut` is true. The default is `MAX_TEXT_CHARS`. */
  readonly maxChars?: number | undefined;
}

/** The most uncompressed bytes of one part of an office document: 64 MiB. */
const PART_MAX = 64 * 1024 * 1024;

/** The most files in an office document. */
const PARTS_MAX = 20_000;

/** The parts of an office document that have its text, by the extension of the file. */
const OFFICE_PARTS: Readonly<Record<string, RegExp>> = {
  docx: /^word\/(?:document|header\d*|footer\d*|footnotes|endnotes|comments)\.xml$/,
  docm: /^word\/(?:document|header\d*|footer\d*|footnotes|endnotes|comments)\.xml$/,
  pptx: /^ppt\/(?:slides\/slide|notesSlides\/notesSlide)\d+\.xml$/,
  xlsx: /^xl\/(?:sharedStrings|worksheets\/sheet\d+)\.xml$/,
  xlsm: /^xl\/(?:sharedStrings|worksheets\/sheet\d+)\.xml$/,
  odt: /^content\.xml$/,
  odp: /^content\.xml$/,
  ods: /^content\.xml$/,
};

/** The files that read as windows-1252 when they are not UTF-8. */
const LEGACY_TEXT: ReadonlySet<string> = new Set(["txt", "csv", "tsv", "md", "log"]);

const NO_READER = "there is no reader for the text of this kind of file";

/** This function gives the extension of a file name in lower case, or "". */
function extensionOf(name: string): string {
  return /\.([a-z0-9]{1,8})$/i.exec(name.trim())?.[1]?.toLowerCase() ?? "";
}

/** This function tells if the bytes start with the ASCII characters of `text`. */
function startsWith(bytes: Uint8Array, text: string): boolean {
  return bytes.length >= text.length && [...text].every((ch, i) => bytes[i] === ch.charCodeAt(0));
}

/** One token of the XML of an office document: a deleted text or a field code, a tag, or the text between two tags. A tag with no end goes to the end of the XML. */
const XML_TOKEN = /<(w:instrText|w:delText)\b[^>]*>[^<]*<\/\1>|<[^>]*(?:>|$)|[^<]+/g;

/** The end tags that give a new line: the end of a paragraph, a cell or a string. */
const LINE_END = /^<\/(?:w:p|a:p|text:p|text:h|si|is|w:tc|table:table-cell)>$/;

/** The tags that give white space: a tab or a line break. */
const SPACE = /^<(?:w:br|w:cr|w:tab|a:br|text:line-break|text:tab|text:s)\b[^>]*\/>$/;

/**
 * This function gives the text of the XML of an office document. The end of a paragraph, a cell or a string gives a new line, and a tab or a
 * line break gives white space. Each other tag gives nothing, because Word splits one word into many runs.
 * It reads the XML one time from the start to the end, so a tag with no end is not in the text.
 */
export function officeXmlText(xml: string): string {
  const parts: string[] = [];
  for (const [token] of xml.matchAll(XML_TOKEN)) {
    if (!token.startsWith("<")) parts.push(token);
    else if (LINE_END.test(token)) parts.push("\n");
    else if (SPACE.test(token)) parts.push(" ");
  }
  return decodeReferences(parts.join(""));
}

/** This function gives the text of one part of an office document. A sheet has only its inline strings: the other strings are in `sharedStrings.xml`. */
function partText(name: string, xml: string): string {
  if (!name.startsWith("xl/worksheets/")) return officeXmlText(xml);
  return [...xml.matchAll(/<is>[\s\S]*?<\/is>/g)].map((match) => officeXmlText(match[0])).join("");
}

/** This function reads the text of an office document, or gives the cause of the failure. A file with no extension shows its kind by its parts. */
async function officeText(bytes: Uint8Array, extension: string, maxChars: number): Promise<FileText> {
  const known = OFFICE_PARTS[extension];
  if (known === undefined && extension !== "") return { state: "none", why: NO_READER };
  const list = listZipEntries(bytes, { entries: PARTS_MAX });
  if (!list.ok) return { state: "failed", why: list.error.message };
  const all = list.entries.map((entry) => entry.name);
  const parts = known ?? Object.values(OFFICE_PARTS).find((kind) => all.some((name) => kind.test(name)));
  if (parts === undefined) return { state: "none", why: NO_READER };
  const names = all
    .filter((name) => parts.test(name))
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  const texts: string[] = [];
  let length = 0;
  for (const name of names) {
    const part = streamZipEntry(bytes, name, { entryBytes: PART_MAX, entries: PARTS_MAX });
    if (!part.ok) return { state: "failed", why: part.error.message };
    const chunks: Uint8Array[] = [];
    for await (const chunk of part.chunks) chunks.push(chunk);
    const text = partText(name, Buffer.concat(chunks).toString("utf8"));
    texts.push(text);
    length += text.length;
    if (length > maxChars) break;
  }
  return readyText(texts.join("\n"), "the document has no text", maxChars);
}

/** This function gives the text of a PDF. The import is here, so a file of another kind needs no PDF reader. */
async function pdfText(bytes: Uint8Array, maxChars: number): Promise<FileText> {
  let unpdf: typeof import("unpdf");
  try {
    unpdf = await import("unpdf");
  } catch (error) {
    if ((error as { code?: unknown }).code !== "ERR_MODULE_NOT_FOUND") throw error;
    return { state: "none", why: "the text of a PDF needs the package unpdf" };
  }
  // The PDF reader takes the buffer away from its caller, so it gets a copy.
  const { text } = await unpdf.extractText(new Uint8Array(bytes), { mergePages: true });
  return readyText(text, "the PDF has no text layer. It is a scan, or it has only images", maxChars);
}

/** This function decodes the bytes of a text file, or gives undefined for bytes that are not text. */
function decodedText(bytes: Uint8Array, extension: string): string | undefined {
  const utf16 = bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le" : bytes[0] === 0xfe && bytes[1] === 0xff ? "utf-16be" : undefined;
  if (utf16 !== undefined) return new TextDecoder(utf16).decode(bytes);
  if (bytes.includes(0)) return undefined;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return LEGACY_TEXT.has(extension) ? new TextDecoder("windows-1252").decode(bytes) : undefined;
  }
}

/** This function makes the result of a text. It cuts the text at `maxChars` characters, and an empty text gives the state `none`. */
function readyText(text: string, empty: string, maxChars: number): FileText {
  const clean = text.replace(/\u0000/g, "").trim();
  if (clean === "") return { state: "none", why: empty };
  return { state: "ready", text: clean.slice(0, maxChars).toWellFormed(), cut: clean.length > maxChars };
}

/**
 * This function gives the text of a file from its name and its bytes. The name gives the kind of an office document and of an
 * old text file. It does not throw: a file that it cannot read gives `failed`.
 */
export async function fileText(name: string, bytes: Uint8Array, options: FileTextOptions = {}): Promise<FileText> {
  const maxChars = options.maxChars ?? MAX_TEXT_CHARS;
  try {
    const extension = extensionOf(name);
    if (bytes.length === 0) return { state: "none", why: "the file is empty" };
    if (startsWith(bytes, "%PDF")) return await pdfText(bytes, maxChars);
    if (startsWith(bytes, "PK")) return await officeText(bytes, extension, maxChars);
    const text = decodedText(bytes, extension);
    if (text === undefined) return { state: "none", why: NO_READER };
    const markup = /^(?:html?|xhtml|svg)$/.test(extension) || /^\s*<(?:!doctype html|html)\b/i.test(text.slice(0, 1000));
    return readyText(markup ? (plainText(text) ?? "") : text, "the file has no text", maxChars);
  } catch (error) {
    return { state: "failed", why: error instanceof Error ? error.message.slice(0, 300) : "the read of the text failed" };
  }
}
