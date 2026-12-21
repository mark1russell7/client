# @procedures/pages

This package gives the catalog of view components, the chart documents and the page documents as procedures. A page, the CLI and an agent use them to find a component and to change a page. They also get draw plans.

- The `components.*` procedures are thin wrappers of the entry `/catalog` of [`@mark1russell7/splay`](https://www.npmjs.com/package/@mark1russell7/splay).
- The `charts.*` procedures are thin wrappers of the entry `/chart` of the same package.
- The `pages.*` procedures use the page format of [`@mark1russell7/render-page`](https://www.npmjs.com/package/@mark1russell7/render-page).
- The versions and the proposals of a page come from the entry `/versions` of [`@mark1russell7/coeval`](https://www.npmjs.com/package/@mark1russell7/coeval).

The catalog, the shapes, the bindings and the pages are data.

## The procedures

| Procedure | Input | Output |
| --- | --- | --- |
| `components.list` | an optional place, kind or shape | the records, in the order of the catalog |
| `components.describe` | an id | the record, its props schema, its module address and its preview, or `null` |
| `components.rank` | rows or shape ids, and optional words | the ids with a score and the reasons, the best first |
| `components.validate` | an id, props and rows | the problems, each with a JSON Pointer and words |
| `components.draw` | a block: an id, props, and rows or a binding | a draw plan, or the problems |
| `charts.check` | a chart document of the format `chart/1` | the chart, or the path of its first bad field |
| `charts.propose` | a source and the fields of its rows | the charts that fit, the best first |
| `pages.read` | the id of a page, and an optional version | the page, its head version, its open proposals and the withheld parts |
| `pages.change` | an id, a base version, and changes or a decision | the new version and the words of each change |
| `pages.draw` | an id, the state, and an optional action | the state after the action, the plan of each block and the failures |

## A host

A host gives its catalog, the adapter of each kind of source and its step runner:

```ts
import { createRegistry } from "@procedures/client";
import { createPagesModule } from "@procedures/pages";

const registry = createRegistry(createPagesModule({ catalog: records, adapters, runStep }));
```

- `createPagesModule` checks the catalog with `checkCatalog` of splay. A bad catalog gives a `CatalogError` at the start.
- The default module `pagesModule` has an empty catalog.
- An import of the package root registers nothing. The entry `./register` registers the default module.

## The charts

`charts.check` gives the result of `checkChart` of splay, and `charts.propose` gives the result of `proposeCharts`:

```ts
await client.call({ service: "charts", operation: "check" }, { chart });
// { tag: "ok", value: chart }, or { tag: "err", error: { path: ["view", "options", "unit"], expected, found } }
await client.call({ service: "charts", operation: "propose" }, { source: { kind: "query", name: "costs" }, fields });
```

- The two procedures use the catalog and the shapes of the host.
- With a catalog, `charts.check` refuses a viewer that the catalog does not have. With no catalog, it accepts each viewer id.
- `charts.propose` gives one chart for each chart viewer that fits. An empty catalog gives no chart.
- The procedures read no source and calculate no formula. A procedure ref in a chart stays data.

## The pages of a host

A host gives its store, its workspaces and its sources in the field `pages`:

```ts
import { createPagesModule, procedureSource } from "@procedures/pages";

createPagesModule({
  catalog: records,
  pages: {
    store,
    workspaces: () => loadWorkspaces(),
    sources: { procedure: procedureSource((request) => [String(request.args["workspace"])]) },
  },
});
```

- `store` is a `PageStore`: it gives a page, its version documents and its proposal documents. Its function `commit` writes them in one transaction.
- `workspaces` is the model of `@procedures/access/workspaces`. It decides each right.
- `sources` has one `PageSource` for each kind of source. Each one tells the workspaces that the rows of a request come from.
- `subjectOf` gives the subject of a principal. The default uses the id of the principal as the id of the person.
- With no field `pages`, each call of `pages.*` gives `NOT_FOUND`.

### The read rule

A read through a page is the intersection of the rights of the caller and the rights of the workspace of the page.

- A caller that cannot read the workspace of a page gets `NOT_FOUND`, as for an absent page.
- `pages.read` removes each binding whose source the rule refuses. The list `withheld` has the reason.
- An action whose fixed arguments name a workspace that the reader cannot read keeps its place, but its arguments are hidden.
- An action whose procedure is not a read procedure of a page is removed, as a binding is. When its input needs the event, it stays with hidden arguments.
- `pages.draw` gives the part `missing` with the reason, and no rows.
- The rule runs on the value of each argument. A source that names no workspace is refused.
- The kind `procedure` starts only a read procedure with the metadata `page: true`. Its effects have an empty list `writes`.
- An action whose input needs the event has no full request before its start. Thus `pages.read` asks the source with only the fixed arguments, and the rule runs again at the start.

#### The procedures that the caller can call

A server can give each caller an expose rule: the option `exposeTo` of `ProcedureServer`. The rule tells which procedures the caller can call. The pages apply the same rule to each source of the kind `procedure`:

- `pages.draw` refuses the read of a binding or of an action when the rule closes its procedure. The failure has the code `REFUSED`, and the block shows the reason with no rows.
- `pages.read` withholds the same bindings and actions.
- `components.draw` gives a problem at `/binding/source/name`.
- The rule applies before the cache, the adapter and the question for the workspaces.

Thus a draw does not read what a direct call of the same caller cannot read. A source of another kind starts no procedure, so this rule does not see it. A host that reads private data through such a source applies its own check in the function `workspaces` or `read`.

The hidden arguments are the marker `HIDDEN_ARGUMENTS`: the literal `{ "$hidden": true }` in the place of the input of the call. The function `hasHiddenArguments` finds it, so a viewer can show the action as not available. The entry in `withheld` has the reason. When the host cannot tell the workspaces of an action, the arguments are hidden too.

#### The hidden texts

Each other text of a page that names a workspace that the reader or the page cannot read gets a marker in its place. The part keeps its place in the page.

| Place | Marker |
| --- | --- |
| The title, a tab label, the title and note of a block, the label and icon of an action | `HIDDEN_TEXT`, the text `[hidden]` |
| The props and rows of a block, the initial value and schema of a state field | `HIDDEN_VALUE`, the value `{ "$hidden": true }` |
| The value of a `set` action | `HIDDEN_ARGUMENTS` |
| A binding | The binding is withheld. |
| The note and the words of an open proposal | `HIDDEN_TEXT` |

- A text names a workspace when the id of the workspace is a word of the text. The case of the letters does not count.
- A word ends at each character that is not a letter or a digit. Thus `orchard-notes` names the workspace `orchard`.
- Each marker has an entry in `withheld`, with its JSON Pointer in `pointer`. A text of a proposal also has the number in `proposal`.
- The words of the entry name no workspace.
- The keys of the blocks, bindings and state fields, the ids of the actions, the views and the procedure names stay as they are.

A source with `cached: true` uses the cache of the host. The key holds the class of rights: the workspaces that the caller and the page read. Such a source gets only that class, and not the caller. The rule also runs before a hit of the cache.

### The changes

- A change needs the right to write the workspace of the page. Without it, the answer is `FORBIDDEN`.
- The field `base` has the head version that the writer read. An old base gives `CONFLICT` with the head version.
- `changes` saves a new version. With `propose`, the changes become a proposal and the page stays the same.
- `decide` keeps the named changes of a proposal and drops the others.
- No procedure makes or removes a page, and no change sets its workspace.
- A change that writes a marker gives `INVALID`, with the JSON Pointer of each marker. Thus a reader cannot save a hidden part over the real one.

### The files of a page

A block holds a stored file as a reference value of `@procedures/media` in its props or its rows: `{ "$file": "<SHA-256>" }`.

- `pages.change` examines each reference of the blocks with `findMediaRefs`. A bad reference gives `INVALID`, with the JSON Pointer of the bad field.
- `pageMediaHolder(pages)` gives the holder of the pages for the option `holders` of `createMediaModule`. Give it the same field `pages` as `createPagesModule`.
- A reader of a page reads the files that its blocks reference, at the head version. The path of a file starts with `/blocks`.
- A caller that cannot read the workspace of the page gets `NOT_FOUND`, the same answer as for an absent page.

```ts
createRegistry(
  createPagesModule({ catalog: records, pages }),
  createMediaModule({ store: media, holders: { page: pageMediaHolder(pages) } }),
);
```

### The errors of the store

Each call of the store has a time budget: the field `storeBudgetMs` of `pages`, with a default of 5000 milliseconds. A failed call gives the caller one of two errors:

| Code | Cause |
| --- | --- |
| `STORE_TIMEOUT` | The store gave no answer in its time budget. |
| `STORE_FAILED` | The store gave an error, for example after a cut of its connection. |

- The message names the function of the store, and the field `retryable` tells if the same call is safe to do again.
- A failed `commit` is not retryable, because the store can have the new version. Read the page again before the next change.
- The caller does not get the words of the store error. They are in the field `cause`, on the host only.
- The function `workspaces` of `pages` has the same time budget. Its error has the operation `workspaces`.
- The field `storeClock` sets the timer of the budget. A test gives a fake clock of `@mark1russell7/algebra/clock`.

### A store on a datastore

The entry `@procedures/pages/datastore` gives a `PageStore` on a datastore of `@procedures/datastore`. The pages live in the database of the datastore, with no second store.

- `withPageTable(catalog)` adds the table `page-documents` to the catalog of the host. Each page, version document and proposal document is one row.
- `datastorePageStore(datastore)` gives the store. It reads the table and its columns by their ids, so a rename in the catalog changes nothing.
- `addPage(datastore, page, version)` writes a new page and its first version. The page procedures make no page.
- A commit is one write of the datastore. Each row of the write has the row version that the commit read. Thus a different write between the read and the write makes the commit give false.
- The datastore must do the capabilities `commit` and `version` in the store. The memory, SQLite and MongoDB adapters do.

```ts
const full = withPageTable(catalog);
const datastore = openDatastore({ catalog: full, adapter: sqliteAdapter({ catalog: full, path }) });
createRegistry(createPagesModule({ catalog: records, pages: { store: datastorePageStore(datastore), workspaces, sources } }));
```

### The output of an action

An action can put the output of a call into a state field. `pages.draw` checks the output against the JSON Schema of that field. An output that does not fit gives the failure `BAD_OUTPUT`, and the state stays the same.

## The limits of a draw

The server half of a draw reads data as the caller. Each read has a bound:

| Limit | Default | Rule |
| --- | --- | --- |
| `maxRows` | 10000 | A plan holds this count of rows or fewer. The draw cuts the rows above it and records the cut. |
| `maxStepRows` | 10000 | The row limit of each step of a binding is this count or less. |
| `stepBudgetMs` | 250 | A step with no time budget gets this budget. |
| `maxStepBudgetMs` | 2000 | The time budget of each step is this count of milliseconds or less. |
| `readBudgetMs` | 5000 | The read of the source ends within this count of milliseconds. For a page, this includes the cache. |

- The step runner gets each step with its time budget, so it can stop the program in time.
- A step that runs longer than its budget gives a problem and no rows.
- Each cut is in the field `cuts` of the plan. A viewer shows a mark for a cut, because the data is not complete.
- `components.validate` and `components.rank` refuse inline rows above `maxRows`.
- `pages.draw` applies the same limits to each binding and to the output of each action.

## Telemetry

- Each call gives a span with the name of the procedure, for example `components.draw`.
- Each call gives a point of the histogram `procedures.pages.duration`. The count gives the rate, and `error.type` gives the errors.
- Each read of a source of a page gives a child span `pages.source`, with the kind of the source and the state of the cache.
- Each call of the store gives a child span `pages.store` and a point of the histogram `procedures.pages.store.duration`. The attribute `procedures.pages.store.operation` names the call.
- The span of `pages.read` has the count of the actions with hidden arguments in `procedures.pages.hidden_arguments`.
- The span of `pages.read` has the count of the hidden texts in `procedures.pages.hidden_texts`.
- The span of `pages.draw` has the count of the refused reads in `procedures.pages.refused`. A refusal gives no log record.
- A failure gives a log record with the trace context. A failed source and a `BAD_OUTPUT` give one too.
- A host that cannot tell the workspaces of a source gives a log record too, and the source stays refused.
- No span, point or record holds props, rows, arguments or words.

## The gates

- **Speed:** `bench/page-gate.ts` reads the time of `pages.read` and `pages.draw` on a seeded page of 5 and of 50 blocks. A call grows less than 10 times, and its median at 50 blocks is 5 ms or less. The runs are in CI only.
- **Contract:** `test/page-store-contract.ts` is the contract of a `PageStore`. The memory store of the tests and the store on a datastore, with the memory and the SQLite adapters, pass it. `src/datastore/datastore.property.test.ts` compares the store on a datastore with the memory store for each list of commits.
- **Faults:** `src/store-faults.test.ts` applies the fault plans of `rigor-chaos` to the store: a delay, a stall, a cut and a reset.
- **Mutation:** the entry `pages` of `mutation.json` is a selection of the mutation lane.
