// The tests of the first publishes: the order, the check of a sitting, the archives and the release
// plan over the real files. Start them with: node --test scripts/first-publish.test.ts
//
// No test asks npm. The release plan gets a registry on this computer, and the bootstrap gets a
// program with the name `npm` that writes down its arguments.

import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { after, describe, it } from "node:test";
import { gzipSync } from "node:zlib";
import { archiveVerdict, readArchive } from "./lib/archive.ts";
import { GROUP_SIZE, heldTextWithout, openManifest, orderProblems, orderTextWith, ORDER_FILE, readPublishOrder, releaseChangeset, sittingProblems, takeBack, type PublishOrder } from "./lib/first-publish.ts";
import { HELD_FILE, readHeldInput, releasedOf, type HeldPackages } from "./lib/held-packages.ts";
import { publicPackages, root, type Manifest } from "./lib/workspace.ts";

const work = mkdtempSync(join(tmpdir(), "first-publish-"));
after(() => rmSync(work, { recursive: true, force: true }));

const waits = { reason: "first-publish", since: "2026-12-24" } as const;
const needs = { reason: "needs-held", since: "2026-12-24" } as const;

const manifests: Manifest[] = [
  { name: "core", version: "1.2.0" },
  { name: "base", version: "1.2.0", dependencies: { core: "workspace:^" } },
  { name: "tool", version: "1.2.0", dependencies: { base: "workspace:^", zod: "^4.0.0" } },
  { name: "last", version: "1.2.0", private: true, dependencies: { tool: "workspace:*" } },
];
const held: HeldPackages = { base: waits, tool: waits, last: needs };
const order: PublishOrder = { 1: [{ name: "base", why: "the tool needs it" }, { name: "tool", why: "a request waits for it" }] };

describe("orderProblems", () => {
  const problems = (changed: PublishOrder, list: readonly Manifest[] = manifests): string[] => orderProblems(changed, { manifests: list, held });

  it("accepts an order that has a place for each package that waits for its first publish", () => {
    assert.deepEqual(problems(order), []);
  });

  it("fails for a held package with no place", () => {
    assert.deepEqual(problems({ 1: order[1]!.slice(0, 1) }), ["tool waits for its first publish, but it has no place in .changeset/first-publish-order.json"]);
  });

  it("fails for a package before a package that it needs, also in an earlier group", () => {
    const wrong = [".changeset/first-publish-order.json has tool before base, but tool needs base"];
    assert.deepEqual(problems({ 1: [...order[1]!].reverse() }), wrong);
    assert.deepEqual(problems({ 1: order[1]!.slice(1), 2: order[1]!.slice(0, 1) }), wrong);
  });

  it("fails for a group with more packages than one sitting", () => {
    const names = Array.from({ length: GROUP_SIZE + 1 }, (_, index) => `p${index}`);
    const many = { 1: order[1]!, 2: names.map((name) => ({ name, why: "a test" })) };
    const all = { manifests: [...manifests, ...names.map((name) => ({ name }))], held: { ...held, ...Object.fromEntries(names.map((name) => [name, waits])) } };
    assert.deepEqual(orderProblems(many, all), [`The group 2 of .changeset/first-publish-order.json has ${GROUP_SIZE + 1} packages, and a sitting has ${GROUP_SIZE} or fewer`]);
  });

  it("fails for a group that is open only in part", () => {
    const list = manifests.map((manifest) => (manifest.name === "tool" ? { ...manifest, private: true } : manifest));
    assert.match(problems(order, list).join(), /The group 1 .* is open only in part\. .*: tool$/);
  });

  it("fails for a package that left the list with no first publish, and for one that has the day and is still held", () => {
    const { base: _gone, ...rest } = held;
    const [base, tool] = order[1]!;
    assert.deepEqual(orderProblems(order, { manifests, held: rest }), [
      "base waits for its first publish in .changeset/first-publish-order.json, but .changeset/held-packages.json does not name it: the next release takes it and fails",
    ]);
    const done = { 1: [{ ...base!, published: "2026-12-29" }, tool!] };
    assert.deepEqual(orderProblems(done, { manifests, held: rest }), []);
    assert.deepEqual(problems(done), ["base has the day of its first publish in .changeset/first-publish-order.json, but .changeset/held-packages.json still names it"]);
  });

  it("fails for a second place, an unknown name and a place with no reason", () => {
    const text = problems({ 1: order[1]!, 2: [{ name: "base", why: "again" }, { name: "gone", why: " " }] }).join("\n");
    assert.match(text, /names base two times/);
    assert.match(text, /names gone, but no package/);
    assert.match(text, /gives no reason for the place of gone/);
  });
});

