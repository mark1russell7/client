/**
 * The documents show the call form that operates: `client.exec(["json", "query"], input)`.
 *
 * `Client.call` takes a method with a service and an operation. With a path it throws, and about 40 lines of 16
 * documents had that form. The client of a procedure context is another type: `ctx.client.call([...])` takes a path.
 */

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const PACKAGES = dirname(fileURLToPath(new URL("..", import.meta.url)));
/** `history/` and `audit/` keep the text of their time, and a changelog tells of old versions. */
const SKIPPED = new Set(["node_modules", "dist", "history", "audit", "CHANGELOG.md", "AUDIT-2026-07.md"]);
const WRONG = /(?<!ctx\.)\bclient\.call\(\[/;

/** This function gives the Markdown files of a folder and its subfolders. */
function markdownFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (SKIPPED.has(entry.name) || entry.name.startsWith(".")) return [];
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return markdownFiles(path);
    return entry.name.endsWith(".md") ? [path] : [];
  });
}

describe("the call form of the documents", () => {
  const files = markdownFiles(PACKAGES);

  it("finds the README of a package", () => {
    expect(files.map((file) => relative(PACKAGES, file))).toContain(join("json", "README.md"));
  });

  it("calls a path with exec on a client", () => {
    const wrong = files.flatMap((file) =>
      readFileSync(file, "utf8").split("\n").flatMap((line, at) => (WRONG.test(line) ? [`${relative(PACKAGES, file)}:${at + 1}`] : [])));
    expect(wrong, "use client.exec([...], input)").toEqual([]);
  });
});
