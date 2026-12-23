/** The contract tests of a store adapter, on the adapter of a GraphQL service. The service is a fake that keeps its objects in memory. */

import { describe, it } from "vitest";
import { tableOf } from "../../test/capability-table.js";
import { serviceOf } from "../../test/fake-graphql.js";
import { recordsIn } from "../catalog/index.js";
import { describeAdapterContract } from "../testing/index.js";
import { graphqlAdapter, readGraphqlSchema } from "./index.js";

describeAdapterContract(
  "graphqlAdapter",
  {
    create: async (catalog) => {
      const { call, subscribe, types } = serviceOf(catalog);
      const container = recordsIn(catalog, "containers").find(({ shape }) => shape === "graphql")?.id;
      return graphqlAdapter({ schema: await readGraphqlSchema(call), call, subscribe, types, container, pageSize: 2 });
    },
    table: tableOf("GraphQL"),
  },
  { describe, it },
);
