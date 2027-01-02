/**
 * The run of one render with a browser that is already installed. Each render of this package (the PDF file, the screenshot) uses
 * this run, and gives only its work and the check of its file.
 *
 * - The run has one temporary folder with its own profile, and one time limit for the work of one browser.
 * - The render works over the protocol of the browser, in a session of one page (`drive`). With the deprecated option `runner`,
 *   the browser starts with the argv of the render.
 * - When a browser ends by itself or makes no file, the run starts the next found browser one time. That browser has a time limit of its own.
 * - With the option `hostPolicy`, each request of the browser goes through a policy proxy (`policy.ts`).
 */

import { mkdir } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import type { Clock } from "@mark1russell7/algebra/clock";
import { lastWords, type CommandOptions, type CommandResult } from "@procedures/shell/command";
import { BROWSER_PROGRAM_ENV, findBrowser, findBrowsers, type FindBrowserOptions, type FindBrowsersOptions } from "./browser.js";
import { checkTimeout, startDeadline } from "./deadline.js";
import { BrowserError, cancelledError } from "./errors.js";
import { placeFile, removeFolder, temporaryFolder, withTemporaryFolder, writtenSize } from "./files.js";
import { checkPolicyOptions, openPolicyGate, type HostPolicyOptions } from "./policy.js";
import { countNoFile, measured, warn, type RenderKind } from "./signals.js";
import { pageAddress, type PageSource } from "./source.js";

/** The default time limit of one render, in milliseconds. */
export const DEFAULT_TIMEOUT_MS = 60_000;

/** The function that runs a program, for example `runCommand` of `@procedures/shell`. */
export type CommandRunner = (command: string, options: CommandOptions) => Promise<CommandResult>;

/** The options of each render. */
export interface HeadlessOptions extends FindBrowsersOptions, HostPolicyOptions {
  /** The path of the output file. The default is a file in a new temporary folder. */
  readonly output?: string | undefined;
  /** The folder that gets each temporary folder of the render. The default is the temporary folder of the system. */
  readonly folder?: string | undefined;
  /** More flags for the browser, after the default flags. */
  readonly args?: readonly string[] | undefined;
  /**
   * The time limit of the render, in milliseconds (default: 60000). 0 and `Infinity` mean no limit. At the limit, the browser gets
   * a short time to stop, so the error can come some seconds after the limit.
   */
  readonly timeout?: number | undefined;
  /** When the signal aborts, the browser stops. The reason of the signal is the cause of the error. */
  readonly signal?: AbortSignal | undefined;
  /** The clock of the time limits (default: the real clock). A test gives a fake clock. */
  readonly clock?: Clock | undefined;
  /**
   * The function that runs the browser with the flags of the render, in place of a session over the protocol.
   *
   * @deprecated Give `launcher`. With `runner`, the browser prints with its command-line flags. Then a page with a dialog waits for
   * the time limit, and the result has no status of the page. The version 1.0.0, or the first version after 2027-12-31, removes it.
   */
  readonly runner?: CommandRunner | undefined;
}

/** The facts of a page that a render gives with its file. */
export interface PageFacts {
  /** The HTTP status of the page, after its redirects. The field is absent for a page that is not a web page. */
  readonly status?: number | undefined;
  /** True when the file shows the page before its end, because `loadMs` passed or a redirect of the page did not end. */
  readonly incomplete?: true | undefined;
  /** The first line of each error that a script of the page did not catch, at most 20. The field is absent for a page with no error. */
  readonly pageErrors?: readonly string[] | undefined;
}

/** The result of a render. */
export interface RenderResult extends PageFacts {
  /** The absolute path of the output file. */
  readonly path: string;
  /** The size of the output file, in bytes. */
  readonly bytes: number;
  /** The browser program that made the file. */
  readonly browser: string;
  /** The browser that came first in the search and made no file, so the next one made it. The field is absent for a usual run. */
  readonly noFileFrom?: string | undefined;
}

