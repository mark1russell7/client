/**
 * The files of a question to the copilot: text, code, images and PDF that the person drops or pastes on the panel.
 *
 * - The page uploads each file to the host first. Then `copilot.say` gets only the SHA-256 of each file. The body of the call stays small.
 * - The host finds a file only in an upload of the same person (`CopilotFileSource`). An id of another file is no file.
 * - The package checks the count and the sizes. It reads the kind from the first bytes of the file, not from the name or the type.
 *   A file that fails a rule gives a refusal, and the question does not start.
 * - An image goes to the model as an image block, and a PDF as a document block. A text file goes inline, as data inside the question.
 * - The bytes stay in the store of the host. The memory of the person has the id, the name and
 *   the size of each file, so a later question can name it. A new session after a restart gets the newest files again.
 */
import type { Principal } from "@procedures/client";
import { BYTES_1000, formatOnScale, quantity } from "@mark1russell7/quantity";
import { COPILOT_FILE_LIMITS, KIND_WORDS, type CopilotFileKind } from "./file-limits.js";
import type { EngineFile } from "./broker.js";
import type { CopilotKept } from "./memory.js";
import { CopilotRefusal } from "./errors.js";
import { dataText } from "./tool.js";

export { COPILOT_FILE_LIMITS, type CopilotFileKind } from "./file-limits.js";

/** One upload of a person, as the host knows it before the read of its bytes. */
export interface CopilotUpload {
  /** The safe name of the file. */
  readonly name: string;
  readonly size: number;
  /** The id of the bytes in the store of the host: their SHA-256. */
  readonly sha256: string;
}

/** The uploads of each person to the copilot, and their bytes. The host gives it. */
export interface CopilotFileSource {
  /** This function finds an upload of the person. The upload of another person gives undefined. */
  readonly find: (principal: Principal | undefined, sha256: string) => CopilotUpload | undefined;
  /** This function reads the bytes of a file, or gives undefined when the store lost them. */
  readonly bytes: (sha256: string) => Promise<Uint8Array | undefined>;
}

/** The source of a host with no files. Each file of a question is then a refusal. */
export const NO_FILES: CopilotFileSource = { find: () => undefined, bytes: async () => undefined };

/** The count of files of a resumed session that get sent again, and the bytes that they can have together. */
export const COPILOT_RESEND: { readonly count: number; readonly bytes: number } = { count: 3, bytes: 4 * 1024 * 1024 };

/** One file that passed the rules. */
export interface CopilotFile {
  readonly kind: CopilotFileKind;
  /** The safe name of the file. */
  readonly name: string;
  /** The media type, from the bytes. A text file is `text/plain`. */
  readonly type: string;
  /** The id of the bytes in the store of the host: their SHA-256. */
  readonly sha256: string;
  readonly bytes: Uint8Array;
}

/** The causes of a refusal. `missing`: the person has no upload with the id, or the store lost the bytes. */
export type CopilotRefusalReason = "too-many" | "too-big" | "too-big-all" | "kind" | "empty" | "missing";

/** The record of a file that a rule refused: the name, the cause and a sentence for the person. */
export interface CopilotFileRefusal {
  readonly name: string;
  readonly reason: CopilotRefusalReason;
  readonly words: string;
}

/** The result of the first check of the files of one question: the uploads that pass, and the refusals. */
export interface CopilotUploadCheck {
  readonly uploads: CopilotUpload[];
  readonly refused: CopilotFileRefusal[];
}

/** The result of the check of the bytes of the files of one question. */
export interface CopilotFileCheck {
  readonly files: CopilotFile[];
  readonly refused: CopilotFileRefusal[];
}

/** The first bytes of each image type that the model reads. The mark `null` is a byte of the length, which the check ignores. */
const IMAGE_SIGNS: readonly { readonly type: string; readonly sign: readonly (number | null)[] }[] = [
  { type: "image/png", sign: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { type: "image/jpeg", sign: [0xff, 0xd8, 0xff] },
  { type: "image/gif", sign: [0x47, 0x49, 0x46, 0x38, 0x37, 0x61] },
  { type: "image/gif", sign: [0x47, 0x49, 0x46, 0x38, 0x39, 0x61] },
  { type: "image/webp", sign: [0x52, 0x49, 0x46, 0x46, null, null, null, null, 0x57, 0x45, 0x42, 0x50] },
];

const PDF_SIGN = [0x25, 0x50, 0x44, 0x46, 0x2d];

/** This function tells if some bytes start with a signature. */
const startsWith = (bytes: Uint8Array, sign: readonly (number | null)[]): boolean => bytes.length >= sign.length && sign.every((byte, i) => byte === null || bytes[i] === byte);

/** This function gives the size of a file for a person, for example `4.2 MB`. */
const sizeWords = (bytes: number): string => formatOnScale(quantity(bytes, "B"), BYTES_1000);

/** The most bytes of a file of each kind. */
const MOST: number = Math.max(COPILOT_FILE_LIMITS.text, COPILOT_FILE_LIMITS.image, COPILOT_FILE_LIMITS.pdf);

/** This function tells if bytes are text: valid UTF-8 with no NUL byte. */
function isUtf8Text(bytes: Uint8Array): boolean {
  if (bytes.includes(0)) return false;
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return true;
  } catch {
    return false;
  }
}

/** The kind and the media type of some bytes, or undefined for a kind that the copilot does not read. */
function kindOf(bytes: Uint8Array): { readonly kind: CopilotFileKind; readonly type: string } | undefined {
  const image = IMAGE_SIGNS.find(({ sign }) => startsWith(bytes, sign))?.type;
  if (image !== undefined) return { kind: "image", type: image };
  if (startsWith(bytes, PDF_SIGN)) return { kind: "pdf", type: "application/pdf" };
  return isUtf8Text(bytes) ? { kind: "text", type: "text/plain" } : undefined;
}

