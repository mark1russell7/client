/**
 * A definition text of a catalog in three languages: the GraphQL schema language, SQL definition statements and JSON Schema.
 * A text becomes typed changes, so the same change in the three languages gives the same changes. A plan shows them, and
 * nothing here writes to a store.
 */

import { planOfDraft, type DraftPlan } from "./plan.js";
import { keptNames, START, type Draft, type TextProblem } from "./draft.js";
import { draftOfGraphql, graphqlOfCatalog } from "./graphql.js";
import { draftOfJsonSchema, jsonSchemaOfCatalog } from "./json-schema.js";
import { draftOfSql, sqlOfCatalog } from "./sql.js";
import { MAX_DEFINITION_TEXT, type DefinitionLanguage } from "./languages.js";
import type { Catalog } from "../catalog/records.js";
import { thrownAs } from "../thrown.js";

/** The answer of a text: the plan of its changes, or its problems with their places. */
export type DefinitionPlan = ({ readonly ok: true } & DraftPlan) | { readonly ok: false; readonly problems: readonly TextProblem[] };

/** A catalog as a text. */
export interface DefinitionText {
  readonly text: string;
  /** The names of the tables and columns that the text cannot show, for example a view. A plan does not change them. */
  readonly kept: readonly string[];
}

/** The reader and the writer of a language. */
interface Language {
  readonly read: (catalog: Catalog, text: string) => Draft;
  readonly write: (catalog: Catalog) => string;
}

const LANGUAGES: Readonly<Record<DefinitionLanguage, Language>> = {
  "graphql": { read: draftOfGraphql, write: graphqlOfCatalog },
  "sql": { read: draftOfSql, write: sqlOfCatalog },
  "json-schema": { read: draftOfJsonSchema, write: jsonSchemaOfCatalog },
};

/** This function gives an answer with problems, in the order of their places. */
const wrong = (problems: readonly TextProblem[]): DefinitionPlan => ({ ok: false, problems: [...problems].sort((a, b) => a.line - b.line || a.column - b.column) });

/**
 * This function gives the typed changes from a catalog to a text, with their words, their undo and the new catalog. A
 * GraphQL text and a JSON Schema text have all tables, so a part that is not there is a drop. An SQL text has the changes.
 *
 * @param catalog - A catalog that follows the rules in `CATALOG_RULES`
 */
export function planOfText(language: DefinitionLanguage, text: string, catalog: Catalog): DefinitionPlan {
  if (text.length > MAX_DEFINITION_TEXT) return wrong([{ ...START, problem: `The text has ${text.length} characters, and ${MAX_DEFINITION_TEXT} is the most` }]);
  let draft: Draft;
  try {
    draft = LANGUAGES[language].read(catalog, text);
  } catch (error) {
    // A parser calls itself for each level, so a text with thousands of levels has no room on the stack
    thrownAs(error, RangeError);
    return wrong([{ ...START, problem: "The text has too many levels inside each other" }]);
  }
  if (draft.problems.length > 0) return wrong(draft.problems);
  const plan = planOfDraft(catalog, draft);
  return "changes" in plan ? { ok: true, ...plan } : wrong(plan);
}

/** This function writes the tables, the columns and the links of a catalog as a text. */
export function textOfCatalog(language: DefinitionLanguage, catalog: Catalog): DefinitionText {
  return { text: LANGUAGES[language].write(catalog), kept: keptNames(catalog) };
}
