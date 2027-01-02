/**
 * The page count of a PDF file, with no package other than `node:zlib`. The count comes from the
 * page tree of the last trailer. The trailer gives the catalog (`/Root`). The catalog gives the
 * root of the page tree (`/Pages`). The `/Count` of that root is the number of pages.
 *
 * - The reader finds the plain objects, and the objects of each object stream (`/Type /ObjStm`
 *   with no filter, or with the filter `/FlateDecode`).
 * - For each object number, the last definition in the file counts. Thus the count of a file with
 *   incremental updates is the count of its last version.
 * - The length of a stream can be a reference to a number object. The reader finds that number in
 *   the plain objects or in an object stream, also when it comes after the stream. Thus an attached
 *   PDF file in a stream gives no object.
 * - The reader does not decrypt. An encrypted file with its page tree in an object stream gives an
 *   error.
 * - The reader scans the bytes. Only the top level of each dictionary becomes a string. Thus a file
 *   larger than the longest string of the engine (approximately 512 MB) has a count too.
 * - The time and the memory of the reader grow linearly with the size of the file. A damaged file
 *   that needs a longer scan gives an error.
 */

import { constants, inflateSync } from "node:zlib";

/** The pattern of a name: a slash, then the characters up to a delimiter or a white space. */
const NAME = /\/([^\s/<>[\]()]+)/g;
/** The pattern of the key `/Filter`. The name ends at a delimiter or a white space. */
const FILTER = /\/Filter(?![^\s/<>[\]()])/;
/** The PDF white-space bytes: NUL, tab, line feed, form feed, carriage return and space. */
const SPACE = new Set([0x00, 0x09, 0x0a, 0x0c, 0x0d, 0x20]);
/** The bytes of the class `\s` of a regular expression in the range of latin1: tab to carriage return, space and no-break space. */
const REGEX_SPACE = new Set([0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x20, 0xa0]);
/** The most steps of the hand-written scans for each byte of the file and of the data of its object streams. A correct file takes fewer than 2. */
const STEPS_PER_BYTE = 16;
/** The most bytes that all the object streams of a file inflate to, for each byte of the file. */
const INFLATE_PER_BYTE = 64;
/** The byte codes of the delimiters of the scans. */
const LT = 0x3c;
const GT = 0x3e;
const OPEN = 0x28;
const CLOSE = 0x29;
const BACKSLASH = 0x5c;
const PERCENT = 0x25;
const LF = 0x0a;
const CR = 0x0d;

/** A dictionary of the file: its top level, and the position after its end. */
interface Dict {
  /** The text of the top level. It has no nested dictionary, string or comment. */
  readonly top: string;
  /** The position after the `>>` of the dictionary. */
  readonly end: number;
}

/** The part of its budget that the read of one file has not used. Thus a damaged file cannot make the read slow or large. */
interface Budget {
  /** The steps that the hand-written scans can still take. */
  steps: number;
  /** The bytes that the object streams can still inflate to. */
  inflate: number;
}

/**
 * This function gives the number of pages of a PDF file, from its bytes. It throws when the data
 * is not a PDF file, or when it finds no trailer, catalog or page tree that it can read.
 */
export function pdfPageCount(pdf: Uint8Array): number {
  const bytes = Buffer.from(pdf.buffer, pdf.byteOffset, pdf.byteLength);
  if (bytes.subarray(0, 1024).indexOf("%PDF-", 0, "latin1") < 0) throw new Error("pdfPageCount: the data is not a PDF file (it has no %PDF- header)");
  const budget: Budget = { steps: STEPS_PER_BYTE * bytes.length, inflate: INFLATE_PER_BYTE * bytes.length };
  const { objects, roots } = readObjects(bytes, budget);
  const root = roots.at(-1);
  if (root === undefined) throw new Error("pdfPageCount: the file has no trailer with a /Root");
  const catalog = objects.get(root.ref);
  if (catalog === undefined) {
    throw new Error(`pdfPageCount: the catalog (object ${root.ref}) is not in the file, or it is in a stream that the function cannot read`);
  }
  const pagesRef = reference(catalog, "Pages");
  if (pagesRef === undefined) throw new Error(`pdfPageCount: the catalog (object ${root.ref}) has no /Pages`);
  const pages = objects.get(pagesRef);
  if (pages === undefined || name(pages, "Type") !== "Pages") {
    throw new Error(`pdfPageCount: object ${pagesRef} is not the root of a page tree`);
  }
  const count = integer(pages, "Count");
  if (count === undefined) throw new Error(`pdfPageCount: the page tree (object ${pagesRef}) has no /Count number`);
  return count;
}

