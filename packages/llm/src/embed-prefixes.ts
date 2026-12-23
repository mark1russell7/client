/**
 * The text that a model wants before a query and before a document.
 *
 * Many embeddings models want one prefix for a query and a different prefix for a document. A rule gives the two
 * prefixes for each model whose ID matches its pattern. No function here reads the environment, so a test gives each input.
 */

/** The role of the texts of one call. */
export type LlmEmbedRole = "query" | "document";

/** A prefix rule: the texts before a query and before a document, for each model whose ID matches `model`. */
export interface LlmEmbedPrefixRule {
  /** The regular expression of the model IDs, as text. The match ignores case. */
  readonly model: string;
  /** The text before a query. */
  readonly query: string;
  /** The text before a document. */
  readonly document: string;
}

/** The query prefix of the models that want an instruction before a query. */
const SEARCH_INSTRUCTION = "Represent this sentence for searching relevant passages: ";

/**
 * The prefix rules of known models, from their model cards. A module uses them only when its option `prefixes` names
 * them, because a new prefix changes the vectors of an index that exists.
 */
export const DEFAULT_EMBED_PREFIXES: readonly LlmEmbedPrefixRule[] = Object.freeze([
  Object.freeze({ model: "nomic-embed-text", query: "search_query: ", document: "search_document: " }),
  // E5 v1 and v2. The instruct models and e5-mistral want an instruction of the task instead.
  Object.freeze({ model: "^(?!.*(instruct|mistral)).*\\be5-(small|base|large)", query: "query: ", document: "passage: " }),
  Object.freeze({ model: "bge-(small|base|large)-en-v1\\.5", query: SEARCH_INSTRUCTION, document: "" }),
  Object.freeze({ model: "mxbai-embed-large", query: SEARCH_INSTRUCTION, document: "" }),
]);

/**
 * This function gives the text before each text: the query or the document text of the first rule that matches the
 * model ID. A model that no rule matches gives `undefined`.
 */
export function embedPrefix(model: string, role: LlmEmbedRole, rules: readonly LlmEmbedPrefixRule[]): string | undefined {
  return rules.find((rule) => new RegExp(rule.model, "i").test(model))?.[role];
}

/** This function gives the problem of a prefix rule, or undefined for a valid rule. */
export function prefixRuleProblem(rule: LlmEmbedPrefixRule): string | undefined {
  if (typeof rule.model !== "string" || rule.model === "") return "the model pattern is not a text";
  if (typeof rule.query !== "string" || typeof rule.document !== "string") return `the prefixes of ${rule.model} are not texts`;
  try {
    new RegExp(rule.model, "i");
  } catch {
    return `the model pattern ${JSON.stringify(rule.model)} is not a regular expression`;
  }
  return undefined;
}