describe("sittingProblems", () => {
  const npmHas = (...names: string[]) => async (name: string, range: string): Promise<boolean> => names.includes(`${name}@${range}`);

  it("accepts open packages whose needs are on npm or earlier in the group", async () => {
    assert.deepEqual(await sittingProblems({ group: "1", names: ["base", "tool"], manifests, npmHas: npmHas("core@^1.2.0", "zod@^4.0.0") }), []);
  });

  it("stops for a dependency that npm does not have in the range of the archive", async () => {
    assert.deepEqual(await sittingProblems({ group: "1", names: ["base", "tool"], manifests, npmHas: npmHas("core@^1.1.0") }), [
      "base needs core@^1.2.0, and npm does not have it. Publish it with a release first, or put it before this package.",
      "tool needs zod@^4.0.0, and npm does not have it. Publish it first.",
    ]);
  });

  it("stops for a dependency that comes later in the group", async () => {
    assert.match((await sittingProblems({ group: "1", names: ["tool", "base"], manifests, npmHas: async (name) => name !== "base" })).join(), /tool needs base@\^1\.2\.0.*It comes later in the group/);
  });

  it("stops for a private package, and names the command that opens the group", async () => {
    assert.deepEqual(await sittingProblems({ group: "2", names: ["last"], manifests, npmHas: async () => true }), [
      'last still has "private": true, and npm refuses a private package. Open its group first: node scripts/first-publish.ts --open 2',
    ]);
  });

  it("refuses a group of more than 25 packages before it asks npm", async () => {
    const names = Array.from({ length: 26 }, (_, index) => `p${index}`);
    let asked = 0;
    const problems = await sittingProblems({ group: "1", names, manifests: names.map((name) => ({ name, dependencies: { core: "^1.0.0" } })), npmHas: async () => (asked++, true) });
    assert.match(problems.join(), /^The group 1 has 26 packages\. npm refuses the new packages of one account after about 25 in 24 hours\./);
    assert.equal(asked, 0);
    assert.deepEqual(await sittingProblems({ group: "1", names: names.slice(1), manifests: names.map((name) => ({ name })), npmHas: async () => true }), []);
  });
});

describe("the files before and after a sitting", () => {
  it("opens a manifest: no `private`, and caret ranges where npm installs", () => {
    const closed = { name: "a", private: true, dependencies: { b: "workspace:*", c: "^1.0.0" }, peerDependencies: { d: "workspace:*" }, devDependencies: { e: "workspace:*" } };
    assert.deepEqual(openManifest(closed), { name: "a", dependencies: { b: "workspace:^", c: "^1.0.0" }, peerDependencies: { d: "workspace:^" }, devDependencies: { e: "workspace:*" } });
  });

  it("takes back the packages that npm has, and then the package that needed them", () => {
    const back = (...names: string[]) => takeBack(["base", "tool"], { manifests, held }, new Set(names));
    assert.deepEqual(back("base"), { published: ["base"], freed: [], waiting: ["tool"] });
    assert.deepEqual(back("base", "tool"), { published: ["base", "tool"], freed: ["last"], waiting: [] });
  });

  it("removes only the lines of the given packages from the real list", () => {
    const text = readFileSync(join(root, HELD_FILE), "utf8");
    assert.equal(heldTextWithout(text, []), text);
    const names = Object.keys((JSON.parse(text) as { packages: HeldPackages }).packages);
    for (const name of names.slice(0, 1)) assert.equal(heldTextWithout(text, [name]).split("\n").length, text.split("\n").length - 1);
  });

  it("writes the day of the first publish into the real order, and nothing else", () => {
    const text = readFileSync(join(root, ORDER_FILE), "utf8");
    assert.equal(orderTextWith(text, [], "2026-12-29"), text);
    const name = Object.values(readPublishOrder())[0]![0]!.name;
    const places = Object.values((JSON.parse(orderTextWith(text, [name], "2030-01-02")) as { groups: PublishOrder }).groups).flat();
    assert.deepEqual(places.filter(({ published }) => published === "2030-01-02").map((place) => place.name), [name]);
  });

  it("gives each package a new version, because npm deletes a trusted publisher that no release uses", () => {
    assert.match(releaseChangeset(["@a/b", "@a/c"]), /^---\n"@a\/b": patch\n"@a\/c": patch\n---\n\n\S/);
  });
});

