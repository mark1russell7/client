/**
 * This file gives a typed view of three standard globals: `btoa`, `atob` and `URL`. Node.js 22 and each browser have them.
 *
 * The package compiles with no library of the DOM or of Node.js. Thus the compiler finds each other API of a platform,
 * and the core stays portable. The package root does not export this file.
 */

interface WebGlobals {
  btoa(binary: string): string;
  atob(text: string): string;
  readonly URL: new (text: string) => { readonly protocol: string };
}

const web = globalThis as unknown as WebGlobals;

/** This function gives the base64 text of a binary string (one character for each byte). */
export function toBase64(binary: string): string {
  return web.btoa(binary);
}

/** This function gives the binary string of a base64 text. It throws for a text that is not base64. */
export function fromBase64(text: string): string {
  return web.atob(text);
}

/** This function gives the protocol of an absolute URL, with its colon. It throws for a text that is not an absolute URL. */
export function urlProtocol(text: string): string {
  return new web.URL(text).protocol;
}
