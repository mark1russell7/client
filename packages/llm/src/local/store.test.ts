/**
 * The tests of the parts that read the browser: the private file store of the origin, and the facts of the connection.
 * A fake directory has the behavior of OPFS: a write goes to a new copy, and `close` replaces the old copy.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ConnectionFacts } from "./fetch-step.js";
import { keptFile } from "./keep.js";
import { SEARCH_MODEL, type KeptFile } from "./models.js";
import {
  connectionOf,
  hasFileStore,
  originStore,
  pageNavigator,
  pageStore,
  pageWindow,
  watchConnection,
  type DirectoryLike,
  type NavigatorLike,
  type StorageLike,
  type WindowLike,
} from "./store.js";

/** A fake directory of OPFS. */
function fakeDirectory(): DirectoryLike & { readonly files: Map<string, Blob> } {
  const files = new Map<string, Blob>();
  const notFound = (): Error => Object.assign(new Error("A requested file or directory could not be found."), { name: "NotFoundError" });
  return {
    files,
    getFileHandle: async (name, options) => {
      if (!files.has(name) && options?.create !== true) throw notFound();
      return {
        getFile: async () => files.get(name) ?? new Blob([]),
        createWritable: async () => {
          const chunks: Uint8Array[] = [];
          return {
            write: async (chunk) => {
              chunks.push(chunk.slice());
            },
            close: async () => {
              files.set(name, new Blob(chunks as Uint8Array<ArrayBuffer>[]));
            },
            abort: async () => {
              chunks.length = 0;
            },
          };
        },
      };
    },
    removeEntry: async (name) => {
      if (!files.delete(name)) throw notFound();
    },
    keys: async function* () {
      yield* files.keys();
    },
  };
}

/** This function gives the error that a call throws, or undefined. */
function thrown(call: () => unknown): unknown {
  try {
    call();
  } catch (error) {
    return error;
  }
  return undefined;
}

const BYTES = new TextEncoder().encode("model bytes");
const KEPT: KeptFile = { file: "m.gguf", bytes: BYTES.length };

describe("originStore", () => {
  it("keeps a file at close, asks to persist, and lists and removes it", async () => {
    const directory = fakeDirectory();
    const persist = vi.fn(async () => true);
    const store = originStore({ getDirectory: async () => directory, persist });
    expect(await store.read(KEPT)).toBeUndefined();

    const sink = await store.open(KEPT);
    expect(persist).toHaveBeenCalledTimes(1);
    await sink.write(BYTES);
    await sink.close();
    expect((await store.read(KEPT))?.size).toBe(BYTES.length);
    expect(await store.read({ file: KEPT.file })).toBeDefined();
    expect(await store.read({ ...KEPT, bytes: 1 })).toBeUndefined();
    expect(await store.names()).toEqual([KEPT.file]);

    await store.remove(KEPT);
    expect(await store.names()).toEqual([]);
    // A second remove finds no file, and gives no error.
    await expect(store.remove(KEPT)).resolves.toBeUndefined();
  });

  it("drops a copy at abort, and works with no persist and with a persist that fails", async () => {
    const directory = fakeDirectory();
    const plain = originStore({ getDirectory: async () => directory });
    const sink = await plain.open(KEPT);
    await sink.write(BYTES);
    await sink.abort();
    expect(directory.files.get(KEPT.file)).toBeUndefined();

    const refusing = originStore({ getDirectory: async () => directory, persist: async () => Promise.reject(new Error("refused")) });
    await (await refusing.open(KEPT)).close();
    expect(directory.files.has(KEPT.file)).toBe(true);
  });

  it("keeps a model file through keptFile", async () => {
    const directory = fakeDirectory();
    const store = originStore({ getDirectory: async () => directory });
    const file = await keptFile(KEPT, "/models/m.gguf", store, { fetch: async () => new Response(BYTES) });
    expect(file.size).toBe(BYTES.length);
    expect([...directory.files.keys()]).toEqual([KEPT.file]);
  });
});

