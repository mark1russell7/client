/**
 * HTML to PDF with a headless Chromium browser that is already installed. The render uses the headless run of `run.ts`, and a
 * browser session of one page that prints over the protocol of the browser.
 */

import type { BrowserLauncher } from "./cdp.js";
import { headlessFlags } from "./flags.js";
import { hasPdfHeader } from "./pdf-pages.js";
import { headlessRender, type HeadlessOptions, type HeadlessRender, type RenderResult } from "./run.js";
import { withBrowserSession, type PrintSettings } from "./session.js";
import { sourceOf } from "./source.js";

export { isPdfFile } from "./pdf-pages.js";

/** The options of `renderPdf`. Give one of `html`, `file` and `url`. */
export interface RenderPdfOptions extends HeadlessOptions, PrintSettings {
  /** The HTML text. The function writes it to a temporary file. */
  readonly html?: string | undefined;
  /** The path of an HTML file. */
  readonly file?: string | undefined;
  /** The address of the page: `http`, `https` or `file`. */
  readonly url?: string | undefined;
  /** The function that starts the browser (default: `pipeLauncher`). The tests give their own. */
  readonly launcher?: BrowserLauncher | undefined;
}

/** The result of `renderPdf`: the path and the size of the PDF file, and the browser program. */
export type RenderPdfResult = RenderResult;

/**
 * This function gives the argv of a print with the flags of the browser. The argv has the flags of a headless print, the
 * profile folder, the extra flags and the address of the page.
 *
 * @deprecated `renderPdf` prints over the protocol of the browser, and uses this argv only with the option `runner`. The version
 * 1.0.0, or the first version after 2027-12-31, removes it.
 */
export function pdfArgs(page: string, output: string, profile: string, extra: readonly string[] = []): string[] {
  return [...headlessFlags(profile), "--no-pdf-header-footer", `--print-to-pdf=${output}`, ...extra, page];
}

/** The options of a print that the flags of the browser cannot do. */
const PROTOCOL_ONLY = ["header", "footer", "paper", "waitFor", "loadMs", "answer"] as const;

/**
 * This function prints an HTML page to a PDF file with a headless browser. It gives the path and
 * the size of the file. It throws when it finds no browser, at the time limit, and when the file
 * is not a PDF file.
 *
 * The page can load each address that it names. Give a page of your own, an address that you trust, or a host policy.
 */
export async function renderPdf(options: RenderPdfOptions): Promise<RenderPdfResult> {
  const source = sourceOf(options, "renderPdf");
  const { header, footer, paper, waitFor, loadMs, answer, launcher, clock } = options;
  const alone = options.runner === undefined ? undefined : PROTOCOL_ONLY.find((name) => options[name] !== undefined);
  if (alone !== undefined) throw new Error(`The option ${alone} of renderPdf does not work with the option runner`);
  const render: HeadlessRender = {
    kind: "pdf",
    format: "pdf",
    prefix: "procedures-pdf-",
    file: "page.pdf",
    noun: "PDF file",
    argv: pdfArgs,
    isValid: hasPdfHeader,
    drive: ({ browser, page, output, folder, args, signal, done }) =>
      withBrowserSession({ executable: browser, args, timeout: 0, signal, folder, launcher, clock }, (session) =>
        session.printPdf({ url: page }, output, { header, footer, paper, waitFor, loadMs, answer }).finally(done),
      ),
  };
  return headlessRender(render, source, options);
}
