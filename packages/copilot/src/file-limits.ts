/**
 * The limits of the files of one question of the copilot. This module has no import, so the page and the host use the same limits.
 */

/** The limits of the files of one question, in bytes and in count. */
export const COPILOT_FILE_LIMITS: { readonly count: number; readonly text: number; readonly image: number; readonly pdf: number; readonly total: number } = {
  /** The most files in one question. */
  count: 5,
  /** The most bytes of a text file. */
  text: 200 * 1024,
  /** The most bytes of an image. */
  image: 3 * 1024 * 1024,
  /** The most bytes of a PDF. */
  pdf: 4 * 1024 * 1024,
  /** The most bytes of all the files of one question. */
  total: 5 * 1024 * 1024,
};

/** The kinds of the files of a question. */
export type CopilotFileKind = "image" | "pdf" | "text";

/** This function gives the kind of a file from its media type, as the page knows it before the upload. The host reads the bytes again. */
export function kindOfType(type: string): CopilotFileKind {
  if (/^image\/(png|jpeg|gif|webp)$/i.test(type)) return "image";
  return type.toLowerCase() === "application/pdf" ? "pdf" : "text";
}

/** The words of a kind of file. */
export const KIND_WORDS: Readonly<Record<CopilotFileKind, string>> = { image: "an image", pdf: "a PDF", text: "a text file" };
