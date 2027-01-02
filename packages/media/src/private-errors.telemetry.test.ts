/** The errors of the store: the caller gets a code and no place of the store, and no span, log record or point has a name, an id or a path. */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { blobStore, folderBytes } from "@mark1russell7/backup";
import { sha256Hex } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { captureCall } from "@procedures/client/testing";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createMediaModule } from "./module.js";
import { mediaRefValue } from "./reference.js";
import { mediaStore } from "./store.js";
import { addMedia } from "./transfer.js";

const SECRET = "zq7private";
const NAME = `salary-${SECRET}`;
const BYTES = new TextEncoder().encode("plan of the shelter");
const ID = sha256Hex(BYTES);
const OTHER_ID = sha256Hex(new TextEncoder().encode("another plan"));
const folder = mkdtempSync(join(tmpdir(), `${SECRET}-`));
const capture = captureTelemetry();
let unregister: () => void = () => undefined;
beforeAll(() => {
  unregister = capture.register();
});
afterAll(async () => {
  unregister();
  await capture.shutdown();
  rmSync(folder, { recursive: true, force: true });
});

const document = (size: number) => addMedia({ $media: {}, $data: { file: null } }, { path: "/file", type: "text/plain", size, sha256: ID });

/** A store in a new folder with one complete file, and its procedures. */
async function setup(holders: boolean) {
  const blobs = blobStore(folderBytes(mkdtempSync(join(folder, "store-"))));
  const store = mediaStore(blobs);
  const { token } = await store.putDocument(NAME, document(BYTES.length));
  await store.putChunk(ID, 0, BYTES, token);
  const registry = createRegistry(
    createMediaModule({ store, texts: { read: async () => ({ state: "none", why: "no text" }) }, ...(holders ? { holders: { page: () => ({ file: mediaRefValue(ID) }) } } : {}) }),
  );
  return { blobs, token, call: (path: string, input: unknown) => captureCall(capture, registry, path.split("."), input) };
}

/** This function holds that the call failed with the code, and that nothing private went to the telemetry. */
function expectPrivate(result: Awaited<ReturnType<typeof captureCall>>, code: string): void {
  expect(result.error).toMatchObject({ code });
  // The test reads each span, and not only the spans of this package
  expect(result.spans.length).toBeGreaterThan(0);
  expect(result.exported).toContain(code);
  for (const secret of [SECRET, ID, OTHER_ID]) expect(result.exported).not.toContain(secret);
}

describe("an error of a procedure media.*", () => {
  let host: Awaited<ReturnType<typeof setup>>;
  beforeEach(async () => {
    host = await setup(false);
  });

  it("puts only its code into the spans, and the caller still has the message", async () => {
    const refused = await host.call("media.status", { name: NAME, token: "0".repeat(32) });
    expectPrivate(refused, "NOT_OWNER");
    expect((refused.error as Error).message).toContain(NAME);
    expectPrivate(await host.call("media.want", { name: NAME }), "NOT_OWNER");
    expectPrivate(await host.call("media.chunk", { id: OTHER_ID, offset: 0, base64: "AAAA" }), "NOT_OWNER");
    expectPrivate(await host.call("media.read", { id: ID, offset: 999 }), "BAD_RANGE");
    expectPrivate(await host.call("media.put", { name: NAME, document: document(3) }), "NOT_OWNER");
  });

  it("gives the code DAMAGED and no path of the store to the caller, for a lost chunk and for each record that is not correct", async () => {
    const check = async (path: string, input: unknown): Promise<void> => {
      const result = await host.call(path, input);
      expectPrivate(result, "DAMAGED");
      expect((result.error as Error).message).toMatch(/is missing or damaged in the store$/);
      expect((result.error as Error).message).not.toContain(folder);
    };
    await host.blobs.delete(ID);
    await check("media.read", { id: ID });
    await check("media.text", { id: ID });
    for (const bad of ["{}", "not JSON", "\u00ff"]) {
      await host.blobs.refs.put(`media/files/${ID}`, Buffer.from(bad, "latin1"));
      await check("media.read", { id: ID });
    }
    for await (const ref of host.blobs.refs.names("media/docs/")) await host.blobs.refs.put(ref, Buffer.from("not JSON"));
    await check("media.status", { name: NAME, token: host.token });
  });

  it("gives the same answer to a reader through a document", async () => {
    const page = await setup(true);
    await page.blobs.delete(ID);
    for (const path of ["media.ref.read", "media.ref.text"]) {
      const result = await page.call(path, { kind: "page", holder: NAME, path: "/file" });
      expectPrivate(result, "DAMAGED");
      expect((result.error as Error).message).not.toContain(folder);
    }
  });
});
