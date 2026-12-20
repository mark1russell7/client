/** The parser of `systemctl`, with fixtures of real runs of systemd 257. */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseShow, parseStateWord } from "./parse.js";

const fixture = (name: string): string => readFileSync(new URL(`../test/fixtures/${name}`, import.meta.url), "utf8");

describe("systemctl show", () => {
  it("reads the properties of a real unit", () => {
    expect(parseShow(fixture("show-journald.txt"))).toEqual({
      MainPID: expect.stringMatching(/^\d+$/) as string,
      Id: "systemd-journald.service",
      Description: "Journal Service",
      LoadState: "loaded",
      ActiveState: "active",
      SubState: "running",
      UnitFileState: "static",
    });
  });

  it("keeps a value with =, a value with a line break and a property that comes two times", () => {
    expect(parseShow("Environment=A=1 B=2\nDescription=two\n lines\nExecStartPre=a\nExecStartPre=b\nEmpty=\n")).toEqual({
      Environment: "A=1 B=2",
      Description: "two\n lines",
      ExecStartPre: "a\nb",
      Empty: "",
    });
  });
});

describe("the state word", () => {
  it("is the first line, and no word is undefined", () => {
    expect(parseStateWord("enabled-runtime\n")).toBe("enabled-runtime");
    expect(parseStateWord("")).toBeUndefined();
    expect(parseStateWord("Failed to connect to bus\n")).toBeUndefined();
  });
});
