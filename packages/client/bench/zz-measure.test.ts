import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { expect, it } from "vitest";

it.runIf(process.env["CI"])("measures the reads", async () => {
  const cwd = fileURLToPath(new URL("..", import.meta.url));
  const arms = [...Array(10).fill([]), ...Array(10).fill(["--leak", "pointer"]), ...Array(4).fill(["--leak", "table"]), ["--leak", "object"], ["--leak", "object"]] as string[][];
  const lines: string[] = [];
  const work = async (): Promise<void> => {
    for (let arm = arms.shift(); arm !== undefined; arm = arms.shift()) {
      const { stdout } = await promisify(execFile)(process.execPath, ["--expose-gc", "--import", "tsx", "bench/zz-arm.ts", "--calls", "8000", "--windows", "4", ...arm], { cwd, maxBuffer: 1e8 });
      const { objectsPerPart, arrays, changed, perWindow } = JSON.parse(stdout.split("http-heap ").at(-1)!);
      lines.push("ZZREAD " + process.version + " " + (arm[1] ?? "none") + " " + JSON.stringify({ objectsPerPart, arrays, changed: arm.length === 0 ? changed : undefined, perWindow }));
    }
  };
  await Promise.all([work(), work(), work(), work()]);
  console.log(lines.join("\n"));
  expect(lines).toHaveLength(26);
}, 900_000);