/** This function tells if a byte is a character of the class `\w` of a regular expression. */
function isWord(byte: number | undefined): boolean {
  return byte !== undefined && ((byte >= 0x30 && byte <= 0x39) || (byte >= 0x41 && byte <= 0x5a) || (byte >= 0x61 && byte <= 0x7a) || byte === 0x5f);
}

/** This function tells if a byte is a decimal digit. */
function isDigit(byte: number | undefined): boolean {
  return byte !== undefined && byte >= 0x30 && byte <= 0x39;
}

/** This function tells if the bytes at `at` are the latin1 bytes of `word`. */
function startsWith(bytes: Buffer, word: string, at: number): boolean {
  if (at + word.length > bytes.length) return false;
  for (let index = 0; index < word.length; index += 1) if (bytes[at + index] !== word.charCodeAt(index)) return false;
  return true;
}

/**
 * This function finds the next start of a plain object at or after `from`: `<number> <generation> obj`, as the pattern
 * `(?<!\d)(\d+)\s+\d+\s+obj\b`. It gives the position of the first digit, the object number and the position after `obj`.
 * It searches for each keyword `obj` with the native search, then it reads back, but not before `from`. The byte before `from`
 * is the end of `>>`, `obj` or `endstream`, so a number does not start before it. Each byte is read back one time at most.
 */
function nextObject(bytes: Buffer, from: number): { at: number; num: number; end: number } | undefined {
  for (let keyword = bytes.indexOf("obj", from, "latin1"); keyword >= 0; keyword = bytes.indexOf("obj", keyword + 3, "latin1")) {
    if (isWord(bytes[keyword + 3])) continue;
    let index = keyword;
    const back = (test: (byte: number | undefined) => boolean): number => {
      const start = index;
      while (index > from && test(bytes[index - 1])) index -= 1;
      return start - index;
    };
    if (back((byte) => byte !== undefined && REGEX_SPACE.has(byte)) === 0) continue;
    if (back(isDigit) === 0) continue;
    if (back((byte) => byte !== undefined && REGEX_SPACE.has(byte)) === 0) continue;
    const numEnd = index;
    if (back(isDigit) === 0) continue;
    return { at: index, num: Number(bytes.toString("latin1", index, numEnd)), end: keyword + 3 };
  }
  return undefined;
}

/** This function gives the position of the next keyword `trailer` at or after `from`, as the pattern `\btrailer\b`, or -1. */
function nextTrailer(bytes: Buffer, from: number): number {
  for (let at = bytes.indexOf("trailer", from, "latin1"); at >= 0; at = bytes.indexOf("trailer", at + 1, "latin1")) {
    if (!isWord(bytes[at - 1]) && !isWord(bytes[at + 7])) return at;
  }
  return -1;
}

/** This function tells if the data of a stream that starts at `dataStart` can have the length `length`: the keyword `endstream` comes after the data. */
function endsAt(bytes: Buffer, dataStart: number, length: number, budget: Budget): boolean {
  return startsWith(bytes, "endstream", skipSpace(bytes, dataStart + length, budget));
}

/** This function gives the unsigned whole number at `at`, when the number is the full object, or `undefined`. The number has 15 digits at most. */
function numberObject(bytes: Buffer, at: number): number | undefined {
  const value = /^(\d{1,15})(?![\d.])/.exec(bytes.toString("latin1", at, at + 16))?.[1];
  return value === undefined ? undefined : Number(value);
}

/** The lengths of the streams of one file whose `/Length` is a reference. The first such stream starts the search for the number objects. */
class StreamLengths {
  readonly #bytes: Buffer;
  readonly #budget: Budget;
  /** The values of the number objects by their number, in the sequence of the file. */
  readonly #plain = new Map<number, number[]>();
  readonly #packed = new Map<number, number[]>();
  #plainRead = false;
  #packedRead = false;

  constructor(bytes: Buffer, budget: Budget) {
    this.#bytes = bytes;
    this.#budget = budget;
  }

