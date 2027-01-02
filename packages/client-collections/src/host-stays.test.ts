/**
 * The test that no procedure of the manifest stops its host. It sends a sample input to each procedure and waits for the
 * tasks that the function left behind. An error that a function throws in a later task is an uncaught exception: no
 * host can catch it, and a Node process ends.
 */
import { describe, expect, it } from "vitest";
import { createRegistry, HandleScope, invokePath } from "@procedures/client";
import { collectionsManifest, collectionsModule } from "./module.js";

const registry = createRegistry(collectionsModule);

/** The part of a JSON Schema that the samples read. */
interface Schema {
  readonly $ref?: string;
  readonly type?: string | readonly string[];
  readonly enum?: readonly unknown[];
  readonly const?: unknown;
  readonly anyOf?: readonly Schema[];
  readonly oneOf?: readonly Schema[];
  readonly required?: readonly string[];
  readonly properties?: Readonly<Record<string, Schema>>;
}

/** A program in the place of a function. A sub-program uses only pure procedures. */
const PROGRAM = { $proc: ["collections", "hashNumber"], input: { num: 7 }, $when: "$never" };
/** The values that the schema alone does not tell, for example a list of any items. */
const BY_NAME: Readonly<Record<string, unknown>> = { iterable: [3, 1, 2], values: [3, 1, 2], prev: null, next: null, index: 0 };
/** Two texts that are also dates */
const TEXTS: Readonly<Record<string, string>> = { a: "2026-01-01T00:00:00Z", b: "2026-01-02T00:00:00Z" };

/** A sample value of a schema. */
function sampleOf(schema: Schema, name: string, defs: Readonly<Record<string, unknown>>): unknown {
  if (schema.$ref !== undefined) return sampleOf(defs[schema.$ref.replace("#/$defs/", "")] as Schema, name, defs);
  if (schema.required?.includes("$proc")) return PROGRAM;
  if (name in BY_NAME) return BY_NAME[name];
  if (schema.const !== undefined) return schema.const;
  if (schema.enum !== undefined) return schema.enum[0];
  const choice = (schema.anyOf ?? schema.oneOf)?.[0];
  if (choice !== undefined) return sampleOf(choice, name, defs);
  const type = typeof schema.type === "string" ? schema.type : schema.type?.[0];
  if (type === "object") return Object.fromEntries((schema.required ?? []).map((key) => [key, sampleOf(schema.properties?.[key] ?? {}, key, defs)]));
  if (type === "array") return [];
  if (type === "boolean") return true;
  if (type === "number" || type === "integer") return 1;
  return TEXTS[name] ?? "a";
}

describe("the procedures of the manifest", () => {
  it("do not throw an error outside of the call, so that one call cannot stop the host", async () => {
    // A task of a function runs here, in a try, in place of the queue of the process
    const late: string[] = [];
    const original = globalThis.queueMicrotask;
    let answers = 0;
    try {
      for (const { path, input } of collectionsManifest.procedures) {
        globalThis.queueMicrotask = (task) =>
          original(() => {
            try {
              task();
            } catch (error) {
              late.push(`${path.join(".")}: ${String(error)}`);
            }
          });
        const sample = sampleOf(input as Schema, "", (collectionsManifest.$defs ?? {}) as Readonly<Record<string, unknown>>);
        const handles = new HandleScope();
        try {
          await invokePath([...path], sample, { registry, handles });
          answers++;
        } catch {
          // The call answers an error: the host goes on
        }
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    } finally {
      globalThis.queueMicrotask = original;
    }
    expect(late).toEqual([]);
    // The samples must reach the functions: most calls give a value
    expect(answers / collectionsManifest.procedures.length).toBeGreaterThan(0.75);
  });

  it("do not include reportListenerError, whose work is an uncaught error", () => {
    expect(collectionsManifest.procedures.map((procedure) => procedure.name)).not.toContain("reportListenerError");
  });
});
