/**
 * The tests of the help text. Each test compares the whole text, so a lost line, a lost space or a lost word fails.
 */

import { describe, expect, it } from "vitest";
import type { GlobalFlag } from "./args.js";
import { extractSchemaFields, type CommandLike } from "./fields.js";
import { generateHelp, groupHelp, programHelp, rootHelp, validationMessage } from "./help.js";

const GLOBALS: readonly GlobalFlag[] = [
  { long: "json", short: "j", takesValue: false, description: "Print JSON" },
  { long: "format", takesValue: true, description: "The form of the output" },
  { long: "secret", takesValue: false, hidden: true, description: "Not for the help" },
];

const INPUT = {
  required: ["source", "files", "mode"],
  properties: {
    source: { type: "string", description: "The folder to read" },
    files: { type: "array", items: { type: "string" } },
    mode: { enum: ["fast", "slow"], description: "The mode" },
    dryRun: { type: "boolean", default: false },
    only: { type: "array", items: { type: "number" } },
    tags: { type: "array" },
    env: { type: "object", additionalProperties: { type: "string" } },
    config: { type: "object" },
    extra: {},
    limit: { type: "number", default: 5 },
  },
};

const lines = (...text: string[]): string => text.join("\n");

describe("the help of one command", () => {
  it("has the usage, the arguments, the options, the result and the global options", () => {
    const meta = {
      description: "Copy files",
      args: ["source", "files"],
      shorts: { mode: "m", raw: "r" },
      // The name "limit" is the flag of another field, so it is no name of "only"
      aliases: { only: ["just", "limit"] },
      separators: { only: "," },
    };
    const result = extractSchemaFields({ required: ["count"], properties: { count: { type: "number", description: "The files" }, note: { type: "string" } } });
    expect(generateHelp(["fs", "copy"], meta, INPUT, result, { name: "tool", globals: GLOBALS })).toBe(
      lines(
        "Usage: tool fs copy <source> <files...> [options]",
        "",
        "Copy files",
        "",
        "Arguments:",
        "  source (string) [required]",
        "      The folder to read",
        "  files (string[]) [required]",
        "",
        "Options:",
        "  -m, --mode <fast|slow> [required]",
        "        The mode",
        "  -r, --raw <json>",
        "      --dry-run (or --no-dry-run) (default: false)",
        '      --only, --just <number>... (repeat the flag, or put "," between the values, or give a JSON array)',
        "      --tags <json>... (repeat the flag, or give a JSON array)",
        "      --env <key=value>... (repeat the flag, or give a JSON object)",
        "      --config <json>",
        "      --extra <json>",
        "      --limit <number> (default: 5)",
        "",
        "Result:",
        "  count (number)",
        "        The files",
        "  note (string, optional)",
        "",
        "Global Options (before the command, or after it when the command has no flag of that name):",
        "  -j, --json         Print JSON",
        "      --format       The form of the output",
      ),
    );
  });

  it("has only the usage for a command with nothing else", () => {
    expect(generateHelp(["ping"], {}, undefined, [], { name: "tool" })).toBe("Usage: tool ping [options]\n");
    expect(generateHelp([], {}, undefined, [], { name: "tool", globals: [GLOBALS[2]!] })).toBe("Usage: tool [options]\n");
  });

  it("shows an argument that the schema does not have, and a list that is not the last argument", () => {
    const fields = extractSchemaFields(INPUT);
    expect(generateHelp(["a"], { args: ["files", "other"] }, fields.filter(({ name }) => name === "files"), [], { name: "tool" })).toBe(
      lines("Usage: tool a <files> <other> [options]", "", "Arguments:", "  files (string[]) [required]", "  other", ""),
    );
    // One text argument is no list
    expect(generateHelp(["a"], { args: ["source"] }, fields.slice(0, 1), [], { name: "tool" })).toContain("tool a <source> [options]");
  });

  it("shows a positional field with a short letter one time in the options", () => {
    const text = generateHelp(["a"], { args: ["source"], shorts: { source: "s" } }, extractSchemaFields(INPUT).slice(0, 1), [], { name: "tool" });
    expect(text.split("\n").slice(-3)).toEqual(["Options:", "  -s, --source <string> [required]", "        The folder to read"]);
  });
});

