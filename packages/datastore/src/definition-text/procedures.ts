/**
 * The procedures `datastore.catalog.fromText` and `datastore.catalog.toText`: a catalog as a text that a person changes, and
 * the plan of the changes. The two are pure, so a call is a dry run. The parsers load at the first call.
 */

import { createProcedure, pathToKey, PURE_EFFECTS, type AnyProcedure } from "@procedures/client";
import { readCatalog } from "../catalog/algebra.js";
import type { Catalog } from "../catalog/records.js";
import { changeNeeds } from "../contract/definitions.js";
import { DATASTORE_ATTRIBUTES, observed, type CallReport } from "../telemetry.js";
import type { DefinitionLanguage } from "./languages.js";
import {
  CatalogFromTextInputSchema,
  CatalogFromTextOutputSchema,
  CatalogToTextInputSchema,
  CatalogToTextOutputSchema,
  type CatalogFromTextInput,
  type CatalogFromTextOutput,
  type CatalogToTextInput,
  type CatalogToTextOutput,
} from "./procedure-schemas.js";

const FROM_TEXT_PATH = ["datastore", "catalog", "fromText"];
const TO_TEXT_PATH = ["datastore", "catalog", "toText"];

/** This function gives the problems of a catalog that does not follow its rules, or nothing. */
function catalogProblems(catalog: Catalog): Extract<CatalogToTextOutput, { ok: false }> | undefined {
  const read = readCatalog(catalog.workspace, catalog);
  return read.tag === "ok" ? undefined : { ok: false, problems: read.error.map(({ message }) => ({ problem: message })) };
}

async function fromText({ language, text, catalog }: CatalogFromTextInput): Promise<CatalogFromTextOutput> {
  const bad = catalogProblems(catalog);
  if (bad !== undefined) return bad;
  const { planOfText } = await import("./text.js");
  const plan = planOfText(language, text, catalog);
  return plan.ok ? { ...plan, needs: plan.changes.length === 0 ? [] : changeNeeds(catalog, plan.catalog) } : plan;
}

async function toText({ language, catalog }: CatalogToTextInput): Promise<CatalogToTextOutput> {
  const bad = catalogProblems(catalog);
  if (bad !== undefined) return bad;
  const { textOfCatalog } = await import("./text.js");
  return { ok: true, ...textOfCatalog(language, catalog) };
}

/** This function gives the report of a call: the language and counts, and no name or part of the text. */
const reportOf = (language: DefinitionLanguage, answer: CatalogFromTextOutput | CatalogToTextOutput): CallReport => ({
  outcome: answer.ok ? "ok" : "problems",
  spanAttributes: {
    [DATASTORE_ATTRIBUTES.textLanguage]: language,
    ...(!answer.ok && { [DATASTORE_ATTRIBUTES.problems]: answer.problems.length }),
    ...("changes" in answer && { [DATASTORE_ATTRIBUTES.changes]: answer.changes.length, [DATASTORE_ATTRIBUTES.changeKinds]: [...new Set(answer.changes.map(({ op }) => op))] }),
  },
});

/** The procedures of the definition texts. */
export const textProcedures: readonly AnyProcedure[] = [
  createProcedure()
    .path(FROM_TEXT_PATH)
    .input(CatalogFromTextInputSchema)
    .output(CatalogFromTextOutputSchema)
    .meta({
      description: "Give the typed changes from a catalog to a definition text in the GraphQL schema language, SQL or JSON Schema, with their words, their undo and the new catalog. A wrong text gives the line and the reason. It stores nothing, so it is the plan of the change",
      tags: ["datastore", "catalog", "change", "graphql", "sql", "json-schema"],
      args: ["language", "text"],
      shorts: {},
      output: "json",
      effects: PURE_EFFECTS,
    })
    .handler(async (input: CatalogFromTextInput) => observed(pathToKey(FROM_TEXT_PATH), () => fromText(input), (answer) => reportOf(input.language, answer)))
    .build(),
  createProcedure()
    .path(TO_TEXT_PATH)
    .input(CatalogToTextInputSchema)
    .output(CatalogToTextOutputSchema)
    .meta({
      description: "Write the tables, the columns and the links of a catalog as a text that a person can change: the GraphQL schema language, SQL or JSON Schema. It names the parts that the text cannot show. datastore.catalog.fromText reads the text",
      tags: ["datastore", "catalog", "graphql", "sql", "json-schema"],
      args: ["language"],
      shorts: {},
      output: "json",
      effects: PURE_EFFECTS,
    })
    .handler(async (input: CatalogToTextInput) => observed(pathToKey(TO_TEXT_PATH), () => toText(input), (answer) => reportOf(input.language, answer)))
    .build(),
];
