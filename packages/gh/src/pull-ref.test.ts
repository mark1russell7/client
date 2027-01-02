/**
 * The tests of the refs of pull requests: each form, the texts that are not a ref, the round trip as a property with seeds
 * from the name of each test, the search in a free text, and the procedure `gh.pr.ref`.
 */

import { seedOf } from "@mark1russell7/rigor-generators";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { ghModule } from "./module.js";
import { findPullRefs, formatPullRef, parsePullRef, PULL_REF_FORMS, type PullTextRef } from "./pull-ref.js";
import type { GhPrRefOutput } from "./types.js";

/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`gh pull-ref: ${name}`), numRuns: 500 });

const letters = [..."abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"];
const owners = fc.string({ unit: fc.constantFrom(...letters, "-"), minLength: 1, maxLength: 12 });
/** The name of a repository. GitHub refuses a name that is only dots and a name with `.git` at its end. */
const names = fc.string({ unit: fc.constantFrom(...letters, "-", "_", "."), minLength: 1, maxLength: 16 }).filter((name) => !/^\.+$/.test(name) && !/\.git$/i.test(name));
const numbers = fc.integer({ min: 1, max: Number.MAX_SAFE_INTEGER });
const refs = fc.record({ owner: owners, name: names, number: numbers });

describe("parsePullRef", () => {
  it.each<[string, PullTextRef]>([
    ["12", { number: 12 }],
    ["#12", { number: 12 }],
    [" #12\n", { number: 12 }],
    ["octo/Hello-World#12", { repo: "octo/hello-world", number: 12 }],
    ["octo/some.name_2#12", { repo: "octo/some.name_2", number: 12 }],
    ["https://github.com/Octo/Hello-World/pull/12", { repo: "octo/hello-world", number: 12 }],
    ["http://www.github.com/octo/hello/pull/12/", { repo: "octo/hello", number: 12 }],
    ["github.com/octo/hello/pull/12", { repo: "octo/hello", number: 12 }],
    ["https://GitHub.com/octo/hello/pull/12/files?w=1#diff-1", { repo: "octo/hello", number: 12 }],
    ["https://github.com/octo/hello/pull/12#issuecomment-99", { repo: "octo/hello", number: 12 }],
    ["https://api.github.com/repos/Octo/hello/pulls/12", { repo: "octo/hello", number: 12 }],
    ["octo/hello.git#12", { repo: "octo/hello", number: 12 }],
  ])("reads %j", (text, ref) => {
    expect(parsePullRef(text)).toEqual(ref);
  });

  it.each([
    "",
    "main",
    "0",
    "#0",
    "#012",
    "12a",
    "-12",
    "1.5",
    "99999999999999999999",
    "hello#12",
    "octo/hello",
    "octo/hello#",
    "octo/hello#12 and more",
    "../..#12",
    "a/b/c#12",
    "https://github.com/octo/hello/issues/12",
    "https://github.com/octo/hello/pull/12abc",
    "https://github.com/octo/hello/pull/new",
    "https://example.com/octo/hello/pull/12",
    "https://example.com/github.com/octo/hello/pull/12",
    "https://github.com.example.com/octo/hello/pull/12",
  ])("gives undefined for %j", (text) => {
    expect(parsePullRef(text)).toBeUndefined();
  });
});

describe("formatPullRef", () => {
  it("writes each form", () => {
    const ref = { repo: "octo/hello", number: 12 };
    expect(PULL_REF_FORMS.map((form) => formatPullRef(ref, form))).toEqual(["12", "#12", "octo/hello#12", "https://github.com/octo/hello/pull/12"]);
  });

  it("refuses a number that names no pull request, and a named form with no repository", () => {
    for (const number of [0, -1, 1.5, Number.NaN, Number.MAX_SAFE_INTEGER + 1]) expect(() => formatPullRef({ number }, "hash")).toThrow(RangeError);
    for (const repo of [undefined, "", "hello", "a/b/c", "octo/hello world", "../hello", "octo/..", "octo/.git"]) {
      expect(() => formatPullRef({ ...(repo === undefined ? {} : { repo }), number: 1 }, "short")).toThrow(RangeError);
      expect(() => formatPullRef({ ...(repo === undefined ? {} : { repo }), number: 1 }, "url")).toThrow(RangeError);
    }
  });

  it.each(PULL_REF_FORMS)("format then parse gives the same ref for the form %s", (form) => {
    fc.assert(
      fc.property(refs, ({ owner, name, number }) => {
        const repo = `${owner}/${name}`;
        const named = form === "short" || form === "url";
        expect(parsePullRef(formatPullRef({ repo, number }, form))).toEqual(named ? { repo: repo.toLowerCase(), number } : { number });
      }),
      params(`round trip ${form}`),
    );
  });

  it("the parser gives undefined or a ref for any text, and the ref is stable", () => {
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.string({ unit: fc.constantFrom(..."ab/#.12-:hps") })), (text) => {
        const ref = parsePullRef(text);
        if (ref === undefined) return;
        expect(parsePullRef(formatPullRef(ref, ref.repo === undefined ? "hash" : "url"))).toEqual(ref);
      }),
      params("any text"),
    );
  });
});

