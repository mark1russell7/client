import { describe, expect, it } from "vitest";
import { BROWSER_ENV, CHROME_PATH_ENV, browserCandidates, findBrowser, findBrowsers } from "./browser.js";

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
