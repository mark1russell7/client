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

  it("quotes each name and path in the query, so a name cannot break out of its string", () => {
    const query = versionsQuery(['o/a"b x.yml'], t0, t1);
    expect(query).toContain('name: "a\\"b"');
    expect(query).toContain('history(path: ".github/workflows/x.yml", since: "2026-11-20T00:00:00.000Z"');
  });
});