describe("findPullRefs", () => {
  it("finds the URLs and the short refs, each pull request one time, in the order of the text", () => {
    const text = "See octo/b#2, then [the first](https://github.com/Octo/A/pull/1/files). It replaces https://github.com/octo/b/pull/2.";
    expect(findPullRefs(text)).toEqual([
      { repo: "octo/b", number: 2 },
      { repo: "octo/a", number: 1 },
    ]);
  });

  it("reads a form with no owner or no repository only with a default", () => {
    const text = "hello#3, #4, PR 5 and PR #6";
    expect(findPullRefs(text)).toEqual([]);
    expect(findPullRefs(text, { owner: "Octo" })).toEqual([{ repo: "octo/hello", number: 3 }]);
    expect(findPullRefs("row 2#3, a/2#3", { owner: "octo" })).toEqual([{ repo: "a/2", number: 3 }]);
    expect(findPullRefs(text, { repo: "octo/World" })).toEqual([4, 5, 6].map((number) => ({ repo: "octo/world", number })));
  });

  it("reads no part of another URL, of a color or of a longer word as a ref", () => {
    const text = "https://github.com/octo/a/issues/7#8 https://example.com/octo/a#9 &#10; x#1a a/b/c#11 #0 #12px https://notgithub.com/o/a/pull/3";
    expect(findPullRefs(text, { repo: "octo/a", owner: "octo" })).toEqual([]);
  });

  it("finds each ref of a sentence with refs in any named form", () => {
    fc.assert(
      fc.property(fc.array(fc.tuple(refs, fc.constantFrom("short" as const, "url" as const)), { maxLength: 6 }), (list) => {
        const text = list.map(([{ owner, name, number }, form]) => `see ${formatPullRef({ repo: `${owner}/${name}`, number }, form)} (done)`).join(", ");
        const keys = new Set(list.map(([{ owner, name, number }]) => `${owner}/${name}#${number}`.toLowerCase()));
        expect(findPullRefs(text).map((ref) => formatPullRef(ref, "short"))).toEqual([...keys]);
      }),
      params("a sentence"),
    );
  });

  it.each(["|{}|", "||{}||", "<{}|the pull request>", "_{}_", "**{}**", "{}-fixed", "{}—fixed", "\"{}\"", "{}…", "({})", "{}.", "{}=x"])("ends the URL of a pull request at the mark of %j", (form) => {
    const ref = [{ repo: "octo/hello", number: 12 }];
    expect(findPullRefs(form.replace("{}", "https://github.com/octo/hello/pull/12"))).toEqual(ref);
    expect(findPullRefs(form.replace("{}", "https://api.github.com/repos/octo/hello/pulls/12"))).toEqual(ref);
  });

  it("reads the URL of a diff and of a tab, and no URL with a letter after the digits", () => {
    expect(findPullRefs("https://github.com/o/a/pull/1.diff |https://github.com/o/b/pull/2/files|https://github.com/o/c/pull/3abc|")).toEqual([
      { repo: "o/a", number: 1 },
      { repo: "o/b", number: 2 },
    ]);
  });

  it("finds each URL of a pull request between any two marks", () => {
    const marks = fc.string({ unit: fc.constantFrom(..." |<>()[]_*~\"',;:!—-"), maxLength: 3 });
    fc.assert(
      fc.property(refs, marks, marks, ({ owner, name, number }, before, after) => {
        const repo = `${owner}/${name}`;
        expect(findPullRefs(`${before}${formatPullRef({ repo, number }, "url")}${after}`)).toEqual([{ repo: repo.toLowerCase(), number }]);
      }),
      params("marks"),
    );
  });

  it("reads a long text with no ref in linear time", () => {
    // A pattern that starts again at each character does 10^10 steps on this text, and the test then passes its time limit.
    for (const part of ["a", "a/", "a.", "#", "github.com/"]) expect(findPullRefs(part.repeat(100_000), { repo: "o/n", owner: "o" })).toEqual([]);
    expect(findPullRefs(`https://github.com/${"!".repeat(300_000)}a`)).toEqual([]);
  }, 2_000);
});

describe("gh.pr.ref", () => {
  const registry = createRegistry(ghModule);
  const path = ["gh", "pr", "ref"];
  const call = async (text: string): Promise<GhPrRefOutput> => outputValue(await invokePath<GhPrRefOutput>(path, { text }, { registry }), path);

  it("gives the ref and each form that the text can have", async () => {
    expect(await call("https://github.com/Octo/hello/pull/12/files")).toEqual({
      ref: { repo: "octo/hello", number: 12 },
      forms: { number: "12", hash: "#12", short: "octo/hello#12", url: "https://github.com/octo/hello/pull/12" },
    });
    expect(await call("#12")).toEqual({ ref: { number: 12 }, forms: { number: "12", hash: "#12" } });
  });

  it("gives an empty answer for a text that is not a ref", async () => {
    expect(await call("feature-branch")).toEqual({});
  });
});
