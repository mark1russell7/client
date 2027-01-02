/**
 * pdf.render procedure
 *
 * This procedure prints an HTML page to a PDF file with a headless Chromium browser that is
 * already installed.
 */

import { renderPdf, type CommandRunner, type RenderPdfResult } from "@procedures/browser";
import type { PdfRenderInput, PdfRenderOutput } from "../../types.js";

/** This function gives the output of the procedure. A page that did not finish, or that had an error, tells it. */
export function outputOf({ path, bytes, browser, incomplete, pageErrors }: RenderPdfResult): PdfRenderOutput {
  return { path, bytes, browser, ...(incomplete === undefined ? {} : { incomplete }), ...(pageErrors === undefined ? {} : { pageErrors }) };
}

/**
 * This function prints the HTML text or the HTML file of the input to a PDF file. It gives the
 * path and the size of the file.
 */
export async function pdfRender(
  input: PdfRenderInput,
  ctx?: { signal?: AbortSignal | undefined },
  runner?: CommandRunner
): Promise<PdfRenderOutput> {
  const result = await renderPdf({
    html: input.html,
    file: input.file,
    output: input.output,
    executable: input.executable,
    args: input.args,
    timeout: input.timeout,
    header: input.header,
    footer: input.footer,
    paper: input.paper,
    waitFor: input.waitFor,
    loadMs: input.loadMs,
    signal: ctx?.signal,
    runner,
  });
  return outputOf(result);
}
