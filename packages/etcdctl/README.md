# @procedures/etcdctl

[![npm](https://img.shields.io/npm/v/@procedures/etcdctl?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/etcdctl)

The program `etcdctl` of etcd as typed procedures. Each procedure starts `etcdctl` with argv, not through a shell, and it reads the JSON output.

## Install

```bash
pnpm add @procedures/etcdctl @procedures/client
```

A host registers the procedures with `createRegistry(etcdctlModule)`, or with `import "@procedures/etcdctl/register"` for the global registry. The package root and `./module` register nothing. The host must have `etcdctl`.

## Procedures

| Procedure | Command | Effects |
| --- | --- | --- |
| `etcdctl.get` | `get [--prefix] [--limit] [--rev] -- <key>` | reads `etcd`, idempotent |
| `etcdctl.put` | `put [--lease] -- <key> <value>` | reads and writes `etcd` |
| `etcdctl.delete` | `del [--prefix] -- <key>` | reads and writes `etcd`, destructive |
| `etcdctl.leaseGrant` | `lease grant <seconds>` | reads and writes `etcd` |
| `etcdctl.leaseRevoke` | `lease revoke <id>` | reads and writes `etcd`, destructive |
| `etcdctl.version` | `version` | reads `process`, idempotent |

The ids of etcd have 64 bits. The procedures keep all their digits, and they give a lease id in hexadecimal, the form that `etcdctl` reads.

The package has no `txn`, `watch` or `lock`. A `watch` and a `lock` do not end, so they need a stream.

The program argument list holds the key and the value. Another user of the host can read an argument list, so do not put a secret in a value on a shared host. The TLS files and the password come from the variables `ETCDCTL_*` of the host.

A root of the files refuses each procedure.

## Example

```ts
const { id } = await client.exec(["etcdctl", "leaseGrant"], { ttlSeconds: 30 });
await client.exec(["etcdctl", "put"], { key: "locks/job", value: "worker-1", lease: id });
const { kvs } = await client.exec(["etcdctl", "get"], { key: "locks/", prefix: true });
```

## The program

The program comes from the host, not from the input. The procedures use the `executable` option of `createEtcdctlModule()`, then the variable `ETCD_CTL_EXE`, then `/usr/local/bin/etcdctl` or `/usr/bin/etcdctl`, then the `PATH`.

## Observability

Each run has a span of kind CLIENT in the trace of the procedure call, for example `etcdctl put`. Each run also gives a point of the histogram `procedure.cli.duration`. Each failure gives a log record in the trace. No span, point or record has a key, a value, an endpoint or the output.

## Tests

The parser tests use fixtures in the JSON format of etcd 3.6. A person wrote these fixtures, so they are not the output of a real run. The other tests use the fake shell of `@procedures/shell/testing`. No test starts the real `etcdctl`.
