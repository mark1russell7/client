// The tests of scripts/check-held-packages.ts and its library. Start them with:
// node --test scripts/check-held-packages.test.ts

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { heldProblems, isOnNpm, readHeldInput, registryProblems, type HeldInput, type HeldPackages } from "./lib/held-packages.ts";
import type { Manifest } from "./lib/workspace.ts";

const waits = { reason: "first-publish", since: "2026-12-24" } as const;
const needs = { reason: "needs-held", since: "2026-12-24" } as const;

/** A workspace with no problem: `cli` needs `fresh`, and npm does not have `fresh`. */
const good: HeldInput = {
  manifests: [
    { name: "core" },
    { name: "fresh", private: true, dependencies: { core: "workspace:*" } },
    { name: "cli", private: true, dependencies: { fresh: "workspace:*" } },
    { name: "site", private: true, devDependencies: { fresh: "workspace:*" } },
  ],
  ignore: ["site"],
  held: { fresh: waits, cli: needs },
};

/** This function gives the good workspace with a change of one manifest. */
const withManifest = (name: string, change: Manifest): HeldInput => ({ ...good, manifests: good.manifests.map((manifest) => (manifest.name === name ? { ...manifest, ...change } : manifest)) });

describe("heldProblems", () => {
  it("accepts a held package, a held package that needs it, and an app that Changesets ignores", () => {
    assert.deepEqual(heldProblems(good), []);
  });

  for (const field of ["dependencies", "peerDependencies", "optionalDependencies"] as const) {
    it(`fails for a published package that needs a held one in ${field}`, () => {
      assert.deepEqual(heldProblems(withManifest("core", { [field]: { fresh: "workspace:*" } })), ["core is published, but it needs fresh, which no release publishes: npm cannot install it"]);
    });
  }

  it("fails for a published package that needs a private package that the list does not name", () => {
    assert.match(heldProblems(withManifest("core", { dependencies: { site: "workspace:*" } })).join(), /core is published, but it needs site/);
  });

  it("accepts a held package in the devDependencies of a published package: npm does not install it", () => {
    assert.deepEqual(heldProblems(withManifest("core", { devDependencies: { fresh: "workspace:*" } })), []);
  });

  it("accepts a package that is open for its first publish: npm refuses a private one in the sitting", () => {
    assert.deepEqual(heldProblems(withManifest("fresh", { private: false })), []);
  });

  it("fails for a public package that the list holds for another reason than its first publish", () => {
    assert.deepEqual(heldProblems(withManifest("cli", { private: false })), ['cli is held, but its package.json has no "private": true']);
  });

  it("fails for a package that is open for its first publish and that needs a private one", () => {
    assert.deepEqual(heldProblems({ ...withManifest("cli", { private: false }), held: { fresh: waits, cli: waits } }), ["cli is open for its first publish, but it needs fresh, which is private: npm cannot install it"]);
  });

  it("fails for a published package that needs a package that is open for its first publish", () => {
    const open = withManifest("fresh", { private: false });
    const manifests = open.manifests.map((manifest) => (manifest.name === "core" ? { ...manifest, dependencies: { fresh: "workspace:^" } } : manifest));
    assert.deepEqual(heldProblems({ ...open, manifests }), ["core is published, but it needs fresh, which no release publishes: npm cannot install it"]);
  });

  it("fails for a private package that the list does not name and that Changesets does not ignore", () => {
    assert.deepEqual(heldProblems({ ...good, held: { fresh: waits } }), ["cli is private, but the list does not name it, and Changesets does not ignore it (.changeset/config.json)"]);
  });

  it("fails for a held package that Changesets ignores, and for a name with no package", () => {
    assert.match(heldProblems({ ...good, ignore: ["site", "cli"] }).join(), /cli is held, but Changesets ignores it/);
    assert.match(heldProblems({ ...good, held: { ...good.held, gone: waits } }).join(), /gone is held, but no package/);
  });

  it("fails for the reason needs-held when each package that it needs came back", () => {
    const back = withManifest("fresh", { private: false });
    assert.deepEqual(heldProblems({ ...back, held: { cli: needs } }), ["cli is held with the reason needs-held, but it needs no held package: take it off the list"]);
  });

  it("fails for an unknown reason and for a wrong day", () => {
    const held = { fresh: { reason: "later", since: "today" }, cli: needs } as unknown as HeldPackages;
    assert.deepEqual(heldProblems({ ...good, held }), ['fresh is held with the unknown reason "later"', 'fresh is held, but "since" is not a day (YYYY-MM-DD)']);
  });
});

describe("registryProblems", () => {
  const npmHas = (...names: string[]) => async (name: string): Promise<boolean> => names.includes(name);

  it("finds a public package that npm does not have, and a held one that npm has now", async () => {
    assert.deepEqual(await registryProblems(good.manifests, good.held, npmHas("core")), { missing: [], arrived: [] });
    assert.deepEqual(await registryProblems(good.manifests, good.held, npmHas("fresh")), { missing: ["core"], arrived: ["fresh"] });
  });

  it("does not ask for a package that is open for its first publish as a released one", async () => {
    const open = withManifest("fresh", { private: false });
    assert.deepEqual(await registryProblems(open.manifests, open.held, npmHas("core")), { missing: [], arrived: [] });
    assert.deepEqual((await registryProblems(open.manifests, {}, npmHas("core"))).missing, ["fresh"]);
  });

  it("does not report a package with the reason needs-held: npm can have its old versions", async () => {
    assert.deepEqual((await registryProblems(good.manifests, good.held, npmHas("core", "cli"))).arrived, []);
  });
});

describe("isOnNpm", () => {
  const latest = (version: string): Response => Response.json({ "dist-tags": { latest: version } });

  it("reads the latest version, an absent package and the placeholder of a staged publish", async () => {
    const urls: string[] = [];
    assert.equal(await isOnNpm("@a/b", async (url) => (urls.push(url), latest("1.0.0"))), true);
    assert.deepEqual(urls, ["https://registry.npmjs.org/@a%2fb"]);
    assert.equal(await isOnNpm("@a/b", async () => new Response("", { status: 404 })), false);
    assert.equal(await isOnNpm("@a/b", async () => latest("0.0.0-stage")), false);
  });

  it("tries a failed request again, and throws after three failures", async () => {
    let calls = 0;
    assert.equal(await isOnNpm("a", async () => (++calls < 3 ? new Response("", { status: 503 }) : latest("1.0.0"))), true);
    calls = 0;
    await assert.rejects(isOnNpm("a", async () => { calls++; throw new Error("reset"); }), /no answer for a: reset/);
    assert.equal(calls, 3);
  });
});

describe("this repository", () => {
  it("has a list that agrees with its packages", () => {
    const input = readHeldInput();
    assert.ok(input.manifests.length > 0 && input.ignore.length > 0);
    assert.deepEqual(heldProblems(input), []);
  });
});
