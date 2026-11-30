/**
 * This file gives a typed view of six standard globals: `btoa`, `atob`, `URL`, `TextEncoder`, `TextDecoder` and `crypto`. Node.js 22 and each browser have them.
 *
 * The package compiles with no library of the DOM or of Node.js. Thus the compiler finds each other API of a platform,
 * and the core stays portable. The package root does not export this file.
 */

interface WebGlobals {
  btoa(binary: string): string;
  atob(text: string): string;
  readonly URL: new (text: string) => { readonly protocol: string };
  readonly TextEncoder: new () => { encode(text: string): Uint8Array };
  readonly TextDecoder: new (label: string, options: { readonly fatal: boolean }) => { decode(bytes: Uint8Array): string };
  readonly crypto: { getRandomValues(array: Uint8Array): Uint8Array };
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

/** This function gives the UTF-8 bytes of a text. */
export function utf8Bytes(text: string): Uint8Array {
  return new web.TextEncoder().encode(text);
}

/** This function gives bytes from the random source of the platform: Web Crypto, the same source as `randomBytes` of `node:crypto`. */
export function secureRandomBytes(count: number): Uint8Array {
  return web.crypto.getRandomValues(new Uint8Array(count));
}

/** This function gives the text of UTF-8 bytes. It throws for bytes that are not UTF-8. */
export function utf8Text(bytes: Uint8Array): string {
  return new web.TextDecoder("utf-8", { fatal: true }).decode(bytes);
}
