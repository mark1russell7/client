# @procedures/bundle-dev

[![npm](https://img.shields.io/npm/v/@procedures/bundle-dev?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/bundle-dev)

```sh
npm install @procedures/bundle-dev
```

`bundle-dev` registers the procedures of the development workflow with one import. It adds no procedures of its own.

```typescript
import { Client, LocalTransport, PROCEDURE_REGISTRY } from "@procedures/client";
import "@procedures/bundle-dev/register"; // registers the procedures of the packages below

const client = new Client(new LocalTransport({ registry: PROCEDURE_REGISTRY }));

const status = await client.exec(["git", "status"], { cwd: "." });
const packages = await client.exec(["lib", "scan"], {});
```

## The packages of the bundle

| Package | Procedures |
|---|---|
| `client-shell` | `shell.run`, `shell.exec`, `shell.stream`, `shell.which` |
| `client-fs` | 15 `fs.*` procedures: `read`, `read.json`, `write`, `write.json`, `exists`, `stat`, `mkdir`, `readdir`, `rm`, `copy`, `move`, `glob`, `hash`, `temp`, `watch` |
| `client-cli` | `cli.run` |
| `client-pnpm` | `pnpm.install`, `pnpm.add`, `pnpm.remove`, `pnpm.link`, `pnpm.run`, `pnpm.store.path` |
| `client-lib` | `lib.scan`, `lib.new`, `lib.audit`, `lib.rename`, `lib.graph`, `ecosystem.procedures` |
| `client-git` | 26 `git.*` procedures |
| `client-dag` | `dag.traverse`. It uses `lib.scan` of `client-lib`. |
| `client-procedure` | `procedure.new`, `procedure.export` |
| `compiler` | `program.check`, `program.compile`, `program.diagram`, `program.explain`, `sdk.openrpc`, `sdk.typescript`, `api.issues`, `api.build`, `api.read`, `compiler.wraps.check`, `compiler.wraps.generate` |

The bundle registers 93 procedures (2026-10-17), and the core adds its own 20. [The procedure catalog](https://mark1russell7.github.io/client/catalog/) describes each procedure.

## Where it is used

The bundle has a `client.procedures` field, so the `mark` CLI loads it with the other packages. A procedure that is registered already stays as it is. The site has the bundle as a development dependency, as it has each package that registers procedures.

## Compared with `bundle-mcp`

`bundle-mcp` gives the tools of Claude. It leaves out `shell.*`, `fs.*`, `git.*`, `pnpm.*` and `cli.*`, because Claude Code has its own tools for files, git and the shell. `bundle-dev` has these procedures for programs and scripts.
