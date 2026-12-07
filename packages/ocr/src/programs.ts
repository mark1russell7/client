/**
 * The search for the programs of this package on the host: `tesseract` (the OCR engine), and
 * `pdftotext`, `pdftoppm` and `pdfinfo` of Poppler. The package does not download a program. When the search
 * finds no program, `requireProgram` throws an `OcrToolMissingError`.
 */

import { win32, posix } from "node:path";
import {
  findProgram,
  HOMEBREW_FOLDERS,
  programCandidates,
  programFilesFolders as programFiles,
  ProgramMissingError,
  type FindProgramOptions,
  type OtherProgram,
  type ProgramSpec,
} from "@procedures/shell/cli";

// The search moved to `@procedures/shell/cli`. This package gives its names again, so its API does not change.
export { findProgram, programCandidates, type FindProgramOptions, type OtherProgram, type ProgramEnv, type ProgramSpec } from "@procedures/shell/cli";

/** The OCR engine tesseract. The installer for Windows puts it in `Tesseract-OCR`, and not on the `PATH`. */
export const TESSERACT: ProgramSpec = {
  name: "tesseract",
  env: ["TESSERACT_EXE"],
  installed: (platform, env) => {
    if (platform === "win32") {
      const local = env["LOCALAPPDATA"];
      return [
        ...programFiles(env).map((folder) => win32.join(folder, "Tesseract-OCR", "tesseract.exe")),
        ...(local !== undefined ? [win32.join(local, "Programs", "Tesseract-OCR", "tesseract.exe")] : []),
      ];
    }
    return platform === "darwin" ? HOMEBREW_FOLDERS.map((folder) => posix.join(folder, "tesseract")) : [];
  },
  install: "the package tesseract-ocr on Linux, brew install tesseract on macOS, or the Tesseract installer on Windows",
};

/**
 * The programs of Xpdf have the names of the programs of Poppler, but not their options: for
 * example, the `pdftotext` of Xpdf has no `-bbox-layout`. Git for Windows puts Xpdf on the `PATH`.
 * The usage text of Xpdf names Glyph & Cog. The usage text of Poppler names Glyph & Cog and Poppler.
 */
export const XPDF: OtherProgram = {
  name: "Xpdf",
  matches: (output) => /Glyph & Cog/.test(output) && !/poppler/i.test(output),
};

function poppler(name: string, env: string): ProgramSpec {
  return {
    name,
    env: [env],
    folderEnv: ["POPPLER_PATH"],
    installed: (platform, environment) => {
      if (platform === "win32") return programFiles(environment).map((folder) => win32.join(folder, "poppler", "Library", "bin", `${name}.exe`));
      return platform === "darwin" ? HOMEBREW_FOLDERS.map((folder) => posix.join(folder, name)) : [];
    },
    install: "the package poppler-utils on Linux, brew install poppler on macOS, or a Poppler build on Windows",
    others: [XPDF],
  };
}

/** The program of Poppler that gives the text layer of a PDF page. */
export const PDFTOTEXT: ProgramSpec = poppler("pdftotext", "PDFTOTEXT_EXE");

/** The program of Poppler that makes an image of a PDF page. */
export const PDFTOPPM: ProgramSpec = poppler("pdftoppm", "PDFTOPPM_EXE");

/** The program of Poppler that gives the fields of a PDF file, for example its number of pages. */
export const PDFINFO: ProgramSpec = poppler("pdfinfo", "PDFINFO_EXE");

/** The programs of this package. */
export const OCR_PROGRAMS: readonly ProgramSpec[] = [TESSERACT, PDFTOTEXT, PDFTOPPM, PDFINFO];

/** The error when a program of this package is not on the host. */
export class OcrToolMissingError extends ProgramMissingError {
  /** The code of the error, for a check without `instanceof`. */
  override readonly code = "OCR_TOOL_MISSING" as const;
  override readonly name: string = "OcrToolMissingError";
}

/** This function finds a program, as `findProgram` does. It throws an `OcrToolMissingError` when it finds none. */
export function requireProgram(spec: ProgramSpec, options: FindProgramOptions & { readonly executable?: string | undefined } = {}): string {
  const found = findProgram(spec, options);
  if (found !== undefined) return found;
  throw new OcrToolMissingError(spec, programCandidates(spec, options.platform ?? process.platform, options.env ?? process.env));
}