  /**
   * This function gives the length of the data that starts at `dataStart`, from the top level of the dictionary of the
   * stream. It gives `undefined` when no value of the `/Length` has the keyword `endstream` after the data.
   */
  of(dict: string, dataStart: number): number | undefined {
    const direct = integer(dict, "Length");
    if (direct !== undefined) return endsAt(this.#bytes, dataStart, direct, this.#budget) ? direct : undefined;
    const ref = reference(dict, "Length");
    if (ref === undefined) return undefined;
    return this.#fit(this.#plainNumbers().get(ref), dataStart) ?? this.#fit(this.#packedNumbers().get(ref), dataStart);
  }

  /** This function gives the last value that fits the data. An attached file can have a number object with the same number, and its value does not fit. */
  #fit(values: readonly number[] | undefined, dataStart: number): number | undefined {
    return values?.findLast((length) => endsAt(this.#bytes, dataStart, length, this.#budget));
  }

  #plainNumbers(): Map<number, number[]> {
    if (this.#plainRead) return this.#plain;
    this.#plainRead = true;
    for (let match = nextObject(this.#bytes, 0); match !== undefined; match = nextObject(this.#bytes, match.end)) {
      const value = numberObject(this.#bytes, skipSpace(this.#bytes, match.end, this.#budget));
      if (value !== undefined) note(this.#plain, match.num, value);
    }
    return this.#plain;
  }

  #packedNumbers(): Map<number, number[]> {
    if (this.#packedRead) return this.#packed;
    this.#packedRead = true;
    // An object stream of an attached file also counts here. Its numbers do not fit the data of the outer file
    for (let match = nextObject(this.#bytes, 0); match !== undefined; match = nextObject(this.#bytes, match.end)) {
      const start = skipSpace(this.#bytes, match.end, this.#budget);
      const dict = startsWith(this.#bytes, "<<", start) ? readDict(this.#bytes, start, this.#budget) : undefined;
      if (dict === undefined || name(dict.top, "Type") !== "ObjStm") continue;
      const dataStart = streamStart(this.#bytes, dict.end, this.#budget);
      if (dataStart === undefined) continue;
      const length = integer(dict.top, "Length") ?? this.#fit(this.#plain.get(reference(dict.top, "Length") ?? -1), dataStart);
      if (length === undefined) continue;
      for (const { num, data, at } of packedObjects(this.#bytes.subarray(dataStart, dataStart + length), dict.top, this.#budget)) {
        const value = numberObject(data, at);
        if (value !== undefined) note(this.#packed, num, value);
      }
    }
    return this.#packed;
  }
}

/** This function adds a value to the values of a number. */
function note(values: Map<number, number[]>, num: number, value: number): void {
  const known = values.get(num);
  if (known === undefined) values.set(num, [value]);
  else known.push(value);
}

/** This function gives the start of the data of the stream after a dictionary that ends at `dictEnd`, or `undefined` for an object with no stream. */
function streamStart(bytes: Buffer, dictEnd: number, budget: Budget): number | undefined {
  const after = skipSpace(bytes, dictEnd, budget);
  if (!startsWith(bytes, "stream", after)) return undefined;
  // The data starts after the end of line of the keyword: CR LF, or LF.
  const keywordEnd = after + "stream".length;
  return keywordEnd + (startsWith(bytes, "\r\n", keywordEnd) ? 2 : 1);
}

/** This function tells if the bytes have an object with a stream, as an attached PDF file has. */
function hasStreamObject(data: Buffer): boolean {
  const object = nextObject(data, 0);
  return object !== undefined && data.indexOf("stream", object.end, "latin1") >= 0;
}

/**
 * This function reads the top level of the dictionary of each object, and the `/Root` of each
 * trailer, in the sequence of the file.
 */
function readObjects(bytes: Buffer, budget: Budget): { objects: Map<number, string>; roots: { ref: number; at: number }[] } {
  // The definitions come in the sequence of the file, so a later definition of a number replaces the earlier one.
  const objects = new Map<number, string>();
  const define = (num: number, top: string): void => void objects.set(num, top);
  const roots: { ref: number; at: number }[] = [];
  // The start and the end of the data of each stream, in the sequence of the file
  const streams: [number, number][] = [];
  const noteRoot = (top: string, at: number): void => {
    const ref = reference(top, "Root");
    if (ref !== undefined) roots.push({ ref, at });
  };

  const lengths = new StreamLengths(bytes, budget);
  // Each scan only goes forward, so the scans read each byte about one time.
  let from = 0;
  for (let match = nextObject(bytes, from); match !== undefined; match = nextObject(bytes, from)) {
    const { at } = match;
    from = match.end;
    const start = skipSpace(bytes, match.end, budget);
    // An object that is not a dictionary (a number, an array, a string) has no page tree. The scan
    // goes on after the keyword "obj" of a damaged dictionary that does not end.
    const dict = startsWith(bytes, "<<", start) ? readDict(bytes, start, budget) : undefined;
    if (dict === undefined) continue;
    define(match.num, dict.top);
    // A cross-reference stream (PDF 1.5) holds the keys of the trailer, and /Root with them.
    if (name(dict.top, "Type") === "XRef") noteRoot(dict.top, at);
    const dataStart = streamStart(bytes, dict.end, budget);
    if (dataStart === undefined) {
      from = dict.end;
      continue;
    }
    const length = lengths.of(dict.top, dataStart);
    const dataEnd = length === undefined ? bytes.indexOf("endstream", dataStart, "latin1") : dataStart + length;
    // The first keyword is then the end of a stream in the data, and the objects after it are not objects of this file
    if (length === undefined && dataEnd >= 0 && hasStreamObject(bytes.subarray(dataStart, dataEnd))) {
      throw new Error(`pdfPageCount: the length of the stream of object ${match.num} is not known, and its data has an object with a stream`);
    }
    if (dataEnd < 0) {
      // A stream with no end holds the rest of the file.
      streams.push([dataStart, bytes.length]);
      break;
    }
    streams.push([dataStart, dataEnd]);
    if (name(dict.top, "Type") === "ObjStm") readObjectStream(bytes.subarray(dataStart, dataEnd), dict.top, define, budget);
    // The scan goes on after the data, so the bytes of a stream never give an object.
    from = dataEnd + "endstream".length;
  }

  // The first stream that does not end before the current trailer: the trailers come in the sequence of the file.
  let stream = 0;
  for (let at = nextTrailer(bytes, 0); at >= 0; at = nextTrailer(bytes, at + "trailer".length)) {
    while (stream < streams.length && streams[stream]![1] <= at) stream += 1;
    // The word "trailer" in the data of a stream is not a trailer.
    if (stream < streams.length && streams[stream]![0] <= at) continue;
    const start = skipSpace(bytes, at + "trailer".length, budget);
    const dict = startsWith(bytes, "<<", start) ? readDict(bytes, start, budget) : undefined;
    if (dict !== undefined) noteRoot(dict.top, at);
  }
  roots.sort((a, b) => a.at - b.at);
  return { objects, roots };
}

/** This function reads the dictionaries of an object stream. */
function readObjectStream(raw: Buffer, dict: string, define: (num: number, top: string) => void, budget: Budget): void {
  for (const { num, data, at } of packedObjects(raw, dict, budget)) {
    const object = startsWith(data, "<<", at) ? readDict(data, at, budget) : undefined;
    if (object !== undefined) define(num, object.top);
  }
}

/** This function gives each object of an object stream: its number, the data of the stream and its position in the data. It gives nothing for a stream that it cannot decode. */
function* packedObjects(raw: Buffer, dict: string, budget: Budget): Generator<{ num: number; data: Buffer; at: number }> {
  const data = decode(raw, dict, budget);
  const count = integer(dict, "N");
  const first = integer(dict, "First");
  if (data === undefined || count === undefined || first === undefined) return;
  budget.steps += STEPS_PER_BYTE * data.length;
  // The header gives pairs of numbers: the number of each object, and its offset after /First.
  const header = data.toString("latin1", 0, first).trim().split(/\s+/).map(Number);
  if (!header.every((value) => Number.isInteger(value))) return;
  const objects = Math.min(count, Math.floor(header.length / 2));
  for (let index = 0; index < objects; index += 1) {
    yield { num: header[2 * index]!, data, at: skipSpace(data, first + header[2 * index + 1]!, budget) };
  }
}

/** This function gives the data of a stream with no filter, or with the one filter `/FlateDecode` and no parameters. Else it gives `undefined`. */
function decode(raw: Buffer, dict: string, budget: Budget): Buffer | undefined {
  const names = filters(dict);
  if (names?.length === 0) return raw;
  if (names === undefined || names.length > 1 || names[0] !== "FlateDecode" || /\/DecodeParms/.test(dict)) return undefined;
  try {
    // The limit of the output stops a small stream that inflates to a very large one.
    const data = inflateSync(raw, { finishFlush: constants.Z_SYNC_FLUSH, maxOutputLength: Math.max(1, budget.inflate) });
    budget.inflate -= data.length;
    return data;
  } catch {
    // An encrypted or a damaged stream gives no data, and so does a stream that inflates past the budget.
    return undefined;
  }
}

/** This function gives the names of the filters of a stream. It gives `undefined` when the value of `/Filter` is not a name or an array that ends. */
function filters(dict: string): string[] | undefined {
  const key = FILTER.exec(dict);
  if (key === null) return [];
  const value = dict.slice(key.index + key[0].length).trimStart();
  if (value.startsWith("[")) {
    const end = value.indexOf("]");
    return end < 0 ? undefined : [...value.slice(1, end).matchAll(NAME)].map((match) => match[1]!);
  }
  const filter = /^\/([^\s/<>[\]()]+)/.exec(value)?.[1];
  return filter === undefined ? undefined : [filter];
}

/** This function takes `count` steps from the budget. It throws when the budget has no more steps. */
function take(budget: Budget, count: number): void {
  budget.steps -= count;
  if (budget.steps < 0) throw new Error(`pdfPageCount: the file is damaged: its scan needs more than ${STEPS_PER_BYTE} steps for each byte`);
}

/** This function gives the first position at or after `from` that is not white space or a comment. */
function skipSpace(bytes: Buffer, from: number, budget: Budget): number {
  let index = from;
  while (index < bytes.length) {
    take(budget, 1);
    const byte = bytes[index]!;
    if (SPACE.has(byte)) index += 1;
    else if (byte === PERCENT) index = lineEnd(bytes, index, budget);
    else break;
  }
  return index;
}

/** This function gives the position after the end of the line at `from`. */
function lineEnd(bytes: Buffer, from: number, budget: Budget): number {
  let index = from;
  while (index < bytes.length && bytes[index] !== LF && bytes[index] !== CR) index += 1;
  take(budget, index - from);
  return index + 1;
}

/** This function gives the position after the literal string that starts at `from`, with its nested parentheses and escapes, or -1. */
function stringEnd(bytes: Buffer, from: number, budget: Budget): number {
  let depth = 0;
  let index = from;
  for (; index < bytes.length; index += 1) {
    const byte = bytes[index];
    if (byte === BACKSLASH) index += 1;
    else if (byte === OPEN) depth += 1;
    else if (byte === CLOSE && --depth === 0) break;
  }
  take(budget, index - from);
  return index < bytes.length ? index + 1 : -1;
}

/**
 * This function reads the dictionary that starts at `from` (at `<<`), in one pass. It gives
 * `undefined` when the dictionary does not end.
 *
 * - The top level gets each character of the dictionary at depth 1.
 * - A nested dictionary, a string or a comment at each depth gives a placeholder (`<<>>`, `()`, `<>`
 *   or a space) in the top level. Thus a key in them does not count, and the tokens of the top level
 *   stay apart.
 */
function readDict(bytes: Buffer, from: number, budget: Budget): Dict | undefined {
  let depth = 0;
  let top = "";
  let index = from;
  while (index < bytes.length) {
    take(budget, 1);
    const byte = bytes[index]!;
    if (byte === LT && bytes[index + 1] === LT) {
      if (depth > 0) top += " <<>> ";
      depth += 1;
      index += 2;
    } else if (byte === GT && bytes[index + 1] === GT) {
      depth -= 1;
      index += 2;
      if (depth === 0) return { top, end: index };
    } else if (byte === OPEN) {
      index = stringEnd(bytes, index, budget);
      if (index < 0) return undefined;
      top += " () ";
    } else if (byte === LT) {
      // A hex string
      const close = bytes.indexOf(GT, index);
      take(budget, (close < 0 ? bytes.length : close) - index);
      if (close < 0) return undefined;
      top += " <> ";
      index = close + 1;
    } else if (byte === PERCENT) {
      top += " ";
      index = lineEnd(bytes, index, budget);
    } else {
      if (depth === 1) top += String.fromCharCode(byte);
      index += 1;
    }
  }
  return undefined;
}

/** This function gives the name value of a key (`/Type /Pages` gives `Pages`). */
function name(dict: string, key: string): string | undefined {
  return new RegExp(`/${key}\\s*/([^\\s/<>\\[\\]()]+)`).exec(dict)?.[1];
}

/** This function gives the direct integer value of a key. A reference (`5 0 R`) gives `undefined`. */
function integer(dict: string, key: string): number | undefined {
  const value = new RegExp(`/${key}\\s+(\\d+)\\b(?!\\s+\\d+\\s+R\\b)`).exec(dict)?.[1];
  return value === undefined ? undefined : Number(value);
}

/** This function gives the object number of a reference value of a key (`/Root 1 0 R` gives 1). */
function reference(dict: string, key: string): number | undefined {
  const value = new RegExp(`/${key}\\s+(\\d+)\\s+\\d+\\s+R\\b`).exec(dict)?.[1];
  return value === undefined ? undefined : Number(value);
}
