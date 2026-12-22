/**
 * The form of a measured block in a README (scripts/measured.ts tells the form). This file has no imports, so
 * `measured-check.ts` reads the blocks in a job with no install.
 */

/** The form of one block: the template in the comment, then the text for GitHub and npm. */
export const BLOCK = /<!-- measured\r?\n([\s\S]*?)\r?\n-->\r?\n([\s\S]*?)<!-- \/measured -->/g;

/** The form of one place of a template. */
export const PLACE = /\{([A-Za-z0-9@/._:-]+)\}/g;

/** This function gives the keys of the numbers of one template. The places of the run and the engines are not numbers. */
export function keysOfTemplate(template: string): string[] {
  return [...template.matchAll(PLACE)].map((match) => match[1] ?? "").filter((key) => !key.startsWith("run.") && !key.startsWith("engine:"));
}

/** This function gives the keys of the numbers of each measured block of a README, once each. */
export function keysOfMarkdown(markdown: string): string[] {
  return [...new Set([...markdown.matchAll(BLOCK)].flatMap((match) => keysOfTemplate(match[1] ?? "")))];
}
