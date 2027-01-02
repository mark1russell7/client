import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { cronSlots, cronVersions, versionsFromAnswer, versionsOf, versionsQuery } from "./cron-history.js";
import { cronTimes } from "./scheduled-runs.js";

const H = 3600_000;
const D = 24 * H;

describe("the cron in force at each time", () => {
  const t0 = Date.parse("2026-11-20T00:00:00Z");
  const t1 = t0 + 4 * D;
  const yaml = (cron: string | null) => `name: x\non:\n${cron ? `  schedule:\n    - cron: "${cron}"\n` : "  push:\n"}jobs: {}\n`;
  const sha = (c: string) => c.repeat(40);

  it("counts no slot before a cron line that came in the middle of the window", () => {
    const added = t0 + 2 * D + 5 * H;
    const v = versionsOf([
      { sha: sha("a"), at: t0 - 10 * D, text: yaml(null) },
      { sha: sha("b"), at: added, text: yaml("0 6 * * *") },
    ]);
    const slots = cronSlots(v, t0, t1);
    expect(slots.map((s) => new Date(s.at).toISOString().slice(5, 16))).toEqual(["11-22T06:00", "11-23T06:00"]);
    // The old read: the cron of today over the whole window gives 2 more slots, from before the cron line, as drops.
    expect(cronTimes(["0 6 * * *"], t0, t1)).toHaveLength(4);
  });

  it("counts no slot before the commit of a file made in the window", () => {
    const made = t0 + 2 * D + 5 * H;
    const slots = cronSlots(versionsOf([{ sha: sha("c"), at: made, text: yaml("0 6 * * *") }]), t0, t1);
    expect(slots).toHaveLength(2);
    expect(slots.every((s) => s.at >= made)).toBe(true);
  });

  it("counts the version before t0 from t0 with no settle, and settles the first hour after a change in the window", () => {
    const change = t0 + D + 30 * 60_000;
    const v = versionsOf([
      { sha: sha("d"), at: t0 - 10 * D, text: yaml("0 */12 * * *") },
      { sha: sha("e"), at: change, text: yaml("30 0 * * *") },
    ]);
    expect(v.map((x) => x.lines)).toEqual([["0 */12 * * *"], ["30 0 * * *"]]);
    const slots = cronSlots(v, t0, t1);
    const first = slots.filter((s) => s.at < change);
    expect(first).toHaveLength(3);
    expect(first.every((s) => !s.settle)).toBe(true);
    const second = slots.filter((s) => s.at >= change);
    expect(second[0]).toEqual({ at: change, settle: true });
    expect(second[1]).toEqual({ at: change + D, settle: false });
  });

  it("does not settle the version that came less than one settle time before t0", () => {
    const v = versionsOf([{ sha: sha("d"), at: t0 - 10 * 60_000, text: yaml("20 * * * *") }]);
    expect(cronSlots(v, t0, t0 + H)).toEqual([{ at: t0 + 20 * 60_000, settle: false }]);
  });

  it("reads each version as a document with the parser of the caller", () => {
    const text = "on: { schedule: [{ cron: '0 6 * * *' }] }\n";
    const commit = { sha: sha("d"), at: t0 - D, text };
    expect(versionsOf([commit])[0]?.lines).toEqual([]);
    expect(versionsOf([commit], { parse: () => ({ on: { schedule: [{ cron: "0 6 * * *" }] } }) })[0]?.lines).toEqual(["0 6 * * *"]);
  });

  it("merges equal cron lines, counts a repeated commit once, and ends the slots at a deleted file", () => {
    const v = versionsOf([
      { sha: sha("d"), at: t0 - D, text: yaml("0 6 * * *") },
      { sha: sha("e"), at: t0 + D, text: `${yaml("0 6 * * *")}# a comment\n` },
      { sha: sha("d"), at: t0 - D, text: yaml("0 6 * * *") },
      { sha: sha("f"), at: t0 + 2 * D + 7 * H, text: null },
    ]);
    expect(v.map((x) => x.sha)).toEqual(["ddddddd", "fffffff"]);
    expect(cronSlots(v, t0, t1).map((s) => new Date(s.at).toISOString().slice(5, 16))).toEqual(["11-20T06:00", "11-21T06:00", "11-22T06:00"]);
  });

  it("reads 10 files a query and gives an error for each file that the answer does not give", async () => {
    const keys = Array.from({ length: 12 }, (_, i) => `o/r${i} w.yml`);
    const queries: string[] = [];
    const node = (c: string, at: number, cron: string) => ({ oid: sha(c), committedDate: new Date(at).toISOString(), file: { object: { text: yaml(cron) } } });
    const gql = async (query: string) => {
      queries.push(query);
      const names = [...query.matchAll(/repository\(owner: "o", name: "(r\d+)"\)/g)].map((m) => m[1]);
      const data: Record<string, unknown> = { rateLimit: { cost: 1, remaining: 4990 - queries.length } };
      const errors: { type: string; path: string[] }[] = [];
      names.forEach((name, j) => {
        if (name === "r3") {
          data[`k${j}`] = null;
          errors.push({ type: "NOT_FOUND", path: [`k${j}`] });
          return;
        }
        data[`k${j}`] = { defaultBranchRef: { name: "main", target: {
          within: { nodes: [node("2", t0 + D, "0 9 * * *")], pageInfo: { hasNextPage: name === "r11" } },
          before: { nodes: [node("1", t0 - D, "0 6 * * *")], pageInfo: { hasNextPage: true } },
        } } };
      });
      return { data, errors };
    };
    const { versions, meter } = await cronVersions(gql, keys, t0, t1);
    expect(queries).toHaveLength(2);
    expect(meter).toEqual({ queries: 2, cost: 2, remaining: 4988 });
    expect(versions["o/r0 w.yml"]).toEqual({ branch: "main", versions: [
      { sha: "1111111", at: new Date(t0 - D).toISOString(), lines: ["0 6 * * *"] },
      { sha: "2222222", at: new Date(t0 + D).toISOString(), lines: ["0 9 * * *"] },
    ] });
    expect(versions["o/r3 w.yml"]).toEqual({ error: "graphql NOT_FOUND" });
    expect(versions["o/r11 w.yml"]).toEqual({ error: "more than 100 commits of the file in the window" });
  });

  it("names a missing answer apart from a missing repository", () => {
    expect(versionsFromAnswer(["o/a w.yml"], null)).toEqual({ "o/a w.yml": { error: "graphql no answer" } });
    expect(versionsFromAnswer(["o/a w.yml"], { data: { k0: null } })).toEqual({ "o/a w.yml": { error: "graphql no repository" } });
  });

  it("takes the newest of two commits of one second as the one in force, for each order of the times", () => {
    const hourOf = (i: number): string => `0 ${i % 24} * * *`;
    // The steps are whole seconds, so many commits have the time of the commit before them.
    fc.assert(fc.property(fc.array(fc.integer({ min: 0, max: 2 }), { minLength: 1, maxLength: 20 }), fc.nat(), (steps, cut) => {
      let at = t0;
      const oldestFirst = steps.map((step, i) => {
        at += step * 1000;
        return { oid: String(i).padStart(40, "0"), committedDate: new Date(at).toISOString(), file: { object: { text: yaml(hourOf(i)) } } };
      });
      // GitHub gives each history with the newest commit first. The one commit before the window comes in its own list.
      const first = cut % (oldestFirst.length + 1) === 0 ? 0 : 1;
      const before = oldestFirst.slice(0, first);
      const within = oldestFirst.slice(first).reverse();
      const answer = { data: { k0: { defaultBranchRef: { name: "main", target: { within: { nodes: within }, before: { nodes: before } } } } } };
      const read = versionsFromAnswer(["o/r w.yml"], answer)["o/r w.yml"];
      if (read === undefined || "error" in read) throw new Error("no read");
      expect(read.versions.flatMap((version) => version.lines)).toEqual(steps.map((_, i) => hourOf(i)));
    }), { seed: seedOf("cron-history-equal-times") });
  });

  it("splits a key at its first space, so the name of a file can have a space", () => {
    expect(versionsQuery(["o/r my checks.yml"], t0, t1)).toContain('history(path: ".github/workflows/my checks.yml"');
  });

  it("gives the cause of an answer with no data to each key", () => {
    const keys = ["o/a w.yml", "o/b w.yml"];
    const gone = { data: null, errors: [{ type: "RATE_LIMITED", message: "API rate limit exceeded" }] };
    expect(versionsFromAnswer(keys, gone)).toEqual({ "o/a w.yml": { error: "graphql RATE_LIMITED" }, "o/b w.yml": { error: "graphql RATE_LIMITED" } });
    expect(versionsFromAnswer(["o/a w.yml"], { errors: [{ message: "Something went wrong\nwhile executing your query" }] })).toEqual({ "o/a w.yml": { error: "graphql Something went wrong while executing your query" } });
    // The error of one key is not the cause of another key.
    const one = { data: { k0: null, k1: null }, errors: [{ type: "NOT_FOUND", path: ["k0"] }] };
    expect(versionsFromAnswer(keys, one)).toEqual({ "o/a w.yml": { error: "graphql NOT_FOUND" }, "o/b w.yml": { error: "graphql no repository" } });
  });

  it("gives an error, and no version with no lines, for a file that the answer gives only in part", () => {
    const history = { nodes: [{ oid: sha("a"), committedDate: new Date(t0).toISOString(), file: null }] };
    const data = { k0: { defaultBranchRef: { name: "main", target: { within: history, before: { nodes: [] } } } } };
    const path = ["k0", "defaultBranchRef", "target", "within", "nodes", 0, "file", "object"];
    expect(versionsFromAnswer(["o/a w.yml"], { data, errors: [{ type: "INTERNAL", path }] })).toEqual({ "o/a w.yml": { error: "graphql INTERNAL" } });
    expect(versionsFromAnswer(["o/a w.yml"], { data, errors: [{ path }] })).toEqual({ "o/a w.yml": { error: "graphql a part of the answer is missing" } });
    // With no error, the file is not there at the commit.
    expect(versionsFromAnswer(["o/a w.yml"], { data })).toMatchObject({ "o/a w.yml": { versions: [{ lines: [] }] } });
  });

  it("refuses a batch that is not a whole number of 1 or more", async () => {
    const gql = async () => ({ data: {} });
    for (const batch of [0, -1, 1.5, Number.NaN]) await expect(cronVersions(gql, ["o/a w.yml"], t0, t1, { batch }), String(batch)).rejects.toThrow(RangeError);
  });

  it("quotes each name and path in the query, so a name cannot break out of its string", () => {
    const query = versionsQuery(['o/a"b x.yml'], t0, t1);
    expect(query).toContain('name: "a\\"b"');
    expect(query).toContain('history(path: ".github/workflows/x.yml", since: "2026-11-20T00:00:00.000Z"');
  });
});