describe("archiveVerdict", () => {
  const manifest = { name: "a", exports: { ".": { types: "./dist/index.d.ts", import: "./dist/index.js" } }, bin: { a: "./dist/cli.js" } };
  const good = { "package.json": JSON.stringify(manifest), "LICENSE": "MIT", "README.md": "# a", "dist/index.js": "", "dist/index.d.ts": "", "dist/cli.js": "", "dist/index.js.map": '{"sources":["../src/index.ts"]}' };
  const filesOf = (change: Record<string, string | undefined>) => new Map(Object.entries({ ...good, ...change }).filter((entry): entry is [string, string] => entry[1] !== undefined));
  const problems = (change: Record<string, string | undefined>): readonly string[] => archiveVerdict(filesOf(change), true).errors;

  it("accepts built files with their types, a README and a license", () => {
    assert.deepEqual(problems({}), []);
  });

  it("fails for a file that package.json names and that the archive does not have", () => {
    assert.deepEqual(problems({ "dist/index.d.ts": undefined, "dist/cli.js": undefined }), ["dist/index.d.ts", "dist/cli.js"].map((path) => `the archive has no ${path}, which package.json names: start pnpm build`));
  });

  it("fails for a missing or empty README and license", () => {
    assert.deepEqual(problems({ LICENSE: undefined, "README.md": " " }), ["the archive has no LICENSE", "the archive has no README.md"]);
  });

  for (const path of ["dist/run.test.js", "test/api/public-api.txt", "dist/__tests__/a.js", "vitest.config.ts"]) {
    it(`fails for the test file ${path}`, () => {
      assert.deepEqual(problems({ [path]: "" }), [`the archive has the test file ${path}`]);
    });
  }

  it("accepts a file whose name only starts as a test", () => {
    assert.deepEqual(problems({ "dist/testing.js": "", "dist/latest/a.js": "" }), []);
  });

  for (const [what, map] of [
    ["a source of a home folder", { sources: ["/home/runner/work/a/src/index.ts"] }],
    ["a source root", { sources: ["index.ts"], sourceRoot: "/work/a" }],
    ["a source of Windows", { sources: ["C:\\work\\a.ts"] }],
    ["a path in the content of a source", { sources: ["../src/a.ts"], sourcesContent: ['const at = "/home/runner/work/a";'] }],
  ] as const) {
    it(`fails for a source map with ${what}`, () => {
      assert.match(problems({ "dist/index.js.map": JSON.stringify(map) }).join(), /^the source map dist\/index\.js\.map has a local path: /);
    });
  }

  it("fails for a source map that is not JSON, and reads the other files", () => {
    assert.deepEqual(problems({ "dist/index.js.map": '{"sources":', "dist/a.test.js": "" }), ["the source map dist/index.js.map is not JSON", "the archive has the test file dist/a.test.js"]);
  });

  it("gives only a warning for a stray file of a package that npm has, and an error for a missing one", () => {
    const files = filesOf({ "dist/a.test.js": "", LICENSE: undefined });
    assert.deepEqual(archiveVerdict(files, false), { errors: ["the archive has no LICENSE"], warnings: ["the archive has the test file dist/a.test.js"] });
    assert.deepEqual(archiveVerdict(files, true), { errors: ["the archive has no LICENSE", "the archive has the test file dist/a.test.js"], warnings: [] });
  });

  it("reads the files of a .tgz", () => {
    const text = "# a";
    const header = Buffer.alloc(512);
    header.write("package/README.md", 0);
    header.write(text.length.toString(8).padStart(11, "0"), 124);
    const folder = Buffer.alloc(512);
    folder.write("package/dist/", 0);
    folder.write("5", 156);
    const body = Buffer.alloc(512);
    body.write(text);
    const file = join(work, "a.tgz");
    writeFileSync(file, gzipSync(Buffer.concat([folder, header, body, Buffer.alloc(1024)])));
    assert.deepEqual([...readArchive(file)], [["README.md", text]]);
  });
});

/** This function starts a script of this folder and gives its exit code and its output. */
const start = (script: string, args: readonly string[], env: Readonly<Record<string, string>> = {}): Promise<{ code: number; stdout: string; stderr: string }> =>
  new Promise((done) => {
    execFile(process.execPath, [join(root, "scripts", script), ...args], { cwd: root, env: { ...process.env, ...env }, maxBuffer: 1 << 26 }, (error, stdout, stderr) =>
      done({ code: error === null ? 0 : Number(error.code ?? 1), stdout, stderr }),
    );
  });

