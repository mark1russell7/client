// The tests of scripts/check-identity-peers.ts (roadmap CLI-117). Start them with:
// node --test scripts/check-identity-peers.test.ts

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { identityPeerProblems, identityUses, serviceCopyProblems, serviceNames, serviceUses, withoutComments, type IdentityPackage } from "./check-identity-peers.ts";

const SERVICE = "@mark1russell7/service";

/** This function gives a package as the check reads it. */
const pkg = (name: string, manifest: Record<string, unknown>, dts: string[], report: string): IdentityPackage => ({ name, manifest: { name, ...manifest }, dts, report });

describe("serviceNames", () => {
  it("reads the named imports of service and its subpaths, with type marks and aliases", () => {
    const dts = [
      'import type { Lifecycle, Operation } from "@mark1russell7/service";',
      'import { type Profile } from "@mark1russell7/service";',
      'import { type HttpKnobs, type MountStage as Stage } from "@mark1russell7/service/http";',
      'import type { Other } from "@mark1russell7/service-extra";',
      'import type { Clock } from "@procedures/client";',
    ].join("\n");
    assert.deepEqual(serviceNames(dts), [
      { original: "Lifecycle", local: "Lifecycle" },
      { original: "Operation", local: "Operation" },
      { original: "Profile", local: "Profile" },
      { original: "HttpKnobs", local: "HttpKnobs" },
      { original: "MountStage", local: "Stage" },
    ]);
  });

  it("reads a re-export, an import over more than one line, and an inline import type", () => {
    const dts = [
      'export type { ServiceBuilder } from "@mark1russell7/service";',
      "import type {",
      "  TransportImpl,",
      "  Check,",
      '} from "@mark1russell7/service";',
      'export declare function host(): import("@mark1russell7/service").Lifecycle;',
    ].join("\n");
    assert.deepEqual(
      serviceNames(dts).map((name) => name.original),
      ["ServiceBuilder", "TransportImpl", "Check", "Lifecycle"],
    );
  });

  it("does not read a name that only a comment holds", () => {
    const dts = ['/** The listener is an `httpTransport` of `@mark1russell7/service/http`.', ' * import type { Lifecycle } from "@mark1russell7/service";', " */", '// import { ServiceBuilder } from "@mark1russell7/service";', "export declare const x: number;"].join("\n");
    assert.deepEqual(serviceNames(dts), []);
    assert.equal(withoutComments('const url = "https://example.org"; // a note'), 'const url = "https://example.org"; ');
  });
});

describe("identityUses", () => {
  it("counts an identity type only when the API report holds its local name as a word", () => {
    const dts = ['import type { Lifecycle, Clock } from "@mark1russell7/service";', 'import type { ServiceBuilder as Builder } from "@mark1russell7/service";'];
    assert.deepEqual(identityUses(dts, "readonly life: () => Lifecycle | null;\nreadonly svc: Builder;"), ["Lifecycle", "ServiceBuilder"]);
    // A name that only an internal file uses is not in the report
    assert.deepEqual(identityUses(dts, "readonly clock: Clock;"), []);
    // A longer name that holds the name is not the name
    assert.deepEqual(identityUses(dts, "readonly life: LifecycleState;"), []);
  });

  it("reads the list of identity types that it gets", () => {
    const dts = ['import type { Clock } from "@mark1russell7/service/clock";'];
    assert.deepEqual(identityUses(dts, "readonly clock: Clock;", ["Clock"]), ["Clock"]);
  });
});

