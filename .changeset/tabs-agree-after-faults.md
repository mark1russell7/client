---
"@procedures/store": patch
---

After faults of the network, each tab and the remote hold the same records again. A new test holds this law with a real server, two devices with three tabs each, seeded faults of the connections and leaders that stop. It found four faults, and this release corrects them:

- An older own write that reaches the remote after a newer own write or delete stayed hidden from the local copy. The storage now reads such an id again.
- With `capture: "observe"`, a pull could write over a write before its capture. The local copy then missed an item that the remote had. The storage now writes the captured value back.
- `onDropped` could get the value that a pull wrote, and not the value of the dropped write. It now gets the value of the queued write.
- With `copy: "tab"`, two tabs that wrote one id at the same time kept different values. The leader now sends its value of that id. A tab of an older release copies it as each other batch.

A PATCH: the public API does not change.
