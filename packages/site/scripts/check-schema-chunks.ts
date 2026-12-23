// This script examines the built site after `vite build`. Each built script holds the schema texts of one package or
// of no package, and the entry scripts of each page hold no schema text. Thus the page of a procedure loads only the
// schemas of its package. The browser test of the site (`e2e/seo.spec.ts`) examines the same rule on one page.
//
// The script fails when a built script holds the texts of two packages, when the entry holds a text, or when the texts
// of a package are in no built script: then the search of the texts no longer works.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { holdsText, ownTexts, packagesInCode, packageTexts } from "../src/data/schema-texts.ts";

const SITE = fileURLToPath(new URL("..", import.meta.url));
const GENERATED = join(SITE, "src", "data", "generated");
const DIST = join(SITE, "dist");

const schemaFolder = join(GENERATED, "schemas");
const modules = readdirSync(schemaFolder)
  .filter((file) => file.endsWith(".js"))
  .map((file) => [file.slice(0, -".js".length), readFileSync(join(schemaFolder, file), "utf8")] as const);
// The catalog has the descriptions of some procedures, and catalog-texts.js has the others
const common = ["catalog.js", "catalog-texts.js"].map((file) => readFileSync(join(GENERATED, file), "utf8")).join("\n");
const texts = packageTexts(modules, common);

const scripts = readdirSync(join(DIST, "assets"))
  .filter((file) => file.endsWith(".js"))
  .map((file) => [`assets/${file}`, readFileSync(join(DIST, "assets", file), "utf8")] as const);

const errors: string[] = [];
const seen = new Set<string>();
for (const [file, code] of scripts) {
  const found = packagesInCode(code, texts);
  for (const name of found.keys()) seen.add(name);
  if (found.size > 1) {
    const list = [...found].map(([name, text]) => `${name} ("${text}")`).join(", ");
    errors.push(`${file} holds the schema texts of ${found.size} packages: ${list}.`);
  }
}

// 404.html is the app with no page: its scripts and module preloads are the entry scripts of each page
const template = readFileSync(join(DIST, "404.html"), "utf8");
const entries = [
  ...[...template.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map((match) => match[1] ?? ""),
  ...[...template.matchAll(/<link\b[^>]*\brel="modulepreload"[^>]*>/g)].map((match) => /\bhref="([^"]+)"/.exec(match[0])?.[1] ?? ""),
].filter((url) => url.includes("assets/"));
if (entries.length === 0) errors.push("404.html has no entry script in assets/.");
const all = [...texts.values()].flatMap((set) => [...set]);
for (const url of entries) {
  const file = url.slice(url.indexOf("assets/"));
  const code = scripts.find(([name]) => name === file)?.[1];
  if (code === undefined) {
    errors.push(`The entry script ${file} of 404.html is not in dist.`);
    continue;
  }
  const text = all.find((candidate) => holdsText(code, candidate));
  if (text !== undefined) errors.push(`The entry script ${file} holds the schema text "${text}".`);
}

for (const name of texts.keys()) {
  if (ownTexts(texts, name).length > 0 && !seen.has(name)) errors.push(`No built script holds the schema texts of ${name}.`);
}

if (errors.length > 0) {
  process.stderr.write(`check-schema-chunks: ${errors.length} errors\n${errors.map((error) => `- ${error}`).join("\n")}\n`);
  process.exit(1);
}
process.stdout.write(`check-schema-chunks: ${scripts.length} scripts, ${seen.size} packages with schema texts, each in its own scripts\n`);
