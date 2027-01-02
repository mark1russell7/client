/// <reference types="node" />
/**
 * The demo of `@procedures/talk` in a real browser: the page takes the sound of a microphone, and a person changes the order
 * one time. The test starts the demo as a person starts it. The microphone and the speech engines are made up.
 */

import { expect, test } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { writeEngines, writeMicrophone } from "./fixtures/voice-engines.ts";

const PERSON = ["Two small pepperoni pizzas and a cola.", "Make that two colas.", "That's all.", "Yes."];
const SERVER = fileURLToPath(new URL("../../talk/demo/server.ts", import.meta.url));
// In node_modules, so git ignores the sound. The browser reads it at its start
const CACHE = fileURLToPath(new URL("../node_modules/.cache/voice-talk/", import.meta.url));
const MICROPHONE = join(CACHE, "microphone.wav");

mkdirSync(CACHE, { recursive: true });
writeMicrophone(MICROPHONE, [3, 9, 15, 21]);
test.use({ launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${MICROPHONE}%noloop`] } });

let folder: string;
let server: ChildProcess;
let origin: string;
test.beforeAll(async () => {
  folder = mkdtempSync(join(tmpdir(), "voice-talk-"));
  server = spawn(process.execPath, [SERVER, "--port", "0", "--engine", "kokoro", "--voice", "made-up"], { env: { ...process.env, ...writeEngines(folder, PERSON) }, stdio: ["ignore", "pipe", "inherit"] });
  origin = await new Promise((resolve, reject) => {
    let output = "";
    server.stdout!.on("data", (data: Buffer) => {
      output += data.toString();
      const address = /The demo is on (http:\S+)/.exec(output)?.[1];
      if (address !== undefined) resolve(address);
    });
    server.once("exit", (code) => reject(new Error(`The demo ended with the code ${code}: ${output}`)));
  });
});
test.afterAll(async () => {
  if (server.exitCode === null) {
    const ended = new Promise((resolve) => server.once("exit", resolve));
    server.kill("SIGTERM");
    await ended;
  }
  rmSync(folder, { recursive: true, force: true });
});

test("a person orders by voice and changes the order one time", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
  await page.goto(origin);
  await page.getByRole("button", { name: "Start with the microphone" }).click();
  await expect(page.locator("#lines li.me")).toHaveText(PERSON, { timeout: 45_000 });
  await expect(page.getByRole("status").first()).toHaveText("The talk ended", { timeout: 10_000 });
  await expect(page.locator("#items li")).toHaveText(["2 small pepperoni pizzas$21.00", "2 colas$4.50"]);
  await expect(page.locator("#total")).toHaveText("$25.50");
  expect(problems).toEqual([]);
});

test("a person types an order, and the helper of the meeting answers to its name", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto(origin);
  const say = async (text: string): Promise<void> => {
    await page.getByLabel("Type in place of speech").fill(text);
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.locator("#lines li.me").last()).toHaveText(text);
  };
  await say("A medium margherita and two colas");
  await say("Make the margherita a large");
  await expect(page.locator("#total")).toHaveText("$20.50");
  // Two texts with no wait between them: the second one keeps the change of the first one
  for (const text of ["A garlic bread", "A water"]) {
    await page.getByLabel("Type in place of speech").fill(text);
    await page.getByRole("button", { name: "Send" }).click();
  }
  await expect(page.locator("#total")).toHaveText("$26.75");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByLabel("Talk", { exact: true }).selectOption("meeting");
  await say("The price is a question that we get a lot.");
  await expect(page.locator("#lines li:not(.me)")).toHaveCount(0);
  await say("Ada, what does the team plan cost?");
  await expect(page.locator("#lines li:not(.me)")).toHaveText([/^The team plan costs 20 dollars/]);
});
