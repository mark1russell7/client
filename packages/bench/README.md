# @procedures/bench

[![npm](https://img.shields.io/npm/v/@procedures/bench?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/bench)

The functions of [`@mark1russell7/rigor-bench`](https://www.npmjs.com/package/@mark1russell7/rigor-bench) as procedures: the verdicts of paired timing runs, the speed gates and their records. Each procedure is a typed call, an MCP tool and a CLI command.

No procedure is written by hand. The generator of `@procedures/compiler` reads the types of the library and writes `src/manifest.ts`. Thus a procedure cannot drift from its function.

## Install

```bash
pnpm add @procedures/bench @procedures/client
```

A host registers the procedures with `createRegistry(benchModule)`, or with `import "@procedures/bench/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

The package has 105 procedures in the namespace `bench`. `bench.timeVerdict` compares the times of a candidate with the times of a baseline. `bench.gateOf` gives the outcome of a gate from its cases.

- The input is an object with one property for each parameter of the function, by its name.
- The JSON Schemas of the input and the output come from the types. The descriptions come from the doc comments.
- An output of `undefined` is `null`, as in JSON.

`bench.readHoldAcceptances` reads files. `bench.writeGateRecord`, `bench.writeGateVerdict` and `bench.writeGateLine` write files. `bench.timeArm`, `bench.timeArmRounds` and `bench.timeRounds` read the clock. The other procedures read nothing and write nothing.

A host with a file root refuses `bench.writeGateLine`. Its file is a field of an input object, and its default is a variable of the host. `bench.writeGateRecord` and `bench.writeGateVerdict` need their path under a root.

`benchManifest` gives the names, the schemas and the effects of each procedure.

## The functions with no procedure

3 functions of the library have no procedure:

| Function | Reason |
| --- | --- |
| `controlFactor` | A reference row has the factor undefined, and JSON has no such value. |
| `gateLineCli` | It needs a function in the input io.stdout. It has an effect, so a call as data cannot give it. |
| `pairedChild` | It needs a function in the input options.sample.base. It has an effect, so a call as data cannot give it. |

The file `wraps.entries.json` names the other entries of the library, which have no procedures yet.

## Update the manifest

After an update of `@mark1russell7/rigor-bench`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package bench
```

CI starts `node scripts/wraps.ts check`. The check fails when the manifest is not current, or when the count of the functions with a procedure falls.

## License

MIT
