/**
 * The one table of the browsers that this package knows: the programs, the install folders and the folders of the user data.
 * The search of a program (`browser.ts`) and the search of the profiles (`profiles.ts`) read it, so the two name the same browsers.
 */

/** The key of a browser that this package knows. */
export type BrowserKey = "chrome" | "edge" | "chromium";

/** The Windows folder that an install path starts in. */
export type WindowsRoot = "programFiles" | "programFilesX86" | "local";

/** The facts of one browser. */
export interface BrowserFacts {
  readonly windows: {
    /** The folders of the install, in the order of the search. */
    readonly roots: readonly WindowsRoot[];
    readonly install: readonly string[];
    readonly program: string;
    /** The program on the `PATH`. Chromium has none: its `chrome.exe` has the name of the program of Chrome. */
    readonly onPath: string | undefined;
    /** The folder of the user data, in `LOCALAPPDATA`. */
    readonly data: readonly string[];
  };
  readonly mac: {
    readonly bundle: string;
    /** The folder of the user data, in `~/Library/Application Support`. */
    readonly data: readonly string[];
  };
  readonly linux: {
    /** The programs on the `PATH`. macOS also uses these names. */
    readonly programs: readonly string[];
    /** The folder of the user data, in `XDG_CONFIG_HOME` or `~/.config`. */
    readonly data: string;
    /** The folders of the user data of a snap or a Flatpak, in the home folder, by the kind of the package. */
    readonly packaged: readonly (readonly [kind: "snap" | "flatpak", folder: string])[];
  };
}

export const BROWSERS: Readonly<Record<BrowserKey, BrowserFacts>> = {
  chrome: {
    windows: {
      roots: ["programFiles", "programFilesX86", "local"],
      install: ["Google", "Chrome", "Application"],
      program: "chrome.exe",
      onPath: "chrome.exe",
      data: ["Google", "Chrome", "User Data"],
    },
    mac: { bundle: "Google Chrome.app/Contents/MacOS/Google Chrome", data: ["Google", "Chrome"] },
    linux: {
      programs: ["google-chrome", "google-chrome-stable"],
      data: "google-chrome",
      packaged: [["flatpak", ".var/app/com.google.Chrome/config/google-chrome"]],
    },
  },
  edge: {
    windows: {
      roots: ["programFilesX86", "programFiles"],
      install: ["Microsoft", "Edge", "Application"],
      program: "msedge.exe",
      onPath: "msedge.exe",
      data: ["Microsoft", "Edge", "User Data"],
    },
    mac: { bundle: "Microsoft Edge.app/Contents/MacOS/Microsoft Edge", data: ["Microsoft Edge"] },
    linux: {
      programs: ["microsoft-edge", "microsoft-edge-stable"],
      data: "microsoft-edge",
      packaged: [["flatpak", ".var/app/com.microsoft.Edge/config/microsoft-edge"]],
    },
  },
  chromium: {
    windows: { roots: ["local"], install: ["Chromium", "Application"], program: "chrome.exe", onPath: undefined, data: ["Chromium", "User Data"] },
    mac: { bundle: "Chromium.app/Contents/MacOS/Chromium", data: ["Chromium"] },
    linux: {
      programs: ["chromium", "chromium-browser"],
      data: "chromium",
      packaged: [
        ["snap", "snap/chromium/common/chromium"],
        ["flatpak", ".var/app/org.chromium.Chromium/config/chromium"],
      ],
    },
  },
};

/**
 * The order of the search of a program on Windows and on the `PATH`. Chrome and Chromium come before Edge: Edge 158 on
 * Windows exits with the code 0 and makes no PDF file (issue client#756).
 */
export const SEARCH_ORDER: readonly BrowserKey[] = ["chrome", "chromium", "edge"];

/** The order of the app bundles of macOS and of the folders of the user data. */
export const DATA_ORDER: readonly BrowserKey[] = ["chrome", "edge", "chromium"];