describe("the release plan over the files of this repository", () => {
  const input = readHeldInput();
  // The order names the packages with no first publish too, so a lost entry of the list does not hide a package here
  const names = [...new Set([...Object.keys(input.held), ...Object.values(readPublishOrder()).flat().filter(({ published }) => published === undefined).map(({ name }) => name)])];

  it("has a place for each package that waits for its first publish", () => {
    assert.deepEqual(orderProblems(readPublishOrder(), input), []);
  });

  it("leaves out each held package, also one that is open for its first publish", async () => {
    // A registry that has no package: the release run must publish each package that it does not leave out
    const registry = createServer((_request, response) => response.writeHead(404).end());
    await new Promise<void>((ready) => registry.listen(0, "127.0.0.1", ready));
    try {
      const planFile = join(work, "tags.json");
      const url = `http://127.0.0.1:${(registry.address() as AddressInfo).port}`;
      const { code, stdout, stderr } = await start("publish-ci.ts", ["--dry-run", "--registry", url, join(work, "release"), planFile]);
      assert.equal(code, 0, stderr);
      const packed = [...stdout.matchAll(/^would pack {2}(\S+)@/gm)].map(([, name]) => name as string);
      const planned = (JSON.parse(readFileSync(planFile, "utf8")) as { name: string }[]).map(({ name }) => name);
      const closed = new Set(input.manifests.filter((manifest) => manifest.private === true).map((manifest) => manifest.name));
      const wanted = input.manifests.map((manifest) => manifest.name as string).filter((name) => !closed.has(name) && !names.includes(name));
      assert.ok(wanted.length > 0);
      assert.deepEqual(packed.filter((name) => names.includes(name)), [], "the release run publishes a held package");
      assert.deepEqual([...packed].sort(), [...wanted].sort());
      assert.deepEqual([...planned].sort(), [...wanted].sort());
      for (const name of names) if (!closed.has(name)) assert.match(stdout, new RegExp(`^held  ${name}@`, "m"));
    } finally {
      registry.close();
    }
  });

  it("takes an open package when the list does not name it: the list is the only guard", () => {
    const open = publicPackages().find(({ name }) => names.includes(name));
    if (open === undefined) return; // no group is open now
    const { [open.name]: _gone, ...rest } = input.held;
    const plan = releasedOf(publicPackages(), rest).map(({ name }) => name);
    assert.ok(plan.includes(open.name));
    assert.deepEqual(plan.filter((name) => names.includes(name)), [open.name]);
  });
});

// The fake npm is a script with a shebang, which Windows does not start
describe("npm-bootstrap.ts --group", { skip: process.platform === "win32" }, () => {
  const [group, places] = Object.entries(readPublishOrder())[0] ?? ["1", []];
  const log = join(work, "npm.log");
  // `npm view` finds each package but the client, and each other command fails
  writeFileSync(
    join(work, "npm"),
    `#!${process.execPath}
const { appendFileSync } = require("node:fs");
const args = process.argv.slice(2);
appendFileSync(${JSON.stringify(log)}, args.join(" ") + "\\n");
if (args[0] === "view" && !args[1].startsWith("@procedures/client@")) { console.log("1.0.0"); process.exit(0); }
console.error("npm error code E404");
process.exit(1);
`,
    { mode: 0o755 },
  );
  const startGroup = (...args: string[]) => {
    writeFileSync(log, "");
    return start("npm-bootstrap.ts", args, { PATH: `${work}${delimiter}${process.env["PATH"]}` });
  };

  it("prints the count and the names, and stops with a plain text for a dependency that npm does not have", async () => {
    const { code, stdout, stderr } = await startGroup("--group", group, "--publish");
    assert.equal(code, 1);
    assert.equal(stdout, `Group ${group}: ${places.length} packages\n${places.map(({ name }, index) => `  ${index + 1}. ${name}\n`).join("")}`);
    assert.match(stderr, new RegExp(`The group ${group} is not ready\\. Nothing was published\\.`));
    assert.match(stderr, /needs @procedures\/client@\S+, and npm does not have it/);
    // Not one command that asks for the login or that sends a package
    assert.deepEqual(readFileSync(log, "utf8").split("\n").filter((line) => line !== "" && !line.startsWith("view ")), []);
  });

  it("prints the trust of each package in the order of the group", async () => {
    const { code, stdout } = await startGroup("--group", group, "--trust", "--dry-run");
    assert.equal(code, 0);
    assert.deepEqual([...stdout.matchAll(/^npm trust github (\S+) --file release\.yml /gm)].map(([, name]) => name), places.map(({ name }) => name));
  });

  it("refuses an unknown group, and a group together with --only", async () => {
    const unknown = await startGroup("--group", "nine", "--publish");
    assert.equal(unknown.code, 1);
    assert.match(unknown.stderr, /has no group nine\. Its groups: /);
    assert.equal((await startGroup("--group", group, "--only", "@procedures/client")).code, 2);
    assert.equal(readFileSync(log, "utf8"), "");
  });
});
