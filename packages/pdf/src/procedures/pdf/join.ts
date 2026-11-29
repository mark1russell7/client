/**
 * pdf.join procedure
 *
 * This procedure joins PDF files into one PDF file, in order, with `pdfunite` of Poppler.
 */

import type { CliToolContext } from "@procedures/shell/cli";
import { joinPdf } from "../../join.js";
import type { PdfJoinInput, PdfJoinOutput } from "../../types.js";

/**
 * This function joins the PDF files of the input into the output file. It gives the path and the
 * size of the output file, and the number of input files.
 */
export async function pdfJoin(input: PdfJoinInput, ctx: CliToolContext): Promise<PdfJoinOutput> {
  return joinPdf({ files: input.files, output: input.output, tool: input.tool }, ctx);
}
