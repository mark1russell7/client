import { readFileSync } from "node:fs";
import { join } from "node:path";
import { stripTypeScriptTypes } from "node:module";
import { describe, expect, it } from "vitest";
import { FORM_COPIES, formCopiesOf } from "./tenant-form-copies.js";

const source = readFileSync(join(import.meta.dirname, "../src/storage/document-storage.ts"), "utf8");

describe("the copies of the store for the forms of the numbers", () => {
  const copies = formCopiesOf(source);

  it("finds each text that it changes in the source of this tree, and gives a different text for each copy", () => {
    expect(new Set([source, ...FORM_COPIES.map((copy) => copies[copy])]).size).toBe(FORM_COPIES.length + 1);
  });

  it.each(FORM_COPIES)("gives valid TypeScript for the copy %s", (copy) => {
    expect(() => stripTypeScriptTypes(copies[copy])).not.toThrow();
  });

  it("gives each partition its counter in form A only", () => {
    const own = 'this.counterId = `seq${SEPARATOR}${this.collectionName}${SEPARATOR}${this.partition ?? ""}`;';
    expect(FORM_COPIES.filter((copy) => copies[copy].includes(own))).toEqual(["forma", "formaguard"]);
  });

  it("takes the queue and the transaction from each form B, and the bound replaces the queue", () => {
    const noTransaction = FORM_COPIES.filter((copy) => copies[copy].includes("if (client && !db) {"));
    expect(noTransaction).toEqual(["formb", "formbbound", "formbbound8", "formbbound32", "formbboundid"]);
    expect(copies.formb).toContain("    if (db) return run();\n");
    expect(copies.formbbound).toContain("const FORM_BOUND = 16;");
    expect(copies.formbbound8).toContain("const FORM_BOUND = 8;");
    expect(copies.formbbound32).toContain("const FORM_BOUND = 32;");
    expect(copies.formbboundid).toContain("return formOfId(");
  });

  it("stops when the source does not have a text", () => {
    expect(() => formCopiesOf("")).toThrow(RangeError);
  });
});
