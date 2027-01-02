/**
 * What a browser does to the page itself, on the browser in memory of the tests: it takes the lock of the leader, it
 * stops a page for some time, it closes the connections of IndexedDB, and it kills a page. After each of them, the tabs
 * have one leader, and no write is lost.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { InMemoryStorage } from "@procedures/collections";
import { ms } from "@procedures/client";
import { IndexedDbQueueStore, IndexedDbStorage } from "../indexeddb.js";
import { FakeBrowser, FakeTab } from "../../test/fake-browser.js";
import { TabCoordinator } from "./tab-coordinator.js";

interface Item {
  readonly n: number;
}

const NAME = "notes";

const open: TabCoordinator<Item>[] = [];
afterEach(async () => {
  for (const coordinator of open.splice(0)) await coordinator.close();
});

/** A tab of an app: everything that it uses goes through the tab, so its death stops it. */
function openTab(browser: FakeBrowser, server: InMemoryStorage<Item>, copy: "shared" | "tab" = "tab") {
  const tab = new FakeTab(browser);
  const { indexedDB } = tab;
  const errors: unknown[] = [];
  const local = copy === "shared" ? new IndexedDbStorage<Item>(NAME, { indexedDB }) : new InMemoryStorage<Item>();
  const coordinator = new TabCoordinator<Item>({
    name: NAME,
    local,
    copy,
    // The close of a tab leaves the server open
    remote: () => tab.whileAlive(() => Object.assign(Object.create(server) as InMemoryStorage<Item>, { close: () => Promise.resolve() })),
    hybrid: { mode: "write-back", syncInterval: ms(5), queueStore: new IndexedDbQueueStore(`${NAME}-queue`, { indexedDB }) },
    locks: tab.locks,
    channel: tab.channel,
    retry: { delay: ms(5), maxDelay: ms(20) },
    random: () => 0,
    onError: (error) => void errors.push(error),
  });
  open.push(coordinator);
  return { tab, local, coordinator, errors };
}

type AppTab = ReturnType<typeof openTab>;

const leads = (app: AppTab): Promise<void> => vi.waitFor(() => expect(app.coordinator.role).toBe("leader"));
const follows = (app: AppTab): Promise<void> => vi.waitFor(() => expect(app.coordinator.role).toBe("follower"));

/** Two tabs, and the first one leads. */
async function twoTabs(copy?: "shared" | "tab") {
  const browser = new FakeBrowser();
  const server = new InMemoryStorage<Item>();
  const first = openTab(browser, server, copy);
  await leads(first);
  const second = openTab(browser, server, copy);
  await vi.waitFor(() => expect(second.tab.requests).toBe(1));
  return { browser, server, first, second, lock: `@procedures/store/tab:${NAME}` };
}

describe("the browser acts on a page", () => {
  it("steal(): the old leader follows, the other tab leads, and the writes of both reach the server", async () => {
    const { browser, server, first, second, lock } = await twoTabs();
    await first.local.set("a", { n: 1 });
    browser.steal(lock);
    await leads(second);
    await follows(first);
    expect(first.errors.map((error) => (error as Error).name)).toEqual(["AbortError"]);
    await first.local.set("b", { n: 2 });
    await second.local.set("c", { n: 3 });
    await vi.waitFor(async () => expect((await server.getIds()).sort()).toEqual(["a", "b", "c"]));
    expect(() => browser.steal("no such lock")).toThrow("No tab holds the lock");
  });

  it("suspend(): a page that sleeps gets no change, and it has each change after wake()", async () => {
    const { server, first, second } = await twoTabs();
    await first.local.set("a", { n: 1 });
    await vi.waitFor(async () => expect(await second.local.get("a")).toEqual({ n: 1 }));
    second.tab.suspend();
    await first.local.set("a", { n: 2 });
    await first.local.set("b", { n: 3 });
    await vi.waitFor(async () => expect(await server.size()).toBe(2));
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(await second.local.getEntries()).toEqual([["a", { n: 1 }]]);
    second.tab.wake();
    await vi.waitFor(async () => expect(await second.local.getEntries()).toEqual([["a", { n: 2 }], ["b", { n: 3 }]]));
  });

  it("closeConnections(): the stores open again, and the next writes work in each tab", async () => {
    const { browser, server, first, second } = await twoTabs("shared");
    await first.local.set("a", { n: 1 });
    await vi.waitFor(async () => expect(await server.size()).toBe(1));
    expect(first.tab.connections.length).toBeGreaterThan(0);
    browser.closeConnections();
    await first.local.set("b", { n: 2 });
    await second.local.set("c", { n: 3 });
    await vi.waitFor(async () => expect((await server.getIds()).sort()).toEqual(["a", "b", "c"]));
    expect(await second.local.size()).toBe(3);
  });

  it("kill(): the code of a dead page writes nothing, and the other tab leads", async () => {
    const { browser, server, first, second } = await twoTabs("shared");
    first.tab.kill();
    await leads(second);
    expect(browser.holder(`@procedures/store/tab:${NAME}`)).toBe(second.tab);
    // The code of the dead page runs on in the process of the test
    const write = first.local.set("dead", { n: 1 }).then(() => "written", () => "failed");
    const request = first.tab.indexedDB.open("other");
    const opened = new Promise((resolve) => request.addEventListener("success", () => resolve("open")));
    const pause = new Promise((resolve) => setTimeout(() => resolve("nothing"), 20));
    expect(await Promise.race([opened, pause])).toBe("nothing");
    expect(await Promise.race([write, pause])).not.toBe("written");
    await second.local.set("a", { n: 1 });
    await vi.waitFor(async () => expect(await server.getIds()).toEqual(["a"]));
    expect(await second.local.getIds()).toEqual(["a"]);
    open.splice(open.indexOf(first.coordinator), 1);
  });
});
