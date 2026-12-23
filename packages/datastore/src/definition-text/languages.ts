/** The languages of a definition text. This file has no parser, so the procedures can name the languages at a small cost. */

/** The languages of a definition text. */
export const DEFINITION_LANGUAGES = ["graphql", "sql", "json-schema"] as const;

/** A language of a definition text. */
export type DefinitionLanguage = (typeof DEFINITION_LANGUAGES)[number];

/** The most characters of a definition text. */
export const MAX_DEFINITION_TEXT = 100_000;
