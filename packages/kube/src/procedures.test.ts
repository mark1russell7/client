/** The procedures with the fake shell of `@procedures/shell/testing`: no program starts. */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import { createRegistry, invokePath, outputValue, type ProcedurePath } from "@procedures/client";
import { fakeShell, type FakeShell } from "@procedures/shell/testing";
import { NameSchema } from "./argv.js";
import { createKubeModule } from "./module.js";

const programs = { kubectl: "/usr/bin/kubectl", kind: "/usr/bin/kind" };
const module = createKubeModule(programs);

async function call(shell: FakeShell, name: string, input: unknown, chosen = module): Promise<unknown> {
  return outputValue(await invokePath(name.split(".") as unknown as ProcedurePath, input, { registry: createRegistry(shell.module, chosen) }));
}
const lines = (shell: FakeShell): string[] => shell.calls.map((_, at) => shell.args(at).join(" "));
const fixture = (name: string): string => readFileSync(new URL(`../test/fixtures/${name}.json`, import.meta.url), "utf8");

describe("the reads", () => {
  it("build the argv of a read, and give records", async () => {
    const shell = fakeShell((input) => ({ stdout: fixture(["nodes", "pods", "services", "events"].find((name) => input.args.some((arg) => arg.startsWith(name))) ?? "workloads") }));
    expect(await call(shell, "kube.nodes", {})).toHaveLength(2);
    expect(await call(shell, "kube.pods", { namespace: "shop", selector: "app=web,tier!=test", context: "kind-lab" })).toMatchObject([{ name: "web-7d9c-abcde" }, { name: "waits" }]);
    expect(await call(shell, "kube.workloads", { allNamespaces: true })).toMatchObject([{ kind: "Deployment" }, { kind: "DaemonSet" }]);
    expect(await call(shell, "kube.services", {})).toHaveLength(2);
    expect(await call(shell, "kube.events", { fieldSelector: "type=Warning" })).toHaveLength(2);
    expect(await call(shell, "kube.get", { kind: "pods", name: "web" })).toMatchObject([{ kind: "Pod" }, { kind: "Pod" }]);
    expect(lines(shell)).toEqual([
      "get nodes --ignore-not-found --output=json",
      "--context=kind-lab --namespace=shop get pods --selector=app=web,tier!=test --ignore-not-found --output=json",
      "get deployments.apps,statefulsets.apps,daemonsets.apps --all-namespaces --ignore-not-found --output=json",
      "get services --ignore-not-found --output=json",
      "get events --field-selector=type=Warning --ignore-not-found --output=json",
      "get pods/web --ignore-not-found --output=json",
    ]);
  });

  it("give no secret, also with the group or in another case", async () => {
    const shell = fakeShell();
    for (const kind of ["secret", "secrets", "Secrets", "secrets.v1."]) await expect(call(shell, "kube.get", { kind })).rejects.toThrow("does not read secrets");
    await expect(call(shell, "kube.get", { kind: "pods,secrets" })).rejects.toThrow();
    expect(shell.calls).toEqual([]);
  });

  it("read the logs of a pod or of a selector", async () => {
    const shell = fakeShell({ stdout: "line\n" });
    expect(await call(shell, "kube.logs", { name: "web", container: "app", sinceSeconds: 60, previous: true, timestamps: true })).toEqual({ text: "line\n" });
    await call(shell, "kube.logs", { selector: "app=web", tail: 5 });
    expect(lines(shell)).toEqual(["logs pod/web --container=app --tail=200 --since=60s --previous --timestamps", "logs --selector=app=web --all-containers --tail=5 --prefix"]);
    await expect(call(shell, "kube.logs", {})).rejects.toThrow("exactly one of name and selector");
  });
});

