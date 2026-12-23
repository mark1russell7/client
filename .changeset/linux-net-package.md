---
"@procedures/linux-net": patch
---

A new package with `tc` and `iptables` as typed procedures. `tc.show`, `tc.set` and `tc.clear` read and change the qdisc of a network device: the delay, the loss, the rate and the other faults of `netem`, or a `tbf`. `iptables.list`, `add`, `remove` and `chain` work with packet rules.

With `container`, a command changes only the network of that container. A command on the host needs the option `host` of the module. Each run goes through `defineCliTool` of `@procedures/shell`, so it has a span, a point of `procedure.cli.duration` and, for a failure, a log record. A patch: the rule for 0.x gives a PATCH for a new feature.
