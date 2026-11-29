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
  type PackageDefinition,
  type ProcedureContext,
} from "@procedures/client";
import shellModule from "@procedures/shell/module";
import { pdfJoin } from "./procedures/pdf/join.js";
import { pdfRender } from "./procedures/pdf/render.js";
import {
  PdfJoinInputSchema,
  PdfJoinOutputSchema,
  PdfRenderInputSchema,
  PdfRenderOutputSchema,
  type PdfJoinInput,
  type PdfJoinOutput,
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

export const pdfProcedures: AnyProcedure[] = [pdfRenderProcedure, pdfJoinProcedure];

const pdfPackage: PackageDefinition = definePackage("@procedures/pdf", pdfProcedures, [shellModule]);

export const pdfModule: ProcedureModule = pdfPackage.module;

export default pdfModule;

/**
 * This function registers the procedures of @procedures/pdf in a registry. The default is the
 * global registry.
 */
export const registerPdfProcedures: PackageDefinition["register"] = pdfPackage.register;
