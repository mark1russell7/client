/**
 * The tests of the procedures of the other entries of `@mark1russell7/rigor-testkit`. Each procedure gives the value
 * of the function of its entry. The effects are pinned, because a type does not tell them. No test starts a program:
 * a test of the manifest holds the effects of the two procedures that start one.
 */

import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import * as behavior from "@mark1russell7/rigor-testkit/behavior";
import * as http from "@mark1russell7/rigor-testkit/http";
import * as processStarts from "@mark1russell7/rigor-testkit/process-starts";
import * as rigs from "@mark1russell7/rigor-testkit/rigs";
import * as testPlan from "@mark1russell7/rigor-testkit/test-plan";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import decisions from "../wraps.entries.json" with { type: "json" };
import { testkitEntryManifests, testkitManifest, testkitModule } from "./module.js";

const HOME = "@mark1russell7/rigor-testkit";
const registry = createRegistry(testkitModule);
const call = async <T>(entry: string, name: string, input: unknown): Promise<T> =>
  (await outputValue(await invokePath(["testkit", entry, name], input, { registry }), ["testkit", entry, name])) as T;

/** The value of a function of the home, as a call over HTTP gives it: through JSON, with `null` for `undefined`. */
const asJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value ?? null)) as unknown;

describe("the procedures of the entries", () => {
  it("have a procedure or an exemption for each function of each entry", async () => {
    for (const [entry, manifest] of Object.entries(testkitEntryManifests)) {
      const home = (await import(`${HOME}/${entry}`)) as Record<string, unknown>;
      const classes = new Set<string>(manifest.others.classes);
      const functions = Object.keys(home).filter((name) => typeof home[name] === "function" && !classes.has(name)).sort();
      expect([...manifest.procedures, ...manifest.exempt].map(({ name }) => name).sort(), entry).toEqual(functions);
      for (const { path, name } of manifest.procedures) expect(registry.get([...path]), `${entry} ${name}`).toBeDefined();
    }
  });

  it("cover each entry of the home, with a manifest or a decision", () => {
    const decided = Object.entries(decisions.homes[HOME]);
    expect(decided.length + Object.keys(testkitEntryManifests).length).toBe(31);
    for (const [entry, { kind }] of decided) expect(["callback", "object-output"], entry).toContain(kind);
  });

  it("are in the module one time each", () => {
    const paths = testkitModule.procedures.map(({ path }) => path.join("."));
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths).toHaveLength(Object.values(testkitEntryManifests).reduce((sum, { procedures }) => sum + procedures.length, testkitManifest.procedures.length));
  });

  it("leave out the function whose result holds private keys", () => {
    expect(registry.get(["testkit", "tls", "checkTestCertificateOptions"])).toBeDefined();
    expect(registry.get(["testkit", "tls", "testCertificates"])).toBeUndefined();
  });

  it("declare each effect on the host", () => {
    const effects = Object.values(testkitEntryManifests)
      .flatMap(({ procedures }) => procedures.map((procedure) => [procedure.path.slice(1).join("."), procedure.effects?.reads?.join(" ") ?? "", procedure.effects?.writes?.join(" ") ?? ""]))
      .filter(([, reads, writes]) => reads !== "" || writes !== "");
    expect(effects).toEqual([
      ["stop.countStops", "fs env", "process fs"],
      ["stop.runToStop", "fs env clock", "process fs"],
      ["testInputs.writeTestInputs", "process", "fs"],
    ]);
  });
});

describe("the values of the procedures", () => {
  it("are the values of the functions of the home", async () => {
    expect(await call("http", "webSocketAccept", { key: "dGhlIHNhbXBsZSBub25jZQ==" })).toBe("s3pPLMBiTxaQ9kYGzzhZRbK+xOo=");
    const options = { routes: [] };
    expect(await call("http", "checkScriptedServer", { options })).toEqual(http.checkScriptedServer(options));
    expect(await call("child", "portOfText", { text: '{"port":81}' })).toBe(81);
    expect(await call("child", "portOfText", { text: '{"po' })).toBeNull();
    expect(await call("testPlan", "parseShard", { text: "2/8" })).toEqual(asJson(testPlan.parseShard("2/8")));
    expect(await call("rigs", "passesPathFilter", { file: "docs/a.md", paths: ["**", "!docs/**"], ignore: [] })).toBe(false);
  });

  it("are the values of the home for generated inputs", async () => {
    const counts = fc.uniqueArray(fc.tuple(fc.constantFrom("git", "git-status", "node", "sh"), fc.nat({ max: 50 })), { selector: ([name]) => name });
    await fc.assert(
      fc.asyncProperty(fc.jsonValue(), counts, fc.nat({ max: 500 }), fc.integer({ min: 1, max: 20 }), fc.string(), async (value, rows, count, step, line) => {
        expect(await call("behavior", "behaviorForm", { value })).toBe(behavior.behaviorForm(value));
        expect(await call("processStarts", "startsIn", { counts: rows, name: "git" })).toBe(processStarts.startsIn(new Map(rows), "git"));
        expect(await call("processStarts", "budgetOf", { count, step })).toBe(processStarts.budgetOf(count, step));
        expect(await call("processStarts", "lineCommandName", { line })).toBe(processStarts.lineCommandName(line));
        expect(await call("rigs", "passesPathFilter", { file: line, paths: ["src/**"], ignore: ["src/a*"] })).toBe(rigs.passesPathFilter(line, ["src/**"], ["src/a*"]));
      }),
      { seed: seedOf("testkit entries: generated inputs"), numRuns: 100 },
    );
  });

  it("refuse an input that does not match the schema", async () => {
    await expect(call("processStarts", "budgetOf", { count: "1" })).rejects.toThrow();
  });
});
