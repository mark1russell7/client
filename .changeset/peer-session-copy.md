---
"@procedures/peer": patch
---

The new entry `@procedures/peer/session-copy` tells if a new session of Claude Code is a copy of a session that a host knows.

- `copyCandidates`, `copyCommand`, `copyFactsIn` and `copyVerdict` give the owner of the copy from the facts of the computer of the session. They start no program.
- `homeFolderOf`, `folderOnHost`, `projectKeyOf`, `shortSessionId` and `isCopiedTranscript` are its parts.
- The procedures `session.copy.command` and `session.copy.verdict` give the same answers over each transport.
