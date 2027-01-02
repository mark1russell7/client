/**
 * The README agrees with the code: its option tables have each option of the types, its example of
 * a host under the runner runs, and each deprecated name says when it goes away.
 */

import { readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { createRegistry, seconds } from "@procedures/client";
import { localDev, service, type Lifecycle, type RunOptions } from "@mark1russell7/service";
import { httpTransport, type HttpTransport } from "@mark1russell7/service/http";
import { fakeProcess } from "@mark1russell7/service/testing";
import { describe, expect, it } from "vitest";
import { createMcpHost } from "./host.js";

const src = import.meta.dirname;
const readme = readFileSync(join(src, "..", "README.md"), "utf8");

/** The names of the own fields of an interface. */
function fieldsOf(file: string, name: string): string[] {
  const text = readFileSync(join(src, file), "utf8");
  const start = text.indexOf(`export interface ${name} `);
  expect(start, name).toBeGreaterThan(-1);
  return [...text.slice(start, text.indexOf("\n}", start)).matchAll(/^ {2}(?:readonly )?(\w+)\??:/gm)].map((match) => match[1]!);
}

/** The names in the first column of the first table after a text of the README. */
function rowsAfter(text: string): string[] {
  const start = readme.indexOf(text);
  expect(start, text).toBeGreaterThan(-1);
  const lines = readme.slice(start + text.length).split("\n");
  const first = lines.findIndex((line) => line.startsWith("|"));
  const table = lines.slice(first, lines.findIndex((line, index) => index > first && !line.startsWith("|")));
  return table.slice(2).flatMap((row) => [...row.split("|")[1]!.matchAll(/`([^`]+)`/g)].map((match) => match[1]!));
}

describe("the README", () => {
  it("has a row for each option of createMcpHost() and for each own option of mcpFace()", () => {
    expect(rowsAfter("\nThe options:\n").sort()).toEqual(fieldsOf("host.ts", "McpHostOptions").sort());
    expect(rowsAfter("## The face of a procedures host").sort()).toEqual(fieldsOf("face.ts", "McpFaceOptions").sort());
  });

  it("has an example of a host under the runner that runs", async () => {
    const example = readme.split("```").find((block) => block.includes("// Over Streamable HTTP"))!;
    const code = example.slice(example.indexOf("// Over Streamable HTTP")).replace("port: 3003", "port: 0").replace("await svc.run()", "return { life: await svc.run(options), listener }");
    const names = { createMcpHost, createServer, httpTransport, localDev, seconds, service, registry: createRegistry(), token: "readme-token-0123456789" };
    const proc = fakeProcess();
    const run = new Function(...Object.keys(names), "options", `return (async () => { ${code} })();`) as (...values: unknown[]) => Promise<{ life: Lifecycle; listener: HttpTransport }>;
    const { life, listener } = await run(...Object.values(names), { process: proc } satisfies RunOptions);
    const { port } = listener.server.address() as AddressInfo;
    expect((await fetch(`http://127.0.0.1:${String(port)}/mcp`, { method: "POST" })).status).toBe(401);
    proc.signal("SIGTERM");
    await life.done;
  });
});

describe("the deprecated names", () => {
  it("each say the version in which they go away", () => {
    const files = readdirSync(src, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts"));
    const notes = files.flatMap((file) => [...readFileSync(join(src, file), "utf8").matchAll(/@deprecated[^@]*?\*\//g)].map(([note]) => `${file}: ${note}`));
    expect(notes.length).toBeGreaterThan(3);
    expect(notes.filter((note) => !/goes away in \d+\.\d+\.\d+/.test(note.replaceAll(/\s*\*\s*/g, " ")))).toEqual([]);
  });
});
