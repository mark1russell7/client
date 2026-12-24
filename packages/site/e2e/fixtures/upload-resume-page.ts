/**
 * The entry of the page of `upload-resume.spec.ts`: the test bundles it for the browser with Vite. Each load of the
 * page goes on with the open uploads of IndexedDB, as a page of an app does. The body shows the state of the last start.
 */

import { Client, HttpTransport, pathToMethod } from "@procedures/client/browser";
import { addMedia } from "@procedures/media";
import { indexedDbUploadJournal, keepUploadsGoing, uploadKept } from "@procedures/media/resume";
import { mediaIdOf, type MediaCall } from "@procedures/media/upload";

const CHUNK_BYTES = 64 * 1024;

const client = new Client(new HttpTransport({ baseUrl: `${location.origin}/api` }));
const call: MediaCall = (path, input) => client.call(pathToMethod([...path]), input);
const journal = indexedDbUploadJournal();

const going = keepUploadsGoing(call, {
  journal,
  chunkBytes: CHUNK_BYTES,
  // The browser can free the lock of the old page after the load of the new page
  againMs: 500,
  onResumed: (states) => {
    document.body.dataset["resumed"] = JSON.stringify(states.map((upload) => ({ name: upload.name, state: upload.state, sentBytes: upload.state === "done" ? upload.result.sentBytes : 0 })));
  },
});

(globalThis as Record<string, unknown>)["uploads"] = {
  /** This function makes a file of a pattern, and starts its upload. The body shows the end of the upload. */
  async start(name: string, size: number): Promise<string> {
    const bytes = new Uint8Array(size);
    for (let at = 0; at < size; at += 1) bytes[at] = (at * 31 + (at >> 8)) & 0xff;
    const file = new File([bytes], "plan.bin", { type: "application/octet-stream" });
    const id = await mediaIdOf(async ({ start, end }) => new Uint8Array(await file.slice(start, end).arrayBuffer()), { size });
    const media = addMedia({ $media: {}, $data: { file: null } }, { path: "/file", type: file.type, size, sha256: id });
    void going.resume().then(() => uploadKept(call, { journal, name, document: media, files: [{ id, source: file }], chunkBytes: CHUNK_BYTES })).then(
      ({ sentBytes, kept }) => (document.body.dataset["uploaded"] = JSON.stringify({ sentBytes, kept })),
      (error: unknown) => (document.body.dataset["uploaded"] = String(error)),
    );
    return id;
  },
  open: async (): Promise<string[]> => (await journal.list()).map(({ name }) => name),
};