describe("the store of the page", () => {
  it("is there only when the browser has OPFS", () => {
    const storage: StorageLike = { getDirectory: async () => fakeDirectory() };
    expect(hasFileStore({ storage })).toBe(true);
    expect(hasFileStore({ storage: {} })).toBe(false);
    expect(hasFileStore({})).toBe(false);
    expect(hasFileStore(undefined)).toBe(false);
    expect(pageStore({ storage })).toBeDefined();
    expect(thrown(() => pageStore({}))).toMatchObject({ code: "NO_FILE_STORE" });
  });

  it("reads the navigator and the window of the host", () => {
    // Node has a navigator with no file store, and its global object has no events online and offline.
    expect(pageNavigator()).toBe((globalThis as unknown as { navigator?: NavigatorLike }).navigator);
    expect(hasFileStore()).toBe(false);
    expect(thrown(() => pageStore())).toMatchObject({ code: "NO_FILE_STORE" });
    expect(pageWindow()).toBeUndefined();
  });
});

/** A fake connection with the event `change`. */
interface FakeConnection {
  type?: string;
  saveData?: boolean;
  addEventListener(type: "change", listener: () => void): void;
  removeEventListener(type: "change", listener: () => void): void;
  fire(): void;
  count(): number;
}

function fakeConnection(facts: { type?: string; saveData?: boolean }): FakeConnection {
  const listeners = new Set<() => void>();
  return {
    ...facts,
    addEventListener: (_type, listener) => listeners.add(listener),
    removeEventListener: (_type, listener) => listeners.delete(listener),
    fire: () => {
      for (const listener of listeners) listener();
    },
    count: () => listeners.size,
  };
}

/** A fake window with the events `online` and `offline`. */
function fakeWindow(): WindowLike & { fire: (type: "online" | "offline") => void; count: () => number } {
  const listeners = new Map<string, Set<() => void>>();
  const of = (type: string): Set<() => void> => {
    const set = listeners.get(type) ?? new Set();
    listeners.set(type, set);
    return set;
  };
  return {
    addEventListener: (type, listener) => of(type).add(listener),
    removeEventListener: (type, listener) => of(type).delete(listener),
    fire: (type) => {
      for (const listener of of(type)) listener();
    },
    count: () => [...listeners.values()].reduce((sum, set) => sum + set.size, 0),
  };
}

describe("the facts of the connection", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("give only the fields that the browser gives", () => {
    expect(connectionOf({ onLine: true, connection: { type: "cellular", saveData: false } })).toEqual({ online: true, type: "cellular", saveData: false });
    expect(connectionOf({ onLine: false })).toEqual({ online: false });
    expect(connectionOf({ connection: { saveData: true } })).toEqual({ saveData: true });
    expect(connectionOf({})).toEqual({});
    expect(connectionOf(undefined)).toEqual({});
  });

  it("change with the network type and with online and offline, until the stop", () => {
    const connection = fakeConnection({ type: "wifi", saveData: false });
    const navigator: { onLine: boolean; connection: typeof connection } = { onLine: true, connection };
    const page = fakeWindow();
    const seen: ConnectionFacts[] = [];
    const stop = watchConnection((facts) => seen.push(facts), navigator, page);

    connection.type = "cellular";
    connection.fire();
    navigator.onLine = false;
    page.fire("offline");
    navigator.onLine = true;
    page.fire("online");
    expect(seen.map((facts) => [facts.online, facts.type])).toEqual([
      [true, "cellular"],
      [false, "cellular"],
      [true, "cellular"],
    ]);

    stop();
    expect(connection.count()).toBe(0);
    expect(page.count()).toBe(0);
  });

  it("watch the window of the page by default, and a browser with no connection facts", () => {
    const page = fakeWindow();
    vi.stubGlobal("addEventListener", page.addEventListener);
    vi.stubGlobal("removeEventListener", page.removeEventListener);
    expect(pageWindow()).toBeDefined();
    const seen: ConnectionFacts[] = [];
    const stop = watchConnection((facts) => seen.push(facts), { onLine: true });
    page.fire("online");
    expect(seen).toEqual([{ online: true }]);
    stop();
    expect(page.count()).toBe(0);
  });

  it("watch nothing in a host with no navigator and no window", () => {
    const stop = watchConnection(() => undefined, undefined, undefined);
    expect(() => stop()).not.toThrow();
    // A connection with no events gives no error.
    const quiet = watchConnection(() => undefined, { connection: { type: "wifi" } }, undefined);
    expect(() => quiet()).not.toThrow();
  });
});

describe("the search model in the store", () => {
  it("is not kept when the file has another size", async () => {
    const directory = fakeDirectory();
    directory.files.set(SEARCH_MODEL.file, new Blob([BYTES]));
    expect(await originStore({ getDirectory: async () => directory }).read(SEARCH_MODEL)).toBeUndefined();
  });
});
