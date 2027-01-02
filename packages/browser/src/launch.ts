/**
 * Start the Chromium of Playwright, or the browser of the system when the bundled build does not start.
 *
 * Playwright wants one exact build of Chromium. A computer with other builds gives an error that does
 * not name them. This helper tries the bundled build, then the browser that `findBrowser` finds. When no
 * browser starts, its error names the wanted build, the installed builds and the browser of the system.
 *
 * This package does not depend on Playwright: the caller gives its `chromium` object.
 */

import { readdirSync } from "node:fs";
import { posix, win32 } from "node:path";
import { errorMessage } from "@mark1russell7/text";
import { SpanKind, SpanStatusCode, trace } from "@opentelemetry/api";
import { findBrowsers, type FindBrowsersOptions } from "./browser.js";
import { envFolder } from "./env-folder.js";
import { BROWSER_TRACER_NAME, errorType } from "./signals.js";

export { BROWSER_TRACER_NAME } from "./signals.js";

/** The names of the attributes of a launch span. The span has no path and no error text. */
export const LAUNCH_SPAN_ATTRIBUTES = {
  /** The browser that started: `bundled`, `requested` or `system`. */
  source: "browser.launch.source",
  /** The count of the browsers that the helper tried to start. */
  attempts: "browser.launch.attempts",
  /** `no_browser` when no browser started. */
  errorType: "error.type",
} as const;

/** The name of the span event of a browser that did not start, when the helper then tries the next one. It has the source and the type of the error. */
export const LAUNCH_FALLBACK_EVENT = "browser.launch.fallback";

/** The two kinds of Chromium builds that Playwright installs. */
export type ChromiumBuildKind = "chromium" | "chromium_headless_shell";

/** One Chromium build in the browsers folder of Playwright. */
export interface ChromiumBuild {
  /** The name of its folder, for example `chromium-1255`. */
  readonly folder: string;
  readonly kind: ChromiumBuildKind;
  /** The build number, for example 1255. */
  readonly build: number;
}

const BUILD_FOLDER = /^(chromium|chromium_headless_shell)-(\d+)$/;

/**
 * This function gives the Chromium builds of a folder listing, in the order of their build numbers. It
 * ignores each other name, for example `ffmpeg-1013`.
 */
export function chromiumBuilds(names: readonly string[]): ChromiumBuild[] {
  const builds = names.flatMap((folder): ChromiumBuild[] => {
    const match = BUILD_FOLDER.exec(folder);
    return match === null ? [] : [{ folder, kind: match[1] as ChromiumBuildKind, build: Number(match[2]) }];
  });
  return builds.sort((a, b) => a.build - b.build || a.kind.localeCompare(b.kind));
}

/** The host facts that give the browsers folder of Playwright. */
export interface PlaywrightFolderOptions {
  /** The path of the wanted program, from `chromium.executablePath()`. Its build folder comes first. */
  readonly executable?: string | undefined;
  /** The environment (default: `process.env`). */
  readonly env?: Readonly<Record<string, string | undefined>> | undefined;
  /** The operating system (default: `process.platform`). */
  readonly platform?: NodeJS.Platform | undefined;
}

/** This function splits the path of a program at its build folder. It gives `undefined` for a path without one. */
function splitAtBuild(executable: string): { readonly parent: string; readonly folder: string } | undefined {
  const match = /^(.*)[\\/]((?:chromium|chromium_headless_shell)-\d+)[\\/]/.exec(executable);
  return match === null ? undefined : { parent: match[1]!, folder: match[2]! };
}

/**
 * This function gives the folder where Playwright installs its browsers. The order is the folder of the
 * wanted program, then `PLAYWRIGHT_BROWSERS_PATH`, then the default folder of the operating system.
 */
