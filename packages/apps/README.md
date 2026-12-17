# @procedures/apps

[![npm](https://img.shields.io/npm/v/@procedures/apps?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/apps)

An app is data. This package gives the manifest format `app/1`, its JSON Schema, its checks, a reader of `artifact.json` and three procedures. A person, a builder and an agent write an app in the same form.

## Install

```bash
pnpm add @procedures/apps @procedures/client
```

A host registers the procedures with `createRegistry(appsModule)`, or with `import "@procedures/apps/register"` for the global registry. The package root and `./module` register nothing.

## The manifest

An app is a named set of declarations with a version. Each manifest has seven parts:

| Part | Field | What it holds |
| --- | --- | --- |
| Identity | `identity` | The name, the title, the owner and the version of the app. |
| Data shapes | `shapes` | Each shape that the app keeps or takes in, with its kind, its fields and its own version. |
| Operations | `operations` | Each typed call, with its input, its output, the shapes that it reads and writes, and its errors. |
| Access | `access` | The roles, and the grants that let a role call operations. |
| Needs | `needs` | The powers of the platform and the other apps that the app uses. |
| History | `history` | The number of days that the platform keeps the record of each change. |
| Lifecycle | `lifecycle` | The operation of the install, the upgrade steps of each stored shape, and the rule of the remove. The rule `archive` keeps the data of a removed app in an archive. |

A page is not a part. An app with no page is valid: a page is one power in the needs. Two examples are an app with one workflow, and an app with one tool for an agent.

This is a small manifest:

```json
{
  "format": "app/1",
  "identity": { "name": "notes", "title": "Notes", "owner": "someone", "version": "1.0.0" },
  "shapes": [{ "name": "note", "kind": "table", "version": 1, "stored": true, "fields": [{ "name": "text", "type": "text" }] }],
  "operations": [{ "name": "notes.add", "input": "note", "writes": ["note"] }],
  "access": { "roles": [{ "name": "owner" }], "grants": [{ "role": "owner", "operations": ["*"] }] },
  "needs": { "powers": { "pages": ["note"], "search": ["note"] }, "apps": [] },
  "history": { "keepDays": null },
  "lifecycle": { "upgrades": [], "remove": "archive" }
}
```

## Powers

A power follows a shape of data, not an app. `needs.powers` has one optional line for each power. The line names the shapes that get the power. An absent line means that the app does not use the power.

| Line | The line names | What each shape must give |
| --- | --- | --- |
| `pages` | shapes | a viewer that accepts the shape |
| `versions` | shapes | a diff and an apply: each kind but `stream` and `event` |
| `events` | shapes | an event with a type: the kinds `stream` and `event` |
| `sync` | shapes | a merge rule |
| `search` | shapes | text: a `text` field, or the kind `document` |
| `notifications` | shapes | an event, and a person who wants it |
| `files` | shapes | bytes: a `bytes` field, or the kind `file` |
| `comments` | shapes | an id to reply to |
| `schedules` | operations | nothing: the platform starts the operation, and the workspace sets the time |
| `presence` | shapes | an id that two persons can have open |

The check examines each shape of a line. This line asks for versions of a table and of a stream:

```json
{ "versions": ["note", "log"] }
```

A stream only grows, so it has no diff and no apply. The check gives the problem `wrong-shape` at `/needs/powers/versions/1`.

A power gets a line when one real app needs it. Import and export waits for its first app, and `WAITING_POWERS` names it.

## The checks

`checkApp(manifest, { apps })` gives `{ ok, problems }`. Each problem has a code, the path of its field, its JSON Pointer and a message.

1. The JSON Schema `APP_SCHEMA` checks the form of each field. A manifest with a schema problem gets no more checks.
2. Each name is unique in its list. Each name resolves: a shape, an operation, a role or an app.
3. Each line of the powers has the name of a known power, and each shape of the line can have the power.
4. Each stored shape has an upgrade step to each of its versions.
5. The dependencies make no cycle. The check reads the dependencies of the other apps in `apps`.

`describeApp(manifest)` gives the names and the counts of an app. It also gives the powers that each shape can have, and the powers that it has. Two more lists are the operations on a schedule, and the operations that no grant lets a role call.

## A folder as an app

A folder of a site can have a settings file `artifact.json`, with a title, an owner, its collections and their rules. `appOfArtifact(artifactJson, folder)` reads it as a manifest, and gives `{ manifest, gaps }`. `checkApp` accepts each manifest of the reader.

| Field of `artifact.json` | Part of the manifest |
| --- | --- |
| the name of the folder | `identity.name` |
| `title`, `owner`, `version` | `identity` |
| `collections` | one stored table for each collection, with the operations `<collection>.read` and `<collection>.write` |
| `capabilities.db.rules` | the roles `view`, `admin` and `owner`, and their grants |
| `capabilities.comments` | the power `comments` for each shape |
| `kind` | the power `pages` for each shape. The kind `tables` gives no page. |

The rule of a collection stands before the rule of the whole database. A rule that the reader cannot read in full opens no collection.

Each gap has a code, the path of the field, its JSON Pointer and a message. When the manifest has a stand-in or no value, `target` points at that part.

| Code | Meaning |
| --- | --- |
| `no-place` | `app/1` has no place for the field, for example an icon. |
| `missing` | The file does not give a value that the manifest needs. |
| `bad-value` | The value, or the name of the folder, has a form that the reader cannot use. |

## Procedures

| Procedure | Input | Output |
| --- | --- | --- |
| `apps.check` | `{ manifest, apps? }` | `{ ok, problems }` |
| `apps.describe` | `{ manifest }` | the description. A manifest with a problem gives the error `INVALID_MANIFEST`. |
| `apps.ofArtifact` | `{ artifact, folder }` | `{ manifest, gaps }` |

Each procedure is pure: it reads nothing and writes nothing.

## Telemetry

Each call has a span with the name of the procedure, in the scope `@procedures/apps`. The histogram `apps.call.duration` holds the duration of each call. Its count gives the rate, and its points with `error.type` give the errors. The counter `apps.check.problems` counts the problems of each code. The counter `apps.artifact.gaps` counts the gaps of each code. A failure also emits one log record in the trace.

No span, point or log record holds a value of the manifest or of `artifact.json`.
