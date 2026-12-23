/** The prefix rules: the prefixes of the model cards, the first rule that matches, and a rule that is not valid. */
import { describe, expect, it } from "vitest";
import { DEFAULT_EMBED_PREFIXES, embedPrefix, prefixRuleProblem, type LlmEmbedPrefixRule } from "./embed-prefixes.js";

describe("the prefix of a model and a role", () => {
  const rules = DEFAULT_EMBED_PREFIXES;

  it("gives the prefixes of the model cards", () => {
    expect(embedPrefix("nomic-embed-text-v1.5.Q8_0.gguf", "query", rules)).toBe("search_query: ");
    expect(embedPrefix("nomic-embed-text-v1.5", "document", rules)).toBe("search_document: ");
    expect(embedPrefix("intfloat/e5-base-v2", "query", rules)).toBe("query: ");
    expect(embedPrefix("multilingual-e5-large", "document", rules)).toBe("passage: ");
    expect(embedPrefix("BAAI/bge-small-en-v1.5", "query", rules)).toBe("Represent this sentence for searching relevant passages: ");
    expect(embedPrefix("bge-small-en-v1.5", "document", rules)).toBe("");
    expect(embedPrefix("mxbai-embed-large-v1", "query", rules)).toBe("Represent this sentence for searching relevant passages: ");
  });

  it("gives no prefix for a model with an instruction of the task and for an unknown model", () => {
    for (const model of ["multilingual-e5-large-instruct", "e5-mistral-7b-instruct", "all-MiniLM-L6-v2"]) {
      expect(embedPrefix(model, "query", rules)).toBeUndefined();
    }
  });

  it("uses the first rule that matches", () => {
    const own = [{ model: "nomic", query: "Q: ", document: "D: " }, ...rules];
    expect(embedPrefix("nomic-embed-text-v1.5", "query", own)).toBe("Q: ");
    expect(embedPrefix("nomic-embed-text-v1.5", "document", own)).toBe("D: ");
  });

  it("finds a rule with a pattern that is not a regular expression", () => {
    expect(prefixRuleProblem({ model: "(", query: "", document: "" })).toMatch(/not a regular expression/);
    expect(prefixRuleProblem({ model: "", query: "", document: "" })).toMatch(/not a text/);
    // A rule from JSON can have a prefix that is not a text
    const numeric = JSON.parse('{"model":"e5","query":1,"document":""}') as LlmEmbedPrefixRule;
    expect(prefixRuleProblem(numeric)).toBe("the prefixes of e5 are not texts");
    for (const rule of DEFAULT_EMBED_PREFIXES) expect(prefixRuleProblem(rule)).toBeUndefined();
  });
});
