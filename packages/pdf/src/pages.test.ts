import { mkdirSync, mkdtempSync, rmSync, truncateSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { MAX_PDF_PAGES_BYTES, pdfModule } from "./index.js";

const folder = mkdtempSync(join(tmpdir(), "pdf-pages-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

const registry = createRegistry(pdfModule);
const pages = async (file: string): Promise<unknown> => outputValue(await invokePath(["pdf", "pages"], { file }, { registry }), ["pdf", "pages"]);

/** This function gives a small PDF file with a page tree of `count` pages. */
function pdf(count: number): string {
  const kids = Array.from({ length: count }, (_, index) => `${index + 3} 0 R`).join(" ");
  const leaves = Array.from({ length: count }, (_, index) => `${index + 3} 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\n`).join("");
  return `%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Count ${count} /Kids [${kids}] >>\nendobj\n${leaves}trailer\n<< /Root 1 0 R >>\n%%EOF\n`;
}

describe("pdf.pages", () => {
  it("gives the page count, the size and the absolute path of a file", async () => {
    for (const count of [1, 3, 12]) {
      const path = join(folder, `${count}.pdf`);
      writeFileSync(path, pdf(count));
      await expect(pages(path)).resolves.toEqual({ path, bytes: pdf(count).length, pages: count });
    }
  });

  it("gives an error for a file that is not a PDF file, a folder, a file that is too large, and a missing file", async () => {
    writeFileSync(join(folder, "text.pdf"), "no pages");
    await expect(pages(join(folder, "text.pdf"))).rejects.toThrow();
    mkdirSync(join(folder, "sub"));
    await expect(pages(join(folder, "sub"))).rejects.toThrow(/is not a file/);
    // A sparse file: it has the size, and it needs no space on the disk
    writeFileSync(join(folder, "large.pdf"), "");
    truncateSync(join(folder, "large.pdf"), MAX_PDF_PAGES_BYTES + 1);
    await expect(pages(join(folder, "large.pdf"))).rejects.toThrow(/and the limit is 536870912/);
    await expect(pages(join(folder, "none.pdf"))).rejects.toThrow(/ENOENT/);
  });
});
