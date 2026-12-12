/**
 * The records of the local models: the model files that a device keeps and runs with llama.cpp.
 *
 * - Each record has the file, its size, its SHA-256, the page of its source and its license.
 * - The field `fetch` is the rule of the download. `"auto"`: the file comes with no tap, on a network with no data limit.
 *   `"tap"`: the file comes only after a tap, on a network with no data limit. `fetchStep` applies the rule.
 * - The records are data. A host adds a record of its own model and gives it to the same functions.
 */

/** The facts of a file that a device keeps. */
export interface KeptFile {
  /** The name of the file in the store of the device and in the folder of the site. */
  readonly file: string;
  /** The size of the file in bytes, when it is known. */
  readonly bytes?: number | undefined;
  /** The SHA-256 of the file in lower-case hex, when it is known. */
  readonly sha256?: string | undefined;
}

/** The rule of the download of a model file: `"auto"` with no tap, or `"tap"` only after a tap. */
export type FetchRule = "auto" | "tap";

/** The work of a local model: `"embeddings"` gives a vector for each text, and `"chat"` gives an answer to messages. */
export type LocalModelRole = "embeddings" | "chat";

/** The record of a local model file. */
export interface LocalModel extends KeptFile {
  /** The id of the model: the name of the file in lower case, with no extension. */
  readonly id: string;
  readonly title: string;
  readonly bytes: number;
  readonly sha256: string;
  readonly role: LocalModelRole;
  readonly fetch: FetchRule;
  /** The page of the source of the file. */
  readonly page: string;
  /** The SPDX id of the license of the weights. */
  readonly license: string;
  /** The largest count of tokens of the input and the output together. */
  readonly context: number;
  /** The count of numbers in a vector of an embeddings model. */
  readonly dims?: number | undefined;
}

/**
 * The search model: all-MiniLM-L6-v2 of Sentence Transformers, as GGUF with 8-bit weights (25.0 MB).
 * It gives a vector of 384 numbers for each text. The file comes with no tap.
 */
export const SEARCH_MODEL: LocalModel = Object.freeze({
  id: "all-minilm-l6-v2-q8_0",
  title: "all-MiniLM-L6-v2 (Q8_0)",
  file: "all-MiniLM-L6-v2-Q8_0.gguf",
  bytes: 25_008_064,
  sha256: "263215c3cadd6e16740741a7624ab4cbb6c8e777688bd5331ecfbf5681c2f8ed",
  role: "embeddings",
  fetch: "auto",
  page: "https://huggingface.co/second-state/All-MiniLM-L6-v2-Embedding-GGUF",
  license: "Apache-2.0",
  context: 512,
  dims: 384,
});

/**
 * The answer model: Qwen2.5 0.5B Instruct, quantized to 4 bits (491.4 MB).
 * It writes a short answer from the text that the prompt gives. The file comes only after a tap.
 */
export const ANSWER_MODEL: LocalModel = Object.freeze({
  id: "qwen2.5-0.5b-instruct-q4_k_m",
  title: "Qwen2.5 0.5B Instruct (Q4_K_M)",
  file: "qwen2.5-0.5b-instruct-q4_k_m.gguf",
  bytes: 491_400_032,
  sha256: "74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db",
  role: "chat",
  fetch: "tap",
  page: "https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF",
  license: "Apache-2.0",
  context: 4096,
});

/** The records of the local models of this package: the search model, then the answer model. */
export const LOCAL_MODELS: readonly LocalModel[] = Object.freeze([SEARCH_MODEL, ANSWER_MODEL]);

/** This function gives the record of a local model of this package, or undefined for an unknown id. */
export function localModel(id: string): LocalModel | undefined {
  return LOCAL_MODELS.find((model) => model.id === id);
}
