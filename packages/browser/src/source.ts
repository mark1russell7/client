/** The page of a render: an address, an HTML text or an HTML file, with its checks. */

import { constants } from "node:fs";
import { access, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { BrowserError } from "./errors.js";

/** The page of a render: an address, an HTML text or the path of an HTML file. */
export type PageSource = { readonly url: string } | { readonly html: string } | { readonly file: string };

/** The schemes of an address that the browser can load. */
const PAGE_SCHEMES: ReadonlySet<string> = new Set(["http:", "https:", "file:"]);

/** This function throws when `url` is not an `http`, `https` or `file` address. The error names `caller` and the scheme only, because an address can have a secret. */
function checkPageUrl(url: string, caller: string): void {
  const scheme = URL.canParse(url) ? new URL(url).protocol : undefined;
  if (scheme !== undefined && PAGE_SCHEMES.has(scheme)) return;
  throw new Error(`${caller} needs an http, https or file address, not ${scheme === undefined ? "a text with no scheme" : `an address with ${scheme}`}`);
}

/**
 * This function gives the one page of the options, in a new object with only that key. It throws when the options give no page,
 * more than one page, or a value that is not a text. An address with no scheme, for example `--flag`, does not get to the browser.
 */
export function sourceOf(options: object, caller: string): PageSource {
  const { url, html, file } = options as Readonly<Record<"url" | "html" | "file", unknown>>;
  const given = Object.entries({ url, html, file }).filter(([, value]) => value !== undefined);
  const [first] = given;
  if (first === undefined || given.length > 1 || typeof first[1] !== "string") throw new Error(`${caller} needs one of url, html and file`);
  const [key, value] = first;
  if (key === "url") {
    checkPageUrl(value, caller);
    return { url: value };
  }
  return key === "html" ? { html: value } : { file: value };
}

/** This function gives the address of a source. It writes an HTML text to `htmlFile`, and throws for a file that it cannot read. */
export async function pageAddress(source: PageSource, htmlFile: string): Promise<string> {
  if ("url" in source) return source.url;
  if ("html" in source) {
    await writeFile(htmlFile, source.html, "utf8");
    return pathToFileURL(htmlFile).href;
  }
  const path = resolve(source.file);
  try {
    await access(path, constants.R_OK);
  } catch (error) {
    throw new BrowserError("NOT_LOADED", `The page file ${path} is missing, or this process cannot read it`, { cause: error });
  }
  return pathToFileURL(path).href;
}
