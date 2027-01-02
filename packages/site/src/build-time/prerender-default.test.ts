import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { prerenderMode } from "@mark1russell7/site-pages";
import { describe, expect, it } from "vitest";
import { prerenderDefault } from "./prerender-default";

describe("the prerender mode of a build with no SITE_PRERENDER", () => {
  it("prerenders on a computer when Chromium starts", () => {
    for (const env of [{}, { CI: "" }, { CI: "false" }, { CI: "0" }]) expect(prerenderMode(undefined, prerenderDefault(env))).toBe("auto");
  });

  it("does not prerender in CI, where most jobs build the packages for their tests", () => {
    expect(prerenderMode(undefined, prerenderDefault({ CI: "true" }))).toBe("off");
  });

  // The mutation tests run in a copy of this one package, so the other files of the repository are not next to it
  it.skipIf(process.env["STRYKER_MUTATOR_WORKER"] !== undefined)("prerenders in CI for a job that asks for the pages, as the site config does", async () => {
    expect(prerenderMode("1", prerenderDefault({ CI: "true" }))).toBe("on");
    const config = await readFile(join(import.meta.dirname, "..", "..", "..", "..", ".github", "site.json"), "utf8");
    expect(config).toContain('"SITE_PRERENDER": "1"');
  });
});
