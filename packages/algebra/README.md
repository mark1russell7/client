# @procedures/algebra

[![npm](https://img.shields.io/npm/v/@procedures/algebra?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/algebra)

The functions of [`@mark1russell7/algebra`](https://www.npmjs.com/package/@mark1russell7/algebra) as procedures: state machines as data, the closed forms of their timers, and failure detection and recovery. It also has models of the network and memory limits of Linux. Each procedure is a typed call, an MCP tool and a CLI command.

No procedure is written by hand. The generator of `@procedures/compiler` reads the types of the library and writes `src/manifest.ts`. Thus a procedure cannot drift from its function.

## Install

```bash
pnpm add @procedures/algebra @procedures/client
```

A host registers the procedures with `createRegistry(algebraModule)`, or with `import "@procedures/algebra/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

The package has 73 procedures in the namespace `algebra`, one for each function of the root entry with JSON inputs and a JSON output. It also has 29 procedures in the namespace `algebra.clock`, from the entry `/clock`. The entries `/availability`, `/cron` and `/opening-hours` give 7 procedures. Each procedure has no effects: it reads nothing and writes nothing.

- The input is an object with one property for each parameter of the function, by its name.
- The JSON Schemas of the input and the output come from the types. A named type has one definition in `$defs`.
- A parameter of the type `KnobValues` is a sub-program: one call of a pure procedure that gives the value of a knob from its name.
- `overValues` gives a `KnobValues`, which is a function. Its procedure also takes the input `name` of that function, and gives the value of the knob.
- The models of the kernel, for example `netemPacketTime` and `oomBadness`, take numbers and plain records, and give numbers.
- The procedures `algebra.clock.*` calculate civil time. `localTime` gives the wall-clock time of an instant in an IANA time zone. `instantsOf` is its inverse. `inWindow` and `nextBoundary` examine a daily window, also across midnight. `inSchedule` and `nextScheduleBoundary` examine a schedule with weekdays, dates and holidays.
- `algebra.cron.parseCron` reads a cron expression into data. `algebra.cron.nextFire` gives its next fire time in a time zone.
- `algebra.openingHours.parseOpeningHours` reads the `opening_hours` text of OpenStreetMap into a schedule of `algebra.clock.*`.
- `algebra.availability.sendChance` gives the chance that copies with shared causes send in time.
- The models of a network give each step of a packet. `algebra.netfilterPath` gives its path through the rules of a host, and `algebra.ringSchedule` gives its wait in the queue of a card.

`algebraManifest`, `algebraAvailabilityManifest`, `algebraClockManifest`, `algebraCronManifest` and `algebraOpeningHoursManifest` give the names, the schemas and the effects of each procedure.

## Example

```ts
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { algebraModule } from "@procedures/algebra";

const registry = createRegistry(algebraModule);
const output = await invokePath(["algebra", "netemPacketTime"], { length: 1514, rate: { rate: 1_250_000 } }, { registry });
const value = await outputValue(output);
```

## The functions with no procedure

11 functions of the library have no procedure. The manifests give each with its reason:

| Functions | Reason | The cause |
| --- | --- | --- |
| `runMachine` | `input-not-json` | The option `clock` is an object with methods. A clock reads the time, so it is not pure. |
| `recordTrace` | `output-not-json` | The result is a recorder of a running object, with methods. |
| `watchFields` | `function-parameter` | It changes the fields of a live object, and it tells each write to a function. |
| `delay`, `frameClock` | `input-not-json` | The input is a clock, an object with methods. |
| `unrefClock` | `overload` | The input and the result are a clock. |
| `isFrameClock` | `overlay` | The input is a clock. A clock that went through JSON has no method, so the result is always `false`. |
| `platformClock`, `wallClock`, `fakeClock`, `fakeWallClock` | `output-not-json` | The result is a clock, an object with methods. |

## Update the manifest

After an update of `@mark1russell7/algebra`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package algebra
```

The command writes `src/manifest.ts` and `src/manifests/clock.ts`. It also raises the ratchet of the library in `wraps.coverage.json`. CI starts `node scripts/wraps.ts check`. The check fails when the manifest is not current, or when the count of the functions with a procedure falls. Each function with no procedure needs an entry with an item id in `wraps.unwrapped.json`.

The release train starts the root script `release-train:update` after it updates a general package. When the check fails, the script starts `node scripts/wraps.ts generate` for all wraps.

## The gate of a pure wrap

The wrap is pure: its `wrap.json` has `"pure": true`. So `node scripts/wraps.ts check` also examines these conditions:

- Each procedure has no effects.
- The field `client.browser` lists `.`, `./module` and `./register`.
- A program of a `wraps.programs.json` uses a procedure of the wrap. The file can be in a different wrap package.

The programs of the files `wraps.programs.json` use the procedures of the pure wraps, also across libraries. A program is in the package of its root call. The check starts each program two times. The two results must be equal, and equal to the recorded result.

## License

MIT
