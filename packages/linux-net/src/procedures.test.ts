/** The procedures with the fake shell of `@procedures/shell/testing`: no program starts. */

import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import { createRegistry, invokePath, outputValue, type ProcedurePath } from "@procedures/client";
import { fakeShell, type FakeShell } from "@procedures/shell/testing";
import { netemArgs, NetemSchema, ruleArgs, RuleSchema, tbfArgs } from "./argv.js";
import { createLinuxNetModule } from "./module.js";
import { parseQdiscs, parseTable } from "./records.js";

const module = createLinuxNetModule({ docker: "/usr/bin/docker" });
const onHost = createLinuxNetModule({ host: true, tc: "/sbin/tc", iptables: "/sbin/iptables", ip6tables: "/sbin/ip6tables" });

async function call(shell: FakeShell, name: string, input: unknown, chosen = module): Promise<unknown> {
  return outputValue(await invokePath(name.split(".") as unknown as ProcedurePath, input, { registry: createRegistry(shell.module, chosen) }));
}
const lines = (shell: FakeShell): string[] => shell.calls.map((input, at) => `${String(input["command"])} ${shell.args(at).join(" ")}`);
/** This function gives a shell whose `--check` finds the rule or not. */
const checks = (found: boolean): FakeShell => fakeShell((input) => ({ exitCode: input.args.includes("--check") && !found ? 1 : 0 }));

// The form of `tc -statistics -json qdisc show` of iproute2 6
const QDISCS = JSON.stringify([
  { kind: "netem", handle: "8001:", dev: "eth0", root: true, refcnt: 2, options: { limit: 1000, delay: { delay: 0.05, jitter: 0.01, correlation: 0 }, "loss-random": { loss: 0.01, correlation: 0 } }, bytes: 4_200, packets: 40, drops: 3, overlimits: 0, requeues: 0, backlog: 0, qlen: 2 },
  { kind: "noqueue", handle: "0:", dev: "lo", root: true, options: {} },
  {},
]);

describe("tc", () => {
  it("shows the qdiscs with their counts", async () => {
    const shell = fakeShell({ stdout: QDISCS });
    expect(await call(shell, "tc.show", { container: "lab-client", device: "eth0" })).toEqual([
      { kind: "netem", device: "eth0", handle: "8001:", root: true, options: { limit: 1000, delay: { delay: 0.05, jitter: 0.01, correlation: 0 }, "loss-random": { loss: 0.01, correlation: 0 } }, packets: 40, bytes: 4_200, drops: 3, queued: 2 },
      { kind: "noqueue", device: "lo", handle: "0:", root: true, options: {}, packets: 0, bytes: 0, drops: 0, queued: 0 },
    ]);
    expect(lines(shell)).toEqual(["/usr/bin/docker exec lab-client tc -statistics -json qdisc show dev eth0"]);
    expect(parseQdiscs("\n")).toEqual([]);
    expect(() => parseQdiscs("{}")).toThrow("no list of qdiscs");
  });

  it("sets a netem or a tbf at the root of the device", async () => {
    const shell = fakeShell();
    await call(shell, "tc.set", { container: "lab", netem: { delayMs: 50, jitterMs: 10, lossPercent: 0.5, duplicatePercent: 1, corruptPercent: 2, reorderPercent: 25, rateBits: 1_000_000, limit: 10 } });
    await call(shell, "tc.set", { container: "lab", device: "eth1", tbf: { rateBits: 1_000_000, burstBytes: 3_000, latencyMs: 50 } });
    await call(shell, "tc.set", { device: "eth1", tbf: { rateBits: 1_000_000, burstBytes: 3_000, limitBytes: 1_042 } }, onHost);
    expect(lines(shell)).toEqual([
      "/usr/bin/docker exec lab tc qdisc replace dev eth0 root netem delay 50ms 10ms loss 0.5% duplicate 1% corrupt 2% reorder 25% rate 1000000bit limit 10",
      "/usr/bin/docker exec lab tc qdisc replace dev eth1 root tbf rate 1000000bit burst 3000b latency 50ms",
      "/sbin/tc qdisc replace dev eth1 root tbf rate 1000000bit burst 3000b limit 1042b",
    ]);
  });

  it("refuses settings that tc cannot use", async () => {
    const shell = fakeShell();
    const set = (rest: object): Promise<unknown> => call(shell, "tc.set", { container: "lab", ...rest });
    await expect(set({})).rejects.toThrow("exactly one of netem and tbf");
    await expect(set({ netem: {} })).rejects.toThrow("one setting of netem or more");
    await expect(set({ netem: { jitterMs: 5 } })).rejects.toThrow("need delayMs");
    await expect(set({ netem: { lossPercent: 101 } })).rejects.toThrow();
    await expect(set({ netem: { loss: 1 } })).rejects.toThrow();
    await expect(set({ tbf: { rateBits: 1, burstBytes: 1 } })).rejects.toThrow("exactly one of latencyMs and limitBytes");
    await expect(set({ device: "-x", netem: { delayMs: 1 } })).rejects.toThrow("a device name starts with");
    expect(shell.calls).toEqual([]);
  });

  it("clears the qdisc, and a device with none is no error", async () => {
    const clear = (shell: FakeShell): Promise<unknown> => call(shell, "tc.clear", { container: "lab" });
    const shell = fakeShell();
    expect(await clear(shell)).toEqual({ cleared: true });
    expect(lines(shell)).toEqual(["/usr/bin/docker exec lab tc qdisc delete dev eth0 root"]);
    expect(await clear(fakeShell({ exitCode: 2, stderr: "Error: Cannot delete qdisc with handle of zero.\n" }))).toEqual({ cleared: false });
    await expect(clear(fakeShell({ exitCode: 2, stderr: "RTNETLINK answers: Operation not permitted" }))).rejects.toThrow("tc qdisc delete failed (exit 2): RTNETLINK answers: Operation not permitted");
    await expect(clear(fakeShell({ aborted: true, signal: "SIGTERM", stderr: "Error: Cannot delete qdisc with handle of zero.\n" }))).rejects.toThrow("tc qdisc delete failed (an abort stopped it)");
  });
});

