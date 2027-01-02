/**
 * The procedures of @procedures/pdf as data. An import of this file registers nothing. The module
 * of `@procedures/shell` is necessary for this module: `pdf.join` starts `pdfunite` through
 * `shell.run`.
 *
 * Scaffold a procedure with: mark procedure new <name> --path packages/pdf
 */

import {
  definePackage,
  type AnyProcedure,
  type ProcedureModule,
  createProcedure,
  withPrivateMessage,
  type PackageDefinition,
  type ProcedureContext,
} from "@procedures/client";
import shellModule from "@procedures/shell/module";
import { pdfJoin } from "./procedures/pdf/join.js";
import { pdfPages } from "./procedures/pdf/pages.js";
import { pdfRender } from "./procedures/pdf/render.js";
import {
  PdfJoinInputSchema,
  PdfJoinOutputSchema,
  PdfPagesInputSchema,
  PdfPagesOutputSchema,
  PdfRenderInputSchema,
  PdfRenderOutputSchema,
  type PdfJoinInput,
  type PdfJoinOutput,
  type PdfPagesInput,
  type PdfPagesOutput,
  type PdfRenderInput,
  type PdfRenderOutput,
} from "./types.js";

export const pdfRenderProcedure: AnyProcedure = createProcedure()
  .path(["pdf", "render"])
  .input(PdfRenderInputSchema)
  .output(PdfRenderOutputSchema)
  .meta({
    description: "Render HTML to a PDF file with a headless Chromium browser",
    args: [],
    shorts: { output: "o", timeout: "t" },
    output: "json",
    // The browser reads the page and the files and addresses that the page names. The caller can
    // choose the browser program, so the procedure writes "process". It replaces the output file.
    effects: { reads: ["fs", "network", "process"], writes: ["fs", "process"], destructive: true },
  })
  .handler(async (input: PdfRenderInput, ctx): Promise<PdfRenderOutput> => pdfRender(input, ctx))
  .build();

export const pdfJoinProcedure: AnyProcedure = createProcedure()
  .path(["pdf", "join"])
  .input(PdfJoinInputSchema)
  .output(PdfJoinOutputSchema)
  .meta({
    description: "Join PDF files into one PDF file, in order, with pdfunite of Poppler",
    args: [],
    shorts: { output: "o" },
    output: "json",
    calls: ["shell.run"],
    // pdfunite reads the input files and writes the output file. The caller can choose the program
    // in tool, so the procedure reads and writes "process". It replaces the output file.
    effects: { reads: ["fs", "process"], writes: ["fs", "process"], destructive: true },
    fsRoot: { refuse: "the caller chooses the program in tool, and the program can reach each folder of the host" },
  })
  .handler(async (input: PdfJoinInput, ctx: ProcedureContext): Promise<PdfJoinOutput> => pdfJoin(input, ctx))
  .build();

export const pdfPagesProcedure: AnyProcedure = createProcedure()
  .path(["pdf", "pages"])
  .input(PdfPagesInputSchema)
  .output(PdfPagesOutputSchema)
  .meta({
    description: "Count the pages of a PDF file",
    args: ["file"],
    shorts: {},
    output: "json",
    effects: { reads: ["fs"], writes: [] },
    fsRoot: { paths: ["file"] },
  })
  .handler(async (input: PdfPagesInput, ctx: ProcedureContext): Promise<PdfPagesOutput> => {
    try {
      return await pdfPages(input, ctx);
    } catch (error) {
      // The message has the path of the caller. The caller gets it, and the spans and the log records get only the code
      throw withPrivateMessage(error);
    }
  })
  .build();

export const pdfProcedures: AnyProcedure[] = [pdfRenderProcedure, pdfJoinProcedure, pdfPagesProcedure];

const pdfPackage: PackageDefinition = definePackage("@procedures/pdf", pdfProcedures, [shellModule]);

export const pdfModule: ProcedureModule = pdfPackage.module;

export default pdfModule;

/**
 * This function registers the procedures of @procedures/pdf in a registry. The default is the
 * global registry.
 */
export const registerPdfProcedures: PackageDefinition["register"] = pdfPackage.register;
