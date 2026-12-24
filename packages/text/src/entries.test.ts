/**
 * The tests of the generated procedures of the other entries of `@mark1russell7/text`, for example
 * `/bm25` and `/class-names`. Each procedure gives the value of the function of its entry. The
 * property tests take their seeds from `rigor-generators`, so each run checks the same cases.
 */

import { readFileSync } from "node:fs";
import { base64Size, decodeBase64, decodeBase64Url, encodeBase64, encodeBase64Url } from "@mark1russell7/text/base64";
import { bm25Index, bm25Rank, bm25RankTerms, type Bm25Index } from "@mark1russell7/text/bm25";
import { camelCase, caseWords, kebabCase, lowerFirst, pascalCase, sentenceCase, snakeCase, titleCase, upperFirst } from "@mark1russell7/text/case";
import { errorChain } from "@mark1russell7/text/chain";
import { classNames } from "@mark1russell7/text/class-names";
import { cssColor } from "@mark1russell7/text/css";
import { agoOf, durationOf, listOf } from "@mark1russell7/text/english";
import { sStem } from "@mark1russell7/text/english-search";
import { scanHtml } from "@mark1russell7/text/html";
import { joinPresent } from "@mark1russell7/text/join";
import { pad, textLength, truncate } from "@mark1russell7/text/length";
import { textLinks } from "@mark1russell7/text/links";
import { compareCodePoints, compareCodeUnits } from "@mark1russell7/text/order";
import { partsAt, partsOf } from "@mark1russell7/text/parts";
import { findPassage, passageKey, splitPassages } from "@mark1russell7/text/passage";
import { plainText } from "@mark1russell7/text/plain-text";
import { pluralOf } from "@mark1russell7/text/plural";
import { findHomeFolders, findSecretShapes, findSecretShapesInValue, isSecretName, redactHomeFolders, redactSecrets, redactSecretShapes } from "@mark1russell7/text/redact";
import { decodeReferences } from "@mark1russell7/text/references";
import { cosineSimilarity, inverseDocumentFrequency, matchKey, rankDocuments, rankerOf, searchWords, termVector } from "@mark1russell7/text/search";
import { escapeShell } from "@mark1russell7/text/shell";
import { foldSpace } from "@mark1russell7/text/space";
import { fillTemplate, templateVariables } from "@mark1russell7/text/template";
import { editDistance, typoEdits, typoSearch } from "@mark1russell7/text/typo";
import { utf8Size } from "@mark1russell7/text/unicode";
import { markRanges, searchTerms, snippetOf, termsIn, textWords, wordAgrees, wordCounts } from "@mark1russell7/text/word-index";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod } from "@procedures/client";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { textEntryManifests, textEntryProcedures, textModule } from "./module.js";

const registry = createRegistry(textModule);
const call = async <T>(name: string, input: unknown): Promise<T> => {
  const path = ["text", ...name.split(".")];
  return (await outputValue(await invokePath(path, input, { registry }), path)) as T;
};

/** The number of runs of each property. */
const RUNS = 100;
/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`text entries: ${name}`), numRuns: RUNS });

const HTML = `<p>Fish &amp; <a href="/x">chips</a></p>`;
/** A text with the shape of a token of a known service. It is no token, and the file does not hold it in one piece. */
const TOKEN = `${"ghp"}_${"aB3".repeat(12)}`;
const CORPUS = [["boil", "water", "boil"], ["cook", "rice"], ["water", "filter"]];
const TEMPLATE = "Hello {{ name }}, {{ place }}";
/** Bytes whose base64 form differs from its base64url form. */
const BYTES = [251, 255, 0, 7];
/** A text with the home folder of a user. The file does not hold the path in one piece. */
const HOME = `at ${["", "home", "reader", "notes.md"].join("/")}:3`;
const IDF = inverseDocumentFrequency(CORPUS);

