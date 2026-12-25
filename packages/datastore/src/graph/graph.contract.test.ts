/** The contract tests of a store adapter, on the graph adapter with its store on SQLite. */

import { describe, it } from "vitest";
import { tableHere } from "../../test/authorizer.js";
import { describeAdapterContract } from "../testing/index.js";
import { graphAdapter, sqliteGraph } from "./index.js";

describeAdapterContract("graphAdapter on sqliteGraph", { create: (catalog) => graphAdapter({ catalog, store: sqliteGraph() }), table: tableHere("Nodes and edges") }, { describe, it });
