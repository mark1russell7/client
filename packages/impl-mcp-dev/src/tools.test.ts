/**
 * The tools that the dev-tools MCP server exposes to Claude, compared with a committed list.
 *
 * Which tools Claude can call is a security decision (see BUGS-2026-07 H18 and
 * ARCHITECTURE-PROPOSALS-2026-10 P2). Registration happens on import, so a change in any
 * imported package can change the list without anyone noticing. This test makes every
 * change visible: it starts the built server the way Claude Code does (node dist/server.js,
 * over stdio) and lists its tools.
 *
 * If you change the exposed tools on purpose, update tools.snapshot.txt (one tool name per
 * line, sorted): copy the "received" list from the failure message.
 *
 * effects.snapshot.txt pins the hints of each tool, from the declared effects of its procedure
 * (CAPABILITIES-2026-10): what the client is told that each tool reads, changes or destroys.
 *
 * schemas.snapshot.json pins the input JSON Schema of each tool (roadmap R30): Claude reads it to
 * call the tool. The file is too large to copy from a failure message: to accept an intended
 * change, start the test with UPDATE_TOOL_SCHEMAS=1 and review the diff of the file.
 */

import { describe, it, expect } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hintsOf, listTools, packageDir, portable, withServer } from "../test/built-server.js";

