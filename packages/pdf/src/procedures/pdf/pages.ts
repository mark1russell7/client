/**
 * pdf.pages procedure
 *
 * This procedure counts the pages of a PDF file. It reads the page tree of the file, and starts no program.
 */

import { readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { pdfPageCount } from "@procedures/browser";
import type { PdfPagesInput, PdfPagesOutput } from "../../types.js";

/** The largest file that `pdf.pages` reads, in bytes: 512 MiB. The count needs the full file in the memory. */
export const MAX_PDF_PAGES_BYTES: number = 512 * 1024 * 1024;

/** This function gives the page count and the size of a PDF file. It refuses a folder, a device and a file over `MAX_PDF_PAGES_BYTES`. */
export async function pdfPages(input: PdfPagesInput, ctx?: { signal?: AbortSignal | undefined }): Promise<PdfPagesOutput> {
  const path = resolve(input.file);
  const found = await stat(path);
  if (!found.isFile()) throw new Error(`${path} is not a file`);
  if (found.size > MAX_PDF_PAGES_BYTES) throw new Error(`The file ${path} has ${found.size} bytes, and the limit is ${MAX_PDF_PAGES_BYTES}`);
  const data = await readFile(path, { signal: ctx?.signal });
  return { path, bytes: data.length, pages: pdfPageCount(data) };
}
