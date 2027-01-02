/**
 * The formats, the size and the time budget of a screenshot, with their checks. The render of one
 * screenshot (`screenshot.ts`) and the browser session (`session.ts`) use these functions.
 */

import { extname } from "node:path";
import { readHead } from "./files.js";

/** The formats of a screenshot. The function `screenshotFormatOf` selects the format from the extension of the output file. */
export type ScreenshotFormat = "png" | "jpeg" | "webp";

/** The size of the window of a screenshot, in CSS pixels. */
export interface ScreenshotSize {
  readonly width: number;
  readonly height: number;
}

/** The default size of the window: a common size of a desktop screen. */
export const DEFAULT_SCREENSHOT_SIZE: ScreenshotSize = { width: 1280, height: 800 };

/** The largest side of the window, in CSS pixels. */
export const MAX_SCREENSHOT_SIDE = 16_384;

/** The extension of the temporary file of each format. The keys are all the formats. */
export const SCREENSHOT_EXTENSIONS: Readonly<Record<ScreenshotFormat, string>> = { png: ".png", jpeg: ".jpg", webp: ".webp" };

/** The format of each extension of an output file. */
const FORMAT_OF_EXTENSION: Readonly<Record<string, ScreenshotFormat>> = { ".png": "png", ".jpg": "jpeg", ".jpeg": "jpeg", ".webp": "webp" };

/**
 * This function gives the format of a screenshot from the option `format` and the extension of
 * the output file. It throws for a format or an extension that it does not know, and when the two disagree.
 */
export function screenshotFormatOf(output?: string, format?: ScreenshotFormat): ScreenshotFormat {
  if (format !== undefined && !Object.hasOwn(SCREENSHOT_EXTENSIONS, format)) {
    throw new Error(`The format of a screenshot is one of ${Object.keys(SCREENSHOT_EXTENSIONS).join(", ")}, not "${String(format)}"`);
  }
  if (output === undefined) return format ?? "png";
  const extension = extname(output).toLowerCase();
  const fromFile = FORMAT_OF_EXTENSION[extension];
  if (fromFile === undefined) throw new Error(`The output of a screenshot ends with .png, .jpg, .jpeg or .webp, not "${extension}"`);
  if (format !== undefined && format !== fromFile) throw new Error(`The output ${output} is a ${fromFile} file, and the format is ${format}`);
  return fromFile;
}

/** This function tells if a file starts with the signature of a picture of the format. */
export function isImageFile(path: string, format: ScreenshotFormat): boolean {
  return hasImageSignature(readHead(path), format);
}

/** This function tells if the first bytes of a file are the signature of a picture of the format. */
export function hasImageSignature(head: Buffer, format: ScreenshotFormat): boolean {
  if (format === "png") return head.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (format === "jpeg") return head.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
  return head.subarray(0, 4).toString("latin1") === "RIFF" && head.subarray(8, 12).toString("latin1") === "WEBP";
}

const isSide = (value: unknown): boolean => Number.isInteger(value) && (value as number) >= 1 && (value as number) <= MAX_SCREENSHOT_SIDE;

/** This function gives the size of the window, and throws when a side is not an integer from 1 to `MAX_SCREENSHOT_SIDE`. */
export function screenshotSizeOf(size: ScreenshotSize = DEFAULT_SCREENSHOT_SIZE): ScreenshotSize {
  if (!isSide(size.width) || !isSide(size.height)) throw new Error(`The width and the height of a screenshot are integers from 1 to ${MAX_SCREENSHOT_SIDE}`);
  return size;
}

/** This function throws when the time budget is not a positive integer of milliseconds. */
export function checkScreenshotBudget(budget: number | undefined): void {
  if (budget !== undefined && !(Number.isInteger(budget) && budget > 0)) throw new Error("The budget of a screenshot is a positive integer of milliseconds");
}
