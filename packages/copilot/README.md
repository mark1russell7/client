# @procedures/copilot

[![npm](https://img.shields.io/npm/v/@procedures/copilot?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/copilot)

A copilot for an app. Each person has one AI session that reads the records of the app with the rights of the person. It streams its answers, and it proposes changes that the person keeps or drops.

The app is the host. It gives its people, its projects, its tools and its instructions as parameters. The package names no record of a host. An import of the package registers nothing.

## Install

```sh
pnpm add @procedures/copilot @mark1russell7/service
```

## The smallest host

```ts
import { Copilot, copilotProcedures } from "@procedures/copilot";
import { claudeEngine } from "@procedures/copilot/claude";

const copilot = new Copilot({
  engine: claudeEngine({ program: { command: "claude", prefix: [] }, folder: "/var/lib/my-app/copilot" }),
  system: () => "You help one person of my app.",
  people: { keyOf: (who) => who?.id ?? "", nameOf: (who) => who?.id ?? "a guest" },
});

const procedures = copilotProcedures(copilot);
```

Put `procedures` into the registry of the host. They then work in process, over HTTP, WebSocket, the command line and MCP. `copilot.stop()` ends the sessions at the end of the host.

`copilotLoop(copilot)` gives the worker of the host for `@mark1russell7/service`. It ends each idle session, and it wakes the session of a project that changed.

## The entries

| Entry | What it has | In a browser |
|---|---|---|
| `.` | The engine, its procedures, the store of the sessions and the tools for a host | no |
| `./claude` | `claudeEngine`: the sessions run with the Claude Code command line | no |
| `./testing` | `fakeEngine`: a scripted model for the tests of a host | no |
| `./turn` | `turnStep`: one turn of the conversation, from the events of the stream | yes |
| `./context` | The form of what the person sees | yes |
| `./file-limits` | The limits of the files of a question | yes |

## The procedures

| Procedure | What it does |
|---|---|
| `copilot.say` | Asks a question. The answer is a stream: its start, the parts of its text, the drafts, the cards of the proposed changes and its end. |
| `copilot.talk` | Gives the conversation of the caller. All the pages of a person show the same one. |
| `copilot.connect` | Gives the state of the session, the use of the last day and the conversation. It uses no tokens. |
| `copilot.wake` | Runs the session of a project when the project changed since the last look of the caller. |
| `copilot.stop` | Stops a running answer. |
| `copilot.clear` | Clears the conversation of the caller. |
| `copilot.act` | Keeps or drops one proposed change. |
| `copilot.handoff` | Sends a draft into the records of the host. It is there only when the host gives the port `handoff`. |
| `copilot.prestart` | Starts the session before the first question, so the first words come sooner. |
| `copilot.run` | Gives the run of the session of the caller: each step and each tool call. |
| `copilot.runs` | Gives the runs of all the people to an owner of the host. |

`copilotProcedures` takes more fields for `copilot.say`, the schema of a project id, and the names of the effects of the host.

## What a host gives

Only `engine`, `people` and `system` are necessary.

| Option | What it is |
|---|---|
| `engine` | The model: `claudeEngine`, a scripted engine, or your own `CopilotEngine`. |
| `people` | The key, the name and the view of each person. Two callers with one key share one session. |
| `system` | The instructions of a session. |
| `scopes` | The projects: how to read one as a person, its state for the model, and the ids in it. |
| `tools` | The tools of a session. |
| `blocks` | More data for the message of a question. |
| `permits`, `readable` | The check that a person still reads what the session saw. |
| `run` | Runs the procedure of a card with the rights of the person of the Keep. |
| `handoff` | Writes a sent draft into the records of the host. |
| `files` | The uploads of each person, and their bytes. |
| `store` | The store of the sessions. The default is in the memory of the process. |
| `redact` | Takes the secrets out of the texts of a run. The default cuts the known forms of secrets. |

`test/sample-host.ts` in the repository is a full host: a workshop with plans and notes.

## The rights

- The model reads only what the person reads. Each read of a tool runs in the view of the person (`inView`).
- The model writes nothing. A tool gives a card, and only the press of Keep runs the procedure of the card.
- The Keep runs with the rights of the person at that time, through the interceptors of the host.
- Before each question, the copilot checks what the session saw. When the person no longer reads one of these records, the session stops.
- The session of a project is shared. A reader gets an answer only when the reader reads all that the model knew for it.

## The tools

`readTool` makes a tool that reads. `proposalTool` makes a tool that proposes a change:

```ts
import { proposalTool } from "@procedures/copilot";
import { z } from "zod";

const copilot = new Copilot({
  // engine, people and system, as before
  tools: ({ question }) => [
    proposalTool({
      name: "rename_plan",
      description: "Propose a new name of a plan",
      question,
      input: z.object({ id: z.string(), name: z.string().min(1).max(80) }).strict(),
      draftOf: ({ id, name }) => ({
        procedure: "plans.rename",
        what: "Rename a plan",
        where: id,
        changes: [`Name: ${name}`],
        input: () => ({ id, name }),
        done: () => ({ result: `The plan has the name ${name}.` }),
      }),
    }),
  ],
});
```

`ProcedureTools` gives the model two tools, `procedures` and `call`, over the procedures of the host. The host lists the paths, and each one must declare that it only reads.

## The store

`AiSessionStore` keeps the sessions, the conversations and the runs in one SQLite file. More than one process can use the file. When a host stops in the middle of an answer, the next host answers the question again, at most three times.

```ts
import { AiSessionStore } from "@procedures/copilot";

const store = new AiSessionStore({ path: "/var/lib/my-app/copilot/sessions.db" });
```

The store makes a new folder with the mode 0700. On a system that ignores this mode, give the function `restrict`.

## The signals

The package uses the global providers of OpenTelemetry, and it registers none. The scope is `@procedures/copilot`. No text of a question goes into a signal.

- **Spans:** one for each call (`copilot.say`), and one for each stage of an answer: `copilot.scope`, `copilot.session`, `copilot.context` and `copilot.model`. A read of a tool and a Keep have spans too, in the trace of the question.
- **Metrics:** `COPILOT_METRICS` names the calls, the time to the first words, the time of an answer and the sessions. `AI_SESSION_METRICS` names the tokens and the cost. `COPILOT_RUN_METRICS` names the calls of the runs.
- **Logs:** a record for each fault and each stop of a session, with its trace.

## The tests of a host

```ts
import { fakeEngine, words } from "@procedures/copilot/testing";

const engine = fakeEngine(() => words("Hello", " there."));
```

A scripted answer gets the text of the question and the tools of the session. So a test can use a tool as a model does. `engine.sessions` has each session and its questions.
