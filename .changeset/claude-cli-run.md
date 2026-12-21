---
"@procedures/claude-cli": patch
---

A run of the Claude Code CLI that the host waits for, with a typed argv builder, a parser of a stream of chunks and a record of the run.

- `buildClaudeCommand` and `buildClaudeArgs` give the argument list of a run from a typed record of options: print mode, the output format, the session id, the resume, the model, the effort, the name, the turn limit, the MCP configuration, a settings file and the environment. The builder is pure.
- `parseClaudeStream` and `createClaudeStreamParser` read the stream-json output as a stream of chunks.
- `createRunRecorder` and `runRecord` give the record of a run: the exit, the turns, the tokens by kind, the cost estimate and the refused tool calls.
- `runClaude` and `runClaudeToEnd` start the CLI through `streamCommand` of `@procedures/shell`: argv and no shell, the prompt on stdin, a time limit and an abort signal.
- The new procedures `claude.run` and `claude.stream` give the record, or each event and then the record. A host with a root of the files refuses them.
- The `meta` event of a refusal line gives the tool, the call id and the reason. The `result` event gives `stopReason` and `refusals`.

A patch: the rule for 0.x gives a PATCH for a new feature.
