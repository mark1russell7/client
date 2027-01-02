/// <reference lib="dom" />
/**
 * The small page of the browser test: the saved copy of a live query. It shows the rows of the copy before it speaks to
 * the server, and shows them again after each change. Its function `savedPosition` reads the position that IndexedDB holds.
 */

import { HybridStorage, IndexedDbStorage, IndexedDbSyncStateStore } from "@procedures/store/browser";
import { longPollStrategy, type LiveCaller } from "../src/contract/live/reader.js";
import { liveQueryRemote } from "../src/contract/live/remote.js";
import type { LiveRow } from "../src/contract/live/format.js";

const caller: LiveCaller = {
  async call<TReq, TRes>(_method: unknown, payload: TReq): Promise<TRes> {
    const answer = await fetch("/read", { method: "POST", body: JSON.stringify(payload) });
    if (!answer.ok) throw new Error(`the server answered ${answer.status}`);
    return (await answer.json()) as TRes;
  },
  stream: () => {
    throw new Error("The page uses a long poll");
  },
};
const remote = liveQueryRemote(longPollStrategy(caller, ["test", "live"], 200), { retryMs: 50, maxRetryMs: 200 });
const syncState = new IndexedDbSyncStateStore("test-position");
Object.assign(globalThis, { savedPosition: async () => (await syncState.load())?.cursor?.split("@")[0] });
const copy = new HybridStorage<LiveRow>(remote, {
  mode: "read-only",
  syncOnInit: false,
  feed: remote,
  local: new IndexedDbStorage<LiveRow>("test-rows"),
  syncState,
});
const list = document.querySelector<HTMLElement>("#rows")!;
const show = async (): Promise<void> => {
  const rows = (await copy.getAll()).sort((a, b) => (a.id < b.id ? -1 : 1));
  list.textContent = rows.map(({ id, values }) => `${id}=${String(values["n"])}`).join(" ");
};
copy.observe(() => void show());
await show();