describe("dev-tools MCP server", () => {
  it("exposes exactly the tools in tools.snapshot.txt", async () => {
    const expected = readFileSync(join(packageDir, "tools.snapshot.txt"), "utf8").trim().split(/\r?\n/);

    const tools = await withServer(async (request) => {
      return (await listTools(request)).map((tool) => tool.name).sort();
    });

    expect(tools).toEqual(expected);
  }, 60_000);

  it("gives each tool the hints of effects.snapshot.txt", async () => {
    const expected = readFileSync(join(packageDir, "effects.snapshot.txt"), "utf8").trim().split(/\r?\n/);

    const lines = await withServer(async (request) => {
      return (await listTools(request)).map((tool) => `${tool.name}: ${hintsOf(tool.annotations)}`).sort();
    });

    expect(lines).toEqual(expected);
  }, 60_000);

  it("gives each tool the input schema of schemas.snapshot.json", async () => {
    const schemas = await withServer(async (request) => {
      return portable(Object.fromEntries((await listTools(request)).map((tool) => [tool.name, tool.inputSchema])));
    });

    const file = join(packageDir, "schemas.snapshot.json");
    if (process.env["UPDATE_TOOL_SCHEMAS"] === "1") writeFileSync(file, `${JSON.stringify(schemas, null, 2)}\n`);
    expect(existsSync(file), "schemas.snapshot.json is missing: start the test with UPDATE_TOOL_SCHEMAS=1").toBe(true);
    // JSON.parse ignores the line ends, so a checkout with CRLF gives the same value
    expect(schemas).toEqual(JSON.parse(readFileSync(file, "utf8")));
  }, 60_000);

  it("does not let client.chain call a procedure that is not a tool (shell.exec)", async () => {
    const result = await withServer(async (request) => {
      const response = await request("tools/call", {
        name: "client.chain",
        arguments: { steps: [{ $proc: ["shell", "exec"], input: { command: "node", args: ["--version"] } }] },
      });
      return response.result;
    });

    expect(result?.isError).toBe(true);
    // The check before the run refuses the program, so no step starts (roadmap R22). Without the
    // check, the interpreter refuses the call with "Procedure not exposed" (policy.test.ts).
    expect(result?.content?.[0]?.text).toContain("The host does not expose shell.exec");
    expect(result?.content?.[0]?.text).toContain("no step started");
  }, 60_000);

  it("passes the input of a docker tool as arguments, not as shell syntax (deep dive WRP-1, MCP-2)", async () => {
    const marker = join(tmpdir(), `mcp-docker-marker-${process.pid}-${Date.now()}`);
    await withServer((request) =>
      request("tools/call", { name: "docker.logs", arguments: { container: `x & echo marker> "${marker}"` } }),
    );
    expect(existsSync(marker)).toBe(false);
  }, 60_000);

  it("keeps the tool list with MCP_FS_ROOT, and confines the nested fs calls of lib.scan (roadmap R33)", async () => {
    const base = mkdtempSync(join(tmpdir(), "mcp-tools-fs-root-"));
    try {
      const root = join(base, "root");
      const outside = join(base, "outside");
      for (const [folder, name] of [[root, "inside-package"], [outside, "outside-package"]] as const) {
        mkdirSync(join(folder, "packages", name), { recursive: true });
        writeFileSync(join(folder, "pnpm-workspace.yaml"), "packages:\n  - packages/*\n");
        writeFileSync(join(folder, "packages", name, "package.json"), JSON.stringify({ name }));
      }
      const expected = readFileSync(join(packageDir, "tools.snapshot.txt"), "utf8").trim().split(/\r?\n/);
      const { tools, inside, refused } = await withServer(
        async (request) => {
          const names = (await listTools(request)).map((tool) => tool.name);
          const scan = async (rootPath: string) => (await request("tools/call", { name: "lib.scan", arguments: { rootPath } })).result;
          return { tools: names.sort(), inside: await scan(root), refused: await scan(outside) };
        },
        { MCP_FS_ROOT: root },
      );
      expect(tools).toEqual(expected);
      expect(inside?.isError).toBeFalsy();
      expect(inside?.content?.[0]?.text).toContain("inside-package");
      expect(refused?.content?.[0]?.text).toContain("outside the root");
      expect(refused?.content?.[0]?.text).not.toContain("outside-package");
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  }, 60_000);

  it("lets client.chain call an exposed procedure", async () => {
    const result = await withServer(async (request) => {
      const response = await request("tools/call", {
        name: "client.chain",
        arguments: { steps: [{ $proc: ["client", "identity"], input: { value: 42 } }] },
      });
      return response.result;
    });

    expect(result?.isError).toBeFalsy();
    expect(result?.content?.[0]?.text).toContain("42");
  }, 60_000);

  it("makes a workflow with tool calls only: create, addJob, setNeed, addProcedureStep and check", async () => {
    const { created, checked, refused } = await withServer(async (request) => {
      const call = async (name: string, args: Record<string, unknown>): Promise<Record<string, unknown>> => {
        const response = await request("tools/call", { name, arguments: args });
        expect(response.result?.isError, name).toBeFalsy();
        return JSON.parse(response.result?.content?.[0]?.text ?? "null") as Record<string, unknown>;
      };
      let doc = (await call("workflow.create", {}))["doc"];
      const added = await call("workflow.addJob", { doc, base: "test" });
      doc = added["doc"];
      doc = (await call("workflow.setNeed", { doc, job: added["created"], need: "main", on: true }))["doc"];
      // The catalog of a step is the tool list of the call: json.diff is a tool
      doc = (await call("workflow.addProcedureStep", { doc, job: added["created"], procedure: "json.diff" }))["doc"];
      // shell.exec is not a tool, so the catalog of the server does not have it
      const refused = await call("workflow.addProcedureStep", { doc, job: "main", procedure: "shell.exec" });
      const checked: Record<string, unknown> = { ...(await call("workflow.check", { doc })), doc };
      return { created: added["created"], checked, refused };
    });

    expect(created).toBe("test");
    expect(checked["ok"]).toBe(true);
    const jobs = (checked["doc"] as { value: { jobs: Record<string, { value: { needs?: unknown; steps: unknown[] } }> } }).value.jobs;
    expect(Object.keys(jobs).sort()).toEqual(["main", "test"]);
    expect(JSON.stringify(jobs["test"]?.value.needs)).toContain("main");
    expect(JSON.stringify(jobs["test"]?.value.steps)).toContain("diff");
    expect(refused["ok"]).toBe(false);
  }, 60_000);
});
