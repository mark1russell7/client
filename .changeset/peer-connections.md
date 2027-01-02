---
"@procedures/client": patch
"@procedures/peer": minor
"@procedures/server": patch
---

A connection to a peer tells the truth, and a busy server stays known.

- **Break:** `connect()` and `server.connect` throw when the peer does not answer or refuses the token. Before, they gave a connection with no procedures. A server that is no peer gives `INVALID_RESPONSE`. A peer that has no discovery procedure still gives a connection.
- **Break:** `server.create`, `server.connect` and `server.call` refuse an unknown option. Before, they ignored it. `server.create` now keeps `bodyLimit`.
- **Break:** `checkServer` has the new answer `"silent"`, for a server that gives no answer in time. `"dead"` is only for a refused connection or a process that is gone.
- `findServer` keeps the lockfile of a busy server, of a server that starts at that moment, and of the next server on the same port. `removeStaleLockfile` is the new function for this.
- The error of `connect()` and of `openConnection()` is a `ClientError` with no password, no query and no token in its text. An address that no transport takes gives `BAD_REQUEST`.
- `connect()`, `server.connect` and `server.call` take the `token` of the peer. `connect()` also takes a `signal`.
- An abort or a deadline stops `server.connect` and a `server.call` with an address at each step.
- `server.call` with an address starts no discovery, so it makes one call and not two.
- `stop()` during `start()` stops the peer when its start ends. Before, it did nothing, and the port stayed open.
- The check of a copied session reads each live session file in full. A file that it cannot read is an error, and not "no session".
- `checkServer` knows a server that has only a WebSocket face. Before, each such server was `"dead"`.
- `server.status`, `server.stop` and `server.start` keep the lockfile of a busy server, and they tell that it gives no answer. `server.start` and `server.stop` give `success: false` for a server that starts at that moment, and `server.status` names it.
- The WebSocket client writes no password and no token of its address to the log.

What to do after the update:

- Put `connect()` and `server.connect` in a `try`, and read `code` of the `ClientError`. Code that looked for an empty list of procedures is not necessary now.
- Remove each option that is not in the schema of `server.create`, `server.connect` and `server.call`. The error names it.
- Handle `"silent"` from `checkServer` as a busy server: do not remove its lockfile.

MINOR for `@procedures/peer`: a break, before 1.0.0. PATCH for the other two: repairs.
