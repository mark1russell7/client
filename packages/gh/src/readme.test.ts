/**
 * The README against the code: the table of the procedures and their effects, the values of each entry, the headings,
 * and the examples that run.
 */

import { readFileSync } from "node:fs";
import * as childProcess from "node:child_process";
import { describe, expect, it } from "vitest";
import * as client from "@procedures/client";
import { fakeShell } from "@procedures/shell/testing";
import { ghModule } from "./module.js";
import * as states from "./states.js";

const text = (name: string): string => readFileSync(new URL(`../${name}`, import.meta.url), "utf8").replaceAll("\r\n", "\n");
const README = text("README.md");
const manifest = JSON.parse(text("package.json")) as { exports: Record<string, { import: string }> };

/** This function gives the text of the README from a heading to the next heading of the same level or a higher one. */
function sectionOf(heading: string): string {
  const start = README.indexOf(`\n${heading}\n`);
  expect(start, heading).toBeGreaterThan(-1);
  const rest = README.slice(start + heading.length + 1);
  const end = rest.search(new RegExp(`^#{1,${String(heading.indexOf(" "))}} `, "m"));
  return end === -1 ? rest : rest.slice(0, end);
}

/** This function gives the effects of a procedure as the table writes them. A write with no word about it is destructive. */
function effectText(procedure: client.AnyProcedure): string {
  const { reads = [], writes = [], destructive } = client.effectsOf(procedure) ?? {};
  const named = (verb: string, list: readonly string[]) => (list.length === 1 && list[0] === "network" ? verb : `${verb} ${list.map((each) => `\`${each}\``).join(", ")}`);
  if (writes.length > 0) return `${named("writes", writes)}${destructive === false ? "" : ", destructive"}`;
  return reads.length === 0 ? "none" : named("reads", reads);
}

const AsyncFunction = (async () => undefined).constructor as new (...args: string[]) => (...values: unknown[]) => Promise<unknown>;

/** This function runs the first example of a section. Each import takes its names from `modules`, and the function gives `result`. */
async function runExample(heading: string, modules: Record<string, unknown>, result: string, globals: Record<string, unknown> = {}): Promise<unknown> {
  const [, code = ""] = /```typescript\n([^]*?)```/.exec(sectionOf(heading)) ?? [];
  const body = code.replace(/^import (\{[^}]*\}) from ("[^"]+");$/gm, "const $1 = modules[$2];");
  expect(body).not.toMatch(/^import /m);
  return new AsyncFunction("modules", ...Object.keys(globals), `${body}\nreturn ${result};`)(modules, ...Object.values(globals));
}

describe("the README", () => {
  it("has one row for each procedure, with its effects", () => {
    const rows = [...sectionOf("## The procedures").matchAll(/^\| `(gh\.[\w.-]+)` \| .* \| ([^|]+) \|$/gm)].map((row) => `${row[1]!}: ${row[2]!}`);
    expect(rows.sort()).toEqual(ghModule.procedures.map((procedure) => `${client.pathToKey(procedure.path)}: ${effectText(procedure)}`).sort());
  });

  it("names the procedures that do not run gh", () => {
    const none = ghModule.procedures.filter((procedure) => (procedure.metadata as { calls?: string[] }).calls === undefined).map((procedure) => client.pathToKey(procedure.path));
    const [sentence = ""] = /^Six procedures do not run `gh`: .*$/m.exec(README) ?? [];
    expect([...sentence.matchAll(/`(gh\.[\w.-]+)`/g)].map((match) => match[1]).sort()).toEqual(none.sort());
    expect(none).toHaveLength(6);
  });

  it("has an empty line before each heading", () => {
    const lines = README.replace(/```[^]*?```/g, "code").split("\n");
    expect(lines.filter((line, at) => /^#{2,6} /.test(line) && lines[at - 1] !== "")).toEqual([]);
  });

  it("names each value of each entry, and no other one", async () => {
    const values = new Map<string, string[]>();
    for (const [entry, { import: file }] of Object.entries(manifest.exports)) {
      if (entry === "./register") continue;
      const module = (await import(new URL(file.replace("./dist/", "./").replace(/\.js$/, ".ts"), import.meta.url).href)) as Record<string, unknown>;
      values.set(entry, Object.keys(module).filter((name) => name !== "default"));
    }
    // The root has the values of many entries. Its row names only the values that no other entry has
    const others = new Set([...values].filter(([entry]) => entry !== ".").flatMap(([, names]) => names));
    values.set(".", values.get(".")!.filter((name) => !others.has(name)));
    const section = sectionOf("### The values of each entry");
    const rows = Object.fromEntries([...section.matchAll(/^\| `@procedures\/gh([^`]*)` \| (.*) \|$/gm)].map((row) => [`.${row[1]!}`, [...row[2]!.matchAll(/`(\w+)`/g)].map((name) => name[1]!)]));
    expect(rows).toEqual(Object.fromEntries([...values].map(([entry, names]) => [entry, names.sort()])));
  });

  it("has a use example that runs as it stands", async () => {
    const shell = fakeShell(() => ({ stdout: '[{"databaseId":7}]' }));
    const modules = { "@procedures/client": client, "@procedures/gh/module": { ghModule }, "@procedures/shell/module": { shellModule: shell.module } };
    expect(await runExample("## Use", modules, "items")).toEqual([{ databaseId: 7 }]);
    expect(shell.calls[0]!.args).toEqual(expect.arrayContaining(["run", "list", "--repo", "owner/name", "--status", "failure"]));
  });

  it("has an example for the states that keeps the batch when GitHub does not know one pull request", async () => {
    // gh ends with 1 for an answer with errors, and it prints the answer
    const answer = { data: { r0: { p0: { state: "OPEN" }, p1: null } }, errors: [{ type: "NOT_FOUND", path: ["r0", "p1"] }] };
    const run = () => ({ status: 1, stdout: JSON.stringify(answer), stderr: "gh: Could not resolve to a PullRequest" });
    const execFileSync = (): never => {
      throw Object.assign(new Error("Command failed: gh"), run());
    };
    const pulls = [{ repo: "o/a", number: 1 }, { repo: "o/a", number: 2 }];
    const modules = { "node:child_process": { ...childProcess, spawnSync: run, execFileSync }, "@procedures/gh/states": states };
    const got = (await runExample("### The states of many pull requests, files and commits", modules, "states", { pulls })) as Map<string, string>;
    expect([...got.values()]).toEqual(["open", "missing"]);
  });
});
