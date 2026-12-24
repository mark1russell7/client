/**
 * The tests of the generated procedures `algebra.*` that model a network: the card, the kernel queues, netfilter,
 * the routes and the failover. Each procedure gives the value of the function of the home, through JSON.
 */

import * as home from "@mark1russell7/algebra";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { describe, expect, it } from "vitest";
import { algebraManifest, algebraModule } from "./module.js";

const registry = createRegistry(algebraModule);
const call = async <T>(name: string, input: unknown): Promise<T> =>
  (await outputValue(await invokePath(["algebra", name], input, { registry }), ["algebra", name])) as T;

/** The value of a function of the home, as a call over HTTP gives it: through JSON, with `null` for `undefined`. */
const asJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value ?? null)) as unknown;

const MS = 1_000_000;
const LINK = { generation: 3, lanes: 8, payload: 256 };
const HOST_COSTS = { call: 100, stack: 800, cache: 10, memory: 90, cross: 140, mmio: 300, dmaRead: 600, dmaWrite: 300, interrupt: 900, wake: 1500, copyRate: 10_000_000_000 };
const HOST = { bytes: 1500, costs: HOST_COSTS, places: { program: 0, interrupt: 0, card: 1 }, link: LINK, held: 0 };
const DQL = { hold: 1000 };
const START = home.dqlStart(DQL, 0);
const ROUTES = [{ prefix: "0.0.0.0", length: 0, device: "eth0", via: "10.0.0.1" }, { prefix: "10.0.0.0", length: 8, device: "eth1" }];
const PACKET = { protocol: "tcp", source: "10.0.0.7", destination: "10.0.0.9", sourcePort: 40_000, destinationPort: 80, state: "new" };
/** A chain that sends port 80 to port 8080, as a port mapping of a container does. */
const NAT = {
  family: "ip",
  table: "nat",
  name: "prerouting",
  base: { type: "nat", hook: "prerouting", priority: -100, policy: "accept" },
  rules: [
    {
      statements: [
        { kind: "match", fields: ["destination-port"], op: "==", pattern: 80 },
        { kind: "verdict", verdict: { kind: "dnat", address: "10.0.0.9", port: 8080 } },
      ],
    },
  ],
};
const NETFILTER = { from: "wire", routes: ROUTES, addresses: ["10.0.0.9"] };
const PATH = home.netfilterPath([NAT] as never, PACKET as never, NETFILTER as never);
const BFD = home.bfdDetector(50 * MS, 3);

/** One input of each procedure of a network model. */
const INPUTS: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  bfdDetector: { interval: 50 * MS, multiplier: 3 },
  bgpHold: { keepalive: 60_000 * MS, hold: 180_000 * MS },
  chainsAt: { chains: [NAT], hook: "prerouting", packet: PACKET },
  chooseRoute: { routes: ROUTES, destination: "10.1.2.3" },
  dqlCompleted: { state: home.dqlQueued(START, 1514), bytes: 1514, settings: DQL, tick: 5 },
  dqlFree: { state: START },
  dqlQueued: { state: START, bytes: 1514 },
  dqlStart: { settings: DQL, tick: 3 },
  ethernetWireTime: { length: 1514, rate: 125_000_000 },
  failoverSpans: { changes: [{ at: 10, up: false }, { at: 50, up: true }], delay: 5, until: 100 },
  flowOutage: { convergence: { low: 0, high: 300 }, rto: 200, cap: 1000 },
  flowTableSchedule: { packets: [{ at: 0, flow: "a" }, { at: 1, flow: "a" }, { at: 50, flow: "a" }], settings: { capacity: 2, install: 10, idle: 1000 } },
  frameErrorChance: { length: 1514, bitErrorRate: 1e-12 },
  frameSymbols: { length: 60, line: home.LINE_CODES["1000BASE-T"] },
  hostReceive: { path: HOST },
  hostSend: { path: HOST },
  negotiateLink: { a: { auto: true, modes: [{ speed: 100, duplex: "full" }, { speed: 10, duplex: "half" }] }, b: { auto: false, speed: 100, duplex: "full" } },
  netfilterPath: { chains: [NAT], packet: PACKET, host: NETFILTER },
  ospfDead: { hello: 10_000 * MS, dead: 40_000 * MS },
  pcieRate: { link: LINK },
  pcieTime: { bytes: 4096, link: LINK, kind: "read" },
  propagationTime: { metres: 100, velocity: 0.64 },
  receiveSchedule: { arrivals: [0, 1, 2, 3], ring: { descriptors: 2, delay: 0, frames: 1, interrupt: 100, perFrame: 10 } },
  ringSchedule: { packets: [{ at: 0, length: 1514 }, { at: 0, length: 1514 }, { at: 0, length: 60 }], queue: { limit: 2, rate: 125_000_000 } },
  routeConvergence: { failure: "silence", detectors: [BFD, home.ospfDead(10_000 * MS, 40_000 * MS)] },
  silenceDetection: { detector: BFD },
  storedChanges: { first: PACKET, path: PATH },
  walkHook: { chains: [NAT], hook: "prerouting", packet: PACKET, own: "10.0.0.9" },
};

describe("the procedures of the network models", () => {
  it.each(Object.entries(INPUTS))("algebra.%s gives the value of its function", async (name, input) => {
    const { params } = algebraManifest.procedures.find((procedure) => procedure.name === name)!;
    const value = (home as unknown as Record<string, (...args: unknown[]) => unknown>)[name]!(...params.map((param) => input[param]));
    expect(value).toBeDefined();
    expect(await call(name, input)).toEqual(asJson(value));
  });

  it("take the port mapping of a container from the packet to its new port, and to its stored change", async () => {
    const path = await call<{ end: string; packet: { destinationPort: number } }>("netfilterPath", INPUTS["netfilterPath"]);
    expect(path).toMatchObject({ end: "program", packet: { destinationPort: 8080 } });
    expect(await call("storedChanges", { first: PACKET, path })).toMatchObject({ prerouting: { destinationPort: 8080 } });
  });

  it("give the two known values of the documents: PCIe 3 with 8 lanes, and a minimum frame of 1000BASE-T", async () => {
    expect(await call("pcieRate", INPUTS["pcieRate"])).toBe(7_876_923_076);
    expect(await call("frameSymbols", INPUTS["frameSymbols"])).toBe(84);
  });

  it("refuse a hook that the schema does not list", async () => {
    await expect(call("chainsAt", { chains: [NAT], hook: "secret", packet: PACKET })).rejects.toThrow(/hook/);
  });
});
