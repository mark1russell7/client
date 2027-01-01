/** The load of the YAML module: a load that fails does not stay for the next call. */

import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.doUnmock("./yaml.js");
  vi.resetModules();
});

it("loads the module again after a load that failed", async () => {
  let loads = 0;
  vi.doMock("./yaml.js", () => {
    loads += 1;
    if (loads === 1) throw new Error("the disk is not ready");
    return { parseYaml: () => "loaded" };
  });
  const { loadYaml } = await import("./yaml-load.js");
  await expect(loadYaml()).rejects.toThrow();
  const { parseYaml } = await loadYaml();
  expect(parseYaml("a")).toBe("loaded");
});
