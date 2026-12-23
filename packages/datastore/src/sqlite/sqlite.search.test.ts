/** The search of the core on the rows of the SQLite adapter: by words, and by the nearest vectors. */

import { describe } from "vitest";
import { searchCases } from "../../test/core-search.js";
import { sqliteAdapter } from "./index.js";

describe("a search on SQLite", () => searchCases((catalog) => sqliteAdapter({ catalog })));
