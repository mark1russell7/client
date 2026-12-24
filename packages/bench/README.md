# @procedures/bench

[![npm](https://img.shields.io/npm/v/@procedures/bench?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/bench)

The functions of [`@mark1russell7/rigor-bench`](https://www.npmjs.com/package/@mark1russell7/rigor-bench) as procedures: the verdicts of paired timing runs, the speed gates and their records. Each procedure is a typed call, an MCP tool and a CLI command.

No procedure is written by hand. The generator of `@procedures/compiler` reads the types of the library and writes `src/manifest.ts` and the files of `src/manifests`. Thus a procedure cannot drift from its function.

## Install

```bash
pnpm add @procedures/bench @procedures/client
```

A host registers the procedures with `createRegistry(benchModule)`, or with `import "@procedures/bench/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

The package has 132 procedures. 105 of them come from the root entry of the library, in the namespace `bench`. `bench.timeVerdict` compares the times of a candidate with the times of a baseline. `bench.gateOf` gives the outcome of a gate from its cases.

- The input is an object with one property for each parameter of the function, by its name.
- The JSON Schemas of the input and the output come from the types. The descriptions come from the doc comments.
- An output of `undefined` is `null`, as in JSON.

27 procedures come from the other entries of the library:

| Namespace | Procedures | What they do |
| --- | --- | --- |
| `bench.bandwidth` | 2 | The memory bandwidth of a computer, from the times of its rounds. |
| `bench.compute` | 1 | The rate of the arithmetic of a computer, from the times of its rounds. |
| `bench.codeStamp` | 2 | The stamp of the timed code: one hash that changes only when the code of a run changes. |
| `bench.stampGate` | 7 | The stamp of a config file, its record, and the parts that differ between two records. |
| `bench.fresh` | 15 | The parts of a run in fresh processes: the order of the pairs, the line of a child and its limits. |

The first call of a procedure of these entries loads its entry. `bench.codeStamp.codeStamp` and `bench.stampGate.configStamp` need the package `esbuild`, an optional peer.

`bench.readHoldAcceptances` reads files. `bench.writeGateRecord`, `bench.writeGateVerdict` and `bench.writeGateLine` write files. `bench.timeArm`, `bench.timeArmRounds` and `bench.timeRounds` read the clock. The other procedures of the root entry read nothing and write nothing.

The two stamps, `bench.fresh.checkFixtures`, `bench.fresh.diskOf` and `bench.fresh.repoCommit` read files. `bench.fresh.benchEnv`, `bench.fresh.peakRss`, `bench.fresh.processIo` and `bench.fresh.processMemory` read the state of the host process.

A host with a file root also refuses each of these procedures that reads a file, except `bench.fresh.diskOf`. The path of `bench.fresh.diskOf` needs its place under the root.

A host with a file root refuses `bench.writeGateLine`. Its file is a field of an input object, and its default is a variable of the host. `bench.writeGateRecord` and `bench.writeGateVerdict` need their path under a root.

`benchManifest`, `benchBandwidthManifest`, `benchCodeStampManifest`, `benchComputeManifest`, `benchFreshManifest` and `benchStampGateManifest` give the names, the schemas and the effects of each procedure.

## The functions with no procedure

3 functions of the root entry have no procedure:

| Function | Reason |
| --- | --- |
| `controlFactor` | A reference row has the factor undefined, and JSON has no such value. |
| `gateLineCli` | It needs a function in the input io.stdout. It has an effect, so a call as data cannot give it. |
| `pairedChild` | It needs a function in the input options.sample.base. It has an effect, so a call as data cannot give it. |

20 functions of the other entries have no procedure. `wraps.unwrapped.json` gives the reason of each:

- A watch, a probe, a ballast, a lane and a checkout are objects with methods.
- `freshRun`, `freshArms` and `startProcess` start the program that their input names. The procedures of `@procedures/shell` do this.
- `dropPageCache` and `heapAfterGc` are steps of a harness, in the process that it times.
- `bench.cpuInfoMachine` covers `cpuInfoMachine` of `/fresh`.

The file `wraps.entries.json` names two entries with no procedures: `/bandwidth/node` and `/supervise`. The first gives lanes with methods, and the second is a test harness.

## Update the manifest

After an update of `@mark1russell7/rigor-bench`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package bench
```

CI starts `node scripts/wraps.ts check`. The check fails when the manifest is not current, or when the count of the functions with a procedure falls.

## License

MIT
