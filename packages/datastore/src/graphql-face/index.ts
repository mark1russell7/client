/** The GraphQL face of a datastore: the schema of a catalog for one caller, and the answer of a request over the query document. */

export { GRAPHQL_LIMITS, graphqlSchemaText, runGraphql, type GraphqlAnswer, type GraphqlOperation, type GraphqlProblem, type GraphqlRequest, type GraphqlRun } from "./request.js";
export type { GraphqlCollections } from "./collections.js";
export type { GraphqlLimits, GraphqlStore } from "./schema.js";
