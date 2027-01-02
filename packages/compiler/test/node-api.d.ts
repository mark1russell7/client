/**
 * The Node.js APIs that the tests of this package use. The package works in a browser, so it has
 * no `@types/node`. These declarations let `tsconfig.test.json` (in `pnpm typecheck`) examine the tests.
 * The build of the package does not read this file.
 */

declare module "node:child_process" {
  export function spawnSync(
    command: string,
    args: readonly string[],
    options: { readonly cwd?: string; readonly encoding: "utf8"; readonly timeout?: number },
  ): { readonly status: number | null; readonly stdout: string; readonly stderr: string };
}

declare module "node:fs" {
  export function mkdirSync(path: string, options?: { readonly recursive?: boolean }): string | undefined;
  export function mkdtempSync(prefix: string): string;
  export function readFileSync(path: string, encoding: "utf8"): string;
  export function rmSync(path: string, options?: { readonly recursive?: boolean; readonly force?: boolean }): void;
  export function symlinkSync(target: string, path: string, type?: "dir"): void;
  export function writeFileSync(path: string, data: string): void;
}

declare module "node:module" {
  export function createRequire(path: string): { resolve(id: string): string };
}

declare module "node:os" {
  export function tmpdir(): string;
}

declare module "node:path" {
  export function dirname(path: string): string;
  export function join(...paths: string[]): string;
}

declare module "node:url" {
  export function fileURLToPath(url: string): string;
}

interface ImportMeta {
  readonly url: string;
}

declare const process: { readonly execPath: string };

/** The globals of Node.js for the tests of time and of an abort. */
declare function setTimeout(run: () => void, ms: number): unknown;

declare class AbortController {
  readonly signal: AbortSignal;
  abort(reason?: unknown): void;
}

/** The globals of Node.js that the tests of `src/api.ts` use. */
declare function btoa(data: string): string;

declare function setImmediate(callback: () => void): unknown;

declare class URL {
  constructor(url: string);
  readonly pathname: string;
}

declare class URLSearchParams {
  constructor(init?: string);
  get(name: string): string | null;
}