describe("the changes", () => {
  it("give the objects of apply on the standard input, and none of them in the argument list", async () => {
    const shell = fakeShell({ stdout: "secret/key created\nservice/web unchanged\n" });
    const object = { apiVersion: "v1", kind: "Secret", metadata: { name: "key" }, stringData: { a: "hidden" } };
    expect(await call(shell, "kube.apply", { objects: [object], namespace: "shop" })).toEqual([{ object: "secret/key", action: "created" }, { object: "service/web", action: "unchanged" }]);
    await call(shell, "kube.apply", { objects: [object], dryRun: true });
    expect(lines(shell)).toEqual(["--namespace=shop apply --filename=-", "apply --dry-run=server --filename=-"]);
    expect(JSON.parse(String(shell.calls[0]?.["stdin"]))).toEqual({ apiVersion: "v1", kind: "List", items: [object] });
  });

  it("build the argv of each change", async () => {
    const shell = fakeShell({ stdout: "pod/web\n" });
    expect(await call(shell, "kube.delete", { kind: "pod", name: "web" })).toEqual({ objects: ["pod/web"] });
    await call(shell, "kube.delete", { kind: "pod", selector: "app=web", wait: false, timeoutSeconds: 5 });
    await call(shell, "kube.delete", { kind: "pod", all: true });
    await call(shell, "kube.scale", { name: "web", replicas: 0 });
    await call(shell, "kube.mark", { mark: "label", kind: "node", name: "lab", values: { "example.com/vip": "1", old: null } });
    await call(shell, "kube.mark", { mark: "annotation", kind: "service", all: true, values: { note: "a b" } });
    expect(await call(shell, "kube.cordon", { node: "lab" })).toEqual({ schedulable: false });
    expect(await call(shell, "kube.cordon", { node: "lab", on: false })).toEqual({ schedulable: true });
    expect(await call(shell, "kube.drain", { node: "lab", podSelector: "app=web", deleteEmptyDirData: true, timeoutSeconds: 180 })).toEqual({ drained: true });
    expect(await call(shell, "kube.rollout", { name: "web", restart: true })).toEqual({ met: true });
    expect(lines(shell)).toEqual([
      "delete pod/web --ignore-not-found --wait=true --timeout=120s --output=name",
      "delete pod --selector=app=web --ignore-not-found --wait=false --timeout=5s --output=name",
      "delete pod --all --ignore-not-found --wait=true --timeout=120s --output=name",
      "scale deployment/web --replicas=0 --output=name",
      "label node/lab example.com/vip=1 old- --overwrite --output=name",
      "annotate service --all note=a b --overwrite --output=name",
      "cordon lab",
      "uncordon lab",
      "drain lab --ignore-daemonsets --delete-emptydir-data --pod-selector=app=web --timeout=180s",
      "rollout restart deployment/web",
      "rollout status deployment/web --timeout=300s",
    ]);
  });

  it("refuse a target that is not exactly one of a name, a selector and all", async () => {
    const shell = fakeShell();
    for (const input of [{ kind: "pod" }, { kind: "pod", name: "a", all: true }, { kind: "pod", name: "a", selector: "b" }]) {
      await expect(call(shell, "kube.delete", input)).rejects.toThrow("exactly one");
      await expect(call(shell, "kube.wait", input)).rejects.toThrow("exactly one");
    }
    expect(shell.calls).toEqual([]);
  });

  it("give met false at the time limit of a wait, and an error for another failure", async () => {
    const late = fakeShell({ exitCode: 1, stdout: "pod/a\n", stderr: "error: timed out waiting for the condition on pods/b" });
    expect(await call(late, "kube.wait", { kind: "pod", selector: "app=web", condition: "condition=Ready", timeoutSeconds: 7 })).toEqual({ met: false, objects: ["pod/a"] });
    expect(lines(late)).toEqual(["wait pod --selector=app=web --for=condition=Ready --timeout=7s --output=name"]);
    // The limit of the process comes after the limit of kubectl, so kubectl tells its own timeout
    expect(late.calls[0]?.timeout).toBe(17_000);
    expect(await call(late, "kube.rollout", { name: "web" })).toEqual({ met: false });
    expect(await call(late, "kube.drain", { node: "lab" })).toEqual({ drained: false });
    await expect(call(fakeShell({ exitCode: 1, stderr: 'pods "web" not found' }), "kube.wait", { kind: "pod", name: "web" })).rejects.toThrow('kubectl wait failed (exit 1): pods "web" not found');
    await expect(call(fakeShell({ exitCode: 1, stderr: "cannot delete" }), "kube.drain", { node: "lab" })).rejects.toThrow("cannot delete");
    // The time limit of the process is no answer of kubectl
    const stopped = { stderr: "error: timed out waiting for the condition", timedOut: true, timeLimitMs: 50, signal: "SIGTERM" } as const;
    await expect(call(fakeShell(stopped), "kube.wait", { kind: "pod", name: "web" })).rejects.toThrow("kubectl wait failed (the time limit of 50 ms stopped it)");
    await expect(call(fakeShell({ ...stopped, exitCode: 0 }), "kube.wait", { kind: "pod", name: "web" })).rejects.toThrow("the time limit of 50 ms stopped it");
    await expect(call(fakeShell(stopped), "kube.drain", { node: "lab" })).rejects.toThrow("kubectl drain failed (the time limit of 50 ms stopped it)");
  });
});

