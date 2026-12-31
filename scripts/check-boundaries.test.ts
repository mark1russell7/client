// The tests of the import boundaries (roadmap CLI-83): the rules of .dependency-cruiser.ts (the
// shared rules of @mark1russell7/boundaries and the rules of this repository) on a fixture repository
// in a temporary folder. Each bad import must fail its rule, and each good import must pass. Start
// them with: node --test scripts/check-boundaries.test.ts

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, describe, it } from "node:test";
import { cruise, type ICruiseOptions } from "dependency-cruiser";
import { config } from "../.dependency-cruiser.ts";
import { readBundleRecord } from "./lib/bundle-record.ts";

const root = mkdtempSync(join(tmpdir(), "boundaries-"));
after(() => rmSync(root, { recursive: true, force: true }));

/** The files of the fixture repository: a text, or a JSON value that `write` writes as text. */
type FixtureFiles = Readonly<Record<string, string | Readonly<Record<string, unknown>>>>;

/** This function writes the files of the fixture repository, relative to its root. */
function write(files: FixtureFiles): void {
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), typeof text === "string" ? text : JSON.stringify(text));
  }
}

/** This function links a fixture package into node_modules, as pnpm links a workspace package. */
function link(name: string, folder: string): void {
  const path = join(root, "node_modules", name);
  mkdirSync(dirname(path), { recursive: true });
  symlinkSync(join(root, "packages", folder), path, "junction");
}

/** The dev dependencies of the two packages of the bundle cases. */
const DEV = { inside: "^1.0.0", "inside-too": "^1.0.0", "@procedures/lib-b": "workspace:*", "@procedures/lib-c": "workspace:*" };

let violations: string[] = [];

