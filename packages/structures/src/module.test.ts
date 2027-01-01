/** The operations of a finite set of names: each procedure gives the result of the library, and refuses a wrong input. */

import { choice } from "@mark1russell7/structures/catalog";
import { describe, expect, it } from "vitest";
import { Client, createRegistry, LocalTransport, pathToMethod } from "@procedures/client";
import { structuresModule } from "./module.js";

const client = new Client({ transport: new LocalTransport({ registry: createRegistry(structuresModule) }) });
const call = (name: string, input: unknown): Promise<unknown> => client.call(pathToMethod(["structures", "choice", name]), input);

const names = ["small", "medium", "large"];
const size = choice("size", names);

describe("structures.choice", () => {
  it("gives the names in their order, the first and the last", async () => {
    expect(await call("describe", { names })).toEqual({ elements: names, bottom: "small", top: "large" });
  });

  it("gives the order, the meet and the join of the library for each pair of names", async () => {
    for (const a of names) {
      for (const b of names) {
        expect(await call("leq", { names, a, b })).toBe(size.leq.apply(a, b));
        expect(await call("meet", { names, a, b })).toBe(size.meet.op.apply(a, b));
        expect(await call("join", { names, a, b })).toBe(size.join.op.apply(a, b));
      }
    }
    expect(await call("leq", { names, a: "large", b: "small" })).toBe(false);
    expect(await call("meet", { names, a: "large", b: "small" })).toBe("small");
    expect(await call("join", { names, a: "large", b: "small" })).toBe("large");
  });

  it("steps to the next name and to the name before, and gives null at each end", async () => {
    expect(await Promise.all(names.map((value) => call("next", { names, value })))).toEqual(["medium", "large", null]);
    expect(await Promise.all(names.map((value) => call("previous", { names, value })))).toEqual([null, "small", "medium"]);
  });

  it("writes a name, and reads a JSON value as a name or gives the reason", async () => {
    expect(await call("encode", { names, value: "medium" })).toBe("medium");
    expect(await call("decode", { names, value: "medium" })).toEqual({ tag: "ok", value: "medium" });
    expect(await call("decode", { names, value: 2 })).toEqual({ tag: "err", error: expect.stringContaining("small, medium, large") });
  });

  it("tells whether a value of any type is a name", async () => {
    expect(await call("contains", { names, value: "small" })).toBe(true);
    for (const value of ["Small", "", "__proto__", 0, null, true, ["small"]]) expect(await call("contains", { names, value })).toBe(false);
  });

  it("refuses a list that is not a set, and a name that is not in the list, before the function starts", async () => {
    await expect(call("describe", { names: [] })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(call("describe", { names: ["a", "b", "a"] })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(call("next", { names, value: "huge" })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(call("leq", { names, a: "small", b: "huge" })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(call("next", { names: ["a", "a"], value: "b" })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });
});
