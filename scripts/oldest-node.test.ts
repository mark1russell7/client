/** The script of the oldest Node.js also works on the Node.js of the other checks, and it calls each file procedure. */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { callEach, firstVersion } from "./oldest-node.ts";

test("the first version of a range has three parts", () => {
  assert.equal(firstVersion(">=22"), "22.0.0");
  assert.equal(firstVersion(">=22.4"), "22.4.0");
  assert.equal(firstVersion(">= 24.1.2"), "24.1.2");
  assert.throws(() => firstVersion("^22 || ^24"), /has no first version/);
});

test("each file procedure has a call", async () => {
  assert.deepEqual(await callEach(), []);
});

test("the option --oldest refuses another version", () => {
  const { status, stderr } = spawnSync(process.execPath, [fileURLToPath(new URL("oldest-node.ts", import.meta.url)), "--oldest"], { encoding: "utf8" });
  assert.equal(status, process.versions.node === "22.0.0" ? 0 : 1, stderr);
  if (status === 1) assert.match(stderr, /must run it/);
});

test("the option --write gives a script with no types, and that script calls each procedure", () => {
  // The script finds the package by its own path, so the file goes next to it
  const plain = fileURLToPath(new URL(`oldest-node.${process.pid}.mjs`, import.meta.url));
  const start = (...args: string[]) => spawnSync(process.execPath, args, { encoding: "utf8" });
  try {
    const written = start(fileURLToPath(new URL("oldest-node.ts", import.meta.url)), "--write", plain);
    assert.equal(written.status, 0, written.stderr);
    assert.doesNotMatch(readFileSync(plain, "utf8"), /: string|import type/);
    const run = start(plain);
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stdout, /^Each file procedure works on Node\.js /);
  } finally {
    rmSync(plain, { force: true });
  }
});
