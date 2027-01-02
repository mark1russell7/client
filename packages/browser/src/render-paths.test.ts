/**
 * The cases that each render has in common: a PDF file and a screenshot, each one over the protocol of the browser and with the
 * deprecated option `runner`. One table gives each case the four paths, so the two paths cannot get different rules.
 */

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { CommandResult } from "@procedures/shell/command";
import { describe, expect, it } from "vitest";
import { fakeLauncher, PNG } from "../test/fake-cdp.js";
import { scratch } from "../test/scratch.js";
import { pipeLauncher, type BrowserLauncher } from "./cdp.js";
import type { BrowserError } from "./errors.js";
import { renderPdf } from "./pdf.js";
import type { CommandRunner, HeadlessOptions, RenderResult } from "./run.js";
import { renderScreenshot } from "./screenshot.js";

const OK: CommandResult = { exitCode: 0, stdout: "", stderr: "", success: true, duration: 1 };
const [FIRST, SECOND] = ["/usr/bin/chromium", "/usr/bin/microsoft-edge"] as const;
const HOST = { platform: "linux", env: { PATH: "/usr/bin" }, exists: (path: string) => path === FIRST || path === SECOND, realPath: (path: string) => path } as const;

/** What one browser of a case does. */
type Behavior = { readonly exit: number } | "good" | "bad";

/** The options that give a render its browser, with the programs that started and the time limits that the runner got. */
interface Wiring {
  readonly options: HeadlessOptions & { readonly launcher?: BrowserLauncher };
  readonly tried: string[];
  readonly seen: string[];
}

interface Kind {
  readonly extension: string;
  readonly noun: string;
  readonly good: Buffer;
  readonly flag: string;
  render(options: HeadlessOptions & { url?: string; html?: string; file?: string; launcher?: BrowserLauncher }): Promise<RenderResult>;
}

const KINDS: readonly Kind[] = [
  { extension: ".pdf", noun: "PDF file", good: Buffer.from("%PDF-1.7\n%%EOF\n"), flag: "--print-to-pdf=", render: renderPdf },
  { extension: ".png", noun: "PNG file", good: PNG, flag: "--screenshot=", render: renderScreenshot },
];

/** This function gives the wiring with the option `runner`. */
function withRunner(kind: Kind, of: (program: string) => Behavior): Wiring {
  const [tried, seen]: [string[], string[]] = [[], []];
  const runner: CommandRunner = async (program, { args = [] }) => {
    tried.push(program);
    seen.push(args.at(-1)!);
    const behavior = of(program);
    if (typeof behavior === "object") return { ...OK, exitCode: behavior.exit, success: behavior.exit === 0 };
    writeFileSync(args.find((arg) => arg.startsWith(kind.flag))!.slice(kind.flag.length), behavior === "good" ? kind.good : "<html>");
    return OK;
  };
  return { options: { runner }, tried, seen };
}

/** This function gives the wiring over the protocol. A browser that exits is a real process. */
function withProtocol(_kind: Kind, of: (program: string) => Behavior): Wiring {
  const [tried, seen]: [string[], string[]] = [[], []];
  const launcher: BrowserLauncher = (program, args) => {
    tried.push(program);
    const behavior = of(program);
    if (typeof behavior === "object") return pipeLauncher(process.execPath, ["-e", `process.exit(${behavior.exit})`]);
    const { launcher: fake, browsers } = fakeLauncher({ ...(behavior === "bad" ? { pdf: () => "<html>", noShotData: true } : {}), status: (url) => (seen.push(url), 200) });
    const transport = fake(program, args);
    expect(browsers).toHaveLength(1);
    return transport;
  };
  return { options: { launcher }, tried, seen };
}

const PATHS = KINDS.flatMap((kind) => [
  { name: `${kind.noun} over the protocol`, kind, wire: withProtocol },
  { name: `${kind.noun} with a runner`, kind, wire: withRunner },
]);

