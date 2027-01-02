import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isProgram } from "@procedures/shell/command";
import { describe, expect, it, vi } from "vitest";
import { scratch } from "../test/scratch.js";
import { BROWSER_ENV, BROWSER_PROGRAM_ENV, CHROME_PATH_ENV, browserCandidates, findBrowser, findBrowsers, findEdge } from "./browser.js";

const none = (): boolean => false;

describe("browserCandidates", () => {
  it("gives the Chrome, Chromium and Edge folders of Windows first, then the PATH, with Chrome before Edge", () => {
    const candidates = browserCandidates("win32", {
      ProgramFiles: "D:\\Apps",
      "ProgramFiles(x86)": "D:\\Apps86",
      LOCALAPPDATA: "D:\\Users\\example\\AppData\\Local",
      Path: "D:\\bin;;E:\\tools",
    });
    expect(candidates.slice(0, 6)).toEqual([
      "D:\\Apps\\Google\\Chrome\\Application\\chrome.exe",
      "D:\\Apps86\\Google\\Chrome\\Application\\chrome.exe",
      "D:\\Users\\example\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe",
      "D:\\Users\\example\\AppData\\Local\\Chromium\\Application\\chrome.exe",
      "D:\\Apps86\\Microsoft\\Edge\\Application\\msedge.exe",
      "D:\\Apps\\Microsoft\\Edge\\Application\\msedge.exe",
    ]);
    expect(candidates.slice(-4)).toEqual(["D:\\bin\\chrome.exe", "D:\\bin\\msedge.exe", "E:\\tools\\chrome.exe", "E:\\tools\\msedge.exe"]);
  });

  it("uses the default Windows folders when the environment has none", () => {
    const candidates = browserCandidates("win32", {});
    expect(candidates[0]).toBe("C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe");
    expect(candidates).toHaveLength(4);
  });

  it("gives the app bundles of macOS, also in the home folder", () => {
    const candidates = browserCandidates("darwin", { HOME: "/Users/example", PATH: "/usr/local/bin" });
    expect(candidates[0]).toBe("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome");
    expect(candidates).toContain("/Users/example/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge");
    expect(candidates).toContain("/usr/local/bin/chromium");
  });

  it("gives only the app bundles of /Applications on macOS when HOME is not set", () => {
    const bundles = browserCandidates("darwin", { PATH: "/usr/local/bin" }).filter((candidate) => candidate.includes(".app/"));
    expect(bundles).toHaveLength(3);
    expect(bundles.every((bundle) => bundle.startsWith("/Applications/"))).toBe(true);
  });

  it("gives the program names on the PATH of Linux", () => {
    const candidates = browserCandidates("linux", { PATH: "/usr/bin:/snap/bin" });
    expect(candidates[0]).toBe("/usr/bin/google-chrome");
    expect(candidates).toContain("/snap/bin/chromium");
    expect(candidates).toContain("/usr/bin/microsoft-edge");
    expect(browserCandidates("linux", {})).toEqual([]);
  });
});

describe("findBrowser", () => {
  it("uses the executable option first", () => {
    expect(findBrowser({ executable: "/opt/browser", env: { [BROWSER_ENV]: "/other" }, exists: none })).toBe("/opt/browser");
  });

  it("uses BROWSER_PROGRAM before its old name PDF_BROWSER", () => {
    const env = { [BROWSER_PROGRAM_ENV]: "/new", [BROWSER_ENV]: "/old", [CHROME_PATH_ENV]: "/last" };
    expect(BROWSER_PROGRAM_ENV).toBe("BROWSER_PROGRAM");
    expect(findBrowser({ env, exists: none })).toBe("/new");
    expect(findBrowsers({ env, exists: none })).toEqual(["/new"]);
    expect(findBrowser({ env: { ...env, [BROWSER_PROGRAM_ENV]: "" }, exists: none })).toBe("/old");
  });

  it("gives only the browsers of the option only, and then reads no variable that names a program", () => {
    const env = { PATH: "/usr/bin", [BROWSER_PROGRAM_ENV]: "/usr/bin/google-chrome" };
    const all = { platform: "linux", env, exists: () => true } as const;
    expect(findBrowser({ ...all, only: ["edge"] })).toBe("/usr/bin/microsoft-edge");
    expect(findBrowsers({ ...all, only: ["chromium"], realPath: (path) => path })).toEqual(["/usr/bin/chromium", "/usr/bin/chromium-browser"]);
    expect(findBrowser({ ...all, only: [] })).toBeUndefined();
  });

  it("ignores an empty or relative folder variable, so no candidate is under the working folder", () => {
    for (const LOCALAPPDATA of ["", "Local"]) expect(browserCandidates("win32", { LOCALAPPDATA })).toEqual(browserCandidates("win32", {}));
    expect(browserCandidates("darwin", { HOME: "" })).toEqual(browserCandidates("darwin", {}));
  });

  // Windows has no execute right, and its search has other names
  it.skipIf(process.platform === "win32")("goes past a folder and past a file that the system cannot start", () => {
    const [folder, text, program] = [scratch(), scratch(), scratch()];
    mkdirSync(join(folder, "google-chrome"));
    writeFileSync(join(text, "google-chrome"), "not a program", { mode: 0o644 });
    const last = join(program, "google-chrome");
    writeFileSync(last, "#!/bin/sh\n");
    chmodSync(last, 0o755);
    const options = { platform: "linux", env: { PATH: [folder, text, program].join(":") } } as const;
    expect(findBrowser(options)).toBe(last);
    expect(findBrowsers(options)).toEqual([last]);
  });

  it("uses PDF_BROWSER, then CHROME_PATH", () => {
    expect(findBrowser({ env: { [BROWSER_ENV]: "/a", [CHROME_PATH_ENV]: "/b" }, exists: none })).toBe("/a");
    expect(findBrowser({ env: { [BROWSER_ENV]: "", [CHROME_PATH_ENV]: "/b" }, exists: none })).toBe("/b");
  });

  it("gives the first candidate that exists", () => {
    const found = findBrowser({
      env: { PATH: "/usr/bin:/usr/local/bin" },
      platform: "linux",
      exists: (path) => path === "/usr/local/bin/chromium" || path === "/usr/local/bin/microsoft-edge",
    });
    expect(found).toBe("/usr/local/bin/chromium");
  });

  it("gives undefined when no browser exists", () => {
    expect(findBrowser({ env: { PATH: "/usr/bin" }, platform: "linux", exists: none })).toBeUndefined();
  });
});