/** One call of each procedure: the input, and the value of the function of the home. */
const CASES: Readonly<Record<string, readonly [input: unknown, value: unknown]>> = {
  // Bytes are a list of numbers in JSON
  "base64.base64Size": [{ text: "+/8AB w==" }, base64Size("+/8AB w==")],
  "base64.decodeBase64": [{ text: encodeBase64(Uint8Array.from(BYTES)) }, [...(decodeBase64(encodeBase64(Uint8Array.from(BYTES))) ?? [])]],
  "base64.decodeBase64Url": [{ text: encodeBase64Url(Uint8Array.from(BYTES)) }, [...(decodeBase64Url(encodeBase64Url(Uint8Array.from(BYTES))) ?? [])]],
  "base64.encodeBase64": [{ bytes: BYTES }, encodeBase64(Uint8Array.from(BYTES))],
  "base64.encodeBase64Url": [{ bytes: BYTES }, encodeBase64Url(Uint8Array.from(BYTES))],
  "bm25.bm25Index": [{ corpus: CORPUS, options: { k1: 1.5 } }, bm25Index(CORPUS, { k1: 1.5 })],
  "bm25.bm25RankTerms": [
    { index: bm25Index(CORPUS), terms: [[{ word: "wat", weight: 1 }]], options: { prefix: { min: 3 } } },
    bm25RankTerms(bm25Index(CORPUS), [[{ word: "wat", weight: 1 }]], { prefix: { min: 3 } }),
  ],
  "bm25.bm25Rank": [{ index: bm25Index(CORPUS), query: ["water"] }, bm25Rank(bm25Index(CORPUS), ["water"])],
  "case.camelCase": [{ name: "parseHTTPReply" }, camelCase("parseHTTPReply")],
  "case.caseWords": [{ name: "parseHTTPReply" }, caseWords("parseHTTPReply")],
  "case.kebabCase": [{ name: "parseHTTPReply" }, kebabCase("parseHTTPReply")],
  "case.pascalCase": [{ name: "parseHTTPReply" }, pascalCase("parseHTTPReply")],
  "case.sentenceCase": [{ name: "parseHTTPReply" }, sentenceCase("parseHTTPReply")],
  "case.snakeCase": [{ name: "parseHTTPReply" }, snakeCase("parseHTTPReply")],
  "case.titleCase": [{ name: "parseHTTPReply" }, titleCase("parseHTTPReply")],
  "case.lowerFirst": [{ text: "Water" }, lowerFirst("Water")],
  "case.upperFirst": [{ text: "water" }, upperFirst("water")],
  "chain.errorChain": [{ error: "no such file" }, errorChain("no such file")],
  "classNames.classNames": [{ parts: ["card", false, null, "open"] }, classNames("card", false, null, "open")],
  "css.cssColor": [{ value: "red" }, cssColor("red")],
  "english.agoOf": [{ then: 0, now: 7_200_000 }, agoOf(0, 7_200_000)],
  "english.durationOf": [{ ms: 93_000 }, durationOf(93_000)],
  "english.listOf": [{ parts: ["a", "b", "c"], options: { conjunction: "or" } }, listOf(["a", "b", "c"], { conjunction: "or" })],
  "englishSearch.sStem": [{ word: "queries" }, sStem("queries")],
  "html.scanHtml": [{ html: HTML }, scanHtml(HTML)],
  "join.joinPresent": [{ parts: ["a", null, false, "b"], separator: ", " }, joinPresent(["a", null, false, "b"], ", ")],
  "length.pad": [{ text: "ab", width: 5, options: { side: "start", fill: "." } }, pad("ab", 5, { side: "start", fill: "." })],
  "length.textLength": [{ text: "a👍🏽", unit: "grapheme" }, textLength("a👍🏽", "grapheme")],
  "length.truncate": [{ text: "one two three", max: 8, options: { boundary: "word" } }, truncate("one two three", 8, { boundary: "word" })],
  // The bytes of two chunks: a line can go over the end of a chunk
  "lines.textLines": [{ chunks: [[...Buffer.from("one\ntw")], [...Buffer.from("o\r\n")]] }, ["one", "two"]],
  "links.textLinks": [{ text: "See https://example.com/a." }, textLinks("See https://example.com/a.")],
  "order.compareCodePoints": [{ a: "\u{ff5e}", b: "\u{1f600}" }, compareCodePoints("\u{ff5e}", "\u{1f600}")],
  "order.compareCodeUnits": [{ a: "\u{ff5e}", b: "\u{1f600}" }, compareCodeUnits("\u{ff5e}", "\u{1f600}")],
  "parts.partsAt": [{ text: "abcdef", ranges: [[1, 3]] }, partsAt("abcdef", [[1, 3]])],
  "parts.partsOf": [{ text: "Water and water", find: "water" }, partsOf("Water and water", "water")],
  "passage.findPassage": [{ text: "Boil  the\nwater now.", passage: "the water" }, findPassage("Boil  the\nwater now.", "the water")],
  "passage.passageKey": [{ text: "The  “Water”" }, passageKey("The  “Water”")],
  "passage.splitPassages": [{ text: "One two.\n\nThree four five.", options: { maxWords: 2 } }, splitPassages("One two.\n\nThree four five.", { maxWords: 2 })],
  "plainText.plainText": [{ html: HTML }, plainText(HTML)],
  "plural.pluralOf": [{ noun: "query" }, pluralOf("query")],
  "redact.findHomeFolders": [{ text: HOME }, findHomeFolders(HOME)],
  "redact.findSecretShapes": [{ text: `a ${TOKEN} b` }, findSecretShapes(`a ${TOKEN} b`)],
  "redact.findSecretShapesInValue": [{ value: { list: [TOKEN] } }, findSecretShapesInValue({ list: [TOKEN] })],
  "redact.isSecretName": [{ name: "client_secret" }, isSecretName("client_secret")],
  "redact.redactHomeFolders": [{ text: HOME }, redactHomeFolders(HOME)],
  "redact.redactSecrets": [
    { text: "GET /?k=a%20b as u:pw", secrets: ["a b", { user: "u", password: "pw" }], options: { mark: "***" } },
    redactSecrets("GET /?k=a%20b as u:pw", ["a b", { user: "u", password: "pw" }], { mark: "***" }),
  ],
  "redact.redactSecretShapes": [{ text: `a ${TOKEN} b`, options: { mark: "***" } }, redactSecretShapes(`a ${TOKEN} b`, { mark: "***" })],
  "references.decodeReferences": [{ text: "&lt;b&gt; &#65;" }, decodeReferences("&lt;b&gt; &#65;")],
  // A Map has the JSON form of a list of its entries
  "search.cosineSimilarity": [{ a: [["x", 1]], b: [["x", 1], ["y", 1]] }, cosineSimilarity(new Map([["x", 1]]), new Map([["x", 1], ["y", 1]]))],
  "search.inverseDocumentFrequency": [{ documents: CORPUS }, [...IDF]],
  "search.matchKey": [{ text: "Crème Brûlée", separator: "-" }, matchKey("Crème Brûlée", "-")],
  "search.rankDocuments": [{ corpus: CORPUS, query: ["water"] }, rankDocuments(CORPUS, ["water"])],
  "search.rankerOf": [{ corpus: CORPUS, form: "smooth", query: ["rice"] }, rankerOf(CORPUS, "smooth")(["rice"])],
  "search.searchWords": [{ text: "The water filter", options: { stop: ["the"] } }, searchWords("The water filter", { stop: new Set(["the"]) })],
  "search.termVector": [{ words: ["water", "water"], idf: [...IDF] }, [...termVector(["water", "water"], IDF)]],
  "shell.escapeShell": [{ text: "it's $HOME" }, escapeShell("it's $HOME")],
  "space.foldSpace": [{ text: " a \n\t b " }, foldSpace(" a \n\t b ")],
  "template.fillTemplate": [{ template: TEMPLATE, values: { name: "a", place: "b" } }, fillTemplate(TEMPLATE, { name: "a", place: "b" })],
  "template.templateVariables": [{ template: TEMPLATE }, templateVariables(TEMPLATE)],
  "typo.editDistance": [{ a: "kitten", b: "sitting" }, editDistance("kitten", "sitting")],
  "typo.typoEdits": [{ word: "generator" }, typoEdits("generator")],
  "typo.typoSearch": [{ query: "generater", text: "the generator" }, typoSearch("generater")("the generator")],
  "unicode.utf8Size": [{ text: "a👍🏽é" }, utf8Size("a👍🏽é")],
  "wordIndex.markRanges": [{ text: "Boil the water", terms: ["water"] }, markRanges("Boil the water", ["water"])],
  "wordIndex.searchTerms": [{ query: "boil the water", max: 2 }, searchTerms("boil the water", 2)],
  "wordIndex.snippetOf": [{ field: "Boil the water", terms: ["water"] }, snippetOf("Boil the water", ["water"])],
  "wordIndex.termsIn": [{ text: "Boil the water", terms: ["water", "rice"] }, termsIn("Boil the water", ["water", "rice"])],
  "wordIndex.textWords": [{ text: "Boil the water" }, textWords("Boil the water")],
  "wordIndex.wordAgrees": [{ word: "waters", term: "water" }, wordAgrees("waters", "water")],
  "wordIndex.wordCounts": [{ texts: [{ text: "boil water boil", weight: 2 }] }, [...wordCounts([{ text: "boil water boil", weight: 2 }])]],
};

