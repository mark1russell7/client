/**
 * The official JSON Schema Test Suite for draft 2020-12, through `validateJson`. The file
 * `test/json-schema-suite/README.md` tells the source and the commit. Each case of the draft runs, or
 * it is skipped with a reason of `SKIP_FILES`, `SKIP_TAGS` or `SKIP_CASES`.
 *
 * Each verdict must be complete too: `unchecked` is empty, or it has the words of `UNCHECKED`.
 */

import { describe, expect, it } from "vitest";
import { validateJson } from "./schema.js";
import type { JsonValue } from "./value.js";

declare global {
  interface ImportMeta {
    /** The text of each file of a pattern. Vite replaces the call. The package has no Node types, so the test reads no file. */
    glob(pattern: string, options: { eager: true; query: "?raw"; import: "default" }): Record<string, string>;
  }
}

interface SuiteTest {
  readonly description: string;
  readonly data: JsonValue;
  readonly valid: boolean;
}

interface SuiteCase {
  readonly description: string;
  readonly compatibility?: string;
  readonly tags?: readonly string[];
  readonly schema: unknown;
  readonly externalSchemas?: Readonly<Record<string, unknown>>;
  readonly tests: readonly SuiteTest[];
}

const FOLDER = "../test/json-schema-suite/tests/";

/** The release of draft 2020-12 in the compatibility field of the suite. */
const DIALECT = 2020;

/** The files of the suite that do not run, each with the reason. The folder does not hold them. */
const SKIP_FILES: Readonly<Record<string, string>> = {
  "vocabulary.json": "The checker has one dialect. A meta-schema with $vocabulary cannot change it.",
  "optional/cross-draft.json": "The checker has one dialect. A $ref to a schema of a different draft is a problem of the schema.",
  "optional/format-assertion.json": "The checker has one dialect. The format-assertion vocabulary needs $vocabulary.",
  "optional/format-regex.json": "Each case has the tag format-assertion. Draft 2020-12 makes format an annotation.",
  "optional/format-time.json": "Each case has the tag format-assertion. Draft 2020-12 makes format an annotation.",
};

/** The tags of a case that does not run, each with the reason. */
const SKIP_TAGS: Readonly<Record<string, string>> = {
  "format-assertion": "Draft 2020-12 makes format an annotation. The checker gives format no check.",
};

/** The cases that do not run, as `file: description`, each with the reason. */
const BIGNUM = "JSON.parse reads each number as an IEEE 754 double. The numbers of the case have more digits than a double holds.";

const SKIP_CASES: Readonly<Record<string, string>> = {
  "optional/bignum.json: maximum integer comparison": BIGNUM,
  "optional/bignum.json: minimum integer comparison": BIGNUM,
  "optional/bignum.json: float comparison with high precision": BIGNUM,
  "optional/bignum.json: float comparison with high precision on negative numbers": BIGNUM,
  "optional/bignum.json: enum comparison with high precision": BIGNUM,
  "optional/bignum.json: const comparison with high precision": BIGNUM,
  "optional/bignum.json: uniqueItems comparison with high precision": BIGNUM,
  "optional/dependencies-compatibility.json: single dependency": "dependencies is not a keyword of draft 2020-12. Use dependentRequired.",
  "optional/dependencies-compatibility.json: empty dependents": "dependencies is not a keyword of draft 2020-12. Use dependentRequired.",
  "optional/dependencies-compatibility.json: multiple dependents required": "dependencies is not a keyword of draft 2020-12. Use dependentRequired.",
  "optional/dependencies-compatibility.json: dependencies with escaped characters": "dependencies is not a keyword of draft 2020-12. Use dependentRequired and dependentSchemas.",
  "optional/dependencies-compatibility.json: single schema dependency": "dependencies is not a keyword of draft 2020-12. Use dependentSchemas.",
  "optional/dependencies-compatibility.json: boolean subschemas": "dependencies is not a keyword of draft 2020-12. Use dependentSchemas.",
  "optional/dependencies-compatibility.json: schema dependencies with escaped characters": "dependencies is not a keyword of draft 2020-12. Use dependentSchemas.",
};

