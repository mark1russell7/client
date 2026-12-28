/**
 * The size gate of the adapters. An adapter has only the differences of its store, and the common part is in the family.
 * The gate prints one row for each adapter. It fails when an adapter is larger than its budget, or when it repeats code of
 * its family.
 */

import { globSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { repeatedOf, REPEAT, sizeOf, sizeRow, sizeTable, tokensOf, type AdapterSize } from "../test/adapter-size.js";

/** The files of each family. A capability list and a form of a catalog are data and not work, so they are not here. */
const FAMILIES = {
  key: ["key/family.ts"],
  file: ["blob/family.ts", "blob/index.ts"],
  document: ["document/family.ts", "document/check.ts", "document/steps.ts"],
  graph: ["graph/index.ts", "graph/container.ts", "graph/form.ts", "graph/model.ts"],
  source: ["source/adapter.ts", "source/import.ts", "source/json-fields.ts", "contract/page-source.ts"],
  sql: ["sql/adapter.ts", "sql/definitions.ts", "sql/dialect.ts", "sql/program.ts", "sql/query.ts", "sql/rows.ts", "sql/server.ts", "sql/stored.ts", "sql/tables.ts"],
};

/** The adapters. A budget is the size at this time and a tenth more. Raise it only for a difference of the store. Only Postgres has the schemas of the namespaces. */
const ADAPTERS: readonly AdapterSize[] = [
  { name: "memory", family: "key", files: ["key/memory.ts"], budget: 420 },
  { name: "sqlite", family: "key", files: ["sqlite/keys.ts"], budget: 1100 },
  { name: "redis", family: "key", files: ["redis/index.ts", "redis/kinds.ts", "redis/native.ts", "redis/scripts.ts"], budget: 2700 },
  { name: "etcd", family: "key", files: ["etcd/index.ts", "etcd/native.ts"], budget: 2500 },
  { name: "memory", family: "file", files: ["blob/memory.ts"], budget: 230 },
  { name: "folder", family: "file", files: ["folder/index.ts"], budget: 775 },
  { name: "s3", family: "file", files: ["s3/index.ts", "s3/index-records.ts", "s3/providers.ts"], budget: 2090 },
  { name: "memory", family: "document", files: ["memory/documents.ts"], budget: 900 },
  { name: "mapped", family: "document", files: ["document/mapped.ts"], budget: 1890 },
  { name: "mongo", family: "document", files: ["mongo/documents.ts", "mongo/query.ts"], budget: 3030 },
  { name: "sqlite", family: "graph", files: ["graph/sqlite.ts"], budget: 2070 },
  { name: "events", family: "source", files: ["events/index.ts"], budget: 1170 },
  { name: "series", family: "source", files: ["series/index.ts"], budget: 1290 },
  { name: "graphql", family: "source", files: ["graphql/index.ts", "graphql/call.ts", "graphql/definitions.ts", "graphql/model.ts", "graphql/schema.ts", "graphql/writes.ts"], budget: 9950 },
  { name: "sqlite", family: "sql", files: ["sqlite/index.ts", "sqlite/dialect.ts", "sqlite/refusals.ts"], budget: 1200 },
  { name: "postgres", family: "sql", files: ["postgres/index.ts", "postgres/dialect.ts", "postgres/feed.ts", "postgres/pool.ts"], budget: 2600 },
  { name: "mysql", family: "sql", files: ["mysql/index.ts", "mysql/dialect.ts"], budget: 1540 },
  { name: "duckdb", family: "sql", files: ["duckdb/index.ts", "duckdb/dialect.ts", "duckdb/files.ts", "duckdb/pool.ts"], budget: 1680 },
];

describe("the size of the adapters", () => {
  it("is in the budget, and no adapter repeats code of its family", () => {
    const rows = ADAPTERS.map((adapter) => sizeRow(adapter, FAMILIES));
    // The table is in the log of the test, so a reader sees each row when the gate passes too.
    process.stdout.write(`\n${sizeTable(rows)}\n\n`);
    expect(rows.flatMap(({ problems }) => problems)).toEqual([]);
  });

  it.each(Object.keys(FAMILIES) as (keyof typeof FAMILIES)[])("fails for a planted copy of a function of the family %s, also with new names", (family) => {
    const source = FAMILIES[family].map((file) => readFileSync(new URL(file, import.meta.url), "utf8")).join("\n");
    const functions = source.match(/^export (?:async )?function [\s\S]*?\n\}\n/gm)!.filter((one) => sizeOf(tokensOf(one)) > 2 * REPEAT);
    expect(functions.length).toBeGreaterThan(0);
    const renamed = (text: string): string => text.replace(/\b(function|const|let) (\w+)/g, "$1 own_$2");
    const adapter = ADAPTERS.find((one) => one.family === family)!;
    for (const planted of functions.flatMap((one) => [one, renamed(one)])) {
      const row = sizeRow(adapter, FAMILIES, planted);
      expect(row.repeated).toBeGreaterThan(REPEAT);
      expect(row.problems).toContainEqual(expect.stringContaining(`${adapter.name} repeats`));
    }
  });

  it("fails for an adapter that is larger than its budget", () => {
    const [memory] = ADAPTERS;
    const more = "const words = [" + "1, ".repeat(memory!.budget) + "];";
    expect(sizeRow(memory!, FAMILIES, more).problems).toEqual([expect.stringContaining("Move the common part to the family.")]);
  });

  it("has no adapter with a typed change of its own, because the core translates the changes for each store", () => {
    const CHANGE = /\b(?:SchemaChange\w*|applyChanges|undoChanges|undoOne)\b|\bop: "(?:add|drop|restore|rename|move|edit|set)-/;
    const holders = ADAPTERS.flatMap(({ files }) => files).filter((file) => CHANGE.test(readFileSync(new URL(file, import.meta.url), "utf8")));
    expect(holders).toEqual([]);
    // The core has such a change, so the pattern finds one.
    expect(CHANGE.test(readFileSync(new URL("source/import.ts", import.meta.url), "utf8"))).toBe(true);
    expect(CHANGE.test('const change = { op: "rename-record", record: id };')).toBe(true);
  });

  it("has each source folder that uses a family", () => {
    const calls = new Map([["keyFamily", "key"], ["bucketFamily", "file"], ["documentFamily", "document"], ["sourceAdapter", "source"], ["openSqlAdapter", "sql"]]);
    const src = fileURLToPath(new URL(".", import.meta.url));
    const users = globSync("*/*.ts", { cwd: src })
      .filter((file) => !file.endsWith(".test.ts"))
      .flatMap((file) => [...readFileSync(`${src}${file}`, "utf8").matchAll(/(?<!function )\b(\w+)\(/g)].flatMap(([, name]) => (calls.has(name!) ? [`${file.split(/[\\/]/)[0]} ${calls.get(name!)}`] : [])));
    const known = new Set(ADAPTERS.map(({ name, family }) => `${name} ${family}`));
    expect([...new Set(users)].filter((user) => !known.has(user))).toEqual([]);
    expect(new Set(users).size).toBe(15);
  });

  it("does not count a comment, a type or an import, and counts the words of a script", () => {
    const plain = "const a = 1;";
    expect(tokensOf(`import { b } from "c";\nimport type { D } from "e";\n/** A comment. */\ninterface F { readonly g: string }\n${plain}`)).toEqual(tokensOf(plain));
    expect(sizeOf(tokensOf("const a = `return redis.call(KEYS[1])`;"))).toBe(sizeOf(tokensOf("const a = 1;")) + 9);
    expect(repeatedOf(tokensOf(plain), tokensOf(plain))).toBe(0);
  });
});
