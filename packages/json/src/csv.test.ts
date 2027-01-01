/**
 * The CSV reader and writer (RFC 4180). The data is made up. A property test with fast-check: the
 * parse of the text of rows gives the rows again.
 */

import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { formulaSafe, parseCsv, stringifyCsv } from "./csv.js";
import { hasOwn } from "./value.js";

describe("parseCsv", () => {
  it("reads rows of fields", () => {
    expect(parseCsv("a,b,c\n1,2,3\n")).toEqual([
      ["a", "b", "c"],
      ["1", "2", "3"],
    ]);
    expect(parseCsv("a,b")).toEqual([["a", "b"]]);
    expect(parseCsv("")).toEqual([]);
  });

  it("reads CRLF, LF and CR, and a line break at the end does not start a row", () => {
    expect(parseCsv("a,b\r\nc,d\r\n")).toEqual([
      ["a", "b"],
      ["c", "d"],
    ]);
    expect(parseCsv("a\rb\nc\r\n")).toEqual([["a"], ["b"], ["c"]]);
  });

  it("reads quoted fields with commas, line breaks and doubled quotes", () => {
    const text = 'name,note\r\n"Smith, Jo","said ""hi""\r\nthen left"\r\n"",x\r\n';
    expect(parseCsv(text)).toEqual([
      ["name", "note"],
      ["Smith, Jo", 'said "hi"\r\nthen left'],
      ["", "x"],
    ]);
  });

  it("reads the doubled quote that a line splitter with a quote toggle reads wrongly", () => {
    // A toggle on each quote gives `Coffee 12oz` here: it loses the quote of the field
    expect(parseCsv('10/02/2026,"Coffee ""12oz""",-4.50')).toEqual([["10/02/2026", 'Coffee "12oz"', "-4.50"]]);
    expect(parseCsv('"""",""""""')).toEqual([['"', '""']]);
  });

  it("keeps empty fields, also at the end of a row", () => {
    expect(parseCsv(",a,,\n")).toEqual([["", "a", "", ""]]);
    expect(parseCsv("a,")).toEqual([["a", ""]]);
  });

  it("keeps a quote in a field without quotes", () => {
    expect(parseCsv('5" pipe,a"b')).toEqual([['5" pipe', 'a"b']]);
  });

  it("removes a byte order mark at the start", () => {
    expect(parseCsv("﻿date,amount\n2026-10-01,5\n", { header: true })).toEqual([{ date: "2026-10-01", amount: "5" }]);
    expect(parseCsv("a,﻿")).toEqual([["a", "﻿"]]);
  });

  it("skips empty lines, unless skipEmptyLines is false", () => {
    expect(parseCsv("a\n\nb\n\n")).toEqual([["a"], ["b"]]);
    expect(parseCsv("a\n\nb\n", { skipEmptyLines: false })).toEqual([["a"], [""], ["b"]]);
    // A quoted empty field is a row, and a row of delimiters is a row
    expect(parseCsv('""\n,\n')).toEqual([[""], ["", ""]]);
  });

  it("uses another delimiter", () => {
    expect(parseCsv('a;"b;c";d\n', { delimiter: ";" })).toEqual([["a", "b;c", "d"]]);
    expect(parseCsv("a\t b\t\n", { delimiter: "\t" })).toEqual([["a", " b", ""]]);
    expect(parseCsv("a\t b\t\n", { delimiter: "\t", trim: true })).toEqual([["a", "b", ""]]);
  });

  it("removes the white space around each field with trim, also around quotes", () => {
    expect(parseCsv(' a , "b, c" ,  " d "  \n   \n', { trim: true })).toEqual([["a", "b, c", "d"]]);
    expect(parseCsv(' a , b \n', {})).toEqual([[" a ", " b "]]);
  });

  it("gives objects with header", () => {
    const text = "Date,Description,Amount\n10/01/2026,Corner store,-12.00\n10/02/2026,Refund\n";
    expect(parseCsv(text, { header: true })).toEqual([
      { Date: "10/01/2026", Description: "Corner store", Amount: "-12.00" },
      { Date: "10/02/2026", Description: "Refund", Amount: "" },
    ]);
    expect(parseCsv("a,b\n", { header: true })).toEqual([]);
    expect(parseCsv("", { header: true })).toEqual([]);
  });

  it("keeps a column __proto__ as data", () => {
    const [row] = parseCsv("__proto__,constructor\nx,y\n", { header: true });
    expect(row !== undefined && hasOwn(row, "__proto__")).toBe(true);
    expect(Object.getPrototypeOf(row)).toBe(Object.prototype);
    expect(row?.["__proto__"]).toBe("x");
    expect(row?.["constructor"]).toBe("y");
  });

  it.each([
    ['a,"b\nc', "the quote at line 1 has no closing quote"],
    ['a\n"b"x,c', 'line 2 has the character "x" after the closing quote of a field'],
  ])("refuses bad text with INVALID_CSV: %j", (text, message) => {
    expect(() => parseCsv(text)).toThrow(expect.objectContaining({ code: "INVALID_CSV", message: expect.stringContaining(message) as unknown }));
  });

  it("refuses a header with a name two times, and a row with more fields than the header", () => {
    expect(() => parseCsv("a,a\n1,2\n", { header: true })).toThrow(/the column "a" two times\. Read the rows without header/);
    expect(() => parseCsv('a,b\n"1\n2",3\n4,5,6\n', { header: true })).toThrow(/the row at line 4 has 3 fields, and the header has 2/);
  });

  it("refuses a delimiter that is not one character, a quote or a line break", () => {
    for (const delimiter of ["", ";;", '"', "\n", "\r"]) {
      expect(() => parseCsv("a", { delimiter })).toThrow(expect.objectContaining({ code: "INVALID_CSV" }));
    }
  });

  it("uses another quote, and then a double quote is a normal character", () => {
    const text = "STATE,FACILITY,LOCATION\n'50','US 5','0.5 MI N OF \"THE\" JCT, ''OLD'' RD'\n";
    expect(parseCsv(text, { quote: "'", header: true })).toEqual([{ STATE: "50", FACILITY: "US 5", LOCATION: "0.5 MI N OF \"THE\" JCT, 'OLD' RD" }]);
    expect(parseCsv("a;'b;c'\n", { quote: "'", delimiter: ";" })).toEqual([["a", "b;c"]]);
    // With a single quote, a double quote can be the delimiter
    expect(parseCsv('a"b\n', { quote: "'", delimiter: '"' })).toEqual([["a", "b"]]);
    expect(() => parseCsv("a,'b", { quote: "'" })).toThrow(/the quote at line 1 has no closing quote/);
  });

  it("refuses a quote that is not one character or that is a line break, and a delimiter that is the quote", () => {
    for (const quote of ["", "''", "\n", "\r"]) {
      expect(() => parseCsv("a", { quote })).toThrow(expect.objectContaining({ code: "INVALID_CSV" }));
    }
    expect(() => parseCsv("a", { quote: "'", delimiter: "'" })).toThrow(expect.objectContaining({ code: "INVALID_CSV" }));
    // The comma is the default delimiter
    expect(() => parseCsv("a", { quote: "," })).toThrow(expect.objectContaining({ code: "INVALID_CSV" }));
  });
});

