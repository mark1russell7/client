import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { BrowserLaunchError, chromiumBuilds, launchChromium, playwrightBrowsersFolder, type ChromiumLauncher } from "./launch.js";

const FOLDER = "/home/user/.cache/ms-playwright";
const WANTED = `${FOLDER}/chromium-1255/chrome-linux/chrome`;
const SYSTEM = "/usr/bin/google-chrome";
const LISTING = ["ffmpeg-1013", "chromium-1248", ".links", "chromium_headless_shell-1208", "chromium-1208", "chromium-1254", "firefox-1500", "chromium-tip-of-tree-1300"];

interface Launch {
  readonly channel?: string | undefined;
  readonly executablePath?: string | undefined;
  readonly headless?: boolean | undefined;
}

/** The chromium of Playwright, with the programs that start. The bundled build has the name "bundled". */
function fakeChromium(starts: readonly string[], executablePath: () => string = () => WANTED): ChromiumLauncher<Launch, string> & { readonly calls: (Launch | undefined)[] } {
  const calls: (Launch | undefined)[] = [];
  return {
    calls,
    executablePath,
    launch: async (options) => {
      calls.push(options);
      const program = options?.executablePath ?? "bundled";
      if (starts.includes(program)) return program;
      throw new Error(program === "bundled" ? `browserType.launch: Executable doesn't exist at ${WANTED}\n║ Looks like Playwright was just installed ║` : `browserType.launch: closed\n  - [pid=7][err] ${program}: cannot open libnspr4.so`);
    },
  };
}

const host = (system: boolean) => ({
  platform: "linux" as const,
  env: { PATH: "/usr/bin", HOME: "/home/user" },
  exists: (path: string) => system && path === SYSTEM,
  list: (folder: string) => {
    if (folder !== FOLDER) throw new Error(`no folder ${folder}`);
    return LISTING;
  },
});

describe("chromiumBuilds", () => {
  it("gives the two kinds of Chromium builds in the order of their numbers, and no other name", () => {
    expect(chromiumBuilds(LISTING)).toEqual([
      { folder: "chromium-1208", kind: "chromium", build: 1208 },
      { folder: "chromium_headless_shell-1208", kind: "chromium_headless_shell", build: 1208 },
      { folder: "chromium-1248", kind: "chromium", build: 1248 },
      { folder: "chromium-1254", kind: "chromium", build: 1254 },
    ]);
  });
});

describe("playwrightBrowsersFolder", () => {
  it("uses the folder of the wanted program, then the variable, then the default of the system", () => {
    const env = { HOME: "/home/user", LOCALAPPDATA: "C:\\Local" };
    expect(playwrightBrowsersFolder({ executable: "D:\\pw\\chromium-9\\chrome-win\\chrome.exe", env })).toBe("D:\\pw");
    expect(playwrightBrowsersFolder({ env: { ...env, PLAYWRIGHT_BROWSERS_PATH: "/pw" }, platform: "linux" })).toBe("/pw");
    expect(playwrightBrowsersFolder({ env: { ...env, PLAYWRIGHT_BROWSERS_PATH: "0" }, platform: "linux" })).toBeUndefined();
    expect(playwrightBrowsersFolder({ env, platform: "linux" })).toBe(FOLDER);
    expect(playwrightBrowsersFolder({ env: { ...env, XDG_CACHE_HOME: "/cache" }, platform: "linux" })).toBe("/cache/ms-playwright");
    expect(playwrightBrowsersFolder({ env, platform: "darwin" })).toBe("/home/user/Library/Caches/ms-playwright");
    expect(playwrightBrowsersFolder({ env, platform: "win32" })).toBe("C:\\Local\\ms-playwright");
    for (const platform of ["linux", "darwin", "win32"] as const) expect(playwrightBrowsersFolder({ env: {}, platform })).toBeUndefined();
  });
});

describe("launchChromium", () => {
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;
  beforeAll(() => {
    unregister = capture.register();
  });
  afterEach(() => capture.reset());
  afterAll(async () => {
    unregister();
    await capture.shutdown();
  });

  it("starts the bundled build with the options of the caller, and does not look for another browser", async () => {
    const chromium = fakeChromium(["bundled", SYSTEM]);
    expect(await launchChromium(chromium, { ...host(true), launch: { headless: true } })).toBe("bundled");
    expect(chromium.calls).toEqual([{ headless: true }]);
    const [span] = await capture.spans();
    expect(span!.name).toBe("browser launch");
    expect(span!.attributes).toEqual({ "browser.launch.source": "bundled", "browser.launch.attempts": 1 });
  });

  it("starts the system browser when the bundled build does not start", async () => {
    const chromium = fakeChromium([SYSTEM]);
    expect(await launchChromium(chromium, { ...host(true), launch: { headless: true, channel: "chromium" } })).toBe(SYSTEM);
    expect(chromium.calls[1]).toEqual({ headless: true, channel: undefined, executablePath: SYSTEM });
    const [span] = await capture.spans();
    expect(span!.attributes).toEqual({ "browser.launch.source": "system", "browser.launch.attempts": 2 });
  });

  it("names the wanted build, each installed build and the system browser when no browser starts", async () => {
    const error = await launchChromium(fakeChromium([]), host(true)).catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(BrowserLaunchError);
    expect((error as Error).message.split("\n")).toEqual([
      "No Chromium browser started.",
      "Playwright wants: chromium-1255.",
      `Installed builds in ${FOLDER}: chromium-1208, chromium_headless_shell-1208, chromium-1248, chromium-1254.`,
      `System browser: ${SYSTEM}.`,
      `The bundled browser did not start: browserType.launch: Executable doesn't exist at ${WANTED}`,
      `The system browser did not start: - [pid=7][err] ${SYSTEM}: cannot open libnspr4.so`,
    ]);
    const [span] = await capture.spans();
    expect(span!.attributes).toEqual({ "browser.launch.attempts": 2, "error.type": "no_browser" });
    expect(span!.status).toEqual({ code: 2 });
    expect(span!.events).toEqual([]);
  });

  it("gives the same error on a computer with no browser and no folder", async () => {
    const chromium = fakeChromium([], () => {
      throw new Error("the platform has no build");
    });
    const error = (await launchChromium(chromium, { ...host(false), env: {} }).catch((reason: unknown) => reason)) as BrowserLaunchError;
    expect(error.message).toContain("Playwright wants: an unknown build.\nInstalled builds in an unknown folder: none.\nSystem browser: none found.");
    expect(error.facts.failures.map((failure) => failure.source)).toEqual(["bundled"]);
    expect(error.cause).toBe(error.facts.failures[0]!.error);
  });

  it("names a wanted program with no build folder, and a failure with no error object or no text", async () => {
    const failures: unknown[] = ["the program left", new Error("")];
    const chromium: ChromiumLauncher<Launch, string> = { executablePath: () => "/opt/chrome", launch: () => Promise.reject(failures.shift()) };
    const env = { PATH: "/usr/bin", PLAYWRIGHT_BROWSERS_PATH: "/not-there" };
    // With no `list`, the function reads the real folder. A folder that does not exist gives no builds.
    const error = await launchChromium(chromium, { ...host(true), env, list: undefined }).catch((reason: unknown) => reason);
    expect((error as Error).message.split("\n")).toEqual([
      "No Chromium browser started.",
      "Playwright wants: /opt/chrome.",
      "Installed builds in /not-there: none.",
      `System browser: ${SYSTEM}.`,
      "The bundled browser did not start: the program left",
      "The system browser did not start: no message",
    ]);
  });
});
