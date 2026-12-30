/**
 * The join of PDF files into one PDF file with `pdfunite` of Poppler. The program starts as argv
 * through a nested `shell.run` call (`defineCliTool` of `@procedures/shell`). No shell starts.
 */

import { existsSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { isPdfFile } from "@procedures/browser";
import { CliToolError, defineCliTool, outcomeOf, stopWords, type CliToolContext } from "@procedures/shell/cli";

/** The default program of the join: `pdfunite` of Poppler. */
export const PDFUNITE = "pdfunite";

/** The default time limit of the join, in milliseconds. */
export const DEFAULT_JOIN_TIMEOUT_MS = 120_000;

/** The text that tells how to install Poppler, for the error of a missing program. */
const POPPLER_INSTALL = "the package poppler-utils on Linux, brew install poppler on macOS, or a Poppler build on Windows";

/** The error when the program of the join is not on the host. */
export class PdfToolMissingError extends Error {
  /** The code of the error, for a check without `instanceof`. */
  readonly code = "PDF_TOOL_MISSING" as const;
  /** The program that did not start, for example `pdfunite`. */
  readonly tool: string;

  override readonly name: string = "PdfToolMissingError";
  /** The `cause` is the error of the start, for example `spawn pdfunite ENOENT`. */
  constructor(tool: string, cause: string) {
    super(`The program ${tool} is not on this host (${cause}). The program pdfunite is in Poppler: install ${POPPLER_INSTALL}, or give its path in tool.`);
    this.tool = tool;
  }
}

/**
 * This function gives the argv of `pdfunite`: the input files in order, then the output file. It
 * throws when there is no input file, and when the output file is also an input file. It also
 * throws for an empty path and for a path that starts with "-".
 */
export function pdfJoinArgs(files: readonly string[], output: string): string[] {
  if (files.length < 1) throw new Error("pdfJoinArgs: give 1 or more input files");
  const check = (name: string, path: string): string => {
    if (path.length === 0) throw new Error(`pdfJoinArgs: the ${name} is an empty path`);
    // pdfunite reads a value that starts with "-" as an option. Give "./-name" for such a file.
    if (path.startsWith("-")) throw new Error(`pdfJoinArgs: the ${name} starts with "-", so pdfunite reads it as an option: ${path}`);
    return path;
  };
  const inputs = files.map((file, index) => check(`input file ${index + 1}`, file));
  check("output file", output);
  const target = resolve(output);
  const same = inputs.findIndex((file) => resolve(file) === target);
  if (same !== -1) throw new Error(`pdfJoinArgs: the output file is also input file ${same + 1}: ${output}`);
  return [...inputs, output];
}

/** The options of `joinPdf`. */
export interface JoinPdfOptions {
  /** The PDF files, in the order of their pages in the output. */
  readonly files: readonly string[];
  /** The path of the PDF file that the join makes. An existing file is replaced. */
  readonly output: string;
  /** The program of the join (default: `pdfunite`, from the `PATH`). */
  readonly tool?: string | undefined;
  /** The time limit, in milliseconds (default: 120000). At the limit, `shell.run` stops the program. */
  readonly timeout?: number | undefined;
}

/** The result of `joinPdf`. */
export interface JoinPdfResult {
  /** The absolute path of the output file. */
  path: string;
  /** The size of the output file, in bytes. */
  bytes: number;
  /** The number of input files. */
  files: number;
}

/**
 * True when the output of `shell.run` tells that the program did not start. `shell.run` gives
 * exit code 1 and the error of the start as the standard error, for example `spawn pdfunite ENOENT`.
 */
function notFound(result: { exitCode: number; stdout: string; stderr: string }): boolean {
  return result.exitCode === 1 && result.stdout === "" && /^spawn .+ ENOENT$/.test(result.stderr.trim());
}

/**
 * This function joins PDF files into one PDF file, in order, with `pdfunite`. It gives the path
 * and the size of the output, and the number of inputs. It throws a `PdfToolMissingError` when
 * the program is not on the host, and an error when the program fails or makes no PDF file.
 */
export async function joinPdf(options: JoinPdfOptions, ctx: CliToolContext): Promise<JoinPdfResult> {
  const args = pdfJoinArgs(options.files, options.output);
  const tool = options.tool !== undefined && options.tool.length > 0 ? options.tool : PDFUNITE;
  const runner = defineCliTool({ name: tool });
  const result = await runner.call(args, { timeout: options.timeout ?? DEFAULT_JOIN_TIMEOUT_MS }, ctx);
  if (notFound(result)) throw new PdfToolMissingError(tool, result.stderr.trim());
  if (!result.success) {
    const text = result.stderr.trim() || result.stdout.trim();
    throw new CliToolError(`${tool} failed (${stopWords(result) ?? `exit code ${result.exitCode}`}): ${text}`.trim(), result.exitCode || 1, result.stderr, outcomeOf(result));
  }
  const path = resolve(options.output);
  if (!existsSync(path) || statSync(path).size === 0 || !isPdfFile(path)) {
    throw new Error(`${tool} made no PDF file at ${path}`);
  }
  return { path, bytes: statSync(path).size, files: options.files.length };
}
