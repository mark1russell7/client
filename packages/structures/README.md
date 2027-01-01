# @procedures/structures

[![npm](https://img.shields.io/npm/v/@procedures/structures?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/structures)

The operations of a finite set of names as procedures, for example of the options of a select field. The set is `choice` of [`@mark1russell7/structures`](https://www.npmjs.com/package/@mark1russell7/structures). Each procedure is a typed call, an MCP tool and a CLI command.

## Install

```bash
pnpm add @procedures/structures @procedures/client
```

A host registers the procedures with `createRegistry(structuresModule)`, or with `import "@procedures/structures/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

Each input has the field `names`: the names of the set, in their order. The library makes the set for each call. No procedure reads or writes anything outside its input.

| Procedure | Other fields | Result |
| --- | --- | --- |
| `structures.choice.describe` | | `elements`, `bottom` (the first name) and `top` (the last name). |
| `structures.choice.contains` | `value`, of any type | True when the value is a name of the list. |
| `structures.choice.leq` | `a`, `b` | True when `a` is `b`, or when `a` comes before `b`. |
| `structures.choice.meet` | `a`, `b` | The name that comes first. |
| `structures.choice.join` | `a`, `b` | The name that comes second. |
| `structures.choice.next` | `value` | The name after it, or `null` at the end. |
| `structures.choice.previous` | `value` | The name before it, or `null` at the start. |
| `structures.choice.encode` | `value` | The name of the value. |
| `structures.choice.decode` | `value`, of any type | `{ "tag": "ok", "value": … }`, or `{ "tag": "err", "error": … }` with the reason. |

An empty list, a name that is in the list two times and a name that is not in the list give `VALIDATION_ERROR`. The function of the procedure does not start.

## Example

```ts
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { structuresModule } from "@procedures/structures";

const registry = createRegistry(structuresModule);
const names = ["small", "medium", "large"];
const output = await invokePath(["structures", "choice", "next"], { names, value: "small" }, { registry });
const next = await outputValue(output); // "medium"
```

## The parts with no procedure

- `finiteSet` gives each name its own value. A value can be a `bigint`, and JSON has no `bigint`. Use the library.
- `sample` needs a random source, which is an object with methods.
- `equals` is the equality of two texts.

## Telemetry

Each call has a span and a point of `rpc.client.call.duration`, with the error code of a failed call. No telemetry holds a name of the list.

## License

MIT
