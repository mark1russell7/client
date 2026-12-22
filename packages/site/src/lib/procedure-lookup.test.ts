import { describe, expect, it } from "vitest";
import type { ProcedureSummary } from "../data/index";
import { createProcedureLookup, type FoundProcedure } from "./procedure-lookup";

const entry = (key: string, dir: string): FoundProcedure => ({
  procedure: { key, path: key.split("."), package: dir, description: key, tags: [], registered: true, cli: false, browser: dir === "client", mcp: false, fields: null } satisfies ProcedureSummary,
  packageName: `@procedures/${dir}`,
});
const ADD = entry("client.add", "client");
const STATUS = entry("git.status", "git");

/** A lookup with `client.add` at the start. Each load takes the next answer. */
function lookupOf(...answers: Array<FoundProcedure[] | Error>) {
  const loads: string[][] = [];
  const lookup = createProcedureLookup([ADD], async (keys) => {
    loads.push([...keys]);
    const answer = answers.shift() ?? [];
    if (answer instanceof Error) throw answer;
    return answer;
  });
  return { lookup, loads };
}

describe("the lookup of the procedures", () => {
  it("has the procedures of the start with no load", async () => {
    const { lookup, loads } = lookupOf();
    expect(lookup.get("client.add")).toBe(ADD.procedure);
    expect(lookup.packageName("client.add")).toBe("@procedures/client");
    expect(lookup.state("client.add")).toBe("known");
    await lookup.load(["client.add"]);
    expect(loads).toEqual([]);
    expect(lookup.version()).toBe(0);
  });

  it("loads another key one time, and tells which key the catalog does not have", async () => {
    const { lookup, loads } = lookupOf([STATUS]);
    expect(lookup.state("git.status")).toBe("pending");
    await lookup.load(["client.add", "git.status", "git.status", "no.such"]);
    expect(lookup.get("git.status")).toBe(STATUS.procedure);
    expect(lookup.packageName("git.status")).toBe("@procedures/git");
    expect(lookup.state("no.such")).toBe("absent");
    await lookup.load(["git.status", "no.such"]);
    expect(loads).toEqual([["git.status", "no.such"]]);
  });

  it("keeps a key of a failed load apart from an absent key, and loads it again", async () => {
    const { lookup, loads } = lookupOf(new Error("The chunk is gone"), [STATUS]);
    await lookup.load(["git.status"]);
    expect(lookup.state("git.status")).toBe("failed");
    await lookup.load(["git.status"]);
    expect(lookup.state("git.status")).toBe("known");
    expect(loads).toHaveLength(2);
  });

  it("tells each listener about a load, also a failed one, until the listener stops", async () => {
    const { lookup } = lookupOf(new Error("The chunk is gone"), [STATUS], []);
    const versions: number[] = [];
    const stop = lookup.subscribe(() => versions.push(lookup.version()));
    await lookup.load(["git.status"]);
    await lookup.load(["git.status"]);
    stop();
    await lookup.load(["no.such"]);
    expect(versions).toEqual([1, 2]);
    expect(lookup.version()).toBe(3);
  });
});
