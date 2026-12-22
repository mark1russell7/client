/**
 * The convergence law of the sync: one server, two browsers with some tabs each, and the faults of a seeded plan between
 * them. After the faults stop and each leader syncs, each tab and the server hold the same records.
 *
 * - Each browser reaches the server through its own fault proxy of rigor-proxy, over HTTP. The plan of rigor-chaos cuts
 *   and resets the connections. It also delays, splits and stalls their frames. A cut of the direction `down` loses the
 *   answer of a write that the server took.
 * - The tabs write and delete the same few ids at the same time. Some leaders die in the middle of a push, and a new tab opens.
 * - A second law tells that no write goes without a word: the server had the write, or a hook got it, or its browser
 *   wrote the id again.
 *
 * A seed fixes the writes and the plans. The order of the answers is real, so a run can differ from the run before it.
 */

import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { afterEach, describe, expect, it } from "vitest";
import { faultPlan } from "@mark1russell7/rigor-chaos";
import { random, type Random } from "@mark1russell7/rigor-generators";
import { startFaultProxy, type FaultProxy } from "@mark1russell7/rigor-proxy";
import { Client, createCollectionProcedures, createRegistry, defineModule, HttpTransport, ms, ProcedureServer } from "@procedures/client";
import { HttpServerTransport } from "@procedures/client/node";
import { InMemoryStorage, type CollectionStorage } from "@procedures/collections";
import { FakeBrowser, FakeTab } from "../../test/fake-browser.js";
import { IndexedDbQueueStore, IndexedDbStorage, IndexedDbSyncStateStore } from "../indexeddb.js";
import { ApiStorage } from "./api.js";
import type { DroppedWrite, HybridStorageOptions } from "./hybrid.js";
import { TabCoordinator } from "./tab-coordinator.js";

/** `rev` is new for each write, so it names the write. `merged` holds the writes that a merge put together. */
type Item = { id: string; rev: string; merged?: string[] };
type Copy = "shared" | "tab";
type Policy = "remote" | "local" | "merge";

const NAME = "notes";
/** Few ids, so the browsers often write the same id. */
const IDS = ["a", "b", "c", "d"];
const STEPS = 60;
/** The rounds of the syncs after the faults. The last round changes nothing. */
const ROUNDS = 3;

const versionOf = (item: Item): string => item.rev;
const writesOf = (item: Item): string[] => [...new Set([item.rev, ...(item.merged ?? [])])];
const pause = (time: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, time));

const stops: (() => unknown)[] = [];
afterEach(async () => {
  for (const stop of stops.splice(0).reverse()) await stop();
});

/** The server of the collection over HTTP, and each write that its storage took. */
async function openServer() {
  const data = new InMemoryStorage<Item>({ versionOf });
  const taken = new Set<string>();
  data.observe((batch) => {
    for (const change of batch) if (change.type === "set") for (const rev of writesOf(change.value)) taken.add(rev);
  });
  const app = express();
  const http = createServer(app);
  const server = new ProcedureServer({
    registry: createRegistry(defineModule("@procedures/store/convergence", createCollectionProcedures(NAME))),
    collections: { [NAME]: data as CollectionStorage<unknown> },
  });
  server.registerFromRegistry();
  server.addTransport(new HttpServerTransport(server, { app, httpServer: http }));
  await server.start();
  await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", () => resolve()));
  stops.push(async () => {
    await server.stop();
    http.closeAllConnections();
    await new Promise<void>((resolve) => http.close(() => resolve()));
  });
  return { data, taken, port: (http.address() as AddressInfo).port };
}

/** The storage of the server behind a port. A call that gets no answer fails after its time limit. */
const apiOf = (port: number): ApiStorage<Item> =>
  new ApiStorage<Item>(new Client(new HttpTransport({ baseUrl: `http://127.0.0.1:${String(port)}/api` })), {
    collection: NAME,
    retry: false,
    timeout: ms(150),
  });

