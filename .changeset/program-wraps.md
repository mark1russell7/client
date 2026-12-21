---
"@procedures/ps": patch
"@procedures/systemctl": patch
"@procedures/ffmpeg": patch
"@procedures/etcdctl": patch
---

Four programs as typed procedures, each in a new package. Each run goes through `defineCliTool` of `@procedures/shell`, with argv and no shell, so it has a span, a point of `procedure.cli.duration` and, for a failure, a log record.

- `ps.list` gives the processes of Linux and macOS as data.
- `systemctl.show`, `isActive`, `isEnabled`, `start`, `stop`, `restart`, `enable`, `disable`, `daemonReload` and `setProperty` work with the units of systemd.
- `ffmpeg.convert`, `ffmpeg.probe` and `ffmpeg.version` convert and examine media files.
- `etcdctl.get`, `put`, `delete`, `leaseGrant`, `leaseRevoke` and `version` work with the keys and leases of etcd.

A patch: the rule for 0.x gives a PATCH for a new feature.
