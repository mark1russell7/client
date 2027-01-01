import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { expect, it } from "vitest";

it.runIf(process.env["CI"])("measures the reads", async () => {
  const cwd = fileURLToPath(new URL("..", import.meta.url));
  const arms = [...Array(12).fill([]), ...Array(10).fill(["--leak", "pointer"]), ["--leak", "object"], ["--leak", "object"]] as string[][];
  const lines: string[] = [];
  const work = async (): Promise<void> => {
    for (let arm = arms.shift(); arm !== undefined; arm = arms.shift()) {
      const { stdout } = await promisify(execFile)(process.execPath, ["--expose-gc", "--import", "tsx", "bench/zz-arm.ts", "--calls", "8000", "--windows", "4", ...arm], { cwd, maxBuffer: 1e8 });
      const { objectsPerHalf, arrays, changed, perWindow } = JSON.parse(stdout.split("http-heap ").at(-1)!);
      lines.push("ZZREAD " + process.version + " " + (arm[1] ?? "none") + " " + JSON.stringify({ objectsPerHalf, arrays, changed: arm.length === 0 ? changed : undefined, perWindow }));
    }
  };
  await Promise.all([work(), work(), work(), work()]);
  console.log(lines.join("\n"));
  expect(lines).toHaveLength(24);
}, 900_000);