before(async () => {
  write({
    "pnpm-workspace.yaml": `packages:\n  - "packages/*"\n`,
    // The core: a server, a shared helper of the server folder, a barrel and the transports.
    // The built root entry exports the server, as the real one does.
    "packages/client/package.json": { name: "@procedures/client", type: "module", exports: { ".": "./dist/index.js", "./server": "./dist/server/index.js" } },
    "packages/client/dist/index.js": `export * from "./server/index.js";\n`,
    "packages/client/dist/server/index.js": "export const server = 1;\n",
    "packages/client/src/index.ts": `export { ProcedureServer } from "./server/procedure-server.js";\n`,
    "packages/client/src/server/procedure-server.ts": `import { methodName } from "./method.js";\nexport class ProcedureServer { name = methodName; }\n`,
    "packages/client/src/server/server-engine.ts": `export class ServerEngine {}\n`,
    "packages/client/src/server/method.ts": `export const methodName = "m";\n`,
    "packages/client/src/server/stream-metadata.ts": `export const STREAM_METADATA_KEY = "stream";\n`,
    "packages/client/src/adapters/http/server/good.ts": `import { methodName } from "../../../server/method.js";\nimport { STREAM_METADATA_KEY } from "../../../server/stream-metadata.js";\nexport const both = [methodName, STREAM_METADATA_KEY];\n`,
    "packages/client/src/adapters/http/server/imports-server.ts": `import { ProcedureServer } from "../../../server/procedure-server.js";\nexport const server = ProcedureServer;\n`,
    "packages/client/src/adapters/http/server/imports-engine.ts": `import { ServerEngine } from "../../../server/server-engine.js";\nexport const engine = ServerEngine;\n`,
    "packages/client/src/adapters/http/server/type-import.ts": `import type { ProcedureServer } from "../../../server/procedure-server.js";\nexport type Server = ProcedureServer;\n`,
    "packages/client/src/adapters/websocket/through-barrel.ts": `import { ProcedureServer } from "../../index.js";\nexport const server = ProcedureServer;\n`,
    "packages/client/src/adapters/websocket/server.test.ts": `import { ProcedureServer } from "../../server/procedure-server.js";\nexport const server = ProcedureServer;\n`,
    // The MCP transport and its host
    "packages/client-mcp/package.json": { name: "@procedures/mcp-server", type: "module", exports: { ".": "./dist/index.js" } },
    "packages/client-mcp/src/host.ts": `export const host = 1;\n`,
    "packages/client-mcp/src/transport/good.ts": `import { client } from "@procedures/client";\nexport const value = client;\n`,
    "packages/client-mcp/src/transport/server-entry.ts": `import { server } from "@procedures/client/server";\nexport const value = server;\n`,
    "packages/client-mcp/src/transport/host.ts": `import { host } from "../host.js";\nexport const value = host;\n`,
    "packages/client-mcp/src/transport/server-package.ts": `import { start } from "@procedures/server";\nexport const value = start;\n`,
    // Two libraries
    "packages/lib-a/package.json": { name: "@procedures/lib-a", type: "module", exports: { ".": "./dist/index.js" } },
    "packages/lib-a/src/inside.ts": `import { x } from "./sub/x.js";\nexport const value = x;\n`,
    "packages/lib-a/src/sub/x.ts": `export const x = 1;\n`,
    "packages/lib-a/src/by-name.ts": `import { b } from "@procedures/lib-b";\nexport const value = b;\n`,
    "packages/lib-a/src/relative-src.ts": `import { y } from "../../lib-b/src/y.js";\nexport const value = y;\n`,
    "packages/lib-a/src/relative-dist.ts": `import { b } from "../../lib-b/dist/index.js";\nexport const value = b;\n`,
    "packages/lib-a/src/name-src.ts": `import { y } from "@procedures/lib-b/src/y.js";\nexport const value = y;\n`,
    "packages/lib-a/src/not-exported.ts": `import { y } from "@procedures/lib-b/internal";\nexport const value = y;\n`,
    "packages/lib-a/src/require-only.ts": `import { c } from "@procedures/lib-b/cjs";\nexport const value = c;\n`,
    "packages/lib-a/src/app-by-name.ts": `import { page } from "@procedures/site";\nexport const value = page;\n`,
    "packages/lib-a/src/app-relative.ts": `import { page } from "../../site/src/page.js";\nexport const value = page;\n`,
    "packages/lib-b/package.json": { name: "@procedures/lib-b", type: "module", exports: { ".": "./dist/index.js", "./cjs": { require: "./dist/cjs.cjs" } } },
    "packages/lib-b/dist/index.js": "export const b = 1;\n",
    "packages/lib-b/dist/cjs.cjs": "exports.c = 1;\n",
    "packages/lib-b/src/y.ts": `export const y = 1;\n`,
    // An app: private, a leaf
    "packages/site/package.json": { name: "@procedures/site", private: true, type: "module", exports: { ".": "./dist/index.js" } },
    "packages/site/dist/index.js": "export const page = 1;\n",
    "packages/site/src/page.ts": `import { b } from "@procedures/lib-b";\nexport const page = b;\n`,
    // A held package: private until its first publish, but a library, not an app
    ".changeset/held-packages.json": { packages: { "@procedures/held": { reason: "first-publish", since: "2026-12-24" } } },
    "packages/held/package.json": { name: "@procedures/held", private: true, type: "module", exports: { ".": "./dist/index.js" } },
    "packages/held/dist/index.js": "export const held = 1;\n",
    "packages/lib-a/src/held-by-name.ts": `import { held } from "@procedures/held";\nexport const value = held;\n`,
    // The shell package starts programs. Each other package uses it, and imports only the types of child_process.
    "packages/client-shell/package.json": { name: "@procedures/shell", type: "module", exports: { "./command": "./dist/command/index.js" } },
    "packages/client-shell/src/command/spawn.ts": `import { spawn } from "node:child_process";\nexport const spawnProgram = spawn;\n`,
    "packages/lib-a/src/starts-node.ts": `import { spawn } from "node:child_process";\nexport const value = spawn;\n`,
    "packages/lib-a/src/starts-bare.ts": `import { execFileSync } from "child_process";\nexport const value = execFileSync;\n`,
    "packages/lib-a/src/start-types.ts": `import type { ChildProcess } from "node:child_process";\nexport type Child = ChildProcess;\n`,
    "packages/lib-a/src/start.test.ts": `import { spawn } from "node:child_process";\nexport const value = spawn;\n`,
    // Two packages with the same dev dependencies: one with a bundle, and one with no bundle
    "node_modules/inside/package.json": { name: "inside", version: "1.0.0", type: "module", exports: "./index.js" },
    "node_modules/inside/index.js": "export const inside = 1;\n",
    "node_modules/inside-too/package.json": { name: "inside-too", version: "1.0.0", type: "module", exports: "./index.js" },
    "node_modules/inside-too/index.js": "export const outside = 1;\n",
    "packages/bundle/package.json": { name: "@procedures/bundle", type: "module", exports: { ".": "./dist/index.js" }, client: { bundle: "./dist/bundle.json" }, devDependencies: DEV },
    "packages/bundle/dist/bundle.json": { modules: ["src/good.ts", "src/bad-package.ts", "src/bad-workspace.ts"], packages: ["inside", "@procedures/lib-b"] },
    "packages/bundle/src/good.ts": `import { inside } from "inside";\nimport { b } from "@procedures/lib-b";\nexport const value = [inside, b];\n`,
    "packages/bundle/src/bad-package.ts": `import { outside } from "inside-too";\nexport const value = outside;\n`,
    "packages/bundle/src/bad-workspace.ts": `import { c } from "@procedures/lib-c";\nexport const value = c;\n`,
    "packages/bundle/src/type-import.ts": `import type { outside } from "inside-too";\nexport type Value = typeof outside;\n`,
    "packages/bundle/src/not-in-the-bundle.ts": `import { inside } from "inside";\nimport { b } from "@procedures/lib-b";\nexport const value = [inside, b];\n`,
    "packages/no-bundle/package.json": { name: "@procedures/no-bundle", type: "module", exports: { ".": "./dist/index.js" }, devDependencies: DEV },
    "packages/no-bundle/src/good.ts": `import { inside } from "inside";\nexport const value = inside;\n`,
    "packages/lib-c/package.json": { name: "@procedures/lib-c", type: "module", exports: { ".": "./dist/index.js" } },
    "packages/lib-c/dist/index.js": "export const c = 1;\n",
  });
  link("@procedures/client", "client");
  link("@procedures/lib-c", "lib-c");
  link("@procedures/lib-b", "lib-b");
  link("@procedures/site", "site");
  link("@procedures/held", "held");

  const { forbidden, options } = config(root);
  // The package @mark1russell7/boundaries does not depend on the types of dependency-cruiser, so its
  // configuration has the plain types `Rule[]` and `Record<string, unknown>`.
  const cruiseOptions = {
    ...options,
    baseDir: root,
    validate: true,
    ruleSet: { forbidden },
  } as ICruiseOptions;
  const result = await cruise(["packages/bundle/src", "packages/no-bundle/src", "packages/client/src", "packages/client-mcp/src", "packages/client-shell/src", "packages/lib-a/src", "packages/lib-b/src", "packages/site/src"], cruiseOptions);
  if (typeof result.output === "string") throw new Error("dependency-cruiser gave a text, not a cruise result");
  violations = result.output.summary.violations.map(({ rule, from, to }) => `${rule.name}: ${from} -> ${to}`);
});