/** The page and the limits that `HeadlessRender.drive` gets. */
export interface HeadlessDrive {
  /** The browser program. */
  readonly browser: string;
  /** The address of the page. */
  readonly page: string;
  /** The path of the file that the drive writes. */
  readonly output: string;
  /** The temporary folder of the run. The run removes it. */
  readonly folder: string;
  /** The extra flags of the browser: the flags of the policy proxy, then the flags of `args`. */
  readonly args: readonly string[];
  /** The signal that aborts at the time limit, and when the signal of the caller aborts. */
  readonly signal: AbortSignal;
  /** The drive calls this function at the end of the work of the page, before the close of the browser. The time limit then ends. */
  done(): void;
}

/** One kind of render: its flags, the name of its file and the check of the file. */
export interface HeadlessRender extends RenderKind {
  /** The start of the name of the temporary folder, for example `procedures-pdf-`. */
  readonly prefix: string;
  /** The name of the file that the browser writes in the temporary folder, for example `page.pdf`. */
  readonly file: string;
  /** The kind of the file in an error, for example `PDF file`. */
  readonly noun: string;
  /** This function gives the argv of the browser: the flags, the extra flags, then the page. Only a call with `runner` uses it. */
  argv(page: string, output: string, profile: string, extra: readonly string[]): string[];
  /** This function makes the file over the protocol of the browser, and gives the facts of the page. */
  drive(run: HeadlessDrive): Promise<PageFacts>;
  /** This function tells from the first bytes of the file if it is a file of this kind. */
  isValid(head: Buffer): boolean;
}

/** This function gives the error of a search that finds no browser. It names the variable that selects one. */
function noBrowserError(): BrowserError {
  return new BrowserError("NO_BROWSER", `No browser found. Install Microsoft Edge, Google Chrome or Chromium, or set ${BROWSER_PROGRAM_ENV} to the browser program.`);
}

/** This function finds the browser program, as `findBrowser` does. It throws when it finds none. */
export function requireBrowser(options: FindBrowserOptions): string {
  const browser = findBrowser(options);
  if (browser === undefined) throw noBrowserError();
  return browser;
}

/** This function tells if an error is the error of a browser that ended by itself with each exit code, or that made no file. */
function madeNoFile(error: unknown): error is BrowserError {
  return error instanceof BrowserError && (error.code === "NO_FILE" || error.code === "EXITED");
}

/**
 * This function renders with the first found browser. When that browser makes no file, it renders one
 * time more with the next found browser. During an update, Edge exits with the code 0 and makes no
 * file, though Chrome works with the same flags. A browser that the caller or the environment names
 * is the only one, so it gets no second try. When the two browsers make no file, the error names each one.
 */
async function renderWithNext(render: HeadlessRender, source: PageSource, options: HeadlessOptions, output: string): Promise<RenderResult> {
  const [first, next] = findBrowsers(options);
  if (first === undefined) throw noBrowserError();
  try {
    return await renderOnce(render, source, options, first, output);
  } catch (error) {
    if (!madeNoFile(error)) throw error;
    countNoFile(render);
    if (next === undefined) throw error;
    warn("A browser made no file, so the next found browser starts.", error);
    try {
      return { ...(await renderOnce(render, source, options, next, output)), noFileFrom: first };
    } catch (second) {
      if (madeNoFile(second)) countNoFile(render);
      // A cancel is not a fault of a browser
      if (!(second instanceof BrowserError) || second.code === "CANCELLED") throw second;
      const text = `Two browsers made no good ${render.noun}.\n${first}: ${error.message}\n${next}: ${second.message}`;
      throw new BrowserError(second.code, text, { cause: second, address: second.address });
    }
  }
}

/**
 * This function starts the browser for a render, and gives the path and the size of the file. When the browser makes no file, the
 * next found browser gets one try (`renderWithNext`). It throws when it finds no browser, at the time limit and after a cancel. It
 * also throws when the file is missing, empty or not of the kind of the render.
 *
 * An existing output file changes only after the check of the new file, in one step. Thus a failed render keeps an old output file.
 * Without the option `output`, the file goes in a new temporary folder. This folder stays after a success, and goes after a failure.
 *
 * With the option `hostPolicy`, the browser gets the flags of `policyProxyArgs` before the flags of `args`. The proxy stops at the
 * end of the run, also after an error. When the page is an `http:` or `https:` URL and the proxy gets no request, the render fails.
 * Then the requests of the page did not go through the policy.
 */