export function playwrightBrowsersFolder(options: PlaywrightFolderOptions = {}): string | undefined {
  const wanted = options.executable === undefined ? undefined : splitAtBuild(options.executable);
  if (wanted !== undefined) return wanted.parent;
  const env = options.env ?? process.env;
  const named = env["PLAYWRIGHT_BROWSERS_PATH"];
  // The value 0 puts the browsers into the package of Playwright. Only the path of the program tells that folder.
  if (named === "0") return undefined;
  if (named !== undefined && named !== "") return named;
  const platform = options.platform ?? process.platform;
  if (platform === "win32") {
    const local = envFolder(env, "LOCALAPPDATA", platform);
    return local === undefined ? undefined : win32.join(local, "ms-playwright");
  }
  const home = envFolder(env, "HOME", platform);
  if (platform === "darwin") return home === undefined ? undefined : posix.join(home, "Library", "Caches", "ms-playwright");
  const cache = envFolder(env, "XDG_CACHE_HOME", platform) ?? (home === undefined ? undefined : posix.join(home, ".cache"));
  return cache === undefined ? undefined : posix.join(cache, "ms-playwright");
}

/** The part of the `chromium` object of Playwright that the helper uses. */
export interface ChromiumLauncher<LaunchOptions extends object, Browser> {
  /** The path of the program that Playwright wants. */
  executablePath(): string;
  /** This method starts a browser. */
  launch(options?: LaunchOptions): Promise<Browser>;
}

/** The options of `launchChromium`. Each one has a default from the host. */
export interface LaunchChromiumOptions<LaunchOptions extends object> extends FindBrowsersOptions {
  /** The options for `chromium.launch`. The start of a system browser replaces `executablePath` and `channel`. */
  readonly launch?: LaunchOptions | undefined;
  /** This function gets each browser that did not start, before the helper tries the next one. An error of the function has no effect. */
  readonly onFallback?: ((failure: LaunchFailure) => void) | undefined;
  /** The function that lists the names in a folder (default: `readdirSync`). */
  readonly list?: ((folder: string) => readonly string[]) | undefined;
}

/** One browser that did not start. */
export interface LaunchFailure {
  /** The try: `bundled` is the first one, with the launch options of the caller. `system` is a browser that `findBrowsers` found. */
  readonly source: "bundled" | "system";
  /** `true` when `channel` or `executablePath` of the launch options names the browser of the first try. */
  readonly requested?: boolean | undefined;
  /** The path of a system browser. */
  readonly program?: string | undefined;
  readonly error: unknown;
}

/** The facts of a launch where no browser started. */
export interface BrowserLaunchFacts {
  /** The build folder that Playwright wants, for example `chromium-1255`, or the path of its program. */
  readonly wanted: string | undefined;
  /** The browsers folder of Playwright. */
  readonly folder: string | undefined;
  /** The Chromium builds in that folder. */
  readonly installed: readonly ChromiumBuild[];
  /** The path of the first system browser, or `undefined` when the search found none. */
  readonly system: string | undefined;
  /** The path of each system browser, in the order of the search. */
  readonly systems?: readonly string[] | undefined;
  /** Each browser that did not start, in order. */
  readonly failures: readonly LaunchFailure[];
}

/** This function gives the line of an error that tells the cause. Playwright puts the text of the browser after `[err]`. */
function causeLine(error: unknown): string {
  const lines = errorMessage(error).split("\n").map((line) => line.trim());
  return lines.find((line) => line.includes("[err]")) ?? lines.find((line) => line !== "") ?? "no message";
}

/** This function gives the name of the origin of a browser, for the error and for the signals. */
const originOf = ({ source, requested }: Pick<LaunchFailure, "source" | "requested">): string => (requested === true ? "requested" : source);

function launchMessage(facts: BrowserLaunchFacts): string {
  const systems = facts.systems ?? (facts.system === undefined ? [] : [facts.system]);
  const builds = facts.installed.map((build) => build.folder).join(", ");
  return [
    "No Chromium browser started.",
    `Playwright wants: ${facts.wanted ?? "an unknown build"}.`,
    `Installed builds in ${facts.folder ?? "an unknown folder"}: ${builds === "" ? "none" : builds}.`,
    `System browser: ${systems.length === 0 ? "none found" : systems.join(", ")}.`,
    ...facts.failures.map((failure) => `The ${originOf(failure)} browser ${failure.program === undefined ? "" : `${failure.program} `}did not start: ${causeLine(failure.error)}`),
  ].join("\n");
}

/** This function gives the cause of the error: the one error, or an `AggregateError` of each error in order. */
function launchCause({ failures }: BrowserLaunchFacts): unknown {
  if (failures.length < 2) return failures[0]?.error;
  return new AggregateError(
    failures.map((failure) => failure.error),
    `${failures.length} browsers did not start`,
  );
}