const COMMANDS: readonly CommandLike[] = [
  { path: ["fs", "read"], metadata: { description: "Read a file" } },
  { path: ["fs", "json", "read"], metadata: { description: "Read JSON" } },
  { path: ["fs", "json", "write"] },
  { path: ["ping"] },
];

describe("the help of a group", () => {
  it("has the commands of the group, then each group in it one time", () => {
    expect(groupHelp("tool", COMMANDS, ["fs"])).toEqual([
      "fs commands:\n",
      "  tool fs read  Read a file",
      "  tool fs json  json commands",
      "\nRun 'tool fs <command> --help' for more info.",
    ]);
    expect(groupHelp("tool", COMMANDS, ["fs", "json"])).toEqual([
      "fs json commands:\n",
      "  tool fs json read  Read JSON",
      "  tool fs json write  ",
      "\nRun 'tool fs json <command> --help' for more info.",
    ]);
  });

  it("is undefined for a path with no command in it", () => {
    expect(groupHelp("tool", COMMANDS, ["ping"])).toBeUndefined();
    expect(groupHelp("tool", COMMANDS, ["none"])).toBeUndefined();
  });
});

describe("the help of a program", () => {
  const list = [
    "Commands:\n",
    "  fs",
    "    tool fs read  Read a file",
    "    tool fs json read  Read JSON",
    "    tool fs json write  ",
    "",
    "  ping",
    "    tool ping  ",
    "",
  ];

  it("has the commands by their first word", () => {
    expect(rootHelp(COMMANDS, { name: "tool" })).toEqual(["tool\n", ...list, "Run 'tool <command> --help' for more information."]);
    expect(rootHelp([{ path: [] }], { name: "tool" })).toEqual(["tool\n", "Commands:\n", "  other", "    tool   ", "", "Run 'tool <command> --help' for more information."]);
  });

  it("has the title, the default command and the footer", () => {
    const options = { name: "tool", title: "The tool", footer: ["See the site"], defaultCommand: ["fs", "read"] };
    const text = ["The tool\n", ...list, "With no command, the program starts 'tool fs read'.", "Run 'tool <command> --help' for more information.", "See the site"];
    expect(rootHelp(COMMANDS, options)).toEqual(text);
    expect(programHelp(COMMANDS, options)).toEqual(text);
  });

  it("is the help of the command when the program has only the default command", () => {
    const only = COMMANDS.slice(0, 1);
    const help = "Usage: tool [options]\n\nRead a file\n";
    expect(programHelp(only, { name: "tool", defaultCommand: ["fs", "read"] })).toEqual(["tool\n", help]);
    expect(programHelp(only, { name: "tool", title: "T", footer: [], defaultCommand: ["fs", "read"] })).toEqual(["T\n", help]);
    expect(programHelp(only, { name: "tool", footer: ["F"], defaultCommand: ["fs", "read"] })).toEqual(["tool\n", help, "", "F"]);
    expect(programHelp(only, { name: "tool" })).toEqual(rootHelp(only, { name: "tool" }));
    expect(programHelp([{ path: ["a"] }], { name: "tool", defaultCommand: ["a"] })).toEqual(["tool\n", "Usage: tool [options]\n"]);
  });
});

describe("the message of a validation error", () => {
  it("has one line for each issue", () => {
    expect(validationMessage({ issues: [{ path: ["a", 0], message: "too long" }, { path: [] }, { message: "wrong" }] })).toBe("a.0: too long\n  input: invalid\n  input: wrong");
  });

  it("is the text of the error when there is no issue", () => {
    expect(validationMessage(new Error("broken"))).toBe("broken");
    expect(validationMessage(Object.assign(new Error("empty"), { issues: [] }))).toBe("empty");
    expect(validationMessage(Object.assign(new Error("text"), { issues: "abc" }))).toBe("text");
  });
});
