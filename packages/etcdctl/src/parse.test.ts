/** The parsers of `etcdctl`, with fixtures in the JSON format of etcd 3.6. */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import { EtcdctlOutputError, leaseId, parseEtcdJson, parseGet, parseLeaseGrant, parseVersionText } from "./parse.js";

const fixture = (name: string): string => readFileSync(new URL(`../test/fixtures/${name}`, import.meta.url), "utf8");

describe("the 64-bit ids", () => {
  it("keep all their digits", () => {
    expect(parseLeaseGrant(fixture("lease-grant.json"))).toEqual({ id: BigInt("7587861240000000123").toString(16), ttlSeconds: 60 });
    expect(parseEtcdJson(fixture("get.json"))["header"]).toMatchObject({ cluster_id: "14841639068965178418" });
  });

  it("keep each id of 64 bits", () => {
    fc.assert(
      fc.property(fc.bigInt({ min: 1n, max: 2n ** 64n - 1n }), (id) => {
        expect(leaseId(parseEtcdJson(`{"ID":${id}}`)["ID"])).toBe(id.toString(16));
      }),
      { seed: seedOf("etcdctl parse: ids"), numRuns: 200 }
    );
  });
});

describe("parseGet", () => {
  it("decodes the keys and values, and reads a key with no value", () => {
    expect(parseGet(fixture("get.json"), "utf8")).toEqual({
      revision: 7,
      count: 3,
      more: true,
      kvs: [
        { key: "jobs/a", value: "ready", createRevision: 5, modRevision: 7, version: 2, lease: BigInt("7587861240000000123").toString(16) },
        { key: "jobs/b", value: "", createRevision: 6, modRevision: 6, version: 1 },
      ],
    });
    expect(parseGet(fixture("get.json"), "base64").kvs[0]).toMatchObject({ key: "am9icy9h", value: "cmVhZHk=" });
  });

  it("reads a response with no key, and refuses another output", () => {
    expect(parseGet('{"header":{"revision":1}}', "utf8")).toEqual({ revision: 1, count: 0, more: false, kvs: [] });
    for (const text of ["", "[]", "{}", '{"header":{"revision":1},"kvs":[{}]}']) expect(() => parseGet(text, "utf8")).toThrow(EtcdctlOutputError);
  });
});

describe("parseVersionText", () => {
  it("reads the two versions", () => {
    expect(parseVersionText("etcdctl version: 3.6.15\nAPI version: 3.6\n")).toEqual({ version: "3.6.15", apiVersion: "3.6" });
    expect(parseVersionText("other")).toBeUndefined();
  });
});
