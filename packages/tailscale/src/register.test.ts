/** The root registers nothing, and the program of the host has its rule on each system. */

import { afterEach, describe, expect, it, vi } from "vitest";
import { PROCEDURE_REGISTRY } from "@procedures/client";
import * as root from "./index.js";

/** True when the program of the install folder of Windows is there. */
const installed = vi.hoisted(() => ({ there: false }));
vi.mock("node:fs", async (importOriginal) => ({ ...(await importOriginal<typeof import("node:fs")>()), existsSync: () => installed.there }));

describe("registration", () => {
  it("registers nothing on an import of the root, and registers the procedures on an import of ./register", async () => {
    const paths = root.tailscaleModule.procedures.map(({ path }) => path);
    expect(paths.length).toBeGreaterThan(0);
    for (const path of paths) expect(PROCEDURE_REGISTRY.get(path)).toBeUndefined();
    await import("./register.js");
    for (const path of paths) expect(PROCEDURE_REGISTRY.get(path)).toBeDefined();
  });

  it("gives the module of the package when the host has no settings", () => {
    expect(root.createTailscaleModule()).toBe(root.tailscaleModule);
  });
});

describe("the program of the host", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("is the program of the install folder only on Windows, and only when it is there", () => {
    vi.stubEnv("TAILSCALE_EXE", "");
    const platform = vi.spyOn(process, "platform", "get").mockReturnValue("win32");
    installed.there = true;
    expect(root.tailscaleExecutable()).toBe("C:\\Program Files\\Tailscale\\tailscale.exe");
    installed.there = false;
    expect(root.tailscaleExecutable()).toBe("tailscale");
    installed.there = true;
    platform.mockReturnValue("linux");
    expect(root.tailscaleExecutable()).toBe("tailscale");
  });
});