/**
 * The error of `launchChromium` when no browser started. Its message names each browser of the computer. Its cause is the error of the
 * browser, or an `AggregateError` when two or more browsers did not start.
 */
export class BrowserLaunchError extends Error {
  override readonly name: string = "BrowserLaunchError";
  readonly facts: BrowserLaunchFacts;

  constructor(facts: BrowserLaunchFacts) {
    super(launchMessage(facts), { cause: launchCause(facts) });
    this.facts = facts;
  }
}

/** This function gives the result of a read, or `undefined` when the read throws. */
function attempt<T>(read: () => T): T | undefined {
  try {
    return read();
  } catch {
    return undefined;
  }
}

/** This function gives the browser that the launch options name, or `undefined` when Playwright selects its bundled build. */
function requestedBrowser(launch: object | undefined): { readonly program: string | undefined } | undefined {
  const { channel, executablePath } = (launch ?? {}) as { channel?: unknown; executablePath?: unknown };
  const isNamed = (value: unknown): value is string => typeof value === "string" && value !== "";
  if (isNamed(executablePath)) return { program: executablePath };
  return isNamed(channel) ? { program: undefined } : undefined;
}

/**
 * This function starts the bundled Chromium of Playwright, or the browser that the launch options name. When it does not start,
 * the function tries each browser of the system, in the order of `findBrowsers`. When no browser starts, it throws a `BrowserLaunchError`. With an SDK of
 * OpenTelemetry, each call is one span.
 *
 * @example
 * ```ts
 * import { chromium } from "playwright";
 * import { launchChromium } from "@procedures/browser";
 *
 * const browser = await launchChromium(chromium);
 * ```
 */
export async function launchChromium<LaunchOptions extends object, Browser>(
  chromium: ChromiumLauncher<LaunchOptions, Browser>,
  options: LaunchChromiumOptions<LaunchOptions> = {},
): Promise<Browser> {
  const span = trace.getTracer(BROWSER_TRACER_NAME).startSpan("browser launch", { kind: SpanKind.INTERNAL });
  const failures: LaunchFailure[] = [];
  const fallBack = (failure: LaunchFailure): void => {
    span.addEvent(LAUNCH_FALLBACK_EVENT, { [LAUNCH_SPAN_ATTRIBUTES.source]: originOf(failure), [LAUNCH_SPAN_ATTRIBUTES.errorType]: errorType(failure.error) });
    attempt(() => options.onFallback?.(failure));
  };
  const requested = requestedBrowser(options.launch);
  const first = { source: "bundled", ...(requested === undefined ? {} : { requested: true }) } as const;
  try {
    try {
      const browser = await chromium.launch(options.launch);
      span.setAttributes({ [LAUNCH_SPAN_ATTRIBUTES.source]: originOf(first), [LAUNCH_SPAN_ATTRIBUTES.attempts]: 1 });
      return browser;
    } catch (error) {
      failures.push({ ...first, error });
    }
    const systems = findBrowsers(options);
    for (const program of systems) {
      if (program === requested?.program) continue;
      fallBack(failures.at(-1)!);
      try {
        const launch = { ...options.launch, channel: undefined, executablePath: program } as unknown as LaunchOptions;
        const browser = await chromium.launch(launch);
        span.setAttributes({ [LAUNCH_SPAN_ATTRIBUTES.source]: "system", [LAUNCH_SPAN_ATTRIBUTES.attempts]: failures.length + 1 });
        return browser;
      } catch (error) {
        failures.push({ source: "system", program, error });
      }
    }
    const executable = attempt(() => chromium.executablePath());
    const folder = playwrightBrowsersFolder({ executable, env: options.env, platform: options.platform });
    const list = options.list ?? readdirSync;
    const names = folder === undefined ? undefined : attempt(() => list(folder));
    span.setAttributes({ [LAUNCH_SPAN_ATTRIBUTES.attempts]: failures.length, [LAUNCH_SPAN_ATTRIBUTES.errorType]: "no_browser" });
    span.setStatus({ code: SpanStatusCode.ERROR });
    const wanted = executable === undefined ? undefined : (splitAtBuild(executable)?.folder ?? executable);
    throw new BrowserLaunchError({ wanted, folder, installed: chromiumBuilds(names ?? []), system: systems[0], systems, failures });
  } finally {
    span.end();
  }
}
