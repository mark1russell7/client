import { writeZipEntries } from "@mark1russell7/files/archive";
import { seedsFrom } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { fileText, MAX_TEXT_CHARS, officeXmlText } from "./file-text.js";
import type { FileText } from "./media-text.js";
import { pdfOf } from "../test/fixtures/pdf.js";

// The text of a stored file. Each test is a probe of one class of bug: a word that the search cannot find,
// or a document that stops the reader.

/** The seed of the property tests. The variable SEED of the environment gives another one. */
const seed = seedsFrom(process.env["SEED"], [41])[0] ?? 41;
const utf8 = (text: string): Buffer => Buffer.from(text, "utf8");
const resultWords = (result: FileText): string => (result.state === "ready" ? result.text : `${result.state}: ${result.why}`);
const office = (parts: Readonly<Record<string, string>>): Uint8Array => writeZipEntries(Object.entries(parts).map(([name, xml]) => ({ name, bytes: utf8(xml) })));

describe("the limits of an office document", () => {
  const MIB = 1024 * 1024;
  const spaces = (mib: number): Buffer => Buffer.alloc(mib * MIB, " ");

  it("gives failed to a part over 64 MiB", async () => {
    const result = await fileText("a.docx", writeZipEntries([{ name: "word/document.xml", bytes: spaces(65) }]));
    expect(result).toMatchObject({ state: "failed", why: expect.stringContaining("limit") });
  });

  it("gives failed to a zip with more than 20,000 parts", async () => {
    const parts = Array.from({ length: 20_001 }, (_, at) => ({ name: `word/media/${at}`, bytes: new Uint8Array() }));
    const document = { name: "word/document.xml", bytes: utf8("<w:p><w:t>word</w:t></w:p>") };
    expect(await fileText("a.docx", writeZipEntries([document, ...parts]))).toMatchObject({ state: "failed", why: expect.stringContaining("limit of 20000") });
    expect(resultWords(await fileText("a.docx", writeZipEntries([document, ...parts.slice(0, 100)])))).toBe("word");
  });

  it("gives failed when all the parts together have more than 128 MiB", async () => {
    const sheets = (count: number): Uint8Array => writeZipEntries(Array.from({ length: count }, (_, at) => ({ name: `xl/worksheets/sheet${at}.xml`, bytes: spaces(45) })));
    expect(await fileText("a.xlsx", sheets(2))).toMatchObject({ state: "none" });
    expect(await fileText("a.xlsx", sheets(3))).toEqual({ state: "failed", why: "the document has too many bytes or parts" });
  });

  it("gives failed when the reader goes too many times through the directory of the zip", async () => {
    const slides = Array.from({ length: 4_500 }, (_, at) => ({ name: `ppt/slides/slide${at}.xml`, bytes: new Uint8Array() }));
    expect(await fileText("a.pptx", writeZipEntries(slides))).toEqual({ state: "failed", why: "the document has too many bytes or parts" });
  }, 30_000);
});