/** The short form of a media id in a refusal: the first 12 digits. */
const shortId = (sha256: string): string => sha256.slice(0, 12);

/**
 * This function checks the media ids of one question against the uploads of the person, with no read of bytes.
 * It checks the count, the owner and the sizes of the records. The caller refuses the whole question when `refused` has a record. Thus the person gets no answer that ignores a file.
 */
export function checkCopilotUploads(ids: readonly string[] | undefined, principal: Principal | undefined, source: Pick<CopilotFileSource, "find">): CopilotUploadCheck {
  const uploads: CopilotUpload[] = [];
  const refused: CopilotFileRefusal[] = [];
  const no = (name: string, reason: CopilotRefusalReason, words: string): void => void refused.push({ name, reason, words });
  let total = 0;
  for (const [index, id] of [...new Set(ids ?? [])].entries()) {
    const upload = source.find(principal, id);
    const name = upload?.name ?? shortId(id);
    if (index >= COPILOT_FILE_LIMITS.count) no(name, "too-many", `${name}: you can attach ${String(COPILOT_FILE_LIMITS.count)} files at most to one question.`);
    else if (upload === undefined) no(name, "missing", `${name}: the host has no file of yours with this id. Attach the file again.`);
    else if (upload.size === 0) no(name, "empty", `${name} is empty.`);
    else if (upload.size > MOST) no(name, "too-big", `${name} has ${sizeWords(upload.size)}. The limit of a file is ${sizeWords(MOST)}.`);
    else if ((total += upload.size) > COPILOT_FILE_LIMITS.total) no(name, "too-big-all", `${name}: the files of one question can have ${sizeWords(COPILOT_FILE_LIMITS.total)} together.`);
    else uploads.push(upload);
  }
  return { uploads, refused };
}

/** This function reads the bytes of the uploads of one question, and checks the kind and the limit of each kind. */
export async function readCopilotFiles(uploads: readonly CopilotUpload[], source: Pick<CopilotFileSource, "bytes">): Promise<CopilotFileCheck> {
  const files: CopilotFile[] = [];
  const refused: CopilotFileRefusal[] = [];
  for (const { name, sha256 } of uploads) {
    const bytes = await source.bytes(sha256);
    const found = bytes === undefined ? undefined : kindOf(bytes);
    if (bytes === undefined) refused.push({ name, reason: "missing", words: `${name}: the host lost the bytes of the file. Attach the file again.` });
    else if (found === undefined) refused.push({ name, reason: "kind", words: `${name}: the copilot reads text, code, images (PNG, JPEG, GIF, WebP) and PDF files.` });
    else if (bytes.length > COPILOT_FILE_LIMITS[found.kind]) {
      refused.push({ name, reason: "too-big", words: `${name} has ${sizeWords(bytes.length)}. The limit of ${KIND_WORDS[found.kind]} is ${sizeWords(COPILOT_FILE_LIMITS[found.kind])}.` });
    } else files.push({ ...found, name, sha256, bytes });
  }
  return { files, refused };
}

/** This function makes the refusal of a question from the records of its files. */
export function refusalOf(refused: readonly CopilotFileRefusal[]): CopilotRefusal {
  return new CopilotRefusal(`The copilot did not read your files. ${refused.map((one) => one.words).join(" ")}`, "FORBIDDEN");
}

/** This function gives the records of the memory of the person for the files of a question. */
export function keptOf(files: readonly CopilotFile[]): CopilotKept[] {
  return files.map(({ kind, name, type, sha256, bytes }) => ({ kind, name, type, size: bytes.length, sha256 }));
}

/** This function reads the files of the memory again from the store of the host. A file that the store lost is left out. */
export async function readKeptFiles(source: Pick<CopilotFileSource, "bytes">, kept: readonly CopilotKept[]): Promise<CopilotFile[]> {
  const out: CopilotFile[] = [];
  for (const one of kept) {
    const bytes = await source.bytes(one.sha256);
    if (bytes !== undefined) out.push({ kind: one.kind, name: one.name, type: one.type, sha256: one.sha256, bytes });
  }
  return out;
}

/** This function picks the files of the memory that a new session gets again: the newest ones that fit `COPILOT_RESEND`. */
export function resendOf(kept: readonly CopilotKept[]): CopilotKept[] {
  const picked: CopilotKept[] = [];
  let bytes = 0;
  for (const one of [...kept].reverse()) {
    if (picked.length >= COPILOT_RESEND.count || bytes + one.size > COPILOT_RESEND.bytes) continue;
    picked.push(one);
    bytes += one.size;
  }
  return picked.reverse();
}

/** The blocks of the question for some files: a text file inline as data, and the list of all the files. The image and PDF files go as `EngineFile`. */
export function fileBlocks(files: readonly CopilotFile[], label: string): { readonly text: string; readonly engine: EngineFile[] } {
  if (files.length === 0) return { text: "", engine: [] };
  const list = files.map(({ kind, name, bytes }) => ({ name, kind, size: bytes.length }));
  const inline = files.filter((file) => file.kind === "text").map((file) => `<file>${dataText({ name: file.name, text: new TextDecoder().decode(file.bytes) })}</file>`);
  const engine = files.flatMap((file): EngineFile[] => (file.kind === "text" ? [] : [{ kind: file.kind, name: file.name, type: file.type, data: Buffer.from(file.bytes).toString("base64") }]));
  return { text: [`<files label="${label}">${dataText(list)}</files>`, ...inline].join("\n"), engine };
}
