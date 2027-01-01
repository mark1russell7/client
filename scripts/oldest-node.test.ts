/** The script of the oldest Node.js also works on the Node.js of the other checks, and it calls each file procedure. */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
// @ts-expect-error: the script has no types, because the oldest Node.js runs it with no build
import { callEach, firstVersion } from "./oldest-node.mjs";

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
  const { status, stderr } = spawnSync(process.execPath, [fileURLToPath(new URL("oldest-node.mjs", import.meta.url)), "--oldest"], { encoding: "utf8" });
  assert.equal(status, process.versions.node === "22.0.0" ? 0 : 1, stderr);
  if (status === 1) assert.match(stderr, /must run it/);
});