/** An object of a tab. After the death of the tab, a call never starts, and an answer never comes. */
function whileAlive<S extends object>(tab: FakeTab, target: () => S): S {
  const never = new Promise<never>(() => undefined);
  return new Proxy(target(), {
    get(_, property) {
      const object = target();
      const value: unknown = Reflect.get(object, property, object);
      if (typeof value !== "function") return value;
      return (...args: unknown[]) => {
        if (tab.dead) return never;
        const result = (value as (...a: unknown[]) => unknown).apply(object, args);
        if (!(result instanceof Promise)) return result;
        return result.then(
          (answer: unknown) => (tab.dead ? never : answer),
          (error: unknown) => (tab.dead ? never : Promise.reject(error as Error)),
        );
      };
    },
  });
}

/** A write of a browser that a hook or the server must account for. A delete has no `rev`. */
interface Write {
  readonly id: string;
  readonly rev?: string;
}

const conflictOptions = (policy: Policy): Partial<HybridStorageOptions> => ({
  conflictResolution: policy,
  ...(policy === "merge" && {
    mergeFn: ((local: Item, remote: Item): Item => ({
      id: local.id,
      rev: `${local.rev}+${remote.rev}`,
      merged: [...new Set([...writesOf(local), ...writesOf(remote)])],
    })) as unknown as NonNullable<HybridStorageOptions["mergeFn"]>,
  }),
});

/** A browser with its tabs, its writes in their order, and each write that a hook got. */
class Device {
  readonly browser = new FakeBrowser();
  readonly writes: Write[] = [];
  readonly told = new Set<string>();
  tabs: ReturnType<Device["open"]>[] = [];
  /** False after the faults stop: then the calls go to the server with no proxy between them. */
  faults = true;

  readonly name: string;
  readonly copy: Copy;
  readonly policy: Policy;
  readonly server: ApiStorage<Item>;
  readonly behindProxy: ApiStorage<Item>;

  constructor(name: string, copy: Copy, policy: Policy, server: ApiStorage<Item>, behindProxy: ApiStorage<Item>) {
    this.name = name;
    this.copy = copy;
    this.policy = policy;
    this.server = server;
    this.behindProxy = behindProxy;
  }

  private open() {
    const tab = new FakeTab(this.browser);
    const { indexedDB } = this.browser;
    const local = this.copy === "shared" ? new IndexedDbStorage<Item>(NAME, { indexedDB }) : new InMemoryStorage<Item>();
    const onDropped = (drop: DroppedWrite): void => {
      if (drop.value) for (const rev of writesOf(drop.value as Item)) this.told.add(rev);
    };
    const coordinator = new TabCoordinator<Item>({
      name: NAME,
      local,
      copy: this.copy,
      remote: () => whileAlive(tab, () => (this.faults ? this.behindProxy : this.server)),
      hybrid: {
        mode: "write-back",
        syncInterval: ms(0),
        versionOf: versionOf as NonNullable<HybridStorageOptions["versionOf"]>,
        queueStore: whileAlive(tab, () => new IndexedDbQueueStore(`${NAME}-queue`, { indexedDB })),
        ...(this.copy === "shared" && { syncState: whileAlive(tab, () => new IndexedDbSyncStateStore(`${NAME}-sync`, { indexedDB })) }),
        ...conflictOptions(this.policy),
        onDropped,
      },
      locks: tab.locks,
      channel: tab.channel,
      ...(this.copy === "tab" && { snapshot: true }),
      retry: { delay: ms(5), maxDelay: ms(20) },
      // The faults make errors of the sync by design
      onError: () => undefined,
    });
    return { tab, local, coordinator };
  }

  openTab(): void {
    this.tabs.push(this.open());
  }

  get leader() {
    return this.tabs.find(({ coordinator }) => coordinator.isLeader);
  }

  async write(draw: Random, step: number): Promise<void> {
    const { local } = draw.pick(this.tabs);
    const id = draw.pick(IDS);
    if (draw.chance(0.2)) {
      this.writes.push({ id });
      await local.delete(id);
      return;
    }
    const rev = `${this.name}${String(step)}`;
    this.writes.push({ id, rev });
    await local.set(id, { id, rev });
  }

