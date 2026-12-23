# @procedures/comments

This package gives comments and threads as procedures. A comment is on a target of any app: a page, a row, a file or one part of it. An app, the CLI and an agent use the same calls.

- A thread has a first comment and its replies. A person can end a thread and open it again.
- A comment keeps each earlier text after an edit.
- A name after an `@` is a mention, and the host sends its notice.
- Each person has reactions and read marks.
- The host gives the store, the targets and the rights. The package names no app.

## The procedures

| Procedure | Input | Output |
| --- | --- | --- |
| `comments.list` | a target, and an optional state, history flag, `after` and limit | the threads, the count of the unread threads, and if the caller can comment |
| `comments.add` | a target, a text, and an optional thread and send id | the comment, and if the store had it already |
| `comments.edit` | a target, an id, a text and the edition that the writer read | the comment |
| `comments.resolve` | a target, a thread, and `true` or `false` | the first comment and the end of the thread |
| `comments.react` | a target, an id, a reaction, and `true` or `false` | the comment |
| `comments.markRead` | a target, and the last comment and the count that the caller saw in each thread | the unread count of each thread |

A target has a `kind` and an `id`, which the host selects. An optional `pointer` is the JSON Pointer of one part of the target.

## A host

```ts
import { createRegistry } from "@procedures/client";
import { createCommentsModule } from "@procedures/comments";

const registry = createRegistry(
  createCommentsModule({
    store,
    workspaces: () => loadWorkspaces(),
    target: async ({ kind, id }) => {
      const page = kind === "page" ? await pageOf(id) : undefined;
      return page && { workspace: page.workspace, version: page.version };
    },
    notify: (notice) => sendNotice(notice),
    onEvent: (event) => appendEvent(event),
  }),
);
```

| Option | Meaning |
| --- | --- |
| `store` | The `CommentStore` of the host. |
| `target` | This function gives the workspace of a target, or `undefined` for an absent target. |
| `workspaces` | The model of `@procedures/access/workspaces`. It decides each right. |
| `commentRight` | The right for a new comment: `write` (the default) or `read`. |
| `subjectOf`, `writerOf` | The subject of a principal, and the id of the writer. The default writer is the user of the subject. |
| `notify` | This function sends the notice of a mention. |
| `onEvent` | This function gets each change after its write. An event has no text. |
| `textMax` | The most characters of a comment. The default and the largest value is 20000. |
| `hostBudgetMs`, `hostClock` | The time budget of each call of the host, and its timer. |

- An import of the package root registers nothing. The entry `./register` registers the default module.
- The default module has no store, so each call gives `NOT_FOUND`.

### A part that moves

A new thread keeps the `version` of its target. The optional function `locate` of the target facts gives the pointer of the part at this time. When it gives `undefined`, the thread has `gone: true` and keeps its first pointer. Thus no comment goes away with its part.

## The rules

- A caller that cannot read a target gets `NOT_FOUND`, as for an absent target.
- A caller with no writer id, for example a service token, only reads.
- Only the writer of a comment changes its text. Each person that can comment can end a thread and open it again.
- An edit gives the edition that the writer read in `base`. An old edition gives `CONFLICT`.
- A second `comments.add` with the same `sendId` gives the first comment, with `repeated: true`. Thus a client can send again after a cut.
- A mention counts only for a person that can read the target. An edit sends a notice only to a new name.
- A read mark does not go back. A comment that arrives late counts as unread.
- A reply is always after the comments that its writer saw, also when the clock of the host is behind.
- A comment keeps 100 earlier texts and has 50 different reactions at most. A call above a limit gives `INVALID`.
- A notice or an event that fails does not undo the comment.

## A store

A `CommentStore` has four functions: `comments`, `comment`, `marks` and `commit`. A `commit` has the revision that the caller read. It gives `false` when the store has a different revision, and then the call reads again.

The entry `@procedures/comments/datastore` gives a store on a datastore of `@procedures/datastore`:

```ts
const full = withCommentTable(catalog);
const datastore = openDatastore({ catalog: full, adapter: sqliteAdapter({ catalog: full, path }) });
createRegistry(createCommentsModule({ store: datastoreCommentStore(datastore), workspaces, target }));
```

- One table holds the comments and the read marks. Each record is one row.
- The store reads the table and its columns by their ids, so a rename in the catalog changes nothing.
- The datastore must do the capabilities `commit` and `version` in the store. The memory, SQLite and MongoDB adapters do.

### The errors of the host

Each call of a function of the host has a time budget, with a default of 5000 milliseconds. A failed call gives the caller a `CommentsHostError`:

| Code | Cause |
| --- | --- |
| `HOST_TIMEOUT` | The function gave no answer in its time budget. |
| `HOST_FAILED` | The function gave an error, for example after a cut of its connection. |

- The field `operation` names the function, and the field `retryable` tells if the same call is safe to do again.
- A failed `commit` is not retryable, because the store can have the comment. A `comments.add` with a `sendId` is safe to send again.
- The words of the error of the host are in the field `cause`, on the host only.

## Telemetry

- Each call gives a span with the name of the procedure, for example `comments.add`.
- Each call gives a point of the histogram `procedures.comments.duration`. The count gives the rate, and `error.type` gives the errors.
- Each call of a function of the host gives a child span `comments.host` and a point of `procedures.comments.host.duration`.
- A refused call has the outcome `refused`, and its span has the code. It gives no log record.
- A failure gives a log record with the trace context.
- No span, point or record holds a text, a person or an id of a target.

## The gates

- **Contract:** `test/store-contract.ts` is the contract of a `CommentStore`. The memory store of the tests and the store on a datastore pass it.
- **Two apps:** `src/comments.test.ts` checks the same rules on two apps with different targets.
- **Faults:** `src/store-faults.test.ts` applies the fault plans of `rigor-chaos` to the functions of the host.
- **Trace context:** `src/propagation-gate.comments.test.ts` checks the trace on each transport.
- **Mutation:** the entry `comments` of `mutation.json` is a selection of the mutation lane.
