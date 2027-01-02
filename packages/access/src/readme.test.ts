// The access list of the README, with its conditions as a reader copies them: no user takes the document of another user.
import { readFileSync } from "node:fs";
import type { Invocation } from "@procedures/client";
import { describe, expect, it } from "vitest";
import { Access, accessWriteGuard, type AccessList } from "./index.js";

/** This function gives the first access list of the README as data. */
function readmeList(): AccessList {
  const text = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  const source = /const list = (\{[\s\S]*?\n\});/.exec(text)?.[1];
  if (source === undefined) throw new Error("The README has no access list.");
  // The sample is our own file, and it holds only a literal
  return new Function(`return ${source};`)() as AccessList;
}

/** A small evaluator of the operators that the sample uses: `$eq`, `$and`, `$or` and the path of a variable. */
function evaluate(node: unknown, variables: Readonly<Record<string, unknown>>): unknown {
  if (typeof node === "string" && node.startsWith("$$")) {
    return node.slice(2).split(".").reduce<unknown>((value, key) => (value as Record<string, unknown> | null | undefined)?.[key], variables);
  }
  if (typeof node !== "object" || node === null) return node;
  const [operator, list] = Object.entries(node)[0] as [string, unknown[]];
  const values = list.map((one) => evaluate(one, variables));
  if (operator === "$eq") return values[0] === values[1];
  if (operator === "$and") return values.every((one) => one === true);
  if (operator === "$or") return values.some((one) => one === true);
  throw new Error(`The evaluator does not know ${operator}.`);
}

describe("the access list of the README", () => {
  const access = new Access({ evaluate: (condition, variables) => evaluate(condition, variables) === true });
  const lists = new Map([["notes", readmeList()]]);
  const guard = accessWriteGuard({ access, lists: () => lists, scopeOf: () => "notes", subjectOf: () => ({ user: "bob" }) });
  const writes = (prev: unknown, doc: unknown) => guard({ op: "set", id: "n1", doc, prev }, {} as Invocation);

  it("lets a user write a new document and a document of the user", async () => {
    expect(await writes(undefined, { by: "bob", text: "new" })).toBe(true);
    expect(await writes({ by: "bob", text: "old" }, { by: "bob", text: "new" })).toBe(true);
  });

  it("does not let a user take the document of another user", async () => {
    expect(await writes({ by: "ann", text: "hers" }, { by: "bob", text: "mine" })).toBe(false);
    expect(await writes({ by: "bob", text: "old" }, { by: "ann", text: "given" })).toBe(false);
  });
});