/** The violations of one source file of the fixture. */
const of = (from: string): string[] => violations.filter((violation) => violation.includes(`: ${from} -> `)).sort();

describe("the import boundaries (I9, CLI-83)", () => {
  it("a transport does not import the server, with a value or a type", () => {
    assert.deepEqual(of("packages/client/src/adapters/http/server/imports-server.ts"), [
      "transport-imports-server: packages/client/src/adapters/http/server/imports-server.ts -> packages/client/src/server/procedure-server.ts",
      "transport-reaches-server: packages/client/src/adapters/http/server/imports-server.ts -> packages/client/src/server/procedure-server.ts",
    ]);
    assert.equal(of("packages/client/src/adapters/http/server/type-import.ts").length, 2);
    assert.equal(of("packages/client/src/adapters/http/server/imports-engine.ts").length, 2);
  });

  it("a transport does not reach the server through a barrel", () => {
    assert.deepEqual(of("packages/client/src/adapters/websocket/through-barrel.ts"), [
      "transport-reaches-server: packages/client/src/adapters/websocket/through-barrel.ts -> packages/client/src/server/procedure-server.ts",
    ]);
  });

  it("the MCP transport does not import the server entry, the host or a server package", () => {
    assert.deepEqual(of("packages/client-mcp/src/transport/server-entry.ts"), [
      "transport-imports-server: packages/client-mcp/src/transport/server-entry.ts -> packages/client/dist/server/index.js",
      "transport-reaches-server: packages/client-mcp/src/transport/server-entry.ts -> packages/client/dist/server/index.js",
    ]);
    assert.ok(of("packages/client-mcp/src/transport/host.ts").includes("transport-imports-server: packages/client-mcp/src/transport/host.ts -> packages/client-mcp/src/host.ts"));
    assert.ok(of("packages/client-mcp/src/transport/server-package.ts").includes("transport-imports-server: packages/client-mcp/src/transport/server-package.ts -> @procedures/server"));
  });

  it("an import of the scope @procedures names a package of the workspace (the shared rule)", () => {
    assert.ok(of("packages/client-mcp/src/transport/server-package.ts").includes("unknown-workspace-package: packages/client-mcp/src/transport/server-package.ts -> @procedures/server"));
  });

  it("a relative import does not leave its package, into src/ or into dist/", () => {
    assert.deepEqual(of("packages/lib-a/src/relative-src.ts"), [
      "deep-import-into-procedures-lib-b: packages/lib-a/src/relative-src.ts -> packages/lib-b/src/y.ts",
      "relative-import-out-of-procedures-lib-a: packages/lib-a/src/relative-src.ts -> packages/lib-b/src/y.ts",
    ]);
    assert.deepEqual(of("packages/lib-a/src/relative-dist.ts"), ["relative-import-out-of-procedures-lib-a: packages/lib-a/src/relative-dist.ts -> packages/lib-b/dist/index.js"]);
  });

  it("an import by name reaches only an entry of the exports map, with the conditions of an ESM import", () => {
    assert.deepEqual(of("packages/lib-a/src/name-src.ts"), ["not-a-declared-export: packages/lib-a/src/name-src.ts -> @procedures/lib-b/src/y.js"]);
    assert.deepEqual(of("packages/lib-a/src/not-exported.ts"), ["not-a-declared-export: packages/lib-a/src/not-exported.ts -> @procedures/lib-b/internal"]);
    assert.deepEqual(of("packages/lib-a/src/require-only.ts"), ["not-a-declared-export: packages/lib-a/src/require-only.ts -> @procedures/lib-b/cjs"]);
  });

  it("a held package is not an app: it is private only until its first publish", () => {
    assert.deepEqual(of("packages/lib-a/src/held-by-name.ts"), []);
  });

  it("no package imports an app, by name or by a relative path", () => {
    assert.deepEqual(of("packages/lib-a/src/app-by-name.ts"), ["import-of-the-app-procedures-site: packages/lib-a/src/app-by-name.ts -> packages/site/dist/index.js"]);
    assert.ok(of("packages/lib-a/src/app-relative.ts").includes("import-of-the-app-procedures-site: packages/lib-a/src/app-relative.ts -> packages/site/src/page.ts"));
  });

  it("only the shell package starts a program: by node:child_process or by child_process", () => {
    assert.deepEqual(of("packages/lib-a/src/starts-node.ts"), ["program-start-outside-shell: packages/lib-a/src/starts-node.ts -> child_process"]);
    assert.deepEqual(of("packages/lib-a/src/starts-bare.ts"), ["program-start-outside-shell: packages/lib-a/src/starts-bare.ts -> child_process"]);
  });

  it("a package with a bundle imports only the dev dependencies whose code is in its built files", () => {
    assert.deepEqual(of("packages/bundle/src/good.ts"), []);
    assert.deepEqual(of("packages/bundle/src/type-import.ts"), []);
    assert.deepEqual(of("packages/bundle/src/bad-package.ts"), [
      "run-time-import-of-a-dev-dependency-outside-its-bundle: packages/bundle/src/bad-package.ts -> node_modules/inside-too/index.js",
    ]);
    assert.deepEqual(of("packages/bundle/src/bad-workspace.ts"), [
      "run-time-import-of-a-dev-workspace-package-in-procedures-bundle-outside-its-bundle: packages/bundle/src/bad-workspace.ts -> packages/lib-c/dist/index.js",
    ]);
  });

  it("a module that is not in the bundle imports no dev dependency, also when the bundle has its code", () => {
    assert.deepEqual(of("packages/bundle/src/not-in-the-bundle.ts"), [
      "run-time-import-of-a-dev-dependency: packages/bundle/src/not-in-the-bundle.ts -> node_modules/inside/index.js",
      "run-time-import-of-a-dev-workspace-package-in-procedures-bundle: packages/bundle/src/not-in-the-bundle.ts -> packages/lib-b/dist/index.js",
    ]);
  });

  it("a package with no bundle imports no dev dependency", () => {
    assert.deepEqual(of("packages/no-bundle/src/good.ts"), ["run-time-import-of-a-dev-dependency: packages/no-bundle/src/good.ts -> node_modules/inside/index.js"]);
  });

  it("the good imports pass: shared helpers, imports inside a package, entries of the exports map, an app that imports a library, and the tests", () => {
    for (const file of [
      "packages/client/src/adapters/http/server/good.ts",
      "packages/client/src/adapters/websocket/server.test.ts",
      "packages/client/src/server/procedure-server.ts",
      "packages/client/src/index.ts",
      // The root entry of the client exports the server in dist/. The check does not follow dist/.
      "packages/client-mcp/src/transport/good.ts",
      "packages/lib-a/src/inside.ts",
      "packages/lib-a/src/by-name.ts",
      "packages/site/src/page.ts",
      // The shell package, an import of the types of child_process, and a test
      "packages/client-shell/src/command/spawn.ts",
      "packages/lib-a/src/start-types.ts",
      "packages/lib-a/src/start.test.ts",
    ]) {
      assert.deepEqual(of(file), [], file);
    }
  });
});