/** The cases that need `patterns: "any"`, each with the reason. */
const ANY_PATTERNS: Readonly<Record<string, string>> = {
  "patternProperties.json: patternProperties validates properties matching a regex": 'The pattern "f.*o" has no ^ at its start, so its time grows faster than the text. The default refuses it.',
};

/** The cases whose schema has words that are not keywords. `unchecked` must list them. */
const UNCHECKED: Readonly<Record<string, readonly string[]>> = {
  "optional/non-schemas.json: $id inside an unknown keyword is not a real identifier ($defs)": ["array_of_schemas", "object_of_schemas"],
  "optional/non-schemas.json: reference of a root arbitrary keyword": ["unknown-keyword"],
  "optional/non-schemas.json: reference of a root arbitrary keyword with encoded ref": ["unknown/keyword"],
  "optional/non-schemas.json: reference of an arbitrary keyword of a sub-schema": ["unknown-keyword"],
  "optional/non-schemas.json: reference of an arbitrary keyword of a sub-schema with encoded ref": ["unknown/keyword"],
};

/** This function tells if a case applies to a release, with the algorithm of the README of the suite. */
function compatible(compatibility: string | undefined, release: number): boolean {
  if (compatibility === undefined) return true;
  let valid = true;
  for (const part of compatibility.split(",")) {
    const match = /^(<=|=)?(\d+)$/.exec(part.trim());
    if (match === null) throw new Error(`a compatibility of the suite has the unknown form ${compatibility}`);
    const version = Number(match[2]);
    valid = match[1] === "<=" ? release <= version : match[1] === "=" ? release === version : release >= version;
    if (release <= version) break;
  }
  return valid;
}

const texts = import.meta.glob("../test/json-schema-suite/tests/**/*.json", { eager: true, query: "?raw", import: "default" });
const suite = new Map(Object.entries(texts).map(([path, text]) => [path.slice(FOLDER.length), (JSON.parse(text) as { tests: SuiteCase[] }).tests]));

describe("the folder of the suite", () => {
  it("has 65 files, and no file of SKIP_FILES", () => {
    expect(suite.size).toBe(65);
    expect(Object.keys(SKIP_FILES).filter((file) => suite.has(file))).toEqual([]);
  });

  it("has each case of the lists", () => {
    const names = new Set([...suite].flatMap(([file, cases]) => cases.map((each) => `${file}: ${each.description}`)));
    expect([...Object.keys(SKIP_CASES), ...Object.keys(ANY_PATTERNS), ...Object.keys(UNCHECKED)].filter((name) => !names.has(name))).toEqual([]);
  });
});

for (const [file, reason] of Object.entries(SKIP_FILES)) describe.skip(`${file} (skip: ${reason})`, () => it("does not run", () => undefined));

for (const [file, all] of suite) {
  describe(file, () => {
    for (const { description, schema, externalSchemas, tags, tests } of all.filter((each) => compatible(each.compatibility, DIALECT))) {
      const name = `${file}: ${description}`;
      const reason = SKIP_CASES[name] ?? tags?.map((tag) => SKIP_TAGS[tag]).find((text) => text !== undefined);
      if (reason !== undefined) {
        describe.skip(`${description} (skip: ${reason})`, () => it("does not run", () => undefined));
        continue;
      }
      describe(description, () => {
        for (const test of tests) {
          it(test.description, () => {
            const { valid, errors, unchecked } = validateJson(test.data, schema, { schemas: externalSchemas, patterns: name in ANY_PATTERNS ? "any" : "linear" });
            expect({ valid, problems: errors.length > 0 }).toEqual({ valid: test.valid, problems: !test.valid });
            expect(unchecked).toEqual(UNCHECKED[name] ?? []);
          });
        }
      });
    }
  });
}
