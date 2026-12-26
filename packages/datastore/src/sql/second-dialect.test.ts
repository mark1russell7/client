/**
 * The contract tests of a store adapter, on three more dialects of the SQL layer. Each dialect is only a record in `test/`, so these tests
 * show that a new product needs no change of the layer.
 */

import { describe, it } from "vitest";
import { secondAdapter } from "../../test/second-dialect.js";
import { describeAdapterContract } from "../testing/index.js";

describeAdapterContract("a dialect with keys at the commit", { create: (catalog) => secondAdapter(catalog, "late") }, { describe, it });
describeAdapterContract("a dialect with keys at each write", { create: (catalog) => secondAdapter(catalog, "early") }, { describe, it });
describeAdapterContract("a dialect with keys in the core", { create: (catalog) => secondAdapter(catalog, "core") }, { describe, it });