describe("the record of a bundle", () => {
  const manifest = { name: "@procedures/bundle", client: { bundle: "./dist/bundle.json" } };
  const record = { modules: ["src/index.ts"], packages: ["inside"] };
  /** This function reads the record of a package with a manifest and, when it is given, a record. */
  const read = (name: string, own: Readonly<Record<string, unknown>>, built?: Readonly<Record<string, unknown>>): unknown => {
    write({ [`records/${name}/package.json`]: own, ...(built === undefined ? {} : { [`records/${name}/dist/bundle.json`]: built }) });
    return readBundleRecord(join(root, "records", name));
  };

  it("comes from the build of a package that states its bundle", () => {
    assert.deepEqual(read("good", manifest, record), record);
    assert.equal(read("none", { name: "@procedures/none" }, record), undefined);
  });

  it("is an error when the build wrote none, or wrote no lists", () => {
    assert.throws(() => read("not-built", manifest), /its build wrote no such file/);
    assert.throws(() => read("empty", manifest, { modules: [], packages: ["inside"] }), /no list of modules/);
    assert.throws(() => read("no-path", { ...manifest, client: { bundle: true } }, record), /not the path of a record/);
  });

  it("is an error when npm installs a package together with the package", () => {
    const optional = { ...manifest, peerDependencies: { a: "1" }, peerDependenciesMeta: { a: { optional: true } } };
    assert.deepEqual(read("optional-peer", optional, record), record);
    assert.throws(() => read("dependency", { ...manifest, dependencies: { a: "1" } }, record), /dependencies\.a/);
    assert.throws(() => read("optional-dependency", { ...manifest, optionalDependencies: { a: "1" } }, record), /optionalDependencies\.a/);
    assert.throws(() => read("peer", { ...manifest, peerDependencies: { a: "1" } }, record), /peerDependencies\.a \(not optional\)/);
  });
});
