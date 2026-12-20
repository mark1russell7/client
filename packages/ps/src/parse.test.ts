/** The parsers of `ps`, with fixtures of real runs of procps and seeded properties. */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import { elapsedSeconds, parsePsColumns, parsePsCommands, PsOutputError } from "./parse.js";

const fixture = (name: string): string => readFileSync(new URL(`../test/fixtures/${name}`, import.meta.url), "utf8");

describe("the column run", () => {
  it("reads a real run of procps", () => {
    const rows = parsePsColumns(fixture("columns-procps.txt"));
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({ pid: 1, ppid: 0, pgid: 1, uid: 0, state: "Ss", rssBytes: 9804 * 1024, elapsedSeconds: 4 * 86_400 + 5 * 3_600 + 54 * 60 + 24, name: "systemd" });
  });

  it("keeps the spaces of a name, and reads a path of macOS", () => {
    const [server, app] = parsePsColumns("  10     1    10   501 S    1024    02:03 tmux: server\n  11     1    11   501 R+   0 1-00:00:00 /Applications/My App.app/Contents/MacOS/My App\n");
    expect(server).toMatchObject({ name: "tmux: server", elapsedSeconds: 123 });
    expect(app).toMatchObject({ name: "/Applications/My App.app/Contents/MacOS/My App", elapsedSeconds: 86_400 });
  });

  it("refuses a line of another format, with no text of the line", () => {
    expect(() => parsePsColumns("PID PPID secret\n")).toThrow(PsOutputError);
    expect(() => parsePsColumns("PID PPID secret\n")).not.toThrow(/secret/);
  });

  it("reads each elapsed time that ps can write", () => {
    fc.assert(
      fc.property(fc.nat(500), fc.integer({ min: 0, max: 23 }), fc.integer({ min: 0, max: 59 }), fc.integer({ min: 0, max: 59 }), (days, hours, minutes, seconds) => {
        const two = (value: number): string => String(value).padStart(2, "0");
        const text = days > 0 ? `${days}-${two(hours)}:${two(minutes)}:${two(seconds)}` : hours > 0 ? `${two(hours)}:${two(minutes)}:${two(seconds)}` : `${two(minutes)}:${two(seconds)}`;
        expect(elapsedSeconds(text)).toBe(days * 86_400 + hours * 3_600 + minutes * 60 + seconds);
      }),
      { seed: seedOf("ps parse: elapsed"), numRuns: 200 }
    );
    expect(elapsedSeconds("-")).toBeUndefined();
  });
});

describe("the command run", () => {
  it("reads a real run of procps", () => {
    expect(parsePsCommands(fixture("commands-procps.txt"))).toEqual(
      new Map([
        [1, "/sbin/init"],
        [2, "[kthreadd]"],
      ])
    );
  });

  it("skips a line with no process id", () => {
    expect(parsePsCommands("  7 sh -c echo\n done\n")).toEqual(new Map([[7, "sh -c echo"]]));
  });
});
