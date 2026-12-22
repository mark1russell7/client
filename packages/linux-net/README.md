# @procedures/linux-net

[![npm](https://img.shields.io/npm/v/@procedures/linux-net?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/linux-net)

The programs `tc` and `iptables` as typed procedures. They give a network device a delay, a loss or a rate, and they add packet rules. Use them to test a client or a server on a bad network.

## Install

```bash
pnpm add @procedures/linux-net @procedures/client
```

A host registers the procedures with `createRegistry(linuxNetModule)`, or with `import "@procedures/linux-net/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

| Procedure | Command | Effects |
| --- | --- | --- |
| `tc.show` | `tc -statistics -json qdisc show` | reads `network` and `docker`, idempotent |
| `tc.set` | `tc qdisc replace dev <device> root` with `netem` or `tbf` | writes `network` and `docker`, destructive |
| `tc.clear` | `tc qdisc delete dev <device> root` | writes `network` and `docker`, destructive |
| `iptables.list` | `iptables --list-rules` | reads `network` and `docker`, idempotent |
| `iptables.add` | `iptables --insert` or `--append`, after a `--check` | writes `network` and `docker`, destructive |
| `iptables.remove` | `iptables --delete`, after a `--check` | writes `network` and `docker`, destructive |
| `iptables.chain` | `iptables --new-chain`, `--flush` or `--delete-chain` | writes `network` and `docker`, destructive |

Each time is in milliseconds, each rate in bits per second and each part in percent. A qdisc works on the packets that leave the device.

`iptables.add` gives `added: false` when the chain has the rule. `iptables.remove` gives `removed: false` when it does not. `tc.clear` gives `cleared: false` when the device has no qdisc to remove. So a second call does no harm. With `family: "ipv6"`, the program is `ip6tables`.

A root of the files refuses each procedure.

## Example

```ts
const container = "lab-client";
await client.exec(["tc", "set"], { container, netem: { delayMs: 50, jitterMs: 10, lossPercent: 1 } });
await client.exec(["iptables", "add"], { container, rule: { chain: "INPUT", source: "10.0.0.2/32", jump: "DROP" } });
const [qdisc] = await client.exec(["tc", "show"], { container, device: "eth0" });
await client.exec(["iptables", "remove"], { container, rule: { chain: "INPUT", source: "10.0.0.2/32", jump: "DROP" } });
await client.exec(["tc", "clear"], { container });
```

## The place of a command

- With `container`, the command goes through `docker exec`. It changes only the network of that container.
- The container must have the program and the capability `NET_ADMIN`. A small container that shares the network of the target is the usual way.
- Without `container`, the command changes the host. The module refuses that until the host gives `createLinuxNetModule({ host: true })`.
- `createLinuxNetModule({ containers: ["lab-client"] })` lets a call use only these containers.

A rule can cut your own connection to a host. Test a rule in a container first.

## The programs

The programs of the host come from the options `tc`, `iptables`, `ip6tables` and `docker` of the module. Without them, the search uses the variables `TC_EXE`, `IPTABLES_EXE`, `IP6TABLES_EXE` and `DOCKER_EXE`, then the usual folders, then the `PATH`.

## Observability

Each run has a span of kind CLIENT in the trace of the procedure call, for example `tc qdisc replace`. Each run also gives a point of the histogram `procedure.cli.duration`. Each failure gives a log record in the trace. No span, point or record has a container, a device, an address or the output.

## Tests

The tests use the fake shell of `@procedures/shell/testing`. No test starts a real program. The output of `tc` and `iptables` in the tests follows the source of iproute2. It is not the output of a real device.
