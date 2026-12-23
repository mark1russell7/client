/** The runs that a merge can cancel (`release-runs.ts`): the arguments of gh, the parse of its lines and the reason to hold. */

import { describe, expect, it } from "vitest";
import { firstWaitingRun, RELEASE_JQ, releaseHold, releaseReadOf, releaseRunArgs, waitingReleases } from "./release-runs.js";

describe("release runs", () => {
  it("releaseHold holds while a release run waits, and with no read", () => {
    expect(releaseHold([])).toBe("");
    expect(releaseHold(["44297774658 queued"])).toBe("a release run waits (44297774658 queued)");
    expect(releaseHold(null)).toBe("the release runs did not read");
  });

  it("RELEASE_JQ gives jq its string interpolation, so each line is <id> <status>", () => {
    // With no backslash, jq prints "(.databaseId) (.status)" for each run.
    expect(RELEASE_JQ).toBe(String.raw`.[] | "\(.databaseId) \(.status)"`);
    expect(releaseRunArgs("o/r")).toEqual(["run", "list", "-R", "o/r", "--workflow", "release.yml", "-L", "5", "--json", "databaseId,status", "--jq", RELEASE_JQ]);
    expect(releaseRunArgs("o/r", "deploy.yml")[5]).toBe("deploy.yml");
  });

  it("waitingReleases gives the runs that a merge can cancel, and no read for a line of another form", () => {
    expect(waitingReleases("44297774658 completed\n44296941579 queued\n44233133465 in_progress\n")).toEqual(["44296941579 queued"]);
    expect(waitingReleases("")).toEqual([]);
    // The text of a filter with no backslash: with no read, the gate holds the merge.
    const broken = waitingReleases("(.databaseId) (.status)\n(.databaseId) (.status)");
    expect(broken).toBeNull();
    expect(releaseHold(broken)).toBe("the release runs did not read");
    expect(waitingReleases("44297774658 completed\nwarning: a new version of gh")).toBeNull();
    expect(waitingReleases("44297774658")).toBeNull();
  });

  it("releaseReadOf gives the waiting runs, no gate for a repository with no release workflow, and no read for each other answer", () => {
    expect(releaseReadOf({ code: 0, stdout: "44300000001 in_progress\n44300000002 queued\n", stderr: "" })).toEqual({ kind: "runs", waiting: ["44300000002 queued"] });
    expect(releaseReadOf({ code: 0, stdout: "", stderr: "" })).toEqual({ kind: "runs", waiting: [] });
    // The answer of gh 2.x for a workflow that the default branch does not have.
    const missing = "HTTP 404: workflow release.yml not found on the default branch (https://api.github.com/repos/o/r/actions/workflows/release.yml)";
    expect(releaseReadOf({ code: 1, stdout: "", stderr: missing })).toEqual({ kind: "none" });
    expect(releaseReadOf({ code: 1, stdout: "", stderr: "HTTP 404: Not Found (https://api.github.com/repos/o/gone)" })).toEqual({ kind: "no-read", line: "gh run list gave no read (exit 1): HTTP 404: Not Found (https://api.github.com/repos/o/gone)" });
    expect(releaseReadOf({ code: null, stdout: "", stderr: "" })).toEqual({ kind: "no-read", line: "gh run list gave no read (exit none): no output" });
    expect(releaseReadOf({ code: 0, stdout: "(.databaseId) (.status)", stderr: "" })).toEqual({ kind: "no-read", line: "gh run list gave a line that is not <id> <status>" });
  });

  it("firstWaitingRun gives the id of the first waiting run, for a typed wait", () => {
    expect(firstWaitingRun({ kind: "runs", waiting: ["44300000002 queued", "44300000003 pending"] })).toBe("44300000002");
    expect(firstWaitingRun({ kind: "runs", waiting: [] })).toBeUndefined();
    expect(firstWaitingRun({ kind: "none" })).toBeUndefined();
  });
});