describe("kind", () => {
  it("makes, lists, fills and deletes a cluster", async () => {
    const shell = fakeShell({ stdout: "lab\n" });
    const chosen = createKubeModule({ ...programs, kubeconfig: "/run/lab.yaml" });
    expect(await call(shell, "kind.create", { name: "lab", image: "kindest/node:v1.34.0", config: { nodes: [{ role: "control-plane" }] }, waitSeconds: 0 }, chosen)).toEqual({ name: "lab", context: "kind-lab" });
    await call(shell, "kind.create", {});
    expect(await call(shell, "kind.clusters", {})).toEqual(["lab"]);
    expect(await call(shell, "kind.load", { name: "lab", images: ["web:1", "proxy:3"] })).toEqual({ images: ["web:1", "proxy:3"] });
    expect(await call(shell, "kind.delete", { name: "lab" }, chosen)).toEqual({ name: "lab" });
    expect(lines(shell)).toEqual([
      "create cluster --name=lab --image=kindest/node:v1.34.0 --config=- --wait=0s --kubeconfig=/run/lab.yaml",
      "create cluster --name=kind --wait=120s",
      "get clusters",
      "load docker-image --name=lab web:1 proxy:3",
      "delete cluster --name=lab --kubeconfig=/run/lab.yaml",
    ]);
    expect(JSON.parse(String(shell.calls[0]?.["stdin"]))).toEqual({ kind: "Cluster", apiVersion: "kind.x-k8s.io/v1alpha4", nodes: [{ role: "control-plane" }] });
    expect(shell.calls[1]?.["stdin"]).toBeUndefined();
  });

  it("gives the version or found false", async () => {
    expect(await call(fakeShell({ stdout: "kind v0.30.0 go1.24.6 linux/amd64\n" }), "kind.version", {})).toEqual({ found: true, version: "v0.30.0" });
    const none = createKubeModule({ env: {}, platform: "linux", exists: () => false });
    expect(await call(fakeShell(), "kind.version", {}, none)).toEqual({ found: false });
    expect(await call(fakeShell(), "kube.version", {}, none)).toEqual({ found: false });
  });
});

describe("the settings of the host", () => {
  it("give the kubeconfig file, and refuse one from the input", async () => {
    const shell = fakeShell({ stdout: '{"clientVersion":{"gitVersion":"v1.34.1"}}' });
    const chosen = createKubeModule({ ...programs, kubeconfig: "/run/lab.yaml" });
    expect(await call(shell, "kube.version", {}, chosen)).toEqual({ found: true, client: "v1.34.1" });
    await call(shell, "kube.version", { server: true }, chosen);
    expect(lines(shell)).toEqual(["--kubeconfig=/run/lab.yaml version --client --output=json", "--kubeconfig=/run/lab.yaml version --output=json"]);
    await expect(call(shell, "kube.nodes", { kubeconfig: "/tmp/x" })).rejects.toThrow("from the host");
    await expect(call(shell, "kube.nodes", { executable: "/tmp/x" })).rejects.toThrow("from the host");
  });

  it("limit the contexts of a call", async () => {
    const shell = fakeShell();
    const chosen = createKubeModule({ ...programs, contexts: ["kind-lab", "kind-two"] });
    await call(shell, "kube.pods", {}, chosen);
    await call(shell, "kube.pods", { context: "kind-two" }, chosen);
    expect(lines(shell).map((line) => line.split(" ")[0])).toEqual(["--context=kind-lab", "--context=kind-two"]);
    await expect(call(shell, "kube.pods", { context: "production" }, chosen)).rejects.toThrow("does not permit this context");
    await expect(call(shell, "kube.pods", {}, createKubeModule({ ...programs, contexts: [] }))).rejects.toThrow("does not permit this context");
    expect(shell.calls).toHaveLength(2);
  });

  it("let no name start an option", () => {
    fc.assert(
      fc.property(fc.string(), (tail) => {
        expect(NameSchema.safeParse(`-${tail}`).success).toBe(false);
      }),
      { seed: seedOf("kube names: no option"), numRuns: 200 },
    );
  });
});
