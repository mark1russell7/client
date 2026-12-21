/**
 * The procedures of `@procedures/cli-kit` through a registry and a client: `cli.parse`,
 * `cli.help` and `cli.argv` over commands that are JSON Schema descriptions, as a caller in any
 * language sends them. The telemetry test holds the span of each call, and holds that no span
 * gets a word of the command line.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import type { ReadableSpan } from "@opentelemetry/sdk-trace";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, PURE_EFFECTS, pathToMethod, type ProcedureRegistry } from "@procedures/client";
import { cliKitModule, registerCliKitProcedures } from "./module.js";
import type { CliArgvOutput, CliHelpOutput, CliParseOutput, CommandDescription } from "./types.js";

const registry: ProcedureRegistry = createRegistry(cliKitModule);

async function call<T>(key: string, input: unknown): Promise<T> {
  const path = key.split(".");
  return outputValue(await invokePath<T>(path, input, { registry }), path);
}

/** A command as JSON: the JSON Schema of its input and its metadata. */
const libNew: CommandDescription = {
  path: ["lib", "new"],
  input: {
    type: "object",
    properties: {
      name: { type: "string", description: "The name of the package" },
      preset: { type: "string", enum: ["lib", "app"] },
      dryRun: { type: "boolean" },
      count: { type: "number" },
      files: { type: "array", items: { type: "string" } },
    },
    required: ["name"],
  },
  output: { type: "object", properties: { created: { type: "boolean", description: "The package is new" } } },
  metadata: { description: "Make a package", args: ["name", "files"], shorts: { dryRun: "n" } },
};
const libList: CommandDescription = { path: ["lib", "list"], input: { type: "object", properties: {} }, metadata: { description: "List the packages" } };
const commands = [libNew, libList];

describe("the module", () => {
  it("has the three procedures, each pure", () => {
    expect(cliKitModule.procedures.map((procedure) => procedure.path.join("."))).toEqual(["cli.parse", "cli.help", "cli.argv"]);
    for (const procedure of cliKitModule.procedures) {
      expect((procedure.metadata as { effects?: unknown }).effects, procedure.path.join(".")).toBe(PURE_EFFECTS);
    }
    const global = createRegistry();
    registerCliKitProcedures(global);
    expect(global.get(["cli", "argv"])).toBeDefined();
  });
});

describe("cli.parse", () => {
  it("gives the path, the input and the global flags", async () => {
    const out = await call<CliParseOutput>("cli.parse", { argv: ["lib", "new", "my-package", "a", "b", "--count=3", "-n", "--format", "json"], commands });
    expect(out).toEqual({
      path: ["lib", "new"],
      found: true,
      input: { name: "my-package", files: ["a", "b"], count: 3, dryRun: true },
      globals: { format: "json" },
      extraArguments: [],
      errors: [],
      problems: [],
    });
  });

  it("reads no file: a text that starts with @ stays a text", async () => {
    const out = await call<CliParseOutput>("cli.parse", { argv: ["lib", "new", "@secrets.env"], commands });
    expect(out.input).toEqual({ name: "@secrets.env" });
  });

  it("gives found false and the path of a group", async () => {
    const out = await call<CliParseOutput>("cli.parse", { argv: ["lib"], commands });
    expect([out.found, out.path]).toEqual([false, ["lib"]]);
  });

  it("gives an error for a bad value", async () => {
    const out = await call<CliParseOutput>("cli.parse", { argv: ["lib", "new", "x", "--count=many"], commands });
    expect(out.errors.length).toBeGreaterThan(0);
  });

  it("gives a global flag of the input", async () => {
    const out = await call<CliParseOutput>("cli.parse", {
      argv: ["lib", "list", "--profile", "work"],
      commands,
      globals: [{ long: "profile", takesValue: true, description: "The profile" }],
    });
    expect(out.globals).toEqual({ profile: "work" });
  });
});

describe("cli.help", () => {
  it("gives the help of the program with its title and its commands", async () => {
    const out = await call<CliHelpOutput>("cli.help", { name: "kit", version: "1.0.0", description: "A kit", commands });
    expect(out.kind).toBe("program");
    expect(out.text).toContain("kit v1.0.0 - A kit");
    expect(out.text).toContain("Make a package");
  });

  it("gives the help of a group", async () => {
    const out = await call<CliHelpOutput>("cli.help", { name: "kit", commands, path: ["lib"] });
    expect(out.kind).toBe("group");
    expect(out.text).toContain("lib commands");
  });

  it("gives the help of a command with its fields and its result", async () => {
    const out = await call<CliHelpOutput>("cli.help", { name: "kit", commands, path: ["lib", "new"] });
    expect(out.kind).toBe("command");
    expect(out.text).toContain("Make a package");
    expect(out.text).toContain("--dry-run");
    expect(out.text).toContain("The name of the package");
    expect(out.text).toContain("The package is new");
  });

  it("fails for an unknown path", async () => {
    await expect(call("cli.help", { name: "kit", commands, path: ["nope"] })).rejects.toThrow(/Unknown command: kit nope/);
  });
});

describe("cli.argv", () => {
  it("gives a command line that cli.parse gives back as the same input", async () => {
    const input = { name: "-odd", preset: "app", dryRun: false, count: -0, files: ["@a", "--b"] };
    const { argv } = await call<CliArgvOutput>("cli.argv", { command: libNew, input, readsFiles: false });
    const parsed = await call<CliParseOutput>("cli.parse", { argv, commands });
    expect(parsed.errors).toEqual([]);
    expect(parsed.input).toEqual(input);
    expect(Object.is((parsed.input as { count: number }).count, -0)).toBe(true);
  });

  it("fails for a field that the command does not declare", async () => {
    await expect(call("cli.argv", { command: libNew, input: { name: "x", other: 1 } })).rejects.toThrow(/other/);
  });
});

describe("the telemetry of a call", () => {
  /** A word of the command line. No span may hold it. */
  const SECRET = "s3cr3t-fixture";
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;

  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    unregister = capture.register();
  });

  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });

  it("gives one client span for each call, with the RPC attributes and no word of the command line", async () => {
    const client = new Client({ transport: new LocalTransport({ registry }) });
    const out = await client.call<unknown, CliParseOutput>(pathToMethod(["cli", "parse"]), { argv: ["lib", "new", `--preset=${SECRET}`], commands });
    expect(out.path).toEqual(["lib", "new"]);

    const spans: ReadableSpan[] = (await capture.spans()).filter((span) => span.instrumentationScope.name === "@procedures/client");
    const parse = spans.filter((span) => span.name === "cli.parse" && span.kind === SpanKind.CLIENT);
    expect(parse).toHaveLength(1);
    expect(parse[0]?.attributes["rpc.method"]).toBe("cli.parse");
    expect(parse[0]?.attributes["rpc.system.name"]).toBe("procedures");
    for (const span of await capture.spans()) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    }
  });
});