describe("iptables", () => {
  const rule = { chain: "INPUT", protocol: "tcp", source: "10.0.0.2/32", destinationPort: 6379, jump: "REJECT", rejectWith: "tcp-reset" };
  const words = "INPUT --protocol tcp --source 10.0.0.2/32 --dport 6379 --jump REJECT --reject-with tcp-reset";

  it("lists the chains and the rules of a table", async () => {
    const shell = fakeShell({ stdout: "-P INPUT ACCEPT\n-P OUTPUT DROP\n-N LAB\n-A INPUT -s 10.0.0.2/32 -j LAB\n-A LAB -j DROP\n" });
    expect(await call(shell, "iptables.list", { container: "lab" })).toEqual({
      chains: [{ name: "INPUT", policy: "ACCEPT" }, { name: "OUTPUT", policy: "DROP" }, { name: "LAB" }],
      rules: [{ chain: "INPUT", rule: "-s 10.0.0.2/32 -j LAB" }, { chain: "LAB", rule: "-j DROP" }],
    });
    await call(shell, "iptables.list", { chain: "LAB", table: "nat", family: "ipv6" }, onHost);
    expect(lines(shell)).toEqual(["/usr/bin/docker exec lab iptables --wait 5 --table filter --list-rules", "/sbin/ip6tables --wait 5 --table nat --list-rules LAB"]);
    expect(parseTable("# Warning: iptables-legacy tables present\n")).toEqual({ chains: [], rules: [] });
  });

  it("adds a rule one time, and removes it one time", async () => {
    const absent = checks(false);
    expect(await call(absent, "iptables.add", { container: "lab", rule })).toEqual({ added: true });
    await call(absent, "iptables.add", { container: "lab", rule: { chain: "LAB", jump: "DROP" }, position: "last" });
    expect(await call(absent, "iptables.remove", { container: "lab", rule })).toEqual({ removed: false });
    const start = "/usr/bin/docker exec lab iptables --wait 5 --table filter";
    expect(lines(absent)).toEqual([`${start} --check ${words}`, `${start} --insert ${words}`, `${start} --check LAB --jump DROP`, `${start} --append LAB --jump DROP`, `${start} --check ${words}`]);
    const present = checks(true);
    expect(await call(present, "iptables.add", { container: "lab", rule })).toEqual({ added: false });
    expect(await call(present, "iptables.remove", { container: "lab", rule })).toEqual({ removed: true });
    expect(lines(present)).toEqual([`${start} --check ${words}`, `${start} --check ${words}`, `${start} --delete ${words}`]);
  });

  it("does not read an error of the check as the answer no", async () => {
    const shell = fakeShell({ exitCode: 4, stderr: "Permission denied (you must be root)" });
    await expect(call(shell, "iptables.add", { container: "lab", rule })).rejects.toThrow("iptables check failed (exit 4)");
    expect(shell.calls).toHaveLength(1);
  });

  it("reads no answer from a check that something stopped, and changes no rule", async () => {
    const shell = fakeShell({ timedOut: true, timeLimitMs: 50, signal: "SIGTERM" });
    const failure = { message: "iptables check failed (the time limit of 50 ms stopped it):", end: { timedOut: true } };
    await expect(call(shell, "iptables.add", { container: "lab", rule })).rejects.toMatchObject(failure);
    await expect(call(shell, "iptables.remove", { container: "lab", rule })).rejects.toMatchObject(failure);
    // A check that a signal ended with the exit code 0 is no "yes"
    await expect(call(fakeShell({ exitCode: 0, signal: "SIGTERM", aborted: true }), "iptables.add", { container: "lab", rule })).rejects.toThrow("an abort stopped it");
    expect(shell.calls).toHaveLength(2);
  });

  it("makes, flushes and removes a chain", async () => {
    const shell = fakeShell();
    for (const action of ["create", "flush", "delete"]) await call(shell, "iptables.chain", { chain: "LAB", action }, onHost);
    expect(lines(shell).map((line) => line.replace("/sbin/iptables --wait 5 --table filter ", ""))).toEqual(["--new-chain LAB", "--flush LAB", "--flush LAB", "--delete-chain LAB"]);
  });

  it("gives the words of each field", () => {
    expect(ruleArgs({ chain: "FORWARD", protocol: "udp", destination: "fd00::/8", sourcePort: 53, inDevice: "eth0", outDevice: "eth1", states: ["NEW", "RELATED"], percent: 12.5, jump: "DROP" }).join(" ")).toBe(
      "--protocol udp --destination fd00::/8 --in-interface eth0 --out-interface eth1 --sport 53 --match conntrack --ctstate NEW,RELATED --match statistic --mode random --probability 0.125 --jump DROP",
    );
  });

  it("refuses a rule that iptables cannot use", async () => {
    const shell = fakeShell();
    const add = (more: object, rest: object = {}): Promise<unknown> => call(shell, "iptables.add", { container: "lab", rule: { ...rule, ...more }, ...rest });
    await expect(add({ protocol: "icmp" })).rejects.toThrow("a port needs the protocol tcp or udp");
    await expect(add({ jump: "DROP" })).rejects.toThrow("rejectWith needs the jump REJECT");
    await expect(add({ protocol: "udp" })).rejects.toThrow("tcp-reset needs the protocol tcp");
    await expect(add({ source: "lab.example" })).rejects.toThrow();
    await expect(add({}, { family: "ipv6" })).rejects.toThrow("not of the family");
    await expect(add({ chain: "--flush" })).rejects.toThrow("a chain name starts with");
    expect(shell.calls).toEqual([]);
  });
});