describe("the generated procedures of the entries of @mark1russell7/text", () => {
  it.each(Object.entries(CASES))("text.%s gives the value of its function", async (name, [input, value]) => {
    expect(value).toBeDefined();
    expect(await call(name, input)).toEqual(value);
  });

  it("has a case for each procedure, and each procedure has no effect", () => {
    const paths = textEntryProcedures.map((procedure) => procedure.path.slice(1).join(".")).sort();
    expect(paths).toEqual(Object.keys(CASES).sort());
    for (const procedure of textEntryProcedures) expect(procedure.metadata.effects).toMatchObject({ reads: [], writes: [] });
  });

  it("has a manifest for each entry of the home in the package.json of the home", () => {
    const home = JSON.parse(readFileSync(new URL("../node_modules/@mark1russell7/text/package.json", import.meta.url), "utf8")) as { exports: Record<string, unknown> };
    const entries = Object.keys(home.exports).filter((entry) => entry !== "." && entry !== "./package.json");
    expect(textEntryManifests.map(({ entry }) => entry).sort()).toEqual(entries.sort());
  });

  it("exempts only the functions with a decision", () => {
    const exempt = textEntryManifests.flatMap((manifest) => manifest.exempt.map(({ name }) => `${manifest.entry} ${name}`));
    expect(exempt.sort()).toEqual([
      "./english countOf",
      "./print createPrinter",
      "./search searchKey",
      "./search wordSearch",
      "./vector fuseRanks",
      "./vector unitVector",
      "./vector vectorIndex",
      "./vector vectorIndexBytes",
      "./vector vectorIndexOf",
      "./vector vectorRank",
    ]);
  });

  it("keeps the path text.search next to its namespace", async () => {
    const found = await call<{ hits: { id: string }[] }>("search", { query: "water", sources: [{ id: "a", text: "Boil the water." }] });
    expect(found.hits.map(({ id }) => id)).toEqual(["a"]);
    expect(await call("search.matchKey", { text: "A b" })).toBe(matchKey("A b"));
  });

  it("ranks with an index that went through JSON as the home does", async () => {
    // The word __proto__ is not here: the check of an input drops a key with this name (the next test)
    const word = fc.constantFrom("water", "boil", "rice", "constructor", "toString");
    await fc.assert(
      fc.asyncProperty(fc.array(fc.array(word, { maxLength: 6 }), { minLength: 1, maxLength: 6 }), fc.array(word, { maxLength: 3 }), async (corpus, query) => {
        const index = JSON.parse(JSON.stringify(await call<Bm25Index>("bm25.bm25Index", { corpus }))) as Bm25Index;
        expect(await call("bm25.bm25Rank", { index, query })).toEqual(bm25Rank(bm25Index(corpus), query));
      }),
      params("bm25"),
    );
  });

  it("drops the word __proto__ of an index, and text.search finds it", async () => {
    const index = await call<Bm25Index>("bm25.bm25Index", { corpus: [["__proto__", "water"], ["rice"]] });
    expect(Object.keys(index.postings)).toEqual(["water", "rice"]);
    // text.search makes its index in process, so no check of a value drops the word
    const found = await call<{ hits: unknown[] }>("search", { query: "__proto__", sources: [{ id: "a", text: "the key __proto__" }] });
    expect(found.hits).toHaveLength(1);
  });

  it("leaves no secret in a text, as the home does", async () => {
    await fc.assert(
      fc.asyncProperty(fc.string({ maxLength: 10 }), fc.stringMatching(/^[A-Z0-9/+ ]{8,16}$/), async (around, secret) => {
        const text = `${around}${secret}${around}${encodeURIComponent(secret)}`;
        const out = await call<string>("redact.redactSecrets", { text, secrets: [secret] });
        expect(out).toBe(redactSecrets(text, [secret]));
        expect(out).not.toContain(secret);
      }),
      params("redact"),
    );
  });

  it("finds the shape of a token, and refuses the shapes of a caller: a pattern of a caller can block the host", async () => {
    expect(await call("redact.findSecretShapes", { text: TOKEN })).toHaveLength(1);
    expect(await call("redact.redactSecretShapes", { text: TOKEN })).not.toContain(TOKEN);
    await expect(call("redact.findSecretShapes", { text: "a", shapes: [] })).rejects.toThrow(/shapes/);
    await expect(call("redact.redactSecretShapes", { text: "a", options: { shapes: [] } })).rejects.toThrow(/shapes/);
  });

  it("gives the bytes of a base64 text back, and no value for a text that is not base64", async () => {
    await fc.assert(
      fc.asyncProperty(fc.uint8Array({ maxLength: 40 }), async (bytes) => {
        const text = await call<string>("base64.encodeBase64Url", { bytes: [...bytes] });
        expect(await call("base64.decodeBase64Url", { text })).toEqual([...bytes]);
      }),
      params("base64"),
    );
    expect(await call("base64.decodeBase64", { text: "a*" }) ?? undefined).toBeUndefined();
  });

  it("refuses an input that is not in the schema", async () => {
    // The message names the field, so an unknown procedure does not pass as a refusal
    await expect(call("bm25.bm25Index", { corpus: "water" })).rejects.toThrow(/corpus/);
    await expect(call("length.truncate", { text: "a", max: "1" })).rejects.toThrow(/max/);
    await expect(call("length.textLength", { text: "a", unit: "byte" })).rejects.toThrow(/unit/);
  });
});

describe("the telemetry of a call of an entry", () => {
  /** A secret of the input. No span can hold it. */
  const SECRET = "s3cr3t-fixture";
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;

  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    unregister = capture.register();
  });

  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });

  it("gives one client span with the path of the entry, and no span holds the secret", async () => {
    const client = new Client({ transport: new LocalTransport({ registry }) });
    const out = await client.call<unknown, unknown>(pathToMethod(["text", "redact", "redactSecrets"]), { text: `token ${SECRET}`, secrets: [SECRET] });
    expect(out).toBe("token [secret]");

    const all = await capture.spans();
    const spans = all.filter((span) => span.instrumentationScope.name === "@procedures/client" && span.kind === SpanKind.CLIENT);
    expect(spans.map(({ name }) => name)).toEqual(["text.redact.redactSecrets"]);
    expect(spans[0]?.attributes["rpc.method"]).toBe("text.redact.redactSecrets");
    expect(spans[0]?.attributes["rpc.system.name"]).toBe("procedures");
    for (const span of all) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    }
  });
});
