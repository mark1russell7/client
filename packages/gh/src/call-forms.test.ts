/**
 * The forms of the flags of one `gh api` call: with a space, with `=`, in one word, and some short flags in one word. Each reader of the
 * arguments must give the same method for each form.
 */

import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { expect, it } from "vitest";
import { ghApiArgs, ghApiMethod } from "./api-words.js";
import { describeGh } from "./calls.js";
import { isReadCall } from "./retry.js";

/** One flag in one of its forms. `method` is the method that it sets, and `field` tells that it adds a field. */
interface Form {
  readonly words: readonly string[];
  readonly method?: string;
  readonly field?: true;
}

const methods = fc.constantFrom("GET", "POST", "PUT", "PATCH", "DELETE", "get", "post");
const method: fc.Arbitrary<Form> = fc.tuple(methods, fc.constantFrom<(value: string) => string[]>((v) => ["-X", v], (v) => [`-X${v}`], (v) => [`-X=${v}`], (v) => ["--method", v], (v) => [`--method=${v}`])).map(([value, form]) => ({ words: form(value), method: value.toUpperCase() }));
const field: fc.Arbitrary<Form> = fc.constantFrom<readonly string[]>(["-f", "a=1"], ["-fa=1"], ["-f=a=1"], ["-F", "a=1"], ["-Fa=1"], ["--raw-field", "a=1"], ["--field=a=1"]).map((words) => ({ words, field: true as const }));
const other: fc.Arbitrary<Form> = fc.constantFrom<readonly string[]>(["-i"], ["--paginate"], ["-H", "accept: x"], ["-Haccept: x"], ["--jq", ".x"], ["-q.x"], ["--hostname=github.com"], ["--cache", "1h"]).map((words) => ({ words }));
const calls = fc.array(fc.oneof(method, field, other), { maxLength: 6 }).chain((forms) => fc.nat({ max: forms.length }).map((at) => ({ forms, at })));

it("each form of the flags gives one method, in the name of the call, in the parts of the call and for the retry", () => {
  fc.assert(
    fc.property(calls, ({ forms, at }) => {
      const words = forms.map((form) => form.words);
      const args = ["api", ...words.slice(0, at).flat(), "repos/o/n/pulls", ...words.slice(at).flat()];
      const verb = forms.findLast((form) => form.method !== undefined)?.method ?? (forms.some((form) => form.field) ? "POST" : "GET");
      expect(ghApiMethod(ghApiArgs(args))).toBe(verb);
      expect(ghApiArgs(args).endpoint).toBe("repos/o/n/pulls");
      expect(describeGh(args).name.split(" ")[0]).toBe(verb);
      expect(isReadCall(args)).toBe(verb === "GET");
    }),
    { seed: seedOf("gh: the forms of the flags"), numRuns: 500 },
  );
});

it("a call with some short flags in one word is no read, because the method can be in the word", () => {
  for (const word of ["-iXPOST", "-iXDELETE", "-ifa=1"]) expect(isReadCall(["api", word, "repos/o/n/pulls"]), word).toBe(false);
});
