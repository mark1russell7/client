# @procedures/room-view

[![npm](https://img.shields.io/npm/v/@procedures/room-view?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/room-view)

The room model of [`@mark1russell7/room-view`](https://www.npmjs.com/package/@mark1russell7/room-view) as procedures. A person or an agent reads and checks a room file from the CLI or from MCP.

## Install

```bash
pnpm add @procedures/room-view @procedures/client
```

A host registers the procedures with `createRegistry(roomViewModule)`, or with `import "@procedures/room-view/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

Each procedure takes `file`: the JSON of a room, a scene, a survey or a level, in version 1 or 2. Each procedure has no effects: it opens no file and writes nothing.

| Procedure | What it gives |
| --- | --- |
| `room.read` | The kind and the version of the file, its record in the current version, and the names of its layers. |
| `room.check` | Each finding of the file, with the count of errors and warnings. `ok` is true when there is no error. |
| `room.marks` | The marks of each layer for a viewer, in meters. `unread` names the layers with no marks. |

A value that is not a room file gives findings, not an error. The field `part` of a finding tells where the fault is:

| `part` | The fault |
| --- | --- |
| `form` | The file is not a record that the room model reads. |
| `read` | The file has version 1, and it has a layer and its old fields. |
| `survey` | The walk is not closed, a check names no side, or a connection does not fit. |
| `room` | A wall, an opening, a floor or an object has a fault. |
| `layer` | A layer has a fault, or no add-on reads it. |

## Add-ons

This package names no topic. An add-on package brings its layer, for example `@procedures/electrical`. There are two ways to add it:

```ts
import { createRegistry } from "@procedures/client";
import { electricalModule, electricalRoomAddOn } from "@procedures/electrical";
import { createRoomViewModule } from "@procedures/room-view";

const registry = createRegistry(electricalModule, createRoomViewModule({ addOns: [electricalRoomAddOn()] }));
```

The CLI and the MCP host import the `./register` entry of each package. That entry of an add-on package calls `registerRoomAddOn`, and the default module uses each registered add-on.

To make an add-on, give an `AddOn` and an `AddOnMarks` of the library to `roomAddOn`.

## Telemetry

Each call has a span with the name of the procedure, a point of `room.call.duration` and a log record for a failure. The counter `room.check.findings` has the part and the level of each finding. No attribute holds a value of the file.

## License

MIT