describe("the place of a command", () => {
  it("does not change the host without its permission, and holds the list of containers", async () => {
    const shell = fakeShell();
    await expect(call(shell, "tc.clear", {})).rejects.toThrow("does not permit a change of its own network");
    const listed = createLinuxNetModule({ docker: "/usr/bin/docker", containers: ["lab"] });
    await expect(call(shell, "tc.clear", { container: "database" }, listed)).rejects.toThrow("does not permit this container");
    await expect(call(shell, "tc.clear", { container: "--privileged" })).rejects.toThrow("a container is a name or an id");
    await expect(call(shell, "tc.clear", { container: "lab", executable: "/bin/sh" })).rejects.toThrow("come from the host");
    expect(shell.calls).toEqual([]);
    expect(await call(shell, "tc.clear", { container: "lab" }, listed)).toEqual({ cleared: true });
  });
});

describe("the argument lists, for each input", () => {
  it("have no word that starts with a dash or has an exponent from a value", () => {
    const part = fc.option(fc.double({ min: 0, max: 100, noNaN: true }), { nil: undefined });
    const netem = fc.record({ delayMs: fc.double({ min: 0, max: 3_600_000, noNaN: true }), jitterMs: part, lossPercent: part, reorderPercent: part, rateBits: fc.option(fc.integer({ min: 1, max: 1e12 }), { nil: undefined }) });
    fc.assert(
      fc.property(netem, (settings) => {
        const args = netemArgs(NetemSchema.parse(settings));
        for (const word of args) expect(word).toMatch(/^(?:[a-z]+|\d+(?:\.\d+)?(?:ms|%|bit)?)$/);
      }),
      { seed: seedOf("linux-net: netem"), numRuns: 200 },
    );
    expect(tbfArgs({ rateBits: 1e12, burstBytes: 1e9, latencyMs: 0.5 })).toEqual(["tbf", "rate", "1000000000000bit", "burst", "1000000000b", "latency", "0.5ms"]);
  });

  it("accept only a chain, a device and a target that start with no dash", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 20 }), (value) => {
        const parsed = RuleSchema.safeParse({ chain: value, jump: value, inDevice: value.slice(0, 15) });
        if (parsed.success) expect(value).toMatch(/^[A-Za-z0-9]/);
      }),
      { seed: seedOf("linux-net: rule"), numRuns: 300 },
    );
  });
});

describe("a long line of iptables", () => {
  // A pattern with two ways to split the line takes a time that grows with the square of the length.
  it("is read in one pass, with and without words after the chain", () => {
    expect(parseTable(`-A ${"!".repeat(400_000)}\u2028x`).rules).toEqual([]);
    expect(parseTable("-N LAB\n-P INPUT ACCEPT\n-A LAB\n-A LAB -j DROP")).toEqual({
      chains: [{ name: "LAB" }, { name: "INPUT", policy: "ACCEPT" }],
      rules: [{ chain: "LAB", rule: "" }, { chain: "LAB", rule: "-j DROP" }],
    });
  }, 5_000);
});
