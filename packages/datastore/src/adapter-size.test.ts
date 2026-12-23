/**
 * The size gate of the adapters. An adapter has only the differences of its store, and the common part is in the family.
 * The gate prints one row for each adapter. It fails when an adapter is larger than its budget, or when it repeats code of
 * its family.
 */

import { globSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { repeatedOf, REPEAT, sizeOf, sizeRow, sizeTable, tokensOf, type AdapterSize } from "../test/adapter-size.js";

/** The files of each family. */
const FAMILIES = { key: ["key/family.ts"], file: ["blob/family.ts", "blob/index.ts"] };

/** The adapters. A budget is the size at this time and a tenth more. Raise it only for a difference of the store. */
const ADAPTERS: readonly AdapterSize[] = [
  { name: "memory", family: "key", files: ["key/memory.ts"], budget: 420 },
  { name: "sqlite", family: "key", files: ["sqlite/keys.ts"], budget: 1100 },
  { name: "redis", family: "key", files: ["redis/index.ts", "redis/kinds.ts", "redis/scripts.ts"], budget: 2700 },
  { name: "etcd", family: "key", files: ["etcd/index.ts"], budget: 1650 },
  { name: "memory", family: "file", files: ["blob/memory.ts"], budget: 230 },
  { name: "folder", family: "file", files: ["folder/index.ts"], budget: 690 },
  { name: "s3", family: "file", files: ["s3/index.ts", "s3/index-records.ts", "s3/providers.ts"], budget: 2090 },
];

describe("the size of the adapters", () => {
  it("is in the budget, and no adapter repeats code of its family", () => {
    const rows = ADAPTERS.map((adapter) => sizeRow(adapter, FAMILIES));
    // The table is in the log of the test, so a reader sees each row when the gate passes too.
    process.stdout.write(`\n${sizeTable(rows)}\n\n`);
    expect(rows.flatMap(({ problems }) => problems)).toEqual([]);
  });

  it("fails for a planted copy of a function of the family, also with new names", () => {
    const family = readFileSync(new URL("key/family.ts", import.meta.url), "utf8");
    const start = family.indexOf("export function pageMethod");
    const copy = family.slice(start, family.indexOf("\n}\n", start) + 3);
    const etcd = ADAPTERS.find(({ name }) => name === "etcd")!;
    for (const planted of [copy, copy.replaceAll("found", "result").replaceAll("pageMethod", "ownPages").replaceAll("READS", "9")]) {
      const row = sizeRow(etcd, FAMILIES, planted);
      expect(row.repeated).toBeGreaterThan(REPEAT);
      expect(row.problems).toContainEqual(expect.stringContaining("etcd repeats"));
    }
  });

  it("fails for an adapter that is larger than its budget", () => {
    const [memory] = ADAPTERS;
    const more = "const words = [" + "1, ".repeat(memory!.budget) + "];";
    expect(sizeRow(memory!, FAMILIES, more).problems).toEqual([expect.stringContaining("Move the common part to the family.")]);
  });

  it("has each source folder that uses a family", () => {
    const src = fileURLToPath(new URL(".", import.meta.url));
    const users = globSync("*/index.ts", { cwd: src }).filter((file) => /\b(?:key|bucket)Family\(/.test(readFileSync(`${src}${file}`, "utf8")));
    const known = new Set(ADAPTERS.map(({ name }) => name));
    expect(users.map((file) => file.split(/[\\/]/)[0]).filter((name) => !known.has(name!))).toEqual([]);
    expect(users.length).toBeGreaterThan(5);
  });

  it("does not count a comment, a type or an import, and counts the words of a script", () => {
    const plain = "const a = 1;";
    expect(tokensOf(`import { b } from "c";\nimport type { D } from "e";\n/** A comment. */\ninterface F { readonly g: string }\n${plain}`)).toEqual(tokensOf(plain));
    expect(sizeOf(tokensOf("const a = `return redis.call(KEYS[1])`;"))).toBe(sizeOf(tokensOf("const a = 1;")) + 9);
    expect(repeatedOf(tokensOf(plain), tokensOf(plain))).toBe(0);
  });
});