describe.each(PATHS)("a render of a $name", ({ kind, wire }) => {
  it("makes the file of an address, of an HTML text and of an HTML file, and leaves no other file", async () => {
    const folder = scratch();
    const source = join(scratch(), "page.html");
    writeFileSync(source, "<p>file</p>");
    for (const page of [{ url: "https://site.example/?q=1" }, { html: "<p>text</p>" }, { file: source }]) {
      const { options, tried, seen } = wire(kind, () => "good");
      const output = join(folder, "new", `a${kind.extension}`);
      const result = await kind.render({ ...page, output, folder, ...HOST, ...options });
      expect(result).toMatchObject({ path: output, browser: FIRST, bytes: readFileSync(output).length });
      expect(result).not.toHaveProperty("noFileFrom");
      expect(tried).toEqual([FIRST]);
      if ("url" in page) expect(seen).toContain(page.url);
    }
    expect(readdirSync(folder)).toEqual(["new"]);
  });

  it.each([0, 1, 3])("starts the next found browser after the exit code %i with no file", async (exit) => {
    const { options, tried } = wire(kind, (program) => (program === FIRST ? { exit } : "good"));
    const result = await kind.render({ html: "x", folder: scratch(), ...HOST, ...options });
    expect(tried).toEqual([FIRST, SECOND]);
    expect(result).toMatchObject({ browser: SECOND, noFileFrom: FIRST });
  });

  it("names the two browsers when no one makes a file, and then leaves no folder", async () => {
    const folder = scratch();
    const { options, tried } = wire(kind, () => ({ exit: 1 }));
    const error = (await kind.render({ html: "x", folder, ...HOST, ...options }).catch((caught: unknown) => caught)) as Error;
    expect(error.message).toContain(`Two browsers made no good ${kind.noun}.`);
    for (const program of [FIRST, SECOND]) expect(error.message).toContain(`${program}: `);
    expect(tried).toEqual([FIRST, SECOND]);
    expect(readdirSync(folder)).toEqual([]);
  });

  it("names the two browsers when the second one makes a bad file", async () => {
    const { options } = wire(kind, (program) => (program === FIRST ? { exit: 0 } : "bad"));
    const error = (await kind.render({ html: "x", folder: scratch(), ...HOST, ...options }).catch((caught: unknown) => caught)) as BrowserError;
    expect(error.message).toContain(`${FIRST}: `);
    expect(error.message).toContain(`${SECOND}: `);
    expect(error.code).toBe((error.cause as BrowserError).code);
    expect(["BAD_FILE", "NO_FILE"]).toContain(error.code);
  });

  it("starts no other browser for a browser that the caller names", async () => {
    const { options, tried } = wire(kind, () => ({ exit: 1 }));
    await expect(kind.render({ html: "x", folder: scratch(), ...HOST, executable: SECOND, ...options })).rejects.toThrow("exit code 1");
    expect(tried).toEqual([SECOND]);
  });

  it("keeps an old output file when the browser makes a bad file, and the error tells it", async () => {
    const output = join(scratch(), `old${kind.extension}`);
    writeFileSync(output, "old");
    const { options, tried } = wire(kind, () => "bad");
    await expect(kind.render({ html: "x", output, executable: FIRST, ...options })).rejects.toMatchObject({ name: "BrowserError" });
    expect(tried).toEqual([FIRST]);
    expect(readFileSync(output, "utf8")).toBe("old");
  });

  it("names a page file that is missing, and starts no browser", async () => {
    const { options, tried } = wire(kind, () => "good");
    const file = join(scratch(), "no-such-page.html");
    await expect(kind.render({ file, ...HOST, ...options })).rejects.toMatchObject({ code: "NOT_LOADED", message: expect.stringContaining(file) as string });
    expect(tried).toEqual([]);
  });

  it("has one rule for the time limit: 0 and Infinity are no limit, and -1 and NaN are an error", async () => {
    for (const timeout of [0, Infinity]) {
      const { options } = wire(kind, () => "good");
      await expect(kind.render({ html: "x", timeout, folder: scratch(), ...HOST, ...options })).resolves.toMatchObject({ browser: FIRST });
    }
    for (const timeout of [-1, Number.NaN]) {
      const { options, tried } = wire(kind, () => "good");
      await expect(kind.render({ html: "x", timeout, ...HOST, ...options })).rejects.toThrow(RangeError);
      expect(tried).toEqual([]);
    }
  });

  it("gives the reason of a signal as the cause of a cancel", async () => {
    const reason = new Error("the host stops");
    const { options } = wire(kind, () => "good");
    const runner: CommandRunner = async () => ({ ...OK, exitCode: null as unknown as number, success: false, aborted: true });
    const cancelled = options.runner === undefined ? options : { runner };
    await expect(kind.render({ html: "x", signal: AbortSignal.abort(reason), ...HOST, ...cancelled })).rejects.toMatchObject({ code: "CANCELLED", cause: reason });
  });

  it("finds no browser with the code NO_BROWSER", async () => {
    await expect(kind.render({ html: "x", ...HOST, exists: () => false, ...wire(kind, () => "good").options })).rejects.toMatchObject({ code: "NO_BROWSER" });
  });
});

describe("the end of the time limit", () => {
  it.each(KINDS)("keeps the error of the page when the close of the browser is slow: $noun", async ({ render }) => {
    const { launcher } = fakeLauncher({ status: () => 404, delay: new Map([["Browser.close", 1_200]]) });
    const input = { url: "http://site.example/", answer: "ok", timeout: 1_000, launcher, folder: scratch(), ...HOST };
    await expect(render(input)).rejects.toMatchObject({ code: "BAD_STATUS" });
  });
});

describe("the options of a render that a browser with flags cannot do", () => {
  const { options } = withRunner(KINDS[0]!, () => "good");

  it.each([{ waitFor: "true" }, { loadMs: 1_000 }, { answer: "ok" }] as const)("refuses %o together with runner", async (setting) => {
    const [name] = Object.keys(setting);
    await expect(renderPdf({ html: "x", ...HOST, ...options, ...setting })).rejects.toThrow(`The option ${name} of renderPdf`);
    await expect(renderScreenshot({ html: "x", ...HOST, ...options, ...setting })).rejects.toThrow(`The option ${name} of renderScreenshot`);
  });

  it("refuses the header, the footer and the paper of a print together with runner", async () => {
    for (const setting of [{ header: "x" }, { footer: "x" }, { paper: { width: 4, height: 6 } }]) {
      await expect(renderPdf({ html: "x", ...HOST, ...options, ...setting })).rejects.toThrow("does not work with the option runner");
    }
  });

  it("gives the folder of a default output to the caller", async () => {
    const folder = scratch();
    const { path } = await renderPdf({ html: "x", folder, ...HOST, ...options });
    expect(path.startsWith(folder)).toBe(true);
    expect(existsSync(path)).toBe(true);
  });
});
