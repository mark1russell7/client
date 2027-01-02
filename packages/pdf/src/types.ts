/**
 * The input and the output of the procedures of this package.
 */

import * as z from "zod";

// =============================================================================
// pdf.render: HTML to a PDF file with a headless Chromium browser
// =============================================================================

/** The input of `pdf.render`. Give `html` or `file`, not the two. */
export interface PdfRenderInput {
  html?: string | undefined;
  file?: string | undefined;
  output?: string | undefined;
  executable?: string | undefined;
  args?: string[] | undefined;
  timeout?: number | undefined;
  header?: string | undefined;
  footer?: string | undefined;
  paper?: { width: number; height: number } | undefined;
  waitFor?: string | undefined;
  loadMs?: number | undefined;
}

export const PdfRenderInputSchema: z.ZodType<PdfRenderInput> = z
  .object({
    html: z.string().optional().describe("The HTML text of the page"),
    file: z.string().min(1).optional().describe("The path of an HTML file"),
    output: z.string().min(1).optional().describe("The path of the PDF file (default: a file in a new temporary folder)"),
    executable: z.string().min(1).optional().describe("The browser program (default: BROWSER_PROGRAM, PDF_BROWSER, CHROME_PATH, then a search)"),
    args: z.array(z.string()).optional().describe("More flags for the browser, for example --no-sandbox"),
    timeout: z.number().int().positive().optional().describe("The time limit, in milliseconds (default: 60000)"),
    header: z.string().optional().describe("The HTML text of the header of each sheet. An element with the class pageNumber or totalPages gets that number"),
    footer: z.string().optional().describe("The HTML text of the footer of each sheet, with the rules of header"),
    paper: z.object({ width: z.number().positive(), height: z.number().positive() }).optional().describe("The size of a sheet, in inches (default: the size of the CSS of the page)"),
    waitFor: z.string().min(1).optional().describe("A JavaScript expression of the page. The print waits until its value is true"),
    loadMs: z.number().nonnegative().optional().describe("The longest wait for the load of the page, in milliseconds. The print then shows the page as it is"),
  })
  .refine((input) => (input.html !== undefined) !== (input.file !== undefined), { message: "Give html or file, and not the two" });

/** The output of `pdf.render`. */
export interface PdfRenderOutput {
  path: string;
  bytes: number;
  browser: string;
  incomplete?: true | undefined;
  pageErrors?: readonly string[] | undefined;
}

export const PdfRenderOutputSchema: z.ZodType<PdfRenderOutput> = z.object({
  path: z.string().describe("The absolute path of the PDF file"),
  bytes: z.number().describe("The size of the PDF file, in bytes"),
  browser: z.string().describe("The browser program that made the file"),
  incomplete: z.literal(true).optional().describe("True when the page did not finish its load, so the file shows the page as it was"),
  pageErrors: z.array(z.string()).optional().describe("The first line of each error of the scripts of the page, at most 20"),
});

// =============================================================================
// pdf.join: PDF files to one PDF file with pdfunite of Poppler
// =============================================================================

/** The input of `pdf.join`. */
export interface PdfJoinInput {
  files: string[];
  output: string;
  tool?: string | undefined;
}

export const PdfJoinInputSchema: z.ZodType<PdfJoinInput> = z.object({
  files: z.array(z.string().min(1)).min(1).describe("The PDF files, in the order of their pages in the output"),
  output: z.string().min(1).describe("The path of the PDF file that the join makes (an existing file is replaced)"),
  tool: z.string().min(1).optional().describe("The program of the join (default: pdfunite of Poppler, from the PATH)"),
});

/** The output of `pdf.join`. */
export interface PdfJoinOutput {
  path: string;
  bytes: number;
  files: number;
}

export const PdfJoinOutputSchema: z.ZodType<PdfJoinOutput> = z.object({
  path: z.string().describe("The absolute path of the PDF file"),
  bytes: z.number().describe("The size of the PDF file, in bytes"),
  files: z.number().describe("The number of input files"),
});
