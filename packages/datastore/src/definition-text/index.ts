/** The definition texts of a catalog: a person changes the tables with the GraphQL schema language, SQL or JSON Schema. */

export type { TextPlace, TextProblem } from "./draft.js";
export * from "./languages.js";
export type { DraftPlan } from "./plan.js";
export { planOfText, textOfCatalog, type DefinitionPlan, type DefinitionText } from "./text.js";
