/**
 * The repeat gate of the case "clear() deletes every item" of the storage contract (see
 * .github/workflows/mongo-contract-repeat.yml).
 *
 * Use: `node test/repeat-gate.ts <repeats>`, from the folder of the package, with `MONGO_TEST_URL` set.
 *
 * The files of the job of the storage tests that start together run in a loop beside the case, so the server has the
 * load that made the case time out. The case runs `<repeats>` times, and the gate stops at the first run that fails.
 */

import { spawn, type ChildProcess } from "node:child_process";
import { readdirSync, readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

const VITEST = ["node_modules/vitest/vitest.mjs", "run"];
const CASE_FILES = ["src/storage/document-storage.test.ts", "src/storage/partition-sequence.test.ts"];
const CASE_NAME = "clear\\(\\) deletes every item";

/** This function gives the load: each storage test file that sets no failpoint, except the two files of the case. */
export function loadFiles(folder: string): string[] {
  return readdirSync(folder)
    .filter((name) => name.endsWith(".test.ts"))
    .sort()
    // A forward slash on each platform, because CASE_FILES and vitest use it
    .map((name) => `${folder}/${name}`)
    .filter((file) => !CASE_FILES.includes(file) && !readFileSync(file, "utf8").includes("configureFailPoint"));
}

/** This function gives the count of repeats from the first argument, or undefined for a bad argument. */
export function repeatsOf(argument: string | undefined): number | undefined {
  const repeats = Number(argument);
  return Number.isSafeInteger(repeats) && repeats >= 1 ? repeats : undefined;
}

/** This function starts vitest with the arguments, and gives its exit code. */
function vitest(args: readonly string[]): Promise<number> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [...VITEST, ...args], { stdio: "inherit" });
    child.on("exit", (code) => resolve(code ?? 1));
  });
}

async function main(): Promise<number> {
  const repeats = repeatsOf(process.argv[2]);
  if (repeats === undefined) {
    process.stderr.write("Give the number of repeats, a whole number from 1\n");
    return 2;
  }
  const load = loadFiles("src/storage");
  let stopped = false;
  let loader: ChildProcess | undefined;
  // The loop of the load: one run of the load files after the other, until the gate ends
  const runLoad = (): void => {
    if (stopped) return;
    loader = spawn(process.execPath, [...VITEST, ...load], { stdio: "ignore" });
    loader.on("exit", runLoad);
  };
  runLoad();
  try {
    for (let run = 1; run <= repeats; run += 1) {
      process.stdout.write(`::group::repeat ${run} of ${repeats}\n`);
      const code = await vitest([...CASE_FILES, "-t", CASE_NAME]);
      process.stdout.write("::endgroup::\n");
      if (code !== 0) {
        process.stderr.write(`The case failed in repeat ${run} of ${repeats}\n`);
        return 1;
      }
    }
    return 0;
  } finally {
    // At the end, stop the loop and the run of the load that is in progress
    stopped = true;
    loader?.kill();
  }
}

// The gate runs only as the main module, so a test can import its functions
if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) process.exitCode = await main();
