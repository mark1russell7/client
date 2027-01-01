/** The facts of one process: the line of `/proc`, and the start time that `ps` prints. */

import { afterEach, describe, expect, it } from "vitest";
import type { ChildProcess } from "node:child_process";
import { execFileSync, spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { lstartArgs, lstartEnv, parseLstart, parseProcStat, procEnded, readProcStat } from "./process-facts.js";
import { processRuns } from "./lock.js";
import { until } from "../test/support.js";

const children: ChildProcess[] = [];
afterEach(() => {
  for (const child of children.splice(0)) child.kill("SIGKILL");
});

describe("the facts of a process", () => {
  it("come from the line of /proc, also for a name with spaces and parentheses", () => {
    const rest = ["S", "12", ...Array.from({ length: 17 }, () => "0"), "98765", "1"].join(" ");
    expect(parseProcStat(`7 (a ) b (c) ${rest}`)).toEqual({ state: "S", parent: 12, startTicks: 98765 });
    expect(parseProcStat(null)).toBeNull();
    expect(readProcStat(2 ** 30)).toBeNull();
  });

  it("have the start time that ps prints in UTC", () => {
    expect(parseLstart("Fri Jan  1 07:24:24 2027\n")).toBe(Date.UTC(2027, 0, 1, 7, 24, 24));
    expect(parseLstart("")).toBeNull();
    expect(parseLstart("no time")).toBeNull();
    expect(parseLstart(undefined)).toBeNull();
  });

  it.runIf(process.platform !== "win32")("have the real start time of this process", () => {
    const start = parseLstart(execFileSync("ps", lstartArgs(process.pid), { encoding: "utf8", env: lstartEnv() }));
    // ps prints whole seconds
    expect(Math.abs(start! - performance.timeOrigin)).toBeLessThan(3000);
  });

  it.runIf(process.platform === "linux")("tell that a process that only its parent keeps in the table does not run", async () => {
    // The shell starts a child, and then `sleep` takes its place. `sleep` reads the end of no child, so the child stays a zombie.
    // A shell reads the end of its children. Thus the child ends only after `sleep` is in the place of the shell.
    const parent = spawn("sh", ["-c", "sleep 60 & echo $!; exec sleep 60"], { stdio: ["ignore", "pipe", "ignore"] });
    children.push(parent);
    let text = "";
    parent.stdout.on("data", (chunk: Buffer) => (text += chunk.toString()));
    expect(await until(() => text.endsWith("\n"))).toBe(true);
    const zombie = Number(text);
    expect(await until(() => readFileSync(`/proc/${parent.pid}/comm`, "utf8") === "sleep\n")).toBe(true);
    process.kill(zombie, "SIGKILL");
    const ended = (): boolean => {
      const stat = readProcStat(zombie);
      return stat !== null && procEnded(stat);
    };
    expect(await until(ended)).toBe(true);
    // A signal still finds the process
    expect(process.kill(zombie, 0)).toBe(true);
    expect(processRuns(zombie)).toBe(false);
    expect(processRuns(parent.pid!)).toBe(true);
  }, 20_000);
});
