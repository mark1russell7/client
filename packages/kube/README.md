# @procedures/kube

[![npm](https://img.shields.io/npm/v/@procedures/kube?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/kube)

The programs `kubectl` and `kind` as typed procedures. Each procedure starts its program with argv, not through a shell. The reads give records of a cluster, or the objects of the API as JSON.

## Install

```bash
pnpm add @procedures/kube @procedures/client
```

A host registers the procedures with `createRegistry(kubeModule)`, or with `import "@procedures/kube/register"` for the global registry. The package root and `./module` register nothing. The host must have `kubectl`, and `kind` for the `kind` procedures.

## Procedures

| Procedure | Command | Effects |
| --- | --- | --- |
| `kube.get` | `kubectl get <kind>` as JSON objects | reads `kubernetes`, idempotent |
| `kube.nodes`, `kube.pods`, `kube.workloads`, `kube.services`, `kube.events` | `kubectl get` as records | reads `kubernetes`, idempotent |
| `kube.logs` | `kubectl logs` | reads `kubernetes`, idempotent |
| `kube.wait` | `kubectl wait --for=<condition>` | reads `kubernetes`, idempotent |
| `kube.apply` | `kubectl apply --filename=-` | reads and writes `kubernetes`, destructive |
| `kube.delete` | `kubectl delete` | reads and writes `kubernetes`, destructive |
| `kube.rollout` | `kubectl rollout status`, with an optional `restart` first | reads and writes `kubernetes`, destructive |
| `kube.scale` | `kubectl scale --replicas=<n>` | reads and writes `kubernetes`, destructive |
| `kube.mark` | `kubectl label` or `kubectl annotate` | reads and writes `kubernetes`, destructive |
| `kube.cordon` | `kubectl cordon` or `kubectl uncordon` | reads and writes `kubernetes` |
| `kube.drain` | `kubectl drain` | reads and writes `kubernetes`, destructive |
| `kube.version` | `kubectl version` | reads `process` and `kubernetes`, idempotent |
| `kind.clusters` | `kind get clusters` | reads `docker`, idempotent |
| `kind.create` | `kind create cluster` | writes `docker`, `kubernetes` and `fs`, destructive |
| `kind.delete` | `kind delete cluster` | writes `docker`, `kubernetes` and `fs`, destructive |
| `kind.load` | `kind load docker-image` | writes `docker`, `kubernetes` and `fs` |
| `kind.version` | `kind version` | reads `process`, idempotent |

`kube.wait` and `kube.rollout` give `met: false` at the time limit. `kube.drain` gives `drained: false`. The end of a time limit of `kubectl` is an answer, but its span has the error status of the program. A `kubectl` that a signal, an abort or the `timeoutMs` of the call stopped is an error, not an answer.

`kube.apply` gives the objects to `kubectl` on the standard input. So an argument list has no object. `kube.delete`, `kube.wait` and `kube.mark` take exactly one of `name`, `selector` and `all: true`.

A root of the files refuses each procedure.

## Example

```ts
await client.exec(["kind", "create"], { name: "lab" });
await client.exec(["kube", "apply"], { context: "kind-lab", objects: [deployment, service] });
const { met } = await client.exec(["kube", "rollout"], { context: "kind-lab", name: "web", timeoutSeconds: 180 });
const pods = await client.exec(["kube", "pods"], { context: "kind-lab", selector: "app=web" });
```

## Secrets and rights

- `kube.get` refuses the kind `secret`. The records have no environment value, no annotation and no data of a config map.
- `kube.logs` gives the text of the logs. A program can write a secret into its log.
- The kubeconfig file comes from the host, not from the input, because a kubeconfig file can start programs.
- `createKubeModule({ contexts: ["kind-lab"] })` lets a call use only these contexts. The first one is the default.
- The `config` of `kind.create` can mount folders of the host. Give that procedure only to a caller who can use Docker.

## The programs

The programs come from the host. The procedures use the options `kubectl` and `kind` of `createKubeModule()`, then the variables `KUBECTL_EXE` and `KIND_EXE`, then the usual folders, then the `PATH`.

## Observability

Each run has a span of kind CLIENT in the trace of the procedure call, for example `kubectl apply`. Each run also gives a point of the histogram `procedure.cli.duration`. Each failure gives a log record in the trace. No span, point or record has a name, a selector, an object or the output.

## Tests

The tests of the records use fixtures in the JSON form of Kubernetes 1.34. A person wrote these fixtures, so they are not the output of a real cluster. The other tests use the fake shell of `@procedures/shell/testing`. No test starts a real program.