  /** The leader dies in the middle of a push. Its queue store holds each write of the leader before that. */
  async killLeader(): Promise<void> {
    const { leader } = this;
    if (!leader) return;
    await pause(5);
    await leader.coordinator.syncStorage?.whenQueued().catch(() => undefined);
    void leader.coordinator.syncStorage?.flush().catch(() => undefined);
    await pause(1);
    leader.tab.kill();
    this.tabs = this.tabs.filter((tab) => tab !== leader);
    this.openTab();
  }

  /** Each write that no one accounts for: the server did not have it, no hook got it, and its browser did not write the id again. */
  lost(taken: ReadonlySet<string>): Write[] {
    return this.writes.filter(({ id, rev }, at) => rev !== undefined && !taken.has(rev) && !this.told.has(rev) && !this.writes.slice(at + 1).some((later) => later.id === id));
  }
}

const recordsOf = async (storage: { getAll(): Promise<Item[]> }): Promise<Item[]> => (await storage.getAll()).sort((a, b) => (a.id < b.id ? -1 : 1));

async function openDevice(name: string, copy: Copy, policy: Policy, port: number, seed: string): Promise<{ device: Device; proxy: FaultProxy }> {
  const plan = faultPlan(
    {
      connections: 400,
      perConnection: 2,
      kinds: { cut: 3, reset: 3, delay: 2, split: 2, stall: 1 },
      within: { frame: 12 },
      ranges: { delayMs: [2, 30], delayForMs: [10, 60], stallMs: [20, 250], splitGapMs: [0, 5] },
    },
    `${seed}-${name}`,
  );
  const proxy = await startFaultProxy({ target: { port }, plan, protocol: "http" });
  stops.push(() => proxy.close());
  const device = new Device(name, copy, policy, apiOf(port), apiOf(proxy.port));
  device.openTab();
  device.openTab();
  device.openTab();
  return { device, proxy };
}

describe.each<Copy>(["shared", "tab"])("the convergence law with the local copy %s", (copy) => {
  describe.each<Policy>(["remote", "local", "merge"])("and the conflict policy %s", (policy) => {
    it.each([1, 2, 3])("each tab and the server hold the same records after the faults of the seed %i", async (seed) => {
      const server = await openServer();
      const name = `${copy}-${policy}-${String(seed)}`;
      const opened = [await openDevice("x", copy, policy, server.port, name), await openDevice("y", copy, policy, server.port, name)];
      const devices = opened.map(({ device }) => device);
      const draw = random(name);
      const syncs: Promise<unknown>[] = [];
      for (let step = 0; step < STEPS; step++) {
        const device = draw.pick(devices);
        const action = draw.weighted([12, 6, 1]);
        if (action === 0) await device.write(draw, step);
        // No wait: the next writes come while the sync runs. The faults make some syncs fail.
        else if (action === 1) syncs.push(Promise.resolve(device.leader?.coordinator.syncStorage?.sync()).catch(() => undefined));
        else await device.killLeader();
        await pause(draw.int(0, 8));
      }
      // The faults did their work, or the law tells nothing
      const faults = opened.flatMap(({ proxy }) => proxy.records);
      expect(faults.length).toBeGreaterThan(0);

      for (const device of devices) device.faults = false;
      for (const device of devices) await expect.poll(() => device.leader !== undefined, { timeout: 10_000 }).toBe(true);
      // A sync of a dead tab never ends
      await Promise.race([Promise.all(syncs), pause(1_000)]);
      for (let round = 0; round < ROUNDS; round++) {
        for (const device of devices) {
          await pause(20);
          await device.leader!.coordinator.syncStorage!.sync();
        }
      }
      await pause(30);

      const expected = await recordsOf(server.data);
      const seen = await Promise.all(devices.flatMap((device) => device.tabs.map(async ({ local }, tab) => ({ tab: `${device.name}${String(tab)}`, records: await recordsOf(local) }))));
      expect(seen).toEqual(seen.map(({ tab }) => ({ tab, records: expected })));
      expect(devices.map((device) => device.leader!.coordinator.syncStorage!.getPendingOpsCount())).toEqual([0, 0]);
      expect(devices.flatMap((device) => device.lost(server.taken))).toEqual([]);
      for (const device of devices) for (const { coordinator } of device.tabs) await coordinator.close();
    }, 30_000);
  });
});
