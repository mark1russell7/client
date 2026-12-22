/** The parsers of `kubectl` and `kind`, with fixtures in the JSON form of Kubernetes 1.34. */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import {
  eventRecord,
  KubeOutputError,
  nodeRecord,
  parseApplied,
  parseClusters,
  parseKindVersion,
  parseKubectlVersion,
  parseNames,
  parseObjects,
  podRecord,
  serviceRecord,
  workloadRecord,
  type KubeObject,
} from "./records.js";

const fixture = (name: string): KubeObject[] => parseObjects(readFileSync(new URL(`../test/fixtures/${name}.json`, import.meta.url), "utf8"));

describe("the records of a cluster", () => {
  it("reads the state, the roles and the problems of each node", () => {
    expect(fixture("nodes").map(nodeRecord)).toEqual([
      { name: "lab-control-plane", ready: true, schedulable: true, roles: ["control-plane"], version: "v1.34.0", internalIp: "172.18.0.3", problems: [], created: "2026-12-01T08:00:00Z" },
      { name: "lab-worker", ready: false, schedulable: false, roles: [], version: "v1.34.0", internalIp: "172.18.0.2", problems: ["DiskPressure"], created: "2026-12-01T08:00:30Z" },
    ]);
  });

  it("counts the ready containers and the restarts of a pod, and gives the reason of a wait", () => {
    expect(fixture("pods").map(podRecord)).toEqual([
      { namespace: "shop", name: "web-7d9c-abcde", phase: "Running", node: "lab-worker", ip: "10.244.1.5", containers: 2, ready: 1, restarts: 7, waiting: "CrashLoopBackOff", owner: { kind: "ReplicaSet", name: "web-7d9c" }, created: "2026-12-02T10:00:00Z" },
      { namespace: "shop", name: "waits", phase: "Pending", containers: 1, ready: 0, restarts: 0, created: "2026-12-02T10:05:00Z" },
    ]);
  });

  it("gives one form to a deployment and to a daemon set", () => {
    expect(fixture("workloads").map(workloadRecord)).toEqual([
      { kind: "Deployment", namespace: "shop", name: "web", desired: 3, ready: 2, updated: 3, available: 2, images: ["registry.example.com/web:1.2", "proxy:3"], created: "2026-12-01T09:00:00Z" },
      { kind: "DaemonSet", namespace: "kube-system", name: "kube-proxy", desired: 2, ready: 1, updated: 2, available: 1, images: ["registry.k8s.io/kube-proxy:v1.34.0"], created: "2026-12-01T08:00:00Z" },
    ]);
    expect(workloadRecord({ kind: "Deployment", metadata: { name: "new" } })).toMatchObject({ desired: 1, ready: 0, images: [] });
  });

  it("gives the addresses and the ports of a service", () => {
    expect(fixture("services").map(serviceRecord)).toEqual([
      { namespace: "shop", name: "web", type: "LoadBalancer", clusterIp: "10.96.12.4", external: ["172.18.255.200", "web.example.com"], ports: [{ name: "http", port: 80, protocol: "TCP", nodePort: 31080 }], selector: { app: "web" }, created: "2026-12-01T09:00:00Z" },
      { namespace: "shop", name: "db", type: "ClusterIP", external: [], ports: [{ port: 5432, protocol: "TCP" }], selector: {}, created: "2026-12-01T09:00:00Z" },
    ]);
  });

  it("reads an event in the old form and in the new form", () => {
    expect(fixture("events").map(eventRecord)).toEqual([
      { namespace: "shop", type: "Warning", reason: "BackOff", message: "Back-off restarting failed container", count: 12, object: { kind: "Pod", name: "web-7d9c-abcde" }, last: "2026-12-02T10:30:00Z" },
      { namespace: "shop", type: "Normal", reason: "Scheduled", message: "Successfully assigned", count: 4, object: { kind: "Pod", name: "waits" }, last: "2026-12-02T10:31:00.000000Z" },
    ]);
  });

  it("gives no data of an object with a different form: it reads each JSON object with a name", () => {
    fc.assert(
      fc.property(fc.dictionary(fc.constantFrom("spec", "status", "involvedObject", "series", "kind", "type"), fc.jsonValue()), (parts) => {
        const object = { metadata: { name: "x" }, ...(parts as KubeObject) };
        for (const record of [nodeRecord, podRecord, workloadRecord, serviceRecord]) expect(record(object).name).toBe("x");
        expect(Object.values(eventRecord(object))).not.toContain(undefined);
      }),
      { seed: seedOf("kube records: any object"), numRuns: 300 },
    );
  });
});

describe("the output of a command", () => {
  it("reads a list, one object and no output", () => {
    expect(parseObjects("")).toEqual([]);
    expect(parseObjects('{"kind":"Pod"}')).toEqual([{ kind: "Pod" }]);
    expect(parseObjects('{"kind":"List","items":[]}')).toEqual([]);
    for (const text of ["error", "[]", '{"items":3}', '{"items":[1]}']) expect(() => parseObjects(text)).toThrow(KubeOutputError);
    expect(() => podRecord({})).toThrow(KubeOutputError);
  });

  it("reads the lines of apply and of names, and skips a warning", () => {
    const text = "Warning: policy/v1beta1 is old\nnamespace/shop created\ndeployment.apps/web configured (server dry run)\r\nservice/web unchanged\n";
    expect(parseApplied(text)).toEqual([
      { object: "namespace/shop", action: "created" },
      { object: "deployment.apps/web", action: "configured" },
      { object: "service/web", action: "unchanged" },
    ]);
    expect(parseNames("pod/a\n\npod/b\r\nNo resources found\n")).toEqual(["pod/a", "pod/b"]);
  });

  it("reads the versions and the clusters", () => {
    expect(parseKubectlVersion('{"clientVersion":{"gitVersion":"v1.34.1"},"serverVersion":{"gitVersion":"v1.34.0"}}')).toEqual({ client: "v1.34.1", server: "v1.34.0" });
    expect(parseKubectlVersion('{"clientVersion":{"gitVersion":"v1.34.1"}}')).toEqual({ client: "v1.34.1" });
    expect(() => parseKubectlVersion("{}")).toThrow(KubeOutputError);
    expect(parseKindVersion("kind v0.30.0 go1.24.6 linux/amd64\n")).toBe("v0.30.0");
    expect(parseKindVersion("other")).toBeUndefined();
    expect(parseClusters("lab\nkind-2\n")).toEqual(["lab", "kind-2"]);
    expect(parseClusters("No kind clusters found.\n")).toEqual([]);
  });
});

describe("a long line that is no object", () => {
  // A pattern with two ways to split the line takes a time that grows with the square of the length: here it takes a minute.
  it("is refused in one pass by parseApplied and parseNames", () => {
    const line = "!/".repeat(200_000);
    expect(parseApplied(line)).toEqual([]);
    expect(parseNames(`${line} x`)).toEqual([]);
    expect(parseNames("/web\npod/\npod/web\na/b/c")).toEqual(["pod/web", "a/b/c"]);
  }, 5_000);
});
