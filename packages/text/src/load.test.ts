import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRegistry } from "@procedures/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { textModule } from "./module.js";
import { textLoad } from "./procedures/text/load.js";
import { textSearch } from "./procedures/text/search.js";

let folder = "";

beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), "procedures-text-"));
  await mkdir(join(folder, "guide", "water"), { recursive: true });
  await mkdir(join(folder, "node_modules", "x"), { recursive: true });
  await writeFile(join(folder, "readme.md"), "# Notes\n\nKeep a list of the supplies.");
  await writeFile(join(folder, "guide", "water", "boil.md"), "Boil the water for one minute.");
  await writeFile(join(folder, "guide", "lights.txt"), "Test the lantern each month.");
  await writeFile(join(folder, "guide", "photo.png"), "not text");
  await writeFile(join(folder, "node_modules", "x", "skip.md"), "Boil this too.");
});

afterAll(async () => {
  await rm(folder, { recursive: true, force: true });
});

describe("text.load", () => {
  it("reads the Markdown and text files in the order of the paths, with ids from the folder", async () => {
    const out = await textLoad({ folder });
    expect(out.sources.map((each) => each.id)).toEqual(["guide/lights.txt", "guide/water/boil.md", "readme.md"]);
    expect(out.sources[1]).toEqual({ id: "guide/water/boil.md", source: "guide/water/boil.md", text: "Boil the water for one minute." });
    expect(out.bytes).toBe(out.sources.reduce((sum, each) => sum + Buffer.byteLength(each.text), 0));
  });

  it("applies the include and the ignore patterns", async () => {
    expect((await textLoad({ folder, include: ["guide/**"], ignore: ["**/*.png"] })).sources.map((each) => each.id)).toEqual(["guide/lights.txt", "guide/water/boil.md"]);
  });

  it("refuses more files or more bytes than the limits", async () => {
    await expect(textLoad({ folder, maxFiles: 2 })).rejects.toThrow(/3 files match, more than maxFiles \(2\)/);
    await expect(textLoad({ folder, maxBytes: 10 })).rejects.toThrow(/more than maxBytes \(10\)/);
  });

  it("gives sources that text.search reads", async () => {
    const { sources } = await textLoad({ folder });
    const out = await textSearch({ query: "boil water", sources });
    expect(out.context).toBe("[1] guide/water/boil.md\nBoil the water for one minute.");
  });

  it("declares a read of the files and the input that names a path", () => {
    const metadata = createRegistry(textModule).get(["text", "load"])?.metadata;
    expect(metadata?.effects).toEqual({ reads: ["fs"], writes: [], idempotent: true, destructive: false });
    expect(metadata?.fsRoot).toEqual({ paths: ["folder"] });
  });
});
