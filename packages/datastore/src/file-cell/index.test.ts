/** The tests of the client part of a file cell: the upload after a drop, the read of all the bytes, and the safe types of a view. */

import { seedOf } from "@mark1russell7/rigor-generators";
import { MAX_READ_BYTES } from "@procedures/media";
import type { MediaCall } from "@procedures/media/upload";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { cellOf, garden, sourceFile } from "../../test/file-cells.js";
import { CellFileError, readCellFile, uploadCellFiles, viewOfType } from "./index.js";

describe("uploadCellFiles and readCellFile", () => {
  it("give the same bytes back, for files of each size", async () => {
    const host = garden();
    const ada = host.as("ada");
    const step = 1024 * 1024;
    const sizes = fc.oneof(fc.integer({ min: 0, max: 3000 }), fc.constantFrom(0, step - 1, step, step + 1, 2 * step));
    await fc.assert(
      fc.asyncProperty(sizes, fc.integer({ min: 0, max: 255 }), async (size, first) => {
        const bytes = Uint8Array.from({ length: size }, (_, at) => (first + at * 31) % 256);
        const [name] = await uploadCellFiles(ada, { cell: cellOf("r1"), files: [sourceFile("a.bin", "image/png", bytes)] });
        await host.save("r1", [name]);
        const read = await readCellFile(ada, cellOf("r1"), name!);
        expect(read.type).toBe("image/png");
        expect(Buffer.compare(read.bytes, bytes)).toBe(0);
      }),
      { seed: seedOf("datastore: the bytes of a cell file"), numRuns: 15 },
    );
  });

  it("read a file that is larger than the limit of one read", async () => {
    const host = garden();
    const bytes = new Uint8Array(MAX_READ_BYTES + 3).fill(7);
    bytes[MAX_READ_BYTES + 2] = 9;
    const [name] = await uploadCellFiles(host.as("ada"), { cell: cellOf("r1"), files: [sourceFile("a.bin", "", bytes)] });
    await host.save("r1", [name]);
    expect(Buffer.compare((await readCellFile(host.as("ada"), cellOf("r1"), name!)).bytes, bytes)).toBe(0);
  });

  it("gives a new name to each file, also for two equal files, and reports the progress of each one", async () => {
    const { as } = garden();
    const progress: unknown[] = [];
    const files = ["leaf", "leaf", "root"].map((text) => sourceFile("a.txt", "text/plain", text));
    const names = await uploadCellFiles(as("ada"), { cell: cellOf("r1"), files, onProgress: (step) => progress.push(step) });
    expect(new Set(names).size).toBe(3);
    // The store has the bytes of the second file from the first one, so no chunk of it goes.
    expect(progress).toEqual([{ index: 0, received: 4, size: 4 }, { index: 2, received: 4, size: 4 }]);
  });

  it("sends a chunk again after a cut", async () => {
    const host = garden();
    const ada = host.as("ada");
    let cuts = 0;
    const cut: MediaCall = async (path, input) => {
      const answer = await ada(path, input);
      // The store has the chunk, but its answer does not arrive.
      if (path[1] === "chunk" && cuts++ === 0) throw new Error("the connection closed");
      return answer;
    };
    const [name] = await uploadCellFiles(cut, { cell: cellOf("r1"), files: [sourceFile("a.txt", "text/plain", "leaf")] });
    await host.save("r1", [name]);
    expect(cuts).toBe(1);
    expect(Buffer.from((await readCellFile(ada, cellOf("r1"), name!)).bytes).toString()).toBe("leaf");
  });

  it("stops for an aborted signal, and throws the code of a refused read", async () => {
    const { as } = garden();
    const files = [sourceFile("a.txt", "text/plain", "leaf")];
    await expect(uploadCellFiles(as("ada"), { cell: cellOf("r1"), files, signal: AbortSignal.abort(new Error("stop")) })).rejects.toThrow("stop");
    const error = await readCellFile(as("ben"), cellOf("r1"), "cell-1").catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(CellFileError);
    expect(error).toMatchObject({ name: "CellFileError", code: "NOT_FOUND" });
  });
});

it.each([
  ["image/png", true, "image/png"],
  ["IMAGE/JPEG", true, "image/jpeg"],
  ["text/plain; charset=utf-8", false, "text/plain"],
  ["application/pdf", false, "application/pdf"],
  ["text/html", false, "application/octet-stream"],
  ["image/svg+xml", false, "application/octet-stream"],
  ["application/xhtml+xml", false, "application/octet-stream"],
  ["", false, "application/octet-stream"],
])("the view of the type %j: picture %s, opens as %s", (type, picture, openAs) => {
  expect(viewOfType(type)).toEqual({ picture, openAs });
});
