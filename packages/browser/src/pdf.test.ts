import { linkSync, mkdirSync, existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import type { CommandOptions, CommandResult } from "@procedures/shell/command";
import { findBrowsers } from "./browser.js";
import { isPdfFile, pdfArgs, renderPdf } from "./pdf.js";
import type { CommandRunner } from "./run.js";

const FAKE_PDF = "%PDF-1.7\n% a made-up document for the tests\n%%EOF\n";
const OK: CommandResult = { exitCode: 0, stdout: "", stderr: "", success: true, duration: 1 };

interface Call {
  readonly command: string;
  readonly options: CommandOptions;
  readonly page: string;
}

/** A runner that acts as a browser: it writes `content` to the path of --print-to-pdf. */
function fakeBrowser(content: string | null = FAKE_PDF, result: Partial<CommandResult> = {}): { runner: CommandRunner; calls: Call[] } {
  const calls: Call[] = [];
  const runner: CommandRunner = async (command, options) => {
    const args = options.args ?? [];
    const out = args.find((arg) => arg.startsWith("--print-to-pdf="))!.slice("--print-to-pdf=".length);
    const pageUrl = args.at(-1)!;
    calls.push({ command, options, page: readFileSync(fileURLToPath(pageUrl), "utf8") });
    if (content !== null) writeFileSync(out, content);
    return { ...OK, ...result };
  };
  return { runner, calls };
}

function scratch(): string {
  return mkdtempSync(join(tmpdir(), "pdf-test-"));
}

describe("pdfArgs", () => {
  it("gives the flags of a headless print, the extra flags, then the page", () => {
    expect(pdfArgs("file:///page.html", "/out/a.pdf", "/tmp/profile", ["--no-sandbox"])).toEqual([
      "--headless",
      "--disable-gpu",
      "--no-pdf-header-footer",
      "--user-data-dir=/tmp/profile",
      "--print-to-pdf=/out/a.pdf",
      "--no-sandbox",
      "file:///page.html",
    ]);
  });
});

describe("isPdfFile", () => {
  it("reads the signature of the file", () => {
    const dir = scratch();
    writeFileSync(join(dir, "a.pdf"), FAKE_PDF);
    writeFileSync(join(dir, "b.pdf"), "<html>");
    writeFileSync(join(dir, "c.pdf"), "%P");
    expect(isPdfFile(join(dir, "a.pdf"))).toBe(true);
    expect(isPdfFile(join(dir, "b.pdf"))).toBe(false);
    expect(isPdfFile(join(dir, "c.pdf"))).toBe(false);
  });
});

describe("renderPdf", () => {
  it("writes the HTML text to a temporary page and gives the PDF path and size", async () => {
    const { runner, calls } = fakeBrowser();
    const result = await renderPdf({ html: "<h1>Menu</h1>", executable: "/opt/browser", runner, timeout: 5000 });
    expect(result.browser).toBe("/opt/browser");
    expect(result.bytes).toBe(Buffer.byteLength(FAKE_PDF));
    expect(readFileSync(result.path, "utf8")).toBe(FAKE_PDF);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.command).toBe("/opt/browser");
    expect(calls[0]!.page).toBe("<h1>Menu</h1>");
    expect(calls[0]!.options.timeout).toBe(5000);
    // The temporary page and profile go, the PDF stays
    expect(existsSync(join(dirname(result.path), "page.html"))).toBe(false);
    expect(existsSync(join(dirname(result.path), "profile"))).toBe(false);
  });

  it("prints an HTML file to the output path, and makes its folder", async () => {
    const dir = scratch();
    const page = join(dir, "card.html");
    writeFileSync(page, "<p>Card</p>");
    const output = join(dir, "out", "nested", "card.pdf");
    const { runner, calls } = fakeBrowser();
    const result = await renderPdf({ file: page, output, executable: "/opt/browser", runner, args: ["--no-sandbox"] });
    expect(result.path).toBe(output);
    expect(calls[0]!.page).toBe("<p>Card</p>");
    expect(calls[0]!.options.args).toContain("--no-sandbox");
    expect(calls[0]!.options.timeout).toBe(60_000);
  });

  it("keeps an old output file when the print fails, and an old file does not pass the check (audit pass 2)", async () => {
    const dir = scratch();
    const output = join(dir, "old.pdf");
    writeFileSync(output, FAKE_PDF);
    const { runner } = fakeBrowser(null, { exitCode: 1, success: false, stderr: "first line\nERROR: no print" });
    await expect(renderPdf({ html: "x", output, executable: "/opt/browser", runner })).rejects.toThrow(/made no PDF file \(exit code 1\): first line\nERROR: no print/);
    expect(readFileSync(output, "utf8")).toBe(FAKE_PDF);
    const bad = fakeBrowser("<html>not a pdf</html>");
    await expect(renderPdf({ html: "x", output, executable: "/opt/browser", runner: bad.runner })).rejects.toThrow(/is not a PDF file/);
    expect(readFileSync(output, "utf8")).toBe(FAKE_PDF);
  });

  it("replaces an old output file after a good print", async () => {
    const dir = scratch();
    const output = join(dir, "old.pdf");
    writeFileSync(output, "%PDF-old");
    const { runner } = fakeBrowser();
    const result = await renderPdf({ html: "x", output, executable: "/opt/browser", runner });
    expect(result.path).toBe(output);
    expect(readFileSync(output, "utf8")).toBe(FAKE_PDF);
  });

  it("replaces the old output file in one step, so a reader of the old file keeps its bytes", async () => {
    const dir = scratch();
    const output = join(dir, "old.pdf");
    writeFileSync(output, "%PDF-old");
    // A hard link has the old file: a write into the old file changes the link too, and a rename does not
    linkSync(output, join(dir, "reader.pdf"));
    mkdirSync(join(dir, "folder.pdf"));
    await renderPdf({ html: "x", output, executable: "/opt/browser", runner: fakeBrowser().runner });
    expect(readFileSync(output, "utf8")).toBe(FAKE_PDF);
    expect(readFileSync(join(dir, "reader.pdf"), "utf8")).toBe("%PDF-old");
    await expect(renderPdf({ html: "x", output: join(dir, "folder.pdf"), executable: "/opt/browser", runner: fakeBrowser().runner })).rejects.toThrow(/folder\.pdf/);
    // No part of a file stays, also after a copy that fails
    expect(readdirSync(dir).sort()).toEqual(["folder.pdf", "old.pdf", "reader.pdf"]);
  });

  it("refuses a file that is not a PDF file", async () => {
    const { runner } = fakeBrowser("<html>not a pdf</html>");
    await expect(renderPdf({ html: "x", executable: "/opt/browser", runner })).rejects.toThrow(/is not a PDF file/);
  });

  it("refuses an empty file", async () => {
    const { runner } = fakeBrowser("");
    await expect(renderPdf({ html: "x", executable: "/opt/browser", runner })).rejects.toThrow(/made no PDF file \(exit code 0\)$/);
  });

  it("reports a browser that did not start, the time limit and a cancel", async () => {
    const started = fakeBrowser(null, { exitCode: 1, success: false, error: "spawn /opt/browser ENOENT" });
    await expect(renderPdf({ html: "x", executable: "/opt/browser", runner: started.runner })).rejects.toThrow(/did not start: spawn \/opt\/browser ENOENT/);
    const slow = fakeBrowser(null, { exitCode: 1, success: false, timedOut: true });
    await expect(renderPdf({ html: "x", executable: "/opt/browser", runner: slow.runner, timeout: 10 })).rejects.toThrow(/did not finish in 10 ms/);
    const cancelled = fakeBrowser(null, { exitCode: 1, success: false, aborted: true });
    await expect(renderPdf({ html: "x", executable: "/opt/browser", runner: cancelled.runner })).rejects.toThrow(/cancelled/);
  });

  describe("a browser that makes no file", () => {
    const EDGE = "/usr/bin/microsoft-edge-stable";
    const CHROMIUM = "/usr/bin/chromium";
    /** The options of a Linux host with two browsers, and no named one. */
    const twoBrowsers = { platform: "linux" as const, env: { PATH: "/usr/bin" }, exists: (path: string) => path === EDGE || path === CHROMIUM, realPath: (path: string) => path };
    /** A runner that uses the good fake for one browser, and the empty fake (exit code 0, no file) for each other one. */
    const onlyGood = (good: string | undefined, empty = fakeBrowser(null)) => {
      const works = fakeBrowser();
      const tried: string[] = [];
      const runner: CommandRunner = (command, options) => {
        tried.push(command);
        return (command === good ? works : empty).runner(command, options);
      };
      return { runner, tried };
    };
    const order = findBrowsers(twoBrowsers);

    it("starts the next found browser one time, and tells which browser made no file", async () => {
      expect([...order].sort()).toEqual([CHROMIUM, EDGE].sort());
      const { runner, tried } = onlyGood(order[1]);
      const result = await renderPdf({ html: "x", output: join(scratch(), "a.pdf"), ...twoBrowsers, runner });
      expect(tried).toEqual(order);
      expect(result).toMatchObject({ browser: order[1], noFileFrom: order[0] });
      expect(readFileSync(result.path, "utf8")).toBe(FAKE_PDF);
    });

    it("starts one browser when the first one makes the file", async () => {
      const { runner, tried } = onlyGood(order[0]);
      const result = await renderPdf({ html: "x", output: join(scratch(), "a.pdf"), ...twoBrowsers, runner });
      expect(tried).toEqual([order[0]]);
      expect(result).not.toHaveProperty("noFileFrom");
    });

    it("names the two browsers when the two make no file, and starts no third one", async () => {
      const { runner, tried } = onlyGood(undefined);
      const three = { ...twoBrowsers, exists: () => true };
      const all = findBrowsers(three);
      expect(all.length).toBeGreaterThan(2);
      const failure = await renderPdf({ html: "x", ...three, runner }).catch((error: unknown) => error as Error);
      expect((failure as Error).message).toBe(`Two browsers made no good PDF file.\n${all[0]}: The browser made no PDF file (exit code 0)\n${all[1]}: The browser made no PDF file (exit code 0)`);
      expect(tried).toEqual(all.slice(0, 2));
    });

    it("starts no other browser for a named browser, a time-out, a cancel or a bad file", async () => {
      for (const named of [{ executable: "/opt/browser" }, { env: { PATH: "/usr/bin", PDF_BROWSER: "/opt/browser" } }]) {
        const { runner, tried } = onlyGood(undefined);
        await expect(renderPdf({ html: "x", ...twoBrowsers, ...named, runner })).rejects.toThrow(/^The browser made no PDF file \(exit code 0\)$/);
        expect(tried).toEqual(["/opt/browser"]);
      }
      const others = [
        fakeBrowser(null, { exitCode: 1, success: false, timedOut: true }),
        fakeBrowser(null, { exitCode: 1, success: false, aborted: true }),
        fakeBrowser("<html>not a pdf</html>"),
      ];
      for (const other of others) {
        const { runner, tried } = onlyGood(undefined, other);
        await expect(renderPdf({ html: "x", ...twoBrowsers, runner })).rejects.toThrow(/did not finish|cancelled|is not a PDF file/);
        expect(tried).toEqual([order[0]]);
      }
    });
  });

  it("needs html or file, and not the two", async () => {
    const { runner } = fakeBrowser();
    await expect(renderPdf({ executable: "/opt/browser", runner })).rejects.toThrow(/html or file/);
    await expect(renderPdf({ html: "x", file: "y.html", executable: "/opt/browser", runner })).rejects.toThrow(/html or file/);
  });

  it("tells how to name a browser when it finds none", async () => {
    await expect(renderPdf({ html: "x", env: { PATH: "" }, platform: "linux", exists: () => false })).rejects.toThrow(/No browser found.*PDF_BROWSER/);
  });

  it("gives the signal to the runner", async () => {
    const { runner, calls } = fakeBrowser();
    const controller = new AbortController();
    await renderPdf({ html: "x", executable: "/opt/browser", runner, signal: controller.signal });
    expect(calls[0]!.options.signal).toBe(controller.signal);
  });

  it("removes the whole temporary folder when the output has its own path, and after a failure", async () => {
    const dir = scratch();
    const { runner } = fakeBrowser();
    const result = await renderPdf({ html: "x", output: join(dir, "a.pdf"), executable: "/opt/browser", runner });
    expect(dirname(result.path)).toBe(dir);
    const folders: string[] = [];
    const failing: CommandRunner = async (_command, options) => {
      const profile = (options.args ?? []).find((arg) => arg.startsWith("--user-data-dir="))!.slice("--user-data-dir=".length);
      folders.push(dirname(profile));
      return { ...OK, exitCode: 1, success: false };
    };
    await expect(renderPdf({ html: "x", executable: "/opt/browser", runner: failing })).rejects.toThrow(/made no PDF file/);
    expect(existsSync(folders[0]!)).toBe(false);
  });

  it("keeps only the PDF in the folder of the default output, and removes that folder after a failure", async () => {
    const temp = scratch();
    // tmpdir() reads TMPDIR on Linux and macOS, and TEMP or TMP on Windows
    for (const name of ["TMPDIR", "TEMP", "TMP"]) vi.stubEnv(name, temp);
    try {
      expect(tmpdir()).toBe(temp);
      const { runner } = fakeBrowser();
      const result = await renderPdf({ html: "x", executable: "/opt/browser", runner });
      const kept = basename(dirname(result.path));
      expect(readdirSync(dirname(result.path))).toEqual(["page.pdf"]);
      expect(readdirSync(temp)).toEqual([kept]);
      const failing: CommandRunner = async () => ({ ...OK, exitCode: 1, success: false });
      await expect(renderPdf({ html: "x", executable: "/opt/browser", runner: failing })).rejects.toThrow(/made no PDF file/);
      expect(readdirSync(temp)).toEqual([kept]);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
