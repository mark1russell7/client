/**
 * The harness builds the procedures subject from the files that `image.files` of `subject.json` names. Nothing else of
 * the checkout is in the context of the image. This test holds the two files of the subject equal to the checkout:
 *
 * - Each name of `image.files` is in the repository. The harness stops at the first name that is not there, and each cell fails.
 * - Each `COPY` of the `Dockerfile` reads a path that `image.files` gives.
 * - `image.files` has the folder `patches` when, and only when, the workspace file names a patch. The install reads each patch.
 */

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";

/** The part of `subject.json` that this test reads. */
interface Subject {
  readonly image: { readonly dockerfile: string; readonly files: readonly string[] };
}

const root = new URL("../", import.meta.url);
const read = (path: string): string => readFileSync(new URL(path, root), "utf8");
const subject = JSON.parse(read("harness/procedures-subject/subject.json")) as Subject;

/** This function gives the paths that the `COPY` lines of a Dockerfile read from the context. A copy from a stage reads no context. */
const copiedPaths = (dockerfile: string): string[] =>
  dockerfile
    .split("\n")
    .filter((line) => line.startsWith("COPY ") && !line.includes("--from="))
    .flatMap((line) => line.split(/\s+/).slice(1, -1));

/** This function gives each path that no name of the list holds, as the file itself or as a folder above it. */
const outside = (paths: readonly string[], files: readonly string[]): string[] =>
  paths.filter((path) => !files.some((file) => path === file || path.startsWith(`${file}/`)));

describe("the files of the procedures subject", () => {
  it("are all in the repository", () => {
    assert.deepEqual(subject.image.files.filter((file) => !existsSync(new URL(file, root))), []);
  });

  it("have each path that the Dockerfile copies", () => {
    const copied = copiedPaths(read(subject.image.dockerfile));
    assert.ok(copied.length > 0, "the Dockerfile has no COPY line");
    assert.deepEqual(outside(copied, subject.image.files), []);
  });

  it("have the patches when the workspace file names a patch, and only then", () => {
    assert.equal(subject.image.files.includes("patches"), /^patchedDependencies:/m.test(read("pnpm-workspace.yaml")));
  });

  it("show a path of the Dockerfile that they do not have", () => {
    assert.deepEqual(outside(copiedPaths("COPY a/b ./b\nCOPY --from=build /x ./\nCOPY patches ./patches\n"), ["a"]), ["patches"]);
  });
});
