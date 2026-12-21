/** A real run of `ps`, which reads and changes nothing. It starts on Linux and macOS. */

import { describe, expect, it } from "vitest";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import shellModule from "@procedures/shell/module";
import { psModule } from "./module.js";
import type { PsListOutput } from "./procedures.js";

describe.skipIf(process.platform === "win32")("ps.list on the host", () => {
  it("finds this process", async () => {
    const registry = createRegistry(shellModule, psModule);
    const { processes } = await outputValue<PsListOutput>(await invokePath(["ps", "list"], { pids: [process.pid] }, { registry }));
    expect(processes).toHaveLength(1);
    expect(processes[0]).toMatchObject({ pid: process.pid, ppid: process.ppid });
    expect(processes[0]?.rssBytes).toBeGreaterThan(0);
    expect(processes[0]?.commandLine).toContain("node");
  });
});
