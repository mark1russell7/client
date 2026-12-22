# @procedures/electrical

[![npm](https://img.shields.io/npm/v/@procedures/electrical?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/electrical)

The electrical add-on of the room model as procedures. It uses [`@mark1russell7/electrical`](https://www.npmjs.com/package/@mark1russell7/electrical).

## Install

```bash
pnpm add @procedures/electrical @procedures/room-view @procedures/client
```

The import `@procedures/electrical/register` registers `electrical.circuits`, and adds the electrical layer to the procedures `room.*`. The package root and `./module` register nothing.

## `electrical.circuits`

The input is `file`: the JSON of a room file with an electrical layer. A file of version 1 with outlets and circuits also has this layer. The procedure has no effects.

The output gives each circuit with its known load in watts, its limit, its level and its outlets. `missing` names the feeds with no known power. With one or more of these feeds, the true load can be above `watts`.

| Option | What it sets | Default |
| --- | --- | --- |
| `continuousLoad` | The part of a breaker that a continuous load can use. | 0.8 |
| `near` | The part of a limit from which a circuit is near it. | 0.8 |

A file with no electrical layer gives `ok: false` with the reasons in `errors`. The result is a calculation from the records, and not a check by an electrician.

## Telemetry

Each call has a span, a point of `electrical.call.duration` and a log record for a failure. No attribute holds a value of the file.

## License

MIT
