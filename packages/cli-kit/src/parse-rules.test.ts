/**
 * The rules of the parse, one test for each rule: each one is a promise to the person who types the
 * command line, so a change of one rule makes one test red.
 */

import { describe, expect, it } from "vitest";
import * as z from "zod";
import { parseCommandLine, type GlobalFlag } from "./args.js";
import type { CLIMeta, CommandLike } from "./fields.js";

const globals: readonly GlobalFlag[] = [
  { long: "events", short: "e", takesValue: true, repeatable: true, description: "The events" },
  { long: "port", takesValue: true, description: "The port" },
  { long: "json", takesValue: false, description: "JSON" },
];

function command(path: readonly string[], shape: z.ZodRawShape = {}, metadata: CLIMeta = {}): CommandLike {
  return { path, input: z.object(shape), metadata } as CommandLike;
}

/** This function gives the input of a command line of one command `run` with the given fields. */
function inputOf(shape: z.ZodRawShape, argv: readonly string[], metadata: CLIMeta = {}): Record<string, unknown> {
  const parsed = parseCommandLine(["run", ...argv], [command(["run"], shape, metadata)], { name: "tool", globals });
  expect(parsed.errors).toEqual([]);
  return parsed.input;
}

describe("a global flag", () => {
  it("collects its values when it is repeatable, and else keeps the last one", () => {
    // test-ports: the parser reads this port, and no server binds it
    const argv = ["--events", "a", "--port", "1", "run", "-e", "b", "--events=c", "--port", "2"];
    expect(parseCommandLine(argv, [command(["run"])], { name: "tool", globals }).globals).toEqual({ events: "a,b,c", port: "2" });
  });

  it("takes --flag=false", () => {
    expect(parseCommandLine(["run", "--json=false"], [command(["run"])], { name: "tool", globals }).globals).toEqual({ json: false });
  });
});

describe("a command that is also a group", () => {
  const commands = [command(["fs", "read"], { path: z.string() }, { args: ["path"] }), command(["fs", "read", "json"], { path: z.string() }, { args: ["path"] })];

  it("gives the longest path that names a command, and the next word is an argument", () => {
    const parse = (...argv: string[]) => {
      const { path, input, errors } = parseCommandLine(argv, commands, { name: "tool", globals });
      return { path, input, errors };
    };
    expect(parse("fs", "read", "json", "a.json")).toEqual({ path: ["fs", "read", "json"], input: { path: "a.json" }, errors: [] });
    expect(parse("fs", "read", "a.txt")).toEqual({ path: ["fs", "read"], input: { path: "a.txt" }, errors: [] });
  });
});

describe("a value", () => {
  it("can be a negative number, after a flag and as an argument", () => {
    const shape = { by: z.number(), to: z.number() };
    expect(inputOf(shape, ["--by", "-3", "-0.5"], { args: ["to"] })).toEqual({ by: -3, to: -0.5 });
  });

  it("can follow a short flag with no space, also after boolean letters", () => {
    const shape = { name: z.string(), loud: z.boolean(), count: z.number() };
    const shorts = { name: "n", loud: "l", count: "c" };
    expect(inputOf(shape, ["-nada", "-lc3"], { shorts })).toEqual({ name: "ada", loud: true, count: 3 });
  });

  it("stays text in a field of any type when it is too large for a number", () => {
    const shape = { id: z.unknown(), low: z.unknown(), small: z.unknown(), flag: z.unknown() };
    const argv = ["--id", "9007199254740993", "--low=-9007199254740993", "--small", "9007199254740991", "--flag", "true"];
    expect(inputOf(shape, argv)).toEqual({ id: "9007199254740993", low: "-9007199254740993", small: 9007199254740991, flag: true });
  });

  it("has the type of the field when the field also takes null", () => {
    const shape = { size: z.number().nullable(), loud: z.boolean().nullable(), names: z.array(z.string()).nullable() };
    expect(inputOf(shape, ["--size", "4", "--loud", "--names", "a"])).toEqual({ size: 4, loud: true, names: ["a"] });
  });

  it.each<[form: string, field: (type: string) => object]>([
    ["a union with null", (type) => ({ anyOf: [{ type }, { type: "null" }] })],
    ["a list of types with null", (type) => ({ type: [type, "null"] })],
  ])("has the type of the field in a JSON Schema with %s", (_form, field) => {
    // A boolean flag takes no value, so the next word stays an argument
    const input = { type: "object", properties: { loud: field("boolean"), name: field("string") } };
    const described = { path: ["run"], input, metadata: { args: ["name"] } } as unknown as CommandLike;
    const parsed = parseCommandLine(["run", "--loud", "12"], [described], { name: "tool", globals });
    expect(parsed).toMatchObject({ errors: [], input: { loud: true, name: "12" } });
  });
});

describe("a repeated flag", () => {
  it("adds its items to a list", () => {
    expect(inputOf({ tag: z.array(z.string()) }, ["--tag", "a", "--tag=b"])).toEqual({ tag: ["a", "b"] });
  });

  it("merges the keys of a record, and the last value of a key stays", () => {
    const argv = ["--env", "A=1", "--env", "B=x=y", "--env", "A=2"];
    expect(inputOf({ env: z.record(z.string(), z.string()) }, argv)).toEqual({ env: { A: "2", B: "x=y" } });
  });

  it("keeps the last value of any other field", () => {
    expect(inputOf({ name: z.string() }, ["--name", "a", "--name", "b"])).toEqual({ name: "b" });
  });
});