describe("stringifyCsv", () => {
  it("writes arrays, with quotes only where a field needs them, and CRLF after each row", () => {
    expect(stringifyCsv([["a", "b, c", 'say "hi"', "two\nlines"], [1, true, null, undefined]])).toBe('a,"b, c","say ""hi""","two\nlines"\r\n1,true,,\r\n');
    expect(stringifyCsv([])).toBe("");
  });

  it("writes objects with a header of each key in the order of the rows", () => {
    expect(stringifyCsv([{ date: "2026-10-01", amount: -12.5 }, { amount: 3, note: "x" }], { lineBreak: "\n" })).toBe("date,amount,note\n2026-10-01,-12.5,\n,3,x\n");
  });

  it("selects and orders the keys with columns, and writes no header with header: false", () => {
    const rows = [{ a: 1, b: 2, c: 3 }];
    expect(stringifyCsv(rows, { columns: ["c", "a"] })).toBe("c,a\r\n3,1\r\n");
    expect(stringifyCsv(rows, { columns: ["c", "a"], header: false })).toBe("3,1\r\n");
    expect(stringifyCsv([[1, 2]], { columns: ["x", "y"], delimiter: ";" })).toBe("x;y\r\n1;2\r\n");
  });

  it("puts quotes on a row of one empty field, so that the parse keeps it", () => {
    const text = stringifyCsv([["a"], [""], [null]]);
    expect(text).toBe('a\r\n""\r\n""\r\n');
    expect(parseCsv(text)).toEqual([["a"], [""], [""]]);
  });

  it("puts quotes on a byte order mark at the start of the text, so that the parse keeps it", () => {
    expect(stringifyCsv([["\uFEFFa", "\uFEFFb"], ["\uFEFFc"]])).toBe('"\uFEFFa",\uFEFFb\r\n\uFEFFc\r\n');
    expect(parseCsv(stringifyCsv([["\uFEFFa"]]))).toEqual([["\uFEFFa"]]);
    const rows = [{ "\uFEFFname": "x" }];
    expect(parseCsv(stringifyCsv(rows), { header: true })).toEqual(rows);
  });

  it.each<[string, Parameters<typeof stringifyCsv>[0], Parameters<typeof stringifyCsv>[1], RegExp]>([
    ["an array with no field", [["a"], []], {}, /row 2 has no field/],
    ["an object with no field", [{}], {}, /row 1 has no field/],
    ["a row with more fields than the names", [[1, 2], [1, 2, 3]], { columns: ["a", "b"] }, /row 2 has 3 fields/],
    ["an equal name two times", [{ a: 1 }], { columns: ["a", "b", "a"] }, /column 3 has the name of a column before it/],
    ["two names that the guard makes equal", [{ "=a": 1, "'=a": 2 }], { formulas: "escape" }, /column 2 has the name of a column before it/],
  ])("refuses %s, because no text gives the rows again", (_name, rows, options, message) => {
    expect(() => stringifyCsv(rows, options)).toThrow(expect.objectContaining({ code: "INVALID_CSV", message: expect.stringMatching(message) as unknown }));
  });

  it("writes each row without a check of the names when the text has no header", () => {
    expect(stringifyCsv([[1, 2, 3]], { columns: ["a", "b"], header: false })).toBe("1,2,3\r\n");
    expect(stringifyCsv([{ a: 1 }], { columns: ["a", "a"], header: false })).toBe("1,1\r\n");
  });

  it("refuses rows that mix arrays and objects, and fields that are not values of a cell", () => {
    expect(() => stringifyCsv([["a"], { a: 1 }] as never)).toThrow(/all arrays or all objects/);
    expect(() => stringifyCsv([[{ a: 1 }]] as never)).toThrow(/field 1 of row 1 is not a string/);
    expect(() => stringifyCsv([[Number.NaN]])).toThrow(expect.objectContaining({ code: "INVALID_CSV" }));
    expect(() => stringifyCsv([{ a: [1] }] as never)).toThrow(/the field "a" of row 1/);
  });

  it("gives the rows again through parseCsv", () => {
    const field = fc.string({ unit: fc.constantFrom("a", " ", ",", ";", '"', "\r", "\n", "\r\n", "\uFEFF", "é", "\t") });
    fc.assert(
      fc.property(fc.array(fc.array(field, { minLength: 1, maxLength: 4 }), { maxLength: 5 }), fc.constantFrom(",", ";", "\t"), fc.constantFrom("\r\n" as const, "\n" as const), (rows, delimiter, lineBreak) => {
        expect(parseCsv(stringifyCsv(rows, { delimiter, lineBreak }), { delimiter })).toEqual(rows);
      }),
      { numRuns: 500 },
    );
  });

  it("gives the objects again through parseCsv with header", () => {
    const name = fc.string({ unit: fc.constantFrom("a", "b", ",", '"', "\n"), minLength: 1, maxLength: 3 });
    fc.assert(
      fc.property(fc.uniqueArray(name, { minLength: 1, maxLength: 4 }), fc.array(fc.array(fc.string(), { minLength: 4, maxLength: 4 }), { maxLength: 4 }), (columns, values) => {
        const rows = values.map((row) => Object.fromEntries(columns.map((column, index) => [column, row[index] ?? ""])));
        expect(parseCsv(stringifyCsv(rows, { columns }), { header: true })).toEqual(rows);
      }),
      { numRuns: 300 },
    );
  });
});

