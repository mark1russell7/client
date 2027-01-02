# @procedures/apps

[![npm](https://img.shields.io/npm/v/@procedures/apps?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/apps)

An app is data. This package gives the manifest format `app/1`, its JSON Schema, its checks and a reader of `artifact.json`. It also gives the procedure families of an app, the rights of each call, the needs rule for agents and eight pure procedures. Its [engine](#the-engine-of-the-saved-apps) has eighteen more procedures. They read, save, propose, publish, preview and copy the apps of a host, and run the code of its folder apps. A person, a builder and an agent write an app in the same form.

## Install

```bash
pnpm add @procedures/apps @procedures/client
```

A host registers the procedures with `createRegistry(appsModule)`, or with `import "@procedures/apps/register"` for the global registry. The package root, `./module` and `./engine` register nothing.

## The manifest

An app is a named set of declarations with a version. Each manifest has these seven parts. An app with code of its own also has [code parts](#the-code-parts).

| Part | Field | What it holds |
| --- | --- | --- |
| Identity | `identity` | The name, the title, the owner and the version of the app. |
| Data shapes | `shapes` | Each shape that the app keeps or takes in, with its kind, its fields and its own version. |
| Operations | `operations` | Each typed call, with its input, its output, the shapes that it reads and writes, and its errors. |
| Access | `access` | The roles, and the grants that let a role call operations. |
| Needs | `needs` | The powers of the platform, the other apps that the app uses, and the rights that its calls need. |
| History | `history` | The number of days that the platform keeps the record of each change. |
| Lifecycle | `lifecycle` | The operation of the install, the upgrade steps of each stored shape, and the rule of the remove. The rule `archive` keeps the data of a removed app in an archive. |

Two more fields are optional: `theme` and `instructions`. [The style and the instructions](#the-style-and-the-instructions) tells what they hold.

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

## The style and the instructions

- `theme` has an `accent`, a `font` and `corners`. Each value is an id of `THEME_CHOICES`, for example `{ "accent": "green", "corners": "round" }`. A manifest has no color value and no CSS.
- `instructions` is a text that an agent reads before it changes the app. It has `MAX_INSTRUCTIONS` (4000) characters at most. `instructionsProblem(text)` gives the same check for a text with no manifest, for example the instructions of one person. The procedure `apps.checkInstructions` is its call form.

A host gives each id its custom properties. The type `ThemeTokens` needs an entry for each choice, so a new choice with no tokens does not compile.

```ts
import { themeTokens } from "@procedures/apps";

for (const [name, value] of Object.entries(themeTokens(manifest.theme, TOKENS_OF_THE_HOST))) root.style.setProperty(name, value);
```

## The next steps and the visuals

- `nextSteps(manifest, workflows)` gives two or three changes that a person can ask an agent for. The gaps of the app come first, for example a table with no view. It calls no model. The procedure `apps.nextSteps` is its call form.
- `appVisuals(href)` of `@procedures/apps/visuals` gives the bar chart, the line chart and the table as records of the catalog of `@mark1russell7/splay`. `href` is the address of the module of the host that mounts them: a path under `/shared/`. Splay refuses each other path.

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

`checkApp(manifest, { apps, source, open })` gives `{ ok, problems }`. Each problem has a code, the path of its field, its JSON Pointer and a message. All three options are optional.

1. The JSON Schema `APP_SCHEMA` checks the form of each field. A manifest with the problem `schema` gets no more checks. A bad form in a code part has the code `code-form`, and it does not stop the checks 2 to 5.
2. Each name is unique in its list. Each name resolves: a shape, an operation, a role or an app.
3. Each line of the powers has the name of a known power, and each shape of the line can have the power. Each right is a right of a procedure family.
4. Each stored shape has an upgrade step to each of its versions. A shape gives one problem, for its first missing step. The highest version of a shape is `SHAPE_VERSION_LIMIT` (1000).
5. The dependencies make no cycle. The check reads the dependencies of the other apps in `apps`.
6. The code parts obey the rules of the next section.

`describeApp(manifest)` gives the names and the counts of an app. It also gives the powers that each shape can have, and the powers that it has. Two more lists are the operations on a schedule, and the operations that no grant lets a role call.

## The code parts

An app can have components and procedures of its own. The manifest names them, and the code is in modules in the folder of the app. The two fields are optional, and each one has 1 to 50 items.

```json
{
  "components": [
    {
      "name": "notes-board",
      "title": "The notes",
      "module": "parts/board.ts",
      "export": "board",
      "schema": { "type": "object", "required": ["limit"], "properties": { "limit": { "type": "integer" } } },
      "props": { "limit": 20 },
      "data": "notes.list",
      "on": { "add": "notes.add" }
    }
  ],
  "procedures": [
    { "name": "notes.list", "module": "parts/notes.ts", "export": "list", "calls": ["datastore.rows"] },
    { "name": "notes.add", "module": "parts/notes.ts", "export": "add", "calls": ["datastore.rowSave"] }
  ]
}
```

- A component names its module, an export of it and the JSON Schema of its props. `data` names the procedure that gives its data. `on` names the procedure of each event.
- A procedure has the name of an operation of the app. Thus the grants and the writes of the operation apply to it. `calls` names each procedure of the platform that its handler calls.
- `needs.rights` gives the rights of these calls. The example needs `tables.read` and `tables.write`.
- A module is a `.ts` file in the folder of the app. A path out of the folder and a path in `db/` are refused.

| Code | The problem |
| --- | --- |
| `code-form` | A field of a code part has a bad form, or its name is unknown. |
| `code-place` | A saved app has a code part. |
| `code-name` | Two code parts have one name, or a procedure has the name of no operation. |
| `code-link` | `data` or `on` names a procedure that the app does not have. |
| `code-props` | The `schema` is not a JSON Schema, or the `props` do not fit it. |
| `code-needs` | No right of the app permits a call. The code is also for a call that writes when the operation has no `writes`. |

A host gives two facts to the check:

- `source` is `folder` or `saved`, and the default is `folder`. Only an app in a folder has code parts, because a person reviews its files.
- `open` is the set of the platform procedures that the host opens to an app. The default is each procedure of the families. A right that no open procedure needs gives `unknown-right`.

Give `source: "saved"` for each manifest that no person reviewed. The check of a folder app runs the patterns of a component schema on the props, and a bad pattern can be slow. The check of a saved app does not read these schemas.

`readCode(manifest, { source, open })` gives `{ code, problems }`. When there is a problem, `code` has no component and no procedure. This package loads no module. A host loads the modules of an app only when `checkApp` finds no problem.

The check reads only what the manifest says. A handler can do other calls when it runs, so the host also refuses each call with `refusalOfCall`. `operationWrites` tells if an operation writes, and `readRights` gives the rights for one that does not.

## The procedure families and the rights of a call

An app calls typed procedures of the platform. `APP_FAMILIES` is the one list of these procedures, and it gives the right that each procedure needs. A right has the form `<family>.<level>`.

Each of these procedures also carries its right in the field `appRight` of its metadata, and the rules are in the entry `@procedures/access/app-rights`. Thus the procedures `apps.check`, `apps.families` and `apps.rightsOfCall` also know each procedure of the registry that carries a right.

`appRightsOf(procedures)` gives the same rules to a host. A host with its own procedures gives them to the engine in `appRights`.

| Family | Rights | Procedures |
| --- | --- | --- |
| `tables` | `tables.read`, `tables.write`, `tables.manage` | the procedures `datastore.*` for tables and rows |
| `workflows` | `workflows.read`, `workflows.write` | the procedures `workflow.*` of `@procedures/workflow`, and the procedures `workflows.*` of a host for its saved workflows |
| `pages` | `pages.read`, `pages.write` | the procedures `components.*`, `charts.*` and `pages.*` of `@procedures/pages` |
| `apps` | `apps.read` | the pure procedures `apps.*` of this package. No right opens a procedure of the engine to an app. |

The families `access` and `events` have no procedure yet. `WAITING_FAMILIES` names them.

A manifest names its rights in `needs.rights`. The field is optional, and an app with no `rights` gets no right. A call has only the rights that the app needs and the caller also has:

```ts
import { permitsProcedure, rightsOfCall } from "@procedures/apps";

const rights = rightsOfCall({ rights: ["tables.read"] }, ["tables.read", "tables.write"]);
// ["tables.read"]
permitsProcedure(rights, "datastore.rows"); // true
permitsProcedure(rights, "datastore.rowSave"); // false, also when the caller is the owner
```

- No right gives another right: `tables.write` does not give `tables.read`.
- A procedure outside the families is refused, also with each right. `refusalOfCall` gives the reason in words.
- A host that opens only some procedures gives their names. See the README of `@procedures/access`.
- `datastore.capabilities` needs `tables.read`. `pages.read` and `pages.draw` need `pages.read`, and `pages.change` needs `pages.write`.
- These functions only calculate. The host gives the rights of the caller, and the host refuses the call.

### A host that refuses the call

`exposeOfRights(rights)` gives the rights as an expose rule. A `ProcedureServer` takes one rule for each caller in its option `exposeTo`:

```ts
import { exposeOfRights, rightsOfCall } from "@procedures/apps";
import { ProcedureServer } from "@procedures/client/server";

new ProcedureServer({
  exposeTo: (principal) => exposeOfRights(rightsOfCall(needsOf(principal), rightsOf(principal))),
});
```

The server then refuses each direct call outside the rights. It also gives the rule to each handler, so a procedure that starts other procedures obeys the same rule.

A draw needs only `pages.read`, but it can read no more than the app. An example is an app with `pages.read` and no `tables.read`. Its draw of a page with a table gives the reason in the place of the block, and no row.

The list has no schema. `servedFamilies` and the procedure `apps.families` join the list with the procedures of the host, and give the schemas from there.

## The needs of a proposal of an agent

An agent proposes a change of an app, and a person decides. The agent writes the manifest, so it can write any need. Thus the proposal of an agent adds no need beyond the needs of the saved app. A person adds a need.

The entry `@procedures/apps/needs` has the rule as plain functions, so each host refuses the same extra needs:

```ts
import { checkNeeds } from "@procedures/apps/needs";

const { ok, least, extra, message } = checkNeeds(proposed, saved?.needs);
```

- A need is one name in a line of `needs.powers`, one dependency of `needs.apps`, or one right of `needs.rights`.
- A new shape in a line of a saved power is extra. A new right is extra.
- A dependency with another version range is extra, also with the same name.
- A new app and a removed app have no saved needs. A host that keeps the versions of a removed app gives no saved needs for it.
- The shapes and the operations admit no need. The rule reads names, so a shape that changes under its name keeps its powers.
- `leastNeeds` and `narrowed` give the needs that an agent can propose. An app that passes its check still passes it with them.

`apps.checkNeeds` is the same rule as a procedure. Give it a proposal with no `schema` problem of `apps.check`.

The host has three more duties:

1. Apply the rule to an agent only, because a person adds a need.
2. Keep the diff of an agent proposal from the saved app. Then two changes that cancel out are not stored.
3. Apply the rule again at the decide, to the changes that the person keeps.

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

## Changes of a manifest

The entry `@procedures/apps/changes` gives typed changes of a manifest, with an apply, an inverse and a diff. `APP_CHANGES` is the change algebra for the entry `/versions` of `@mark1russell7/coeval`. Thus the versions and the proposals of an app use the same core as other documents.

```ts
import { APP_CHANGES, applyAppChanges, diffApps, inverseOf } from "@procedures/apps/changes";

const changes = diffApps(before, after);
const result = applyAppChanges(before, changes); // { tag: "ok", value: after }
const undo = inverseOf(changes); // its apply to after gives before
```

| Op | What it changes |
| --- | --- |
| `set` | A single field: `$schema`, the name, the title, the owner, the version, `keepDays`, `install`, `remove`, `rights`, `accent`, `font`, `corners`, `instructions`, or one power line, for example `powers.pages`. The value `null` is an absent field. |
| `add`, `remove` | An item of a list: shapes, operations, roles, grants, apps, upgrades, components or procedures. The change names the key of the item before it. |
| `edit` | An item of a list, with the same key. |
| `rename` | A shape, an operation or a role, and each reference to it: links, operations, grants, upgrade steps, power lines and code parts. |

Each change holds the value before it and the value after it. A change that does not fit gives a problem with the JSON Pointer of the change, and no manifest. `readAppChange` reads a change from data and gives the path of the first bad field, for example `/changes/3/list`.

`readAppDoc` reads a manifest from data. It gives a problem, not an error. It refuses these values:

- a value that is not JSON
- a fault of form
- a key two times in a list, and a power line with the value `null`
- a list, or the power lines, with more items than `APP_LIST_LIMIT` (1000). The rule also holds for a list in an item, for example `reads`.
- a manifest with more values than `APP_VALUE_LIMIT` (20000)

- an empty list of components or of procedures. The first item adds the list, and the last item removes it.

A version in the middle of a history can have other problems, for example a code part in a saved app.

`diffApps` uses O(n log n) time and O(n) memory for a list of n items. It needs two manifests with these properties:

- Each manifest is a JSON value.
- Each item of a list has a key, and each key comes one time in its list.
- No power line has the value `null`.
- No list of components or of procedures is empty.
- A theme has one part at least, and only the parts `accent`, `font` and `corners`.

A manifest that `readAppDoc` accepts has these properties. A manifest without one of them causes an `AppsError` with the code `INVALID_MANIFEST`. `diffApps` does not check the size or the other rules of `readAppDoc`.

`applyAppChanges` refuses a list with more changes than `APP_CHANGE_LIMIT` (1000). The diff of two large manifests can have more changes. `APP_CHANGES.apply` accepts each diff of two manifests that `readAppDoc` accepts, so a version of a large manifest stays readable. It refuses more than 1000 renames.

The property tests hold these laws:

- An apply of the changes and then of their inverse gives the first manifest.
- An apply of `diffApps(a, b)` to `a` gives `b`.
- An apply of no change gives the same manifest. An apply of two lists one after the other is the apply of their join.
- The inverse of a join is the join of the two inverses, in the reverse order.

The generated manifests have texts with lone surrogates. These texts are valid JSON, but RFC 8785 refuses them.

## Procedures

| Procedure | Input | Output |
| --- | --- | --- |
| `apps.check` | `{ manifest, apps?, source?, open? }` | `{ ok, problems }` |
| `apps.describe` | `{ manifest }` | the description. A manifest with a problem gives the error `INVALID_MANIFEST`. |
| `apps.ofArtifact` | `{ artifact, folder }` | `{ manifest, gaps }` |
| `apps.families` | `{}` | `{ families }`: each procedure with its right, and with its schemas when the host has it |
| `apps.rightsOfCall` | `{ needs, callerRights }` | `{ rights, procedures }` |
| `apps.checkNeeds` | `{ needs, saved? }` | `{ ok, least, extra, message? }` |
| `apps.diff` | `{ before, after }` | `{ ok, changes, problems }`: the pointer of a problem starts with `/before` or `/after` |
| `apps.applyChanges` | `{ manifest, changes }` | `{ ok, manifest, problems }`: the manifest is `null` when a change does not fit, or when the result is too large. One call takes 1000 changes at most. |
| `apps.checkInstructions` | `{ text }` | `{ ok, problem }`: the problem of a text of instructions with no manifest, in words, or `null` |
| `apps.nextSteps` | `{ manifest, workflows? }` | `{ ok, steps, problems }`: two or three steps, each with the words of its button and the ask for an agent |

No procedure of this table writes. `apps.families` reads the registry of the host, and the others read nothing.

## The engine of the saved apps

The entry `@procedures/apps/engine` keeps the apps of a host. The host gives a store and the model of its workspaces, and gets the procedures. The engine keeps no state, so a second host starts with an empty store and the same code.

```ts
import { createRegistry } from "@procedures/client";
import { createAppsModule } from "@procedures/apps/engine";

createRegistry(createAppsModule({ store, workspaces: () => loadWorkspaces() }));
```

`createAppsModule` gives the eight pure procedures and these eighteen. Each input also has `workspace`, and each good answer also has `ok: true`.

| Procedure | Input | Output | Refusals, with `NOT_FOUND` for a part that the caller cannot read |
| --- | --- | --- | --- |
| `apps.list` | `{}`. Here `workspace` is optional. | `{ workspaces, apps, unread }`: each app with its state `proposed`, `draft` or `live` | none more |
| `apps.read` | `{ name, version? }` | `{ manifest, source, state }`, and the numbers of the save. A writer gets the draft or an older version, and a reader gets the live version. | none more |
| `apps.save` | `{ manifest, rev? }`. A new app gives no `rev`. | `{ name, rev, version }` | `FORBIDDEN`, `INVALID`, and `CONFLICT` for an old `rev` |
| `apps.history` | `{ name }` | `{ head, live, versions, proposals, canPropose, canDecide }`, with the words and the problems of each change | none more |
| `apps.propose` | `{ name, base?, manifest?, changes?, back?, note? }`: a manifest, typed changes, or an older version | `{ number, base, words }` | `FORBIDDEN` also for a new need from an agent, `INVALID`, and `CONFLICT` for an old `base` |
| `apps.decide` | `{ name, number, head, keep }` | `{ number, version, kept, dropped, rev }` | `FORBIDDEN`, `INVALID`, and `CONFLICT` for an old `head` or a change that does not fit |
| `apps.publish` | `{ name, head, needs?, icon?, picture? }` | `{ version, card, needs }` | `FORBIDDEN`, `CONFLICT`, and `INVALID` for a new need with no name in `needs` |
| `apps.unpublish` | `{ name, version }` | `{ was }`. The draft and the versions stay. | `FORBIDDEN`, `CONFLICT` |
| `apps.remove` | `{ name, rev }` | `{ until }`. A person can restore the app for 60 days. | `FORBIDDEN`, `CONFLICT` |
| `apps.removed` | `{}` | `{ apps }`, with the days that are left | `FORBIDDEN` |
| `apps.restore` | `{ name, rev }` | `{ rev }`. The app is a draft again, with its history. | `FORBIDDEN`, `CONFLICT` |
| `apps.preview` | `{ name?, version?, manifest?, role? }` | what a page shows: `{ app, state, version, head, page, tables, views, workflows, roles, problems, theme, role }` | `INVALID` for an input with no app |
| `apps.call` | `{ name, operation, input? }` | `{ output }` of the own procedure of a folder app that writes nothing | `FORBIDDEN` for a call outside the needs, and `INVALID` for a saved app or a bad input |
| `apps.callWrite` | `{ name, operation, input? }` | the same, for an operation that writes | the same |
| `apps.download` | `{ name, version? }` | `{ file, type, text }`: the manifest as a JSON file | none more |
| `apps.import` | `{ text, name? }` | `{ name, rev, version }` of a new app | `FORBIDDEN`, `INVALID`, and `CONFLICT` for a name that the workspace has |
| `apps.copy` | `{ name, to?, as?, title? }` | `{ workspace, name, rev, version }` of the copy. The caller is its owner. | `FORBIDDEN`, `INVALID`, and `CONFLICT` for a taken `as` |
| `apps.bookmark` | `{ name, version, title }`. An empty title removes the bookmark. | `{ bookmark }`, which `apps.history` also gives | `FORBIDDEN`, and `INVALID` for no change |

`createAppEngine(options)` gives the same operations as plain functions.

### The settings of the host

| Field | What it gives |
| --- | --- |
| `store` | The `AppStore` of the host. |
| `workspaces` | The model of `@procedures/access/workspaces`, or a function that gives it. The engine asks the function at each call. |
| `subjectOf` | The subject of a principal. The default is `subjectOf` of `@procedures/access`. |
| `folders` | The apps of a workspace that are folders of the host. They are live, and the engine does not write them. |
| `check` | More rules of the host for a manifest that `checkApp` accepts. |
| `facts` | The facts of a workspace for the preview: its tables, its workflows and the addresses of the parts. The default is a workspace with no table. |
| `code` | The host of the code of the folder apps. With none, `apps.call` and `apps.callWrite` refuse each call. |
| `removedDays` | The days that a removed app stays. The default is 60. |
| `storeBudgetMs`, `storeClock` | The time budget of each call of the store and of the host, and the timer of the budgets. The default is 5000 milliseconds. |
| `codeBudgetMs` | The time budget of a procedure of an app. The default is 30000 milliseconds. |
| `clock` | The time in milliseconds. |

### The rules

- A caller that cannot read a workspace gets `NOT_FOUND`, as for an absent workspace. A caller with no right to write gets one answer for each app name.
- A reader sees only the live version. No answer to a reader tells that a draft or a proposal is there.
- An agent reads a draft and proposes. A person saves, decides, publishes, removes and restores.
- The proposal of an agent adds no need beyond the needs of the saved app. The engine applies this rule again at the decide.
- A publish names each new need by its key, for example `power:search:note`, `app:tools@*` or `right:tables.read`. A publish with no such name is refused, and the refusal gives the keys in `needs`.
- A saved app has no code part. A folder app stands before a saved app with the same name.

- A bookmark is a title that a person gives a version. It makes no save, so `rev` stays.
- A file of an app is its manifest. It has no rows, no versions and no proposals.

A refusal is an answer, not an error. It has `ok: false`, a code and problems with JSON Pointers:

| Code | Meaning |
| --- | --- |
| `NOT_FOUND` | The part is not there, or the caller cannot read it. |
| `FORBIDDEN` | The caller cannot write there, or an agent asks for a step of a person. |
| `CONFLICT` | The caller read an old state. The refusal gives the current `rev` or `head`. |
| `INVALID` | The manifest or the changes have problems. |

### The preview

`apps.preview` gives a page the parts of an app at one state: `head`, `version`, `draft` or `folder`. It writes nothing.

- A table has `rows: true` only when `facts` names it. The page reads the rows with the rights of the caller.
- An older version shows no rows, because `facts` gives only the current tables of a workspace.
- With `role`, the preview has only the parts that the grants of the role give, and no address.
- The checks of a reader use only the live apps, so the count of the problems tells nothing of a draft.

`partsOfApp`, `placeProblems` and `previewOfApp` are the same rules as plain functions.

### The code of a folder app

A folder app can have [procedures of its own](#the-code-parts). `apps.call` and `apps.callWrite` run them when the host gives `code`. The entry `@procedures/apps/folder` makes this setting from the files of a host, on Node.js 22.13 or later:

```ts
import { join } from "node:path";
import { folderAppCode } from "@procedures/apps/folder";

const code = folderAppCode({ open: new Set(["workflows.list"]), folderOf: ({ name }) => join("apps", name) });
createAppsModule({ store, workspaces, folders, code });
```

- The export of the module is a factory. It gets `{ procedure, z, zodAdapter }`, and gives a procedure with an input, an output and a handler.
- `ctx.client` of the handler sends a call only when the needs have its right, the manifest names it, and `open` has it.
- A call stays in the workspace of the app, and it goes through the client of the caller. One refused call refuses the whole call.
- A module imports only types, and it stays in its folder. The text that passes this check is the text that runs. A changed file loads again.
- Code that the host cannot run gives the refusal `INVALID`, with the words that its author needs. A failure of the host itself gives `STORE_FAILED` with no such words.
- A procedure of an app has a time budget of 30 seconds (`codeBudgetMs`). After it the caller gets the error `CODE_TIMEOUT`, and the client of the code sends no more calls.
- Under a capability, `@procedures/client` refuses a handler that declares no effects in its `meta`.

The handler runs in the process of the host. The scope is not a sandbox, so a person must review the files of a folder app.

### The store

An `AppStore` has five functions. `app`, `apps`, `versions` and `proposals` give plain data, and `commit` writes a record with its new documents in one transaction.

- The record of an app has the number `seq`. Each write names the number that it read, and the store refuses a write over a different number. Then `commit` gives false and writes nothing.
- After a lost race, the engine reads again and decides again. After three lost races, the caller gets `CONFLICT`.
- The engine checks each document that the store gives. A bad document gives the error `BAD_STORE`, with the path of the bad field and no content. `apps.list` counts a bad record in `unread`, and shows the other apps.
- The versions and the proposals have the forms of the entry `/versions` of `@mark1russell7/coeval`.
- An app from before the versions has the head 0. Its first write makes version 1 from the saved manifest.

A failed call of the store gives the caller `STORE_TIMEOUT` or `STORE_FAILED`. The field `retryable` is false only for `commit`, because the store can have the write. The caller does not get the words of the store. They are in the field `cause`, on the host only.

### A store on a datastore

The entry `@procedures/apps/datastore` gives an `AppStore` on a datastore of `@procedures/datastore`. `withAppTable(catalog)` adds the table `app-documents` to the catalog of the host. Each record, version and proposal is one row.

```ts
import { createAppsModule } from "@procedures/apps/engine";
import { datastoreAppStore, withAppTable } from "@procedures/apps/datastore";
import { openDatastore } from "@procedures/datastore/contract";
import { sqliteAdapter } from "@procedures/datastore/sqlite";

const full = withAppTable(catalog);
const datastore = openDatastore({ catalog: full, adapter: sqliteAdapter({ catalog: full, path }) });
createAppsModule({ store: datastoreAppStore(datastore), workspaces });
```

The datastore must do the capabilities `commit` and `version` in the store. The memory, SQLite and MongoDB adapters do. A rename of the table or of a column in the catalog changes nothing.

### The gates of the engine

- **Contract:** `test/app-store-contract.ts` is the contract of an `AppStore`. The memory store of the tests and the store on a datastore, with the memory and the SQLite adapters, pass it.
- **Laws:** `src/engine/engine.property.test.ts` does random lists of calls. `src/datastore/datastore.property.test.ts` compares the store on a datastore with the memory store.
- **Faults:** `src/engine/store-faults.test.ts` applies the fault plans of `rigor-chaos` to the store: a delay, a stall, a cut and a reset.
- **Second host:** `src/engine/second-host.test.ts` starts a small host in a fresh process with an empty store. It opens an app, saves a new version, and reads it in a next process.
- **Scope:** `src/engine/scope.test.ts` calls the platform from the code of an app outside its needs, in each way that the rules refuse.
- **Propagation:** `src/propagation-gate.apps.test.ts` takes one context id over each transport to the store.

## Telemetry

Each call has a span with the name of the procedure, in the scope `@procedures/apps`. The histogram `apps.call.duration` holds the duration of each call. Its count gives the rate, and its points with `error.type` give the errors. A failure also emits one log record in the trace.

Each call of the store of the engine is a child span `apps.store`, with the name of the function in `apps.store.operation`. It also gives a point of the histogram `apps.store.duration`. The span of an engine call has `apps.ok` and the counts of its answer. The counter `apps.call.refusals` counts the refusals of each code. A refusal is not a failure, so it gives no log record.

Each run of the code of an app is a child span `apps.code`, with `apps.code.writes` and a point of the histogram `apps.code.duration`. An error of the code gives a log record with its type and no text.

The counter `apps.check.problems` counts the problems of each code. The counter `apps.artifact.gaps` counts the gaps of each code. The counter `apps.needs.extra` counts the extra needs of each kind.

For `apps.diff`, `apps.applyChanges` and `apps.nextSteps`, the problem code is `manifest` for each problem of a manifest, so one refused manifest can add more than 1. The code is `change` for the problem of the changes. It is `instructions` for the problem of a text of `apps.checkInstructions`.

No span, point or log record of these procedures holds a value of the manifest or of `artifact.json`. No signal has the id of a workspace or of a caller.

### The app of a call

`asApp(name, run)` starts a call as a call of an app. Then each span and each log record of the call has the attribute `apps.app.name`. No metric has it, because the number of apps has no limit.

The name goes across an internal call in the W3C baggage. A server takes it only from a caller that it trusts, and the server must import this package. The name is for telemetry only. Do not use it to decide a right.
