import * as home from "@mark1russell7/optional";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { describe, expect, it } from "vitest";
import { optionalManifest, optionalModule } from "./module.js";

const registry = createRegistry(optionalModule);
const call = async <T>(name: string, input: unknown): Promise<T> =>
  (await outputValue(await invokePath(["optional", name], input, { registry }), ["optional", name])) as T;

describe("@procedures/optional", () => {
  it("gives the same value as the function of the home", async () => {
    expect(await call("some", { value: 3 })).toEqual(home.some(3));
    expect(await call("fromNullable", { value: 1500 })).toEqual(home.fromNullable(1500));
    expect(await call("fromNullable", { value: null })).toEqual(home.fromNullable(null));
    expect(await call("getOr", { o: home.none, fallback: "unknown" })).toBe("unknown");
    expect(await call("isSome", { o: home.some("a") })).toBe(true);
    expect(await call("ok", { value: 1 })).toEqual(home.ok(1));
  });

  it("gives a function parameter as a sub-program: one call of a procedure", async () => {
    const f = { $proc: ["optional", "some"], input: { value: { $ref: "v" } }, $when: "$never" };
    expect(await call("flatMap", { o: home.some(3), f })).toEqual(home.flatMap(home.some(3), (v) => home.some(v)));
    expect(await call("flatMap", { o: home.none, f })).toEqual(home.none);
  });

  it("keeps a value with a predicate as a sub-program", async () => {
    const p = { $proc: ["optional", "isSome"], input: { o: { $ref: "v" } }, $when: "$never" };
    for (const inner of [home.some(1), home.none]) {
      expect(await call("filter", { o: home.some(inner), p })).toEqual(home.filter(home.some(inner), (v) => home.isSome(v)));
    }
  });

  it("gives the value or the error of a sub-program, and the error is a record", async () => {
    const f = (value: unknown) => ({ $proc: ["optional", "unwrap"], input: { o: { $literal: value } }, $when: "$never" });
    expect(await call("tryCatch", { f: f(home.some(3)) })).toEqual(home.ok(3));
    const failed = await call<{ tag: string; error: Record<string, unknown> }>("tryCatch", { f: f(null) });
    expect(failed.tag).toBe("err");
    expect(failed.error).toMatchObject({ name: expect.any(String), message: expect.any(String) });
    expect(failed.error).not.toHaveProperty("stack");
  });

  it("exempts only the function of a promise", () => {
    expect(optionalManifest.exempt.map((exemption) => [exemption.name, exemption.reason])).toEqual([["tryCatchAsync", "overload"]]);
  });

  it("has a procedure with no effect for each function of the home", () => {
    expect(optionalManifest.procedures).toHaveLength(22);
    for (const procedure of optionalManifest.procedures) expect(procedure.effects).toEqual({ reads: [], writes: [] });
  });
});
