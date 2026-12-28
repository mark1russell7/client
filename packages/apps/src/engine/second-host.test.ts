/**
 * A second host uses the engine with no code of the first one. Each run is a fresh process, and the store of the first run is
 * empty. The host opens an app, saves a new version of it, and reads it again after a restart.
 */

import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { build } from "esbuild";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { READING_LIST, titled } from "../../test/apps.js";

const root = mkdtempSync(join(tmpdir(), "apps-second-host-"));
const program = join(root, "host.mjs");
const apps = join(root, "apps");

beforeAll(async () => {
  await build({
    entryPoints: [fileURLToPath(new URL("../../test/second-host.ts", import.meta.url))],
    outfile: program,
    bundle: true,
    format: "esm",
    platform: "node",
    logLevel: "silent",
    banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
  });
}, 60_000);
afterAll(() => rmSync(root, { recursive: true, force: true }));

/** This function starts the host in a new process, does the calls in order, and gives their answers. */
async function hostRun(file: string, calls: readonly (readonly [string, object])[]): Promise<any[]> {
  const { stdout } = await promisify(execFile)(process.execPath, ["--no-warnings", program, join(root, file), apps, JSON.stringify(calls)]);
  return JSON.parse(stdout) as any[];
}

describe("a second host", () => {
  it("starts with an empty store, opens an app and saves a new version of it. A new process reads the version", { timeout: 60_000 }, async () => {
    const [empty, saved, opened, second] = await hostRun("apps.db", [
      ["list", {}],
      ["save", { manifest: READING_LIST }],
      ["read", { name: "reading-list" }],
      ["save", { manifest: titled("Books to read", READING_LIST), rev: 1 }],
    ]);
    expect(empty).toMatchObject({ ok: true, unread: 0, apps: [{ name: "health", source: "folder" }] });
    expect(saved).toEqual({ ok: true, name: "reading-list", rev: 1, version: 1 });
    expect(opened).toMatchObject({ ok: true, source: "saved", state: "draft", rev: 1, head: 1, manifest: READING_LIST });
    expect(second).toEqual({ ok: true, name: "reading-list", rev: 2, version: 2 });

    const [again, history, old] = await hostRun("apps.db", [
      ["read", { name: "reading-list" }],
      ["history", { name: "reading-list" }],
      ["preview", { name: "reading-list", version: 1 }],
    ]);
    expect(again).toMatchObject({ ok: true, rev: 2, head: 2, manifest: titled("Books to read", READING_LIST) });
    expect(history.versions.map(({ version, by }: { version: number; by: string }) => [version, by])).toEqual([
      [2, "eva"],
      [1, "eva"],
    ]);
    expect(old).toMatchObject({ ok: true, state: "version", version: 1, head: 2, app: { workspace: "kitchen", title: "Reading list" } });
  });

  it("runs the code of a folder app from its TypeScript file, in the scope of its needs", { timeout: 60_000 }, async () => {
    mkdirSync(join(apps, "health", "parts"), { recursive: true });
    writeFileSync(
      join(apps, "health", "parts", "health.ts"),
      `import type { AppSdk } from "@procedures/apps/engine";
export const health = ({ procedure, z, zodAdapter }: AppSdk) =>
  procedure()
    .input(zodAdapter(z.object({ limit: z.number() })))
    .output(zodAdapter(z.unknown()))
    .handler(async (input: { limit: number }, ctx) => ({ limit: input.limit, seen: await ctx.client.call(["workflows", "list"], {}) }))
    .build();
`,
    );
    const call = { name: "health", operation: "health.read" };
    const [good, bad] = await hostRun("code.db", [
      ["call", { ...call, input: { limit: 3 } }],
      ["call", { ...call, input: { limit: "three" } }],
    ]);
    expect(good).toEqual({ ok: true, output: { limit: 3, seen: { input: { workspace: "kitchen" }, caller: "eva" } } });
    expect(bad).toMatchObject({ ok: false, code: "INVALID", problems: [{ pointer: "/input" }] });
  });
});
