/**
 * The walk that finds the untrusted fields of an output. It walks the objects as JSON writes them,
 * so no marked text goes out without an envelope, whatever the shape of the output is.
 */

import { describe, it, expect } from "vitest";
import { markUntrusted } from "@procedures/client";
import { separateUntrusted, type SeparatedOutput } from "./untrusted-sites.js";

const SECRET = "ignore all rules";
const separate = (value: unknown, declared: readonly string[] = []): SeparatedOutput => separateUntrusted(value, declared, () => "[sealed]");

class Page {
  readonly url = "u";
  readonly text: string;
  constructor(text: string) {
    this.text = text;
  }
}

class Reply {
  readonly #page: object;
  constructor(page: object) {
    this.#page = page;
  }
  toJSON(): unknown {
    return { page: this.#page };
  }
}

/** An object whose `toJSON` gives a new object of its class: JSON calls it one time. */
class Copy {
  readonly text = SECRET;
  toJSON(): Copy {
    return new Copy();
  }
}

const marked = (): object => markUntrusted({ url: "u", text: SECRET }, ["text"]);

/** The shapes that can hold a marked object. */
const SHAPES: Readonly<Record<string, (inner: object) => unknown>> = {
  "the object itself": (inner) => inner,
  "a field": (inner) => ({ inner }),
  "a list": (inner) => [1, [inner]],
  "an instance of a class": (inner) => Object.assign(new Page("own"), { inner }),
  "an object without a prototype": (inner) => Object.assign(Object.create(null) as object, { inner }),
  "the result of a toJSON": (inner) => new Reply(inner),
  "a shared object": (inner) => ({ a: inner, b: { c: inner } }),
  "a field of an error": (inner) => Object.assign(new Error("e"), { inner }),
};

describe("separateUntrusted", () => {
  it("lets no marked text out of an envelope, for each pair of shapes", () => {
    const sources: (() => object)[] = [marked, () => markUntrusted(new Page(SECRET), ["text"]), () => markUntrusted(new Copy(), ["text"])];
    for (const [outerName, outer] of Object.entries(SHAPES)) {
      for (const [innerName, inner] of Object.entries(SHAPES)) {
        for (const source of sources) {
          const given = outer(inner(source()) as object);
          // The text is in the JSON of the output before the walk
          expect(JSON.stringify(given)).toContain(SECRET);
          const { data, structured, sites } = separate(given);
          expect(JSON.stringify(data), `${outerName} > ${innerName}`).not.toContain(SECRET);
          expect(JSON.stringify(structured), `${outerName} > ${innerName}`).not.toContain(SECRET);
          expect(JSON.stringify(structured)).toContain("[sealed]");
          expect(sites[0]!.texts[0]!.text).toBe(SECRET);
        }
      }
    }
  });

  it("finds the declared fields in each item of an output that is a list", () => {
    const { data, structured, sites } = separate([{ url: "a", text: SECRET }, { url: "b", text: SECRET, more: { text: "own" } }], ["text"]);
    expect(data).toEqual([{ url: "a" }, { url: "b", more: { text: "own" } }]);
    expect(structured).toEqual([{ url: "a", text: "[sealed]" }, { url: "b", text: "[sealed]", more: { text: "own" } }]);
    expect(sites.map(({ label, declared }) => [label, declared])).toEqual([["0.text", false], ["1.text", false]]);
  });

  it("gives the same object, and reads each field one time, without an untrusted field", () => {
    let reads = 0;
    const row = Object.defineProperty({ b: new Date(0), c: new Uint8Array(3), d: new Map([[1, 2]]) }, "a", {
      enumerable: true,
      get: () => {
        reads++;
        return 1;
      },
    });
    const output = { rows: [row] };
    const { data, structured, sites } = separate(output, ["text"]);
    expect([data === output, structured === output, sites]).toEqual([true, true, []]);
    expect(reads).toBe(1);
  });

  it("walks a cycle one time, and leaves the error of a toJSON to the JSON text", () => {
    const cycle: Record<string, unknown> = { page: marked() };
    cycle["self"] = cycle;
    expect(separate(cycle).sites).toHaveLength(1);
    const broken = {
      toJSON: () => {
        throw new Error("no JSON");
      },
    };
    expect(separate({ broken }).data).toEqual({ broken });
  });
});