describe("identityPeerProblems", () => {
  const passes = ['import type { Lifecycle } from "@mark1russell7/service";'];
  const report = "readonly life: Lifecycle;";

  it("passes a package with service as a peer, and a package that passes only plain shapes", () => {
    assert.deepEqual(
      identityPeerProblems([
        pkg("@procedures/peer", { peerDependencies: { [SERVICE]: "^0.6.0" }, devDependencies: { [SERVICE]: "^0.6.0" } }, passes, report),
        pkg("@procedures/client", { dependencies: { [SERVICE]: "^0.6.0" } }, ['import type { Clock } from "@mark1russell7/service/clock";'], "readonly clock: Clock;"),
      ]),
      [],
    );
  });

  it("refuses a package that passes an identity value with service only as a plain dependency", () => {
    const problems = identityPeerProblems([pkg("@procedures/server", { dependencies: { [SERVICE]: "^0.6.0" } }, passes, report)]);
    assert.equal(problems.length, 2);
    assert.match(problems[0] ?? "", /^@procedures\/server: its public API passes Lifecycle of @mark1russell7\/service, so .* peerDependencies$/);
    assert.match(problems[1] ?? "", /is in dependencies and must be only in peerDependencies/);
  });

  it("refuses a package with service both as a dependency and as a peer", () => {
    const problems = identityPeerProblems([pkg("@procedures/server", { dependencies: { [SERVICE]: "^0.6.0" }, peerDependencies: { [SERVICE]: "^0.6.0" } }, passes, report)]);
    assert.deepEqual(problems.length, 1);
    assert.match(problems[0] ?? "", /is in dependencies/);
  });
});

describe("serviceCopyProblems", () => {
  /** This function gives a lockfile with two workspace packages, one npm package and the crawler, each with its copy of service. */
  const lock = (first: string, second: string, npm: string, crawler: string): string => `lockfileVersion: '9.0'

importers:

  packages/client:
    dependencies:
      '@mark1russell7/service':
        specifier: ^0.15.1
        version: ${first}
      zod:
        specifier: ^4.0.0
        version: 4.6.7

  packages/server:
    devDependencies:
      '@mark1russell7/service':
        specifier: ^0.15.1
        version: ${second}

packages:

  '@mark1russell7/service@0.15.1':
    resolution: {integrity: sha512-x}

snapshots:

  '@mark1russell7/otel-sink@0.1.0(zod@4.6.7)':
    dependencies:
      '@mark1russell7/service': ${npm}

  polite-crawler@0.8.5(zod@4.6.7):
    dependencies:
      '@mark1russell7/service': ${crawler}
`;

  it("reads each use, and passes one copy with the crawler on its own copy", () => {
    const text = lock("0.15.1(zod@4.6.7)", "0.15.1(zod@4.6.7)", "0.15.1(zod@4.6.7)", "0.8.20(zod@4.6.7)");
    assert.deepEqual(serviceUses(text).map(({ by }) => by), ["packages/client", "packages/server", "@mark1russell7/otel-sink@0.1.0(zod@4.6.7)", "polite-crawler@0.8.5(zod@4.6.7)"]);
    assert.deepEqual(serviceCopyProblems(text), []);
  });

  it("passes the conventions check with its own copy, and refuses the same copy in another package", () => {
    const text = (name: string): string => lock("0.15.8", "0.15.8", "0.15.8", "0.8.20") + `\n  '${name}@1.0.0(zod@4.6.7)':\n    dependencies:\n      '@mark1russell7/service': 0.13.9\n`;
    assert.deepEqual(serviceCopyProblems(text("@mark1russell7/conventions")), []);
    assert.match(serviceCopyProblems(text("@mark1russell7/conventions-other"))[0] ?? "", /2 copies/);
  });

  it("refuses a second version, in the workspace or in a package of npm", () => {
    assert.match(serviceCopyProblems(lock("0.13.9", "0.15.1", "0.15.1", "0.8.20"))[0] ?? "", /2 copies[^]*0\.13\.9: packages\/client/);
    assert.match(serviceCopyProblems(lock("0.15.1", "0.15.1", "0.13.9", "0.8.20"))[0] ?? "", /2 copies[^]*0\.13\.9: @mark1russell7\/otel-sink/);
  });

  it("refuses one version with two sets of peers, and a lockfile with no use", () => {
    assert.equal(serviceCopyProblems(lock("0.15.1(zod@4.6.7)", "0.15.1", "0.15.1", "0.8.20")).length, 1);
    assert.match(serviceCopyProblems("importers:\n")[0] ?? "", /no use/);
  });
});