export async function headlessRender(render: HeadlessRender, source: PageSource, options: HeadlessOptions): Promise<RenderResult> {
  checkPolicyOptions(options);
  checkTimeout(options.timeout);
  return measured("render", render, async () => {
    if (options.output !== undefined) return renderWithNext(render, source, options, resolve(options.output));
    const kept = await temporaryFolder(render.prefix, options.folder);
    try {
      return await renderWithNext(render, source, options, join(kept, render.file));
    } catch (error) {
      await removeFolder(kept);
      throw error;
    }
  });
}

/** The facts of a run that the time limit does not give. */
type DriveInput = Omit<HeadlessDrive, "signal" | "done">;

/**
 * This function does the work of `drive` with one time limit, and waits for its end. At the limit and after a cancel, the error tells
 * that cause. The limit ends before the close of the browser, so a slow close does not replace the error of the page.
 */
async function driveOnce(render: HeadlessRender, run: DriveInput, options: HeadlessOptions): Promise<PageFacts> {
  const timeout = options.timeout ?? DEFAULT_TIMEOUT_MS;
  const { signal, stop } = startDeadline({ timeout, signal: options.signal, clock: options.clock, late: `The browser did not finish in ${timeout} ms` });
  try {
    signal.throwIfAborted();
    return await render.drive({ ...run, signal, done: stop });
  } catch (error) {
    throw signal.aborted ? signal.reason : error;
  } finally {
    stop();
  }
}

/** This function runs the browser with the argv of the render. It gives the last words of the browser for the error of a missing file. */
async function runOnce(runner: CommandRunner, render: HeadlessRender, run: DriveInput, options: HeadlessOptions): Promise<string> {
  const timeout = options.timeout ?? DEFAULT_TIMEOUT_MS;
  const args = render.argv(run.page, run.output, join(run.folder, "profile"), run.args);
  const result = await runner(run.browser, { args, timeout, signal: options.signal, maxOutputBytes: 64 * 1024, keep: "tail" });
  if (result.error !== undefined) throw new BrowserError("NOT_STARTED", `The browser did not start: ${result.error}`);
  if (result.timedOut === true) throw new BrowserError("TIMEOUT", `The browser did not finish in ${timeout} ms`);
  if (result.aborted === true) throw cancelledError(options.signal);
  const words = lastWords(result.stderr, { command: run.browser, args }) ?? lastWords(result.stdout, { command: run.browser, args });
  return ` (exit code ${result.exitCode})${words === undefined ? "" : `: ${words}`}`;
}

/** This function starts the browser in a temporary folder that always goes, and puts the checked file at `output`. */
function renderOnce(render: HeadlessRender, source: PageSource, options: HeadlessOptions, browser: string, output: string): Promise<RenderResult> {
  return withTemporaryFolder(render.prefix, options.folder, async (folder) => {
    const written = join(folder, render.file);
    const page = await pageAddress(source, join(folder, "page.html"));
    // A folder that the process cannot make gives its error before the start of the browser
    await mkdir(dirname(output), { recursive: true });
    const gate = await openPolicyGate(options);
    let facts: PageFacts = {};
    let detail: string | undefined;
    try {
      const run = { browser, page, output: written, folder, args: [...gate.args, ...(options.args ?? [])] };
      if (options.runner === undefined) facts = await driveOnce(render, run, options);
      else detail = await runOnce(options.runner, render, run, options);
    } finally {
      await gate.close();
    }
    const { noun, isValid } = render;
    const bytes = await writtenSize(written, noun, detail);
    gate.check(page);
    await placeFile({ written, output, noun, isValid });
    return { ...facts, path: output, bytes, browser };
  });
}
