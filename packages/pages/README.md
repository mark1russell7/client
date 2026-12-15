# @procedures/pages

This package gives the catalog of view components as procedures. A page, the CLI and an agent use the procedures to find a component by its fit, and to get a draw plan.

The procedures are thin wrappers of the entry `/catalog` of [`@mark1russell7/splay`](https://www.npmjs.com/package/@mark1russell7/splay). The catalog, the shapes and the bindings are data.

## The procedures

| Procedure | Input | Output |
| --- | --- | --- |
| `components.list` | an optional place, kind or shape | the records, in the order of the catalog |
| `components.describe` | an id | the record, its props schema, its module address and its preview, or `null` |
| `components.rank` | rows or shape ids, and optional words | the ids with a score and the reasons, the best first |
| `components.validate` | an id, props and rows | the problems, each with a JSON Pointer and words |
| `components.draw` | a block: an id, props, and rows or a binding | a draw plan, or the problems |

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

## The limits of a draw

The server half of a draw reads data as the caller. Each read has a bound:

| Limit | Default | Rule |
| --- | --- | --- |
| `maxRows` | 10000 | A plan holds this count of rows or fewer. The draw cuts the rows above it and records the cut. |
| `maxStepRows` | 10000 | The row limit of each step of a binding is this count or less. |
| `stepBudgetMs` | 250 | A step with no time budget gets this budget. |
| `maxStepBudgetMs` | 2000 | The time budget of each step is this count of milliseconds or less. |
| `readBudgetMs` | 5000 | The read of the source ends within this count of milliseconds. |

- The step runner gets each step with its time budget, so it can stop the program in time.
- A step that runs longer than its budget gives a problem and no rows.
- Each cut is in the field `cuts` of the plan. A viewer shows a mark for a cut, because the data is not complete.
- `components.validate` and `components.rank` refuse inline rows above `maxRows`.

## Telemetry

- Each call gives a span with the name of the procedure, for example `components.draw`.
- Each call gives a point of the histogram `procedures.pages.duration`. The count gives the rate, and `error.type` gives the errors.
- A failure gives a log record with the trace context.
- No span, point or record holds props, rows or words.
