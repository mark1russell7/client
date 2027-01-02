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

/** The most bytes of all the parts that the reader opens, together. */
const SUM_MAX = 128 * 1024 * 1024;

/** The most records of the directory of a zip that the reader goes through. Each open of a part goes through the directory one time. */
const RECORDS_MAX = 20_000_000;

/** The parts of an Excel file that have its text: the shared strings, the sheets, and the comments of each kind. */
const SHEET_PARTS = /^xl\/(?:sharedStrings|worksheets\/sheet\d+|comments\d*|(?:comments|threadedComments)\/[^/]+)\.xml$/;

/** The parts of an office document that have its text, by the extension of the file. */
const OFFICE_PARTS: Readonly<Record<string, RegExp>> = {
  docx: /^word\/(?:document|header\d*|footer\d*|footnotes|endnotes|comments)\.xml$/,
  docm: /^word\/(?:document|header\d*|footer\d*|footnotes|endnotes|comments)\.xml$/,
  pptx: /^ppt\/(?:(?:slides\/slide|notesSlides\/notesSlide)\d+|comments\/[^/]+)\.xml$/,
  xlsx: SHEET_PARTS,
  xlsm: SHEET_PARTS,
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

/** This function tells if the bytes start with the Latin-1 characters of `text`. */
function startsWith(bytes: Uint8Array, text: string): boolean {
  return bytes.length >= text.length && [...text].every((ch, i) => bytes[i] === ch.charCodeAt(0));
}

/** This function tells if the bytes start as a zip: the record of a file, or the end record of an empty zip. A text can start with the letters `PK`. */
function isZip(bytes: Uint8Array): boolean {
  return startsWith(bytes, "PK\u0003\u0004") || startsWith(bytes, "PK\u0005\u0006");
}

/** The elements with words that are not in the text: deleted text, field codes, and the names of the persons who wrote the comments of a sheet. */
const SKIPPED: ReadonlySet<string> = new Set(["w:delText", "w:instrText", "w:delInstrText", "text:tracked-changes", "authors"]);

/** The elements whose end gives a new line: a paragraph, a cell, a string or a comment. */
const LINES: ReadonlySet<string> = new Set(["w:p", "a:p", "text:p", "text:h", "si", "is", "w:tc", "table:table-cell", "p:text", "text"]);

/** The empty elements that give white space: a tab or a line break. */
const SPACES: ReadonlySet<string> = new Set(["w:br", "w:cr", "w:tab", "a:br", "text:line-break", "text:tab", "text:s"]);

/** The most characters of one tag that the scanner keeps. The name and the type of a cell are at its start. */
const TAG_MAX = 4096;

/** The most characters of a character reference, for example `&#x1F600;`. */
const REFERENCE_MAX = 32;

/**
 * The scanner of the XML of an office document. It reads the XML in chunks, one time from the start to the end, and it
 * gives each text to `emit`. It keeps one tag and one character reference at most, so its memory has a limit.
 *
 * The end of a paragraph, a cell or a string gives a new line, and a tab or a line break gives white space. Each other tag
 * gives nothing, because Word splits one word into many runs. A tag with no end is not in the text.
 *
 * In a sheet, only the cells have text: the value of each cell, but not the number of a shared string.
 */
class OfficeScanner {
  /** The start of the tag that has no end at this time. */
  private tag: string | undefined;
  /** The start of a character reference at the end of a chunk. */
  private held = "";
  /** The name of the element that the scanner skips. */
  private skipped: string | undefined;
  /** In a sheet: the scanner is in the value of a cell. */
  private inValue = false;
  /** In a sheet: the value of the cell is the number of a shared string. */
  private shared = false;

  private readonly emit: (text: string) => void;
  private readonly sheet: boolean;

  constructor(emit: (text: string) => void, sheet: boolean) {
    this.emit = emit;
    this.sheet = sheet;
  }

  /** This method reads the next chunk of the XML. */
  write(xml: string): void {
    for (let at = 0; at < xml.length; ) {
      if (this.tag === undefined) {
        const start = xml.indexOf("<", at);
        this.text(xml.slice(at, start < 0 ? xml.length : start), start < 0);
        if (start < 0) return;
        this.tag = "";
        at = start;
      }
      const close = xml.indexOf(">", at);
      const end = close < 0 ? xml.length : close + 1;
      if (this.tag.length < TAG_MAX) this.tag += xml.slice(at, Math.min(end, at + TAG_MAX));
      at = end;
      if (close < 0) return;
      const tag = this.tag;
      this.tag = undefined;
      this.mark(tag);
    }
  }

  /** This method ends the XML. */
  end(): void {
    if (this.tag === undefined) this.text("", false);
  }

  /** This method gives the text between two tags. `open` tells that the text can go on in the next chunk. */
  private text(part: string, open: boolean): void {
    let text = this.held + part;
    this.held = "";
    if (text === "" || this.skipped !== undefined || (this.sheet && !this.inValue)) return;
    if (open) {
      const reference = text.lastIndexOf("&");
      if (reference >= 0 && text.length - reference < REFERENCE_MAX && !text.includes(";", reference)) {
        this.held = text.slice(reference);
        text = text.slice(0, reference);
      }
    }
    if (text !== "") this.emit(decodeReferences(text));
  }

  /** This method reads one tag. */
  private mark(tag: string): void {
    const closes = tag[1] === "/";
    const name = /^<\/?([^\s/>]*)/.exec(tag)?.[1] ?? "";
    const empty = tag.endsWith("/>");
    if (this.skipped !== undefined) {
      if (closes && name === this.skipped) this.skipped = undefined;
    } else if (SKIPPED.has(name)) {
      if (!closes && !empty) this.skipped = name;
    } else if (this.sheet) this.cell(tag, name, closes || empty);
    else if (closes && LINES.has(name)) this.emit("\n");
    else if (empty && SPACES.has(name)) this.emit(" ");
  }

  /** This method reads one tag of a sheet. The value of a cell is in `v`, or in `is` for a string in the cell. */
  private cell(tag: string, name: string, ends: boolean): void {
    if (name === "c") this.shared = /\st=["']s["']/.test(tag);
    else if (name === "is" || name === "v") {
      if (ends && this.inValue) this.emit("\n");
      this.inValue = !ends && !(name === "v" && this.shared);
    }
  }
}

/** This function gives the text of the XML of an office document, with the rules of `OfficeScanner`. It reads the XML one time. */
export function officeXmlText(xml: string): string {
  const parts: string[] = [];
  const scanner = new OfficeScanner((text) => parts.push(text), false);
  scanner.write(xml);
  scanner.end();
  return parts.join("");
}

/** The text of a document that comes in parts. It has no white space at its start, and it is full after `maxChars` characters. */
class Collected {
  private readonly parts: string[] = [];
  private length = 0;
  /** The white space after the last word. It is in the text only when a word follows. */
  private space = "";

  private readonly maxChars: number;

  constructor(maxChars: number) {
    this.maxChars = maxChars;
  }

  /** The reader can stop: each next word is after the limit. */
  get full(): boolean {
    return this.length > this.maxChars || this.space.length > this.maxChars;
  }

  add(text: string): void {
    const words = text.trimEnd();
    if (words !== "") {
      const part = this.length === 0 ? words.trimStart() : this.space + words;
      this.parts.push(part);
      this.length += part.length;
      this.space = "";
    }
    if (this.length > 0) this.space += text.slice(words.length);
  }

  text(): string {
    return this.parts.join("");
  }
}

/** This function reads the text of an office document, or gives the cause of the failure. A file with no extension shows its kind by its parts. */
async function officeText(bytes: Uint8Array, extension: string, maxChars: number): Promise<FileText> {
  const known = OFFICE_PARTS[extension];
  if (known === undefined && extension !== "") return { state: "none", why: NO_READER };
  const list = listZipEntries(bytes, { entries: PARTS_MAX });
  if (!list.ok) return { state: "failed", why: list.error.message };
  const sizes = new Map(list.entries.map((entry) => [entry.name, entry.size]));
  const all = [...sizes.keys()];
  const parts = known ?? Object.values(OFFICE_PARTS).find((kind) => all.some((name) => kind.test(name)));
  if (parts === undefined) return { state: "none", why: NO_READER };
  const names = all
    .filter((name) => parts.test(name))
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  const text = new Collected(maxChars);
  let bytesLeft = SUM_MAX;
  let recordsLeft = RECORDS_MAX;
  for (const name of names) {
    bytesLeft -= sizes.get(name) ?? 0;
    recordsLeft -= list.entries.length;
    if (bytesLeft < 0 || recordsLeft < 0) return { state: "failed", why: "the document has too many bytes or parts" };
    const part = streamZipEntry(bytes, name, { entryBytes: PART_MAX, entries: PARTS_MAX });
    if (!part.ok) return { state: "failed", why: part.error.message };
    const scanner = new OfficeScanner((found) => text.add(found), name.startsWith("xl/worksheets/"));
    const decoder = new TextDecoder();
    for await (const chunk of part.chunks) {
      scanner.write(decoder.decode(chunk, { stream: true }));
      if (text.full) break;
    }
    if (text.full) break;
    scanner.end();
    text.add("\n");
  }
  return readyText(text.text(), "the document has no text", maxChars, text.full);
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

/** This function makes the result of a text. It cuts the text at `maxChars` characters, and an empty text gives the state `none`. `more` tells that the reader stopped before the end. */
function readyText(text: string, empty: string, maxChars: number, more = false): FileText {
  const clean = text.replace(/\u0000/g, "").trim();
  if (clean === "") return { state: "none", why: empty };
  return { state: "ready", text: clean.slice(0, maxChars).toWellFormed(), cut: more || clean.length > maxChars };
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
    if (isZip(bytes)) return await officeText(bytes, extension, maxChars);
    const text = decodedText(bytes, extension);
    if (text === undefined) return { state: "none", why: NO_READER };
    const markup = /^(?:html?|xhtml|svg)$/.test(extension) || /^\s*<(?:!doctype html|html)\b/i.test(text.slice(0, 1000));
    return readyText(markup ? (plainText(text) ?? "") : text, "the file has no text", maxChars);
  } catch (error) {
    return { state: "failed", why: error instanceof Error ? error.message.slice(0, 300) : "the read of the text failed" };
  }
}
