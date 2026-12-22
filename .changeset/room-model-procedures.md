---
"@procedures/room-view": patch
"@procedures/electrical": patch
---

Two new packages give the room model as procedures, so a person or an agent makes and checks a room from the CLI or from MCP.

- `@procedures/room-view` has `room.read`, `room.check` and `room.marks`. Each takes the JSON of a room file: a room, a scene, a survey or a level, in version 1 or 2. The package names no topic. A host gives its add-ons to `createRoomViewModule`, or the `./register` entry of an add-on package adds its layer.
- `@procedures/electrical` is the first add-on. It has `electrical.circuits`: the known load of each circuit against its limit, with the feeds of unknown power.

Each procedure has no effects. Each call has a span, a duration and a log record for a failure. `room.check` counts its findings. A patch, as the rule for 0.x gives for a new feature.