describe("findBrowsers", () => {
  const env = { PATH: "/usr/bin" };
  const same = (path: string): string => path;

  it("gives only the browser that the caller or the environment names", () => {
    expect(findBrowsers({ executable: "/opt/browser", env, platform: "linux", exists: () => true })).toEqual(["/opt/browser"]);
    expect(findBrowsers({ env: { ...env, [CHROME_PATH_ENV]: "/b" }, platform: "linux", exists: () => true })).toEqual(["/b"]);
  });

  it("gives each browser that exists, and the first one is the answer of findBrowser", () => {
    const options = { env, platform: "linux" as const, realPath: same, exists: (path: string) => path === "/usr/bin/chromium" || path === "/usr/bin/microsoft-edge" };
    expect([...findBrowsers(options)].sort()).toEqual(["/usr/bin/chromium", "/usr/bin/microsoft-edge"]);
    expect(findBrowsers(options)[0]).toBe(findBrowser(options));
    expect(findBrowsers({ ...options, exists: none })).toEqual([]);
  });

  it("counts two links to one program as one browser, and keeps a path that has no true path", () => {
    const realPath = (path: string): string => {
      if (path.includes("google-chrome")) return "/opt/google/chrome/google-chrome";
      throw new Error("ELOOP");
    };
    const exists = (path: string): boolean => path.includes("google-chrome") || path === "/usr/bin/chromium";
    expect(findBrowsers({ env, platform: "linux", realPath, exists })).toEqual(["/usr/bin/google-chrome", "/usr/bin/chromium"]);
  });

  it("ignores the letter case of a path on Windows", () => {
    const exists = (path: string): boolean => path.toLowerCase().endsWith("application\\chrome.exe") && path.toLowerCase().startsWith("d:\\apps\\google");
    const found = findBrowsers({ env: { ProgramFiles: "D:\\Apps", "ProgramFiles(x86)": "D:\\APPS" }, platform: "win32", realPath: same, exists });
    expect(found).toEqual(["D:\\Apps\\Google\\Chrome\\Application\\chrome.exe"]);
  });
});

describe("findEdge", () => {
  const env = { ProgramFiles: "E:\\Programs", "ProgramFiles(x86)": "E:\\Programs (x86)", LOCALAPPDATA: "E:\\Local", Path: "E:\\bin" };
  const edge = "Microsoft\\Edge\\Application\\msedge.exe";
  const wide = `E:\\Programs\\${edge}`;
  const narrow = `E:\\Programs (x86)\\${edge}`;
  const on = (...files: string[]) => findEdge({ platform: "win32", env, exists: (path) => files.includes(path) });

  it("gives the 32-bit folder first, then the 64-bit folder, then the PATH", () => {
    expect([on(wide, narrow, "E:\\bin\\msedge.exe"), on(wide, "E:\\bin\\msedge.exe"), on("E:\\bin\\msedge.exe")]).toEqual([narrow, wide, "E:\\bin\\msedge.exe"]);
  });

  it("gives no other browser, also when the environment names one", () => {
    const chrome = "E:\\Programs\\Google\\Chrome\\Application\\chrome.exe";
    expect(on(chrome, "E:\\bin\\chrome.exe")).toBeUndefined();
    expect(findEdge({ platform: "win32", env: { ...env, [BROWSER_ENV]: chrome, [CHROME_PATH_ENV]: chrome }, exists: (path) => path === wide })).toBe(wide);
  });

  it("finds the Edge of Linux and macOS", () => {
    expect(findEdge({ platform: "linux", env: { PATH: "/usr/bin" }, exists: () => true })).toBe("/usr/bin/microsoft-edge");
    expect(findEdge({ platform: "linux", env: { PATH: "/usr/bin" }, exists: (path) => path.endsWith("-stable") })).toBe("/usr/bin/microsoft-edge-stable");
    expect(findEdge({ platform: "darwin", env: {}, exists: () => true })).toBe("/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge");
  });

  it.skipIf(process.platform !== "linux")("reads the PATH of this process when the caller gives no option", () => {
    const folder = scratch();
    const edge = join(folder, "microsoft-edge");
    writeFileSync(edge, "#!/bin/sh\n", { mode: 0o755 });
    vi.stubEnv("PATH", folder);
    try {
      expect(findEdge()).toBe(edge);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("examines this computer when the caller gives no option", () => {
    // A computer with no Edge gives no answer in the two calls. The answer of a wrong default is different on a computer with Edge only
    expect(findEdge()).toBe(findEdge({ env: process.env, platform: process.platform, exists: isProgram }));
  });
});