describe("formulaSafe and the option formulas", () => {
  it("puts a quote before a text that a spreadsheet reads as a formula", () => {
    for (const text of ["=1+2", "+1", "-2+3", "@SUM(A1)", "\tx", "\rx", "\nx", "=HYPERLINK(\"http://x\")"]) expect(formulaSafe(text)).toBe(`'${text}`);
    for (const text of ["", "a=1", "12", "'=1", " =1", "é"]) expect(formulaSafe(text)).toBe(text);
  });

  it.each([
    ["a;=1+2", "a;'=1+2"],
    ["a,+1", "a,'+1"],
    ["a\t@x", "a\t'@x"],
    ["a\n-1", "a\n'-1"],
    ['a;"=1"', "a;'\"=1\""],
    ["a;;=1;-2", "a;;'=1;'-2"],
    ["=1;=2", "'=1;'=2"],
    ["\uFF1D1", "'\uFF1D1"],
    ["\uFF0B1", "'\uFF0B1"],
    ["\uFF0D1", "'\uFF0D1"],
    ["\uFF20x", "'\uFF20x"],
    ["a;\uFF1D1", "a;'\uFF1D1"],
  ])("guards a formula after a separator in the text, and the full-width signs: %j", (text, safe) => {
    expect(formulaSafe(text)).toBe(safe);
  });

  it("keeps a text with a separator and no formula sign after it", () => {
    for (const text of ["a;b", "one, two", "a-b;c+d", "x@y.example", "1;2"]) expect(formulaSafe(text)).toBe(text);
  });

  it("keeps each text as it is by default", () => {
    expect(stringifyCsv([["=1+2", "@x"]])).toBe("=1+2,@x\r\n");
    expect(stringifyCsv([["=1+2"]], { formulas: "keep" })).toBe("=1+2\r\n");
  });

  it("guards the texts and the names of the columns, and keeps the numbers", () => {
    expect(stringifyCsv([{ "=name": "-2+3", amount: -12.5, ok: true, none: null }], { formulas: "escape" })).toBe("'=name,amount,ok,none\r\n'-2+3,-12.5,true,\r\n");
    expect(stringifyCsv([["=a,b", "\nx"]], { formulas: "escape" })).toBe(`"'=a,b","'\nx"\r\n`);
  });

  it("refuses an unknown value of formulas", () => {
    expect(() => stringifyCsv([["a"]], { formulas: "drop" as never })).toThrow(expect.objectContaining({ code: "INVALID_CSV" }));
  });

  it("gives no field that starts as a formula, and parseCsv gives formulaSafe of each field", () => {
    const field = fc.string({ unit: fc.constantFrom("=", "+", "-", "@", "\t", "\r", "\n", "'", "a", ",", '"', "1") });
    fc.assert(
      fc.property(fc.array(fc.array(field, { minLength: 1, maxLength: 4 }), { maxLength: 5 }), (rows) => {
        const parsed = parseCsv(stringifyCsv(rows, { formulas: "escape" }));
        expect(parsed).toEqual(rows.map((row) => row.map(formulaSafe)));
        for (const cell of parsed.flat()) expect(cell).not.toMatch(/^[=+\-@\t\r\n]/);
      }),
      { numRuns: 500 },
    );
  });
});