describe("the text of a file", () => {
  it("reads a Word document: a word in two runs stays one word, a paragraph gives a line, and a deleted word is out", async () => {
    const xml = "<w:document><w:p><w:r><w:t>light</w:t></w:r><w:r><w:t>house &amp; keeper</w:t></w:r></w:p><w:p><w:del><w:r><w:delText>oldword</w:delText></w:r></w:del><w:r><w:t>next</w:t></w:r></w:p></w:document>";
    expect(resultWords(await fileText("a.docx", office({ "word/document.xml": xml, "word/header1.xml": "<w:hdr><w:p><w:t>The header</w:t></w:p></w:hdr>", "word/styles.xml": "<x>stylename</x>" })))).toBe("lighthouse & keeper\nnext\n\nThe header");
  });

  it("reads the slides in the order of their numbers, the strings of a sheet, and an OpenDocument text", async () => {
    const slide = (text: string): string => `<p:sld><a:p><a:r><a:t>${text}</a:t></a:r></a:p></p:sld>`;
    expect(resultWords(await fileText("a.pptx", office({ "ppt/slides/slide10.xml": slide("ten"), "ppt/slides/slide2.xml": slide("two") })))).toBe("two\n\nten");
    const sheet = office({ "xl/sharedStrings.xml": "<sst><si><t>Budget</t></si><si><t>Rent</t></si></sst>", "xl/worksheets/sheet1.xml": '<worksheet><c t="s"><v>0</v></c><c t="inlineStr"><is><t>Inline</t></is></c></worksheet>' });
    expect(resultWords(await fileText("a.xlsx", sheet)).split(/\s+/)).toEqual(["Budget", "Rent", "Inline"]);
    expect(resultWords(await fileText("a.odt", office({ "content.xml": "<office><text:p>Open<text:s/>document</text:p></office>" })))).toBe("Open document");
  });

  it("reads the value of each cell of a sheet: a number, a date, the result of a formula and a string, but not the number of a shared string", async () => {
    const cells = [
      '<c r="A1" t="s"><v>7070</v></c>',
      '<c r="B1" s="2"><v>1234.5</v></c>',
      '<c r="C1"><f>B1*2</f><v>2469</v></c>',
      '<c r="D1" t="str"><f>A1&amp;"x"</f><v>Total &amp; tax</v></c>',
      '<c r="E1" t="d"><v>2026-05-04</v></c>',
      "<c r='F1' t='s'><v>8080</v></c>",
      '<c r="G1" t="inlineStr"><is><r><t>In</t></r><r><t>line</t></r></is></c>',
      '<c r="H1"/><c r="I1"><v>42</v></c>',
    ];
    const book = office({
      "xl/sharedStrings.xml": "<sst><si><t>Invoice</t></si></sst>",
      "xl/worksheets/sheet1.xml": `<worksheet><cols><col min="1"/></cols><sheetData><row>${cells.join("")}</row></sheetData><headerFooter><oddHeader>not a cell</oddHeader></headerFooter></worksheet>`,
    });
    expect(resultWords(await fileText("a.xlsx", book)).split(/\n+/)).toEqual(["Invoice", "1234.5", "2469", "Total & tax", "2026-05-04", "Inline", "42"]);
  });

  it("reads the comments of a sheet, of a slide, of a Word document and of an OpenDocument text, with no name of a person", async () => {
    const book = office({
      "xl/worksheets/sheet1.xml": "<worksheet/>",
      "xl/comments1.xml": '<comments><authors><author>Person A</author></authors><commentList><comment ref="A1"><text><r><t>first </t></r><r><t>note</t></r></text></comment><comment ref="A2"><text><t>second</t></text></comment></commentList></comments>',
      "xl/threadedComments/threadedComment1.xml": '<ThreadedComments><threadedComment ref="A1"><text>a reply</text></threadedComment></ThreadedComments>',
    });
    expect(resultWords(await fileText("a.xlsx", book)).split(/\n+/)).toEqual(["first note", "second", "a reply"]);
    const deck = office({
      "ppt/slides/slide1.xml": "<p:sld><a:p><a:t>Slide</a:t></a:p></p:sld>",
      "ppt/comments/comment1.xml": '<p:cmLst><p:cm authorId="0"><p:text>too long</p:text></p:cm><p:cm><p:text>agreed</p:text></p:cm></p:cmLst>',
      "ppt/comments/modernComment_100_0.xml": "<p188:cmLst><p188:cm><p188:txBody><a:p><a:t>a new one</a:t></a:p></p188:txBody></p188:cm></p188:cmLst>",
    });
    expect(resultWords(await fileText("a.pptx", deck)).split(/\n+/)).toEqual(["too long", "agreed", "a new one", "Slide"]);
    expect(resultWords(await fileText("a.docx", office({ "word/document.xml": "<w:p><w:t>Body</w:t></w:p>", "word/comments.xml": "<w:comments><w:comment><w:p><w:t>Check this</w:t></w:p></w:comment></w:comments>" })))).toContain("Check this");
    expect(resultWords(await fileText("a.odt", office({ "content.xml": "<text:p>Body<office:annotation><text:p>Check this</text:p></office:annotation></text:p>" })))).toContain("Check this");
  });

  it("leaves the deleted text of a tracked change out of an OpenDocument text", async () => {
    const xml = "<office:text><text:tracked-changes><text:changed-region><text:deletion><text:p>removed sentence</text:p></text:deletion></text:changed-region></text:tracked-changes><text:p>Kept</text:p></office:text>";
    expect(resultWords(await fileText("a.odt", office({ "content.xml": xml })))).toBe("Kept");
    expect(resultWords(await fileText("a.odt", office({ "content.xml": "<office:text><text:tracked-changes/><text:p>Kept</text:p></office:text>" })))).toBe("Kept");
  });

  it("reads a text that starts with the letters PK as a text", async () => {
    for (const name of ["notes.md", "notes.txt", "notes"]) expect(resultWords(await fileText(name, utf8("PKI notes: the certificate ends in May.")))).toBe("PKI notes: the certificate ends in May.");
    // An empty zip has only its end record
    expect((await fileText("", writeZipEntries([]))).state).toBe("none");
  });

  it("gives the same text for each place where a chunk of the document ends", async () => {
    // The chunks of a part have a fixed size, so the start of the text moves over the end of a chunk
    for (let shift = 0; shift < 40; shift += 1) {
      const xml = `<w:p a="${"x".repeat(65_520 + shift)}"><w:t>salt &amp; caf\u00e9</w:t></w:p><w:p><w:delText>gone</w:delText></w:p>`;
      expect(resultWords(await fileText("a.docx", office({ "word/document.xml": xml })))).toBe("salt & caf\u00e9");
    }
  });

  it("cuts an office document at the limit, and counts no white space at its start or its end", async () => {
    const book = (text: string): Uint8Array => office({ "word/document.xml": `<w:p><w:tab/><w:t>${text}</w:t></w:p>` });
    expect(await fileText("a.docx", book("abc"), { maxChars: 3 })).toEqual({ state: "ready", text: "abc", cut: false });
    expect(await fileText("a.docx", book("abcd"), { maxChars: 3 })).toEqual({ state: "ready", text: "abc", cut: true });
  });

  it("reads a text file in UTF-8, UTF-16 and windows-1252, and a web page with no tags", async () => {
    expect(resultWords(await fileText("a.md", utf8("Café ☕")))).toBe("Café ☕");
    expect(resultWords(await fileText("a.txt", Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from("Café", "utf16le")])))).toBe("Café");
    expect(resultWords(await fileText("a.csv", Buffer.from("Café", "latin1")))).toBe("Café");
    const page = resultWords(await fileText("a.html", utf8("<!doctype html><html><head><style>.x{color:red}</style></head><body><p>Hello <b>there</b></p></body></html>")));
    expect(page).toContain("Hello there");
    expect(page).not.toMatch(/color|<b>/);
  });

  it("gives the state none to a file with no text that it can read, and failed to a broken document", async () => {
    const states = async (name: string, bytes: Uint8Array): Promise<string> => (await fileText(name, bytes)).state;
    expect(await states("a.txt", utf8(""))).toBe("none");
    expect(await states("a.txt", utf8("  \n"))).toBe("none");
    expect(await states("a.png", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]))).toBe("none");
    expect(await states("a.bin", Buffer.from([1, 0, 2, 0, 3]))).toBe("none");
    expect(await states("a.jpg", Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe("none");
    expect(await states("a.zip", office({ "x.txt": "x" }))).toBe("none");
    expect(await states("a.docx", utf8("PK\u0003\u0004 broken"))).toBe("failed");
    expect(await states("a.pdf", utf8("%PDF-1.4 broken"))).toBe("failed");
  });

  it("reads the text layer of a PDF", async () => {
    expect(resultWords(await fileText("plan.pdf", pdfOf("Harbour plan")))).toBe("Harbour plan");
    expect(await fileText("scan", pdfOf(""))).toMatchObject({ state: "none", why: expect.stringContaining("no text layer") });
  });

  it("finds the kind of an office document with no extension by its parts, and does not open another zip", async () => {
    expect(resultWords(await fileText("", office({ "word/document.xml": "<w:p><w:t>no name</w:t></w:p>" })))).toBe("no name");
    expect((await fileText("", office({ "x.txt": "x" }))).state).toBe("none");
    expect((await fileText("a.jar", office({ "word/document.xml": "<w:p><w:t>no name</w:t></w:p>" }))).state).toBe("none");
  });

  it("cuts a text at the limit of the caller", async () => {
    expect(await fileText("a.txt", utf8("abcdef"), { maxChars: 3 })).toEqual({ state: "ready", text: "abc", cut: true });
  });

  it("cuts a long text at its limit, and tells it", async () => {
    const result = await fileText("a.txt", utf8("a".repeat(MAX_TEXT_CHARS + 5)));
    expect(result).toMatchObject({ state: "ready", cut: true });
    expect(resultWords(result)).toHaveLength(MAX_TEXT_CHARS);
  });

  it("does not throw for any bytes and any kind of file", async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom("a.txt", "a.docx", "a.xlsx", "a.html", "a.svg", "a", "a.zip"), fc.constantFrom("", "PK\u0003\u0004", "<html>"), fc.uint8Array({ maxLength: 200 }), async (name, head, tail) => {
        expect(["ready", "none", "failed"]).toContain((await fileText(name, Buffer.concat([Buffer.from(head, "latin1"), tail]))).state);
      }),
      { seed, numRuns: 100 },
    );
  });

  it("leaves out a tag with no end, and reads many of them in one pass", () => {
    expect(officeXmlText("<w:p><w:t>kept</w:t></w:p><w:t xml:space")).toBe("kept\n");
    expect(officeXmlText("kept<scr<b>ipt")).toBe("keptipt");
    // With a new search for the end at each "<", this text of 4 MB does not end in the time limit of a test.
    expect(officeXmlText("<".repeat(4_000_000))).toBe("");
  });

  it("gives each word of a paragraph of a Word document back, with each character that XML escapes", () => {
    const escape = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    fc.assert(
      fc.property(fc.array(fc.stringMatching(/^[A-Za-z0-9&<>'"]{1,8}$/), { minLength: 1, maxLength: 8 }), (runs) => {
        const xml = `<w:p>${runs.map((run) => `<w:r><w:t xml:space="preserve">${escape(run)}</w:t></w:r>`).join("")}</w:p>`;
        expect(officeXmlText(xml)).toBe(`${runs.join("")}\n`);
      }),
      { seed, numRuns: 200 },
    );
  });
});
