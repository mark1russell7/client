/**
 * The headless run of a browser that is already installed. The run starts the browser with argv, in
 * a new temporary folder with its own profile. Each render of this package (the PDF file,
 * the screenshot) uses this run, and gives only its flags and the check of its file. When the
 * browser makes no file, the run starts the next found browser one time.
 *
 * The browser starts through `runCommand` of `@procedures/shell`, not through a shell. A time limit
 * and the signal of the call stop its process tree.
 *
 * With the option `hostPolicy`, the run starts a policy proxy of `@procedures/http`. The browser
 * sends each request through the proxy, and the proxy applies the host policy to each request.
 * When the page is an `http:` or `https:` URL and the proxy gets no request, the run fails.
 */

import { closeSync, createReadStream, mkdirSync, mkdtempSync, openSync, readSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { writeFileAtomic } from "@mark1russell7/files/atomic";
import { startPolicyProxy, type HostPolicy, type ProxyRefusal } from "@procedures/http";
import { runCommand, type CommandOptions, type CommandResult } from "@procedures/shell/command";
import { BROWSER_ENV, findBrowser, findBrowsers, type FindBrowserOptions } from "./browser.js";
import { BrowserExitError } from "./cdp.js";
import { serveHtml, type ServedPage } from "./html-page.js";

/** The default time limit of one render, in milliseconds. */
export const DEFAULT_TIMEOUT_MS = 60_000;

/** The function that runs a program. The default is `runCommand` of `@procedures/shell`. */
export type CommandRunner = (command: string, options: CommandOptions) => Promise<CommandResult>;

/** The options of each render. */
export interface HeadlessOptions extends FindBrowserOptions {
  /** The path of the output file. The default is a file in a new temporary folder. */
  readonly output?: string | undefined;
  /** More flags for the browser, after the default flags. */
  readonly args?: readonly string[] | undefined;
  /** The time limit, in milliseconds (default: 60000). */
  readonly timeout?: number | undefined;
  /** When the signal aborts, the browser stops. */
  readonly signal?: AbortSignal | undefined;
  /** The function that runs the browser (default: `runCommand`). The tests give their own. */
  readonly runner?: CommandRunner | undefined;
  /**
   * The host policy of each request of the browser. With it, each request goes through a policy
   * proxy, also each redirect and each resource of the page. The proxy gives the status 403 to
   * each host that the policy refuses.
   */
  readonly hostPolicy?: HostPolicy | undefined;
  /** This function gets each request that the host policy refused. It needs `hostPolicy`. */
  readonly onHostRefusal?: ((refusal: ProxyRefusal) => void) | undefined;
  /**
   * With `hostPolicy`, the page cannot be a local file, and a page of `html` cannot show a local file. The policy
   * reads only the requests of the network. With `true`, the two are possible. Give it only for a page that you trust.
   */
  readonly localFiles?: boolean | undefined;
}

/**
 * The switches that the flags of the policy proxy set, and the switches that can undo these flags.
 * With a host policy, the run refuses each of them in `args`.
 */
const POLICY_SWITCHES: ReadonlySet<string> = new Set([
  "proxy-server",
  "proxy-bypass-list",
  "no-proxy-server",
  "proxy-pac-url",
  "proxy-auto-detect",
  "use-system-proxy-resolver",
  "winhttp-proxy-resolver",
  "enable-quic",
  "origin-to-force-quic-on",
  "force-webrtc-ip-handling-policy",
  "host-resolver-rules",
  "host-rules",
]);

/**
 * This function gives the flags that send each request of the browser through the proxy at
 * `proxyUrl`, and that close the paths around the proxy.
 *
 * - `--proxy-server` sends each `http:`, `https:`, `ws:` and `wss:` request to the proxy. The proxy
 *   resolves each name, not the browser.
 * - `--proxy-bypass-list=<-loopback>` removes the default bypass of `localhost`, of the loopback
 *   addresses and of the link-local addresses. Thus these requests also go to the proxy.
 * - `--disable-quic` stops the QUIC protocol, so no request goes over UDP around the proxy.
 * - `--force-webrtc-ip-handling-policy=disable_non_proxied_udp` stops the UDP of WebRTC, and shows no
 *   local address.
 * - `--host-resolver-rules` stops each DNS look-up of the browser. The only exception is the address
 *   of the proxy.
 *
 * `direct` is a host with its port that gets its requests with no proxy. A render gives the server of its own page.
 */
export function policyProxyArgs(proxyUrl: string, direct?: string): string[] {
  const { hostname } = new URL(proxyUrl);
  return [
    `--proxy-server=${proxyUrl}`,
    `--proxy-bypass-list=<-loopback>${direct === undefined ? "" : `;${direct}`}`,
    "--disable-quic",
    "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
    `--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE ${hostname}`,
  ];
}

/**
 * This function gives the name of the switch of a flag, or undefined for a value that is not a
 * switch. The browser takes the prefixes `--`, `-` and, on Windows, `/`. Windows ignores the case of
 * the name. Thus the function takes each prefix, and gives the name in lower case.
 */
function switchName(arg: string): string | undefined {
  const match = /^(?:--|-|\/)([^=]+)/.exec(arg);
  return match?.[1]?.toLowerCase();
}

/** This function throws when the options of the host policy do not agree with the other options. */
function checkPolicyOptions(source: PageSource, options: HeadlessOptions): void {
  if (options.hostPolicy === undefined) {
    if (options.onHostRefusal !== undefined) throw new Error("The option onHostRefusal needs the option hostPolicy");
    if (options.localFiles !== undefined) throw new Error("The option localFiles needs the option hostPolicy");
    return;
  }
  if (options.localFiles !== true && ("file" in source || ("url" in source && new URL(source.url).protocol === "file:"))) {
    throw new Error("The option hostPolicy does not read the requests for local files, so the page cannot be a local file. For a page that you trust, give localFiles: true");
  }
  for (const arg of options.args ?? []) {
    const name = switchName(arg);
    if (name !== undefined && POLICY_SWITCHES.has(name)) {
      throw new Error(`The option hostPolicy sets the proxy flags of the browser, so args cannot have the flag --${name}`);
    }
  }
}

/** The result of a render. */
export interface RenderResult {
  /** The absolute path of the output file. */
  readonly path: string;
  /** The size of the output file, in bytes. */
  readonly bytes: number;
  /** The browser program that made the file. */
  readonly browser: string;
  /** The browser that came first in the search and made no file, so the next one made it. The field is absent for a usual run. */
  readonly noFileFrom?: string | undefined;
}

/** The error of a run where the browser ended and made no file. `headlessRender` then starts the next browser. */
class NoFileError extends Error {}

/** The page of a render: an address, an HTML text or the path of an HTML file. */
export type PageSource = { readonly url: string } | { readonly html: string } | { readonly file: string };

/** The schemes of an address that the browser can load. */
const PAGE_SCHEMES: ReadonlySet<string> = new Set(["http:", "https:", "file:"]);

/**
 * This function throws when `url` is not an `http`, `https` or `file` address. The error names
 * `caller`. Thus an address with no scheme, for example `--flag`, does not get to the browser.
 */
export function checkPageUrl(url: string, caller: string): void {
  let scheme: string;
  try {
    scheme = new URL(url).protocol;
  } catch {
    scheme = "";
  }
  if (!PAGE_SCHEMES.has(scheme)) throw new Error(`${caller} needs an http, https or file address, not "${url}"`);
}

/**
 * This function gives the address of the page of a source. For an `html` source, it writes the
 * text to `htmlFile`, and gives the address of that file.
 */
export function pageAddress(source: PageSource, htmlFile: string): string {
  if ("html" in source) {
    writeFileSync(htmlFile, source.html, "utf8");
    return pathToFileURL(htmlFile).href;
  }
  if ("file" in source) return pathToFileURL(resolve(source.file)).href;
  return source.url;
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
  /** The time limit of the run, in milliseconds. */
  readonly timeout: number;
  /** The signal that aborts at the time limit, and when the signal of the caller aborts. */
  readonly signal: AbortSignal;
}

/** One kind of render: its flags, the name of its file and the check of the file. */
export interface HeadlessRender {
  /** The start of the name of the temporary folder, for example `procedures-pdf-`. */
  readonly prefix: string;
  /** The name of the file that the browser writes in the temporary folder, for example `page.pdf`. */
  readonly file: string;
  /** The kind of the file in an error, for example `PDF file`. */
  readonly noun: string;
  /** This function gives the argv of the browser: the flags, the extra flags, then the page. */
  argv(page: string, output: string, profile: string, extra: readonly string[]): string[];
  /**
   * This function makes the file over the protocol of the browser, in place of one run with `argv`.
   * A call with the option `runner` does not use it.
   */
  drive?(run: HeadlessDrive): Promise<void>;
  /** This function tells if the file that the browser wrote is a file of this kind. */
  isValid(path: string): boolean;
}

/** This function gives the first bytes of a file, at most `count` bytes. */
export function readHead(path: string, count: number): Buffer {
  const fd = openSync(path, "r");
  try {
    const head = Buffer.alloc(count);
    const read = readSync(fd, head, 0, count, 0);
    return head.subarray(0, read);
  } finally {
    closeSync(fd);
  }
}

function fileSize(path: string): number | undefined {
  try {
    return statSync(path).size;
  } catch {
    return undefined;
  }
}

function lastLines(text: string, count = 5): string {
  return text.trim().split(/\r?\n/).slice(-count).join("\n");
}

/**
 * This function removes a folder and its content. It tries again 3 times, 100 ms apart, because
 * Windows can hold a file for a short time after the browser stops. A removal that fails leaves the
 * folder and does not throw. Thus it does not hide the result or the error of the caller.
 */
export function removeFolder(path: string): void {
  try {
    rmSync(path, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  } catch {
    // The folder stays in the temporary folder of the system
  }
}

/**
 * This function makes a new temporary folder, gives its path to `use`, and then removes the folder,
 * also when `use` throws. The name of the folder starts with `prefix`. The folder is in `folder`,
 * else in the temporary folder of the system. Each temporary folder of this package uses this function.
 */
export async function withTemporaryFolder<T>(prefix: string, folder: string | undefined, use: (path: string) => Promise<T>): Promise<T> {
  const path = mkdtempSync(join(folder ?? tmpdir(), prefix));
  try {
    return await use(path);
  } finally {
    removeFolder(path);
  }
}

/** This function gives the error of a search that finds no browser. It names `PDF_BROWSER`. */
function noBrowserError(): Error {
  return new Error(`No browser found. Install Microsoft Edge, Google Chrome or Chromium, or set ${BROWSER_ENV} to the browser program.`);
}

/** This function finds the browser program, as `findBrowser` does. It throws when it finds none, and the error names `PDF_BROWSER`. */
export function requireBrowser(options: FindBrowserOptions): string {
  const browser = findBrowser(options);
  if (browser === undefined) throw noBrowserError();
  return browser;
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
    if (!(error instanceof NoFileError) || next === undefined) throw error;
    try {
      return { ...(await renderOnce(render, source, options, next, output)), noFileFrom: first };
    } catch (second) {
      if (!(second instanceof Error)) throw second;
      throw new Error(`Two browsers made no good ${render.noun}.\n${first}: ${error.message}\n${next}: ${second.message}`, { cause: second });
    }
  }
}

/**
 * This function starts the browser for a render, and gives the path and the size of the file. When
 * the browser makes no file, the next found browser gets one try (`renderWithNext`). It throws when it finds no browser, at the time limit and after a cancel. It also throws
 * when the file is missing, empty or not of the kind of the render.
 *
 * An existing output file changes only after the check of the new file. Thus a failed render keeps
 * an old output file. Without the option `output`, the file goes in a new temporary folder. This
 * folder stays after a success, and goes after a failure.
 *
 * With the option `hostPolicy`, the browser gets the flags of `policyProxyArgs` before the flags of
 * `args`. An `html` page then comes from a server on the loopback address, so it cannot show a local file.
 * The proxy stops at the end of the run, also after an error. When the page is an `http:`
 * or `https:` URL and the proxy gets no request, the render fails. Then the requests of the page
 * did not go through the policy.
 */
export async function headlessRender(render: HeadlessRender, source: PageSource, options: HeadlessOptions): Promise<RenderResult> {
  checkPolicyOptions(source, options);
  if (options.output !== undefined) return renderWithNext(render, source, options, resolve(options.output));
  const kept = mkdtempSync(join(tmpdir(), render.prefix));
  try {
    return await renderWithNext(render, source, options, join(kept, render.file));
  } catch (error) {
    removeFolder(kept);
    throw error;
  }
}

/**
 * This function starts `drive` with one time limit for the full run, and gives a clear error at the limit and after a cancel.
 * A browser that ends with the exit code 0 before the end of `drive` made no file.
 */
async function driveOnce(drive: (run: HeadlessDrive) => Promise<void>, run: Omit<HeadlessDrive, "signal">, signal: AbortSignal | undefined): Promise<void> {
  const cancelled = (): boolean => signal?.aborted === true;
  if (cancelled()) throw new Error("The render was cancelled");
  const limit = new AbortController();
  const timer = setTimeout(() => limit.abort(), run.timeout);
  try {
    await drive({ ...run, signal: signal === undefined ? limit.signal : AbortSignal.any([signal, limit.signal]) });
  } catch (error) {
    if (limit.signal.aborted && !cancelled()) throw new Error(`The browser did not finish in ${run.timeout} ms`, { cause: error });
    if (error instanceof BrowserExitError && error.exitCode === 0 && !cancelled()) throw new NoFileError(error.message, { cause: error });
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * This function copies the checked file `written` to `output` in one step for each reader, also across two drives. A copy that
 * fails, for example on a full disk, keeps the old output file and leaves no other file.
 */
export async function placeFile(written: string, output: string): Promise<void> {
  mkdirSync(dirname(output), { recursive: true });
  await writeFileAtomic(output, createReadStream(written));
}

/** This function starts the browser in a temporary folder that always goes, and copies the checked file to `output`. */
function renderOnce(render: HeadlessRender, source: PageSource, options: HeadlessOptions, browser: string, output: string): Promise<RenderResult> {
  return withTemporaryFolder(render.prefix, undefined, async (work) => {
    const profile = join(work, "profile");
    const htmlFile = join(work, "page.html");
    const written = join(work, render.file);

    const run = options.runner ?? runCommand;
    const timeout = options.timeout ?? DEFAULT_TIMEOUT_MS;
    const proxy = options.hostPolicy === undefined ? undefined : await startPolicyProxy({ policy: options.hostPolicy, onRefusal: options.onHostRefusal });
    let served: ServedPage | undefined;
    let result: CommandResult | undefined;
    try {
      if (proxy !== undefined && options.localFiles !== true && "html" in source) served = await serveHtml(source.html);
      const page = served?.url ?? pageAddress(source, htmlFile);
      // The flags of the proxy come before the extra flags. A "--" in the extra flags ends the switches of the browser
      const extra = proxy === undefined ? (options.args ?? []) : [...policyProxyArgs(proxy.url, served?.host), ...(options.args ?? [])];
      if (render.drive !== undefined && options.runner === undefined) {
        await driveOnce((each) => render.drive!(each), { browser, page, output: written, folder: work, args: extra, timeout }, options.signal);
      } else {
        result = await run(browser, {
          args: render.argv(page, written, profile, extra),
          timeout,
          signal: options.signal,
          maxOutputBytes: 64 * 1024,
          keep: "tail",
        });
      }
    } finally {
      await served?.close();
      await proxy?.close();
    }
    if (result?.error !== undefined) throw new Error(`The browser did not start: ${result.error}`);
    if (result?.timedOut === true) throw new Error(`The browser did not finish in ${timeout} ms`);
    if (result?.aborted === true) throw new Error("The render was cancelled");

    const bytes = fileSize(written);
    if (bytes === undefined || bytes === 0) {
      const detail = result === undefined ? "" : lastLines(result.stderr || result.stdout);
      throw new NoFileError(`The browser made no ${render.noun}${result === undefined ? "" : ` (exit code ${result.exitCode})`}${detail ? `: ${detail}` : ""}`);
    }
    // A Chrome or Edge policy (ProxySettings or ProxyMode) replaces the flag --proxy-server, and the browser gives no error.
    // A web page sends at least one request, so a run with no request through the proxy is not a pass
    if (proxy !== undefined && "url" in source && /^https?:/i.test(source.url) && proxy.requests === 0) {
      throw new Error(
        "The browser sent no request through the policy proxy, so the host policy did not apply. A Chrome or Edge policy (ProxySettings or ProxyMode) can replace the flag --proxy-server.",
      );
    }
    if (!render.isValid(written)) throw new Error(`The file ${output} is not a ${render.noun}`);
    await placeFile(written, output);
    return { path: output, bytes, browser };
  });
}
