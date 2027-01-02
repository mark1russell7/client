# @procedures/people

People, workspaces and projects as records, with their procedures. A host gives its stores, its login and its kinds of records.

- A **workspace** has members with roles. A new workspace, a join, a role and a removal are proposed changes, and one person decides each change.
- A **project** holds records of any kind: notes, tables, or other projects. Two projects can merge and split again, and a ledger keeps each change.
- The rights come from [`@procedures/access`](https://www.npmjs.com/package/@procedures/access). This package makes no right of its own.

The package names no app and keeps no data. An import registers nothing.

## Install

```sh
pnpm add @procedures/people @procedures/client
```

## A host

```ts
import { createRegistry, invokePath } from "@procedures/client";
import { createPeopleRecordsModule, memoryProjectsStore, memoryWorkspacesStore } from "@procedures/people";

const notes = new Map([["1", { title: "Plan of the beds", workspaces: ["garden"] }]]);
const people = createPeopleRecordsModule({
  workspaces: {
    store: memoryWorkspacesStore(model),
    callerOf: (context) => ({ person: personOf(context) }),
    proveDecision: ({ proof }) => checkPasskey(proof),
  },
  projects: {
    store: memoryProjectsStore(),
    kinds: [{ kind: "note", title: "Note", group: "Notes", facts: (refs) => notes }],
  },
});
const registry = createRegistry(people);
await invokePath(["people", "projects", "create"], { name: "Beds", workspace: "garden", members: [{ kind: "note", ref: "1" }] }, { registry });
```

| Option | What the host gives |
| --- | --- |
| `workspaces.store` | the store of the model and of its changes |
| `workspaces.callerOf` | the person of a call, from its context |
| `workspaces.proveDecision` | the check of one decision, for example a passkey. It has no default |
| `workspaces.isDecider` | who decides the changes. The default is each owner of the fallback workspace |
| `workspaces.placed` | the workspace of each thing that the host places by name. The removal of such a workspace is refused |
| `projects.store` | the store of the projects, of their members and of their ledgers |
| `projects.kinds` | the kinds of the members, with the title and the workspaces of each record |

The engine asks `facts` one time for all records of a kind. A record that the answer does not have is no record.

With no field `projects`, the module has only the procedures of the workspaces. The kind `project` always comes from the engine.

## The procedures

| Procedure | What it does |
| --- | --- |
| `people.workspaces.users` | shows the people of each workspace, the roles and the grants |
| `people.workspaces.preview` | shows what a person gains and loses by a new role, with no write |
| `people.workspaces.explain` | tells what a person can do, or who reads a record |
| `people.workspaces.changes` | lists the proposed and the decided changes |
| `people.workspaces.propose` | proposes a new workspace, a join, a role or a removal |
| `people.workspaces.decide` | approves or rejects a change |
| `people.workspaces.nest` | makes the full join above a narrow join, which a proposal cannot do |
| `people.workspaces.archive`, `unarchive` | closes a workspace to writes, or opens it again |
| `people.workspaces.grants`, `share`, `approve`, `unshare` | lists, adds, approves and removes the grant of one record |
| `people.projects.create`, `update` | makes a project, or changes its name, its goal or its main member |
| `people.projects.get`, `list`, `of-record` | reads one project, all projects, or the projects of one record |
| `people.projects.add`, `remove` | adds records to a project, or takes them out. The records themselves stay |
| `people.projects.merge`, `split` | merges a project into another one, or takes it out again |
| `people.projects.move` | moves a project to another workspace. The members keep their own workspaces |
| `people.projects.move-member` | moves a record from one project to another one, in one commit |
| `people.projects.preview-move` | shows who gains and who loses a project by a move, with no write |
| `people.projects.ledger` | lists the changes of a project |
| `people.projects.shares`, `share`, `unshare` | shares the records of a project with another workspace |

`WorkspaceEngine` and `ProjectEngine` give the same operations as functions.

## The rules

- A caller who does not read a thing gets the answer of no thing. A member that the caller does not read is not in the answer.
- The old id of a merged project opens the project that stands.
- A personal record joins only a project that no other person reads.
- An approved member change has the effect of `applyChange` of `@procedures/access`. A removal also clears the priority of the workspace and the home that name the person.
- A store gets its member changes in one of two ways. The first is a proposal with a decision here. The second is a direct change of `@procedures/access` with the passkey of an owner.
- A move needs the right to write in the two places. Its answer has the call that takes the move back, when the rules let it back.
- A nest needs an owner of each side and the approval of each other owner. The proof of the host gives these approvals.
- The change of a nest names its child, so a proof covers it. A person who does not read the child does not see its name.
- A move does not hide a project from its maker or from a reader of a joined project.
- A grant can share a view of a table: some columns, some rows, or the two. Such a grant does not open the whole table.
- `viewGrantsTo` gives the grants of a view. The host reads the part of the table.
- One bad record refuses the whole call, and the store gets nothing.
- A refusal has a code: `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `VALIDATION_ERROR` or `VERSION_CONFLICT`.

## The stores

`WorkspacesStore` and `ProjectsStore` are two small adapters. Each has `read`, which gives a version, and `commit`, which names the version of the read.

- A commit writes all its parts in one step, or none. One SQLite transaction is sufficient.
- When the store has a newer version, it writes nothing and answers `{ ok: false, reason: "stale" }`. The engine then reads again and checks each rule again.
- After five stale commits, the call gives `VERSION_CONFLICT`. The caller can send it again.
- The engine does not repeat a commit that failed with an error. The caller sees `STORE_FAILED`, with no text of the store.
- The engine keeps each stored field that it does not know.
- The two stores have no common transaction. A change of the rights at the same time as a write of a project counts from the next call.
- The time limit of a call comes from the host, for example from `timeoutInterceptor` of `@procedures/client`.

`memoryWorkspacesStore` and `memoryProjectsStore` keep the records in memory, for a test or an example.

## Telemetry

The package uses the API of OpenTelemetry. The host registers the providers.

| Signal | Name |
| --- | --- |
| Span | `people.operation`, with a child `people.host` for each call of a function of the host |
| Counter | `procedures.people.operations`, by operation and outcome |
| Counter | `procedures.people.retries`, by operation |
| Histogram | `procedures.people.operation.duration` and `procedures.people.host.duration`, in seconds |
| Log record | `WARN` for a refusal and for stored values that a read cannot use, `ERROR` for a failure |

The event of an approved member change has the change of rights in `rights`, in the form of the events of `@procedures/access`. Thus one audit trail can hold the two.

Each event of the workspaces and each commit of the projects holds the `traceparent` of its span. No span, metric or refusal record holds a person, a workspace, a project or a name.

## The entries

| Entry | Contents |
| --- | --- |
| `@procedures/people` | the module, the engines, the stores and the names of the telemetry |
| `@procedures/people/workspaces` | the pure functions on the model of the workspaces and on its changes |
| `@procedures/people/projects` | the pure functions on projects, members, merges, shares and ledgers |
| `@procedures/people/module` | the function `createPeopleRecordsModule` and the empty default module |

Each entry also works in a browser.
