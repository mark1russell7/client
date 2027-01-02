import { distanceMeters, type Geometry, type LatLon } from "@mark1russell7/geo";
import { describe, expect, it } from "vitest";
import { STREET_WORDS, houseNumbers, locateAddress, normalizeStreet, parseStreetAddress, townBox, type AddressInterpolation } from "./address.js";
import type { OsmFeature } from "./features.js";

// The places are made up: streets in the ocean near latitude 0 and longitude 0. A street goes from west to east along the equator.
const METERS_PER_LON = 111_319.49;
const METERS_PER_LAT = 110_574.3;
/** This function gives the point at `x` metres to the east and `y` metres to the north of latitude 0 and longitude 0. */
const at = (x: number, y: number): LatLon => ({ lat: y / METERS_PER_LAT, lon: x / METERS_PER_LON });
const position = (x: number, y: number): [number, number] => [x / METERS_PER_LON, y / METERS_PER_LAT];
const feature = (id: string, geometry: Geometry, properties: Record<string, string>): OsmFeature => ({ type: "Feature", id, geometry, properties });

/** The three ways of Elm Street, 1100 m long. The second way has the opposite direction. */
const elmWays = [
  feature("way/1", { type: "LineString", coordinates: [position(0, 0), position(150, 0), position(300, 0)] }, { highway: "residential", name: "Elm Street" }),
  feature("way/2", { type: "LineString", coordinates: [position(650, 0), position(500, 0), position(300, 0)] }, { highway: "residential", name: "Elm Street" }),
  feature("way/3", { type: "LineString", coordinates: [position(650, 0), position(1100, 0)] }, { highway: "residential", name: "Elm Street" }),
  feature("way/4", { type: "LineString", coordinates: [position(0, 200), position(1100, 200)] }, { highway: "residential", name: "Oak Road" }),
];

/** The place of house `n` of Elm Street: 8 m along the street for each number, the even numbers 12 m to the north, the odd numbers 12 m to the south. */
const house = (n: number): { x: number; y: number } => ({ x: 10 + 8 * n, y: n % 2 === 0 ? 12 : -12 });
const houseFeature = (n: number, street = "Elm Street"): OsmFeature => {
  const { x, y } = house(n);
  return feature(`node/${n}`, { type: "Point", coordinates: position(x, y) }, { "addr:housenumber": String(n), "addr:street": street });
};
const houses = (numbers: readonly number[]): OsmFeature[] => numbers.map((n) => houseFeature(n));
const range = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, index) => from + index);
const error = (point: LatLon, n: number): number => distanceMeters(point, at(house(n).x, house(n).y));

describe("normalizeStreet", () => {
  it("writes each form of a street word as its key, with no case, points, commas, apostrophes or accents", () => {
    expect(normalizeStreet("St. Mark's Avenue")).toBe("st marks ave");
    expect(normalizeStreet("Saint Marks Ave")).toBe("st marks ave");
    expect(normalizeStreet("  North  Élm   Street ")).toBe("n elm st");
    expect(normalizeStreet("Elmstreet")).toBe("elmstreet");
  });

  it("gives one form to the short and the full form of a usual street word", () => {
    const pairs: readonly [string, string][] = [
      ["NE 5th Ave", "Northeast 5th Avenue"],
      ["SW Oak Trl", "Southwest Oak Trail"],
      ["Ft Hill Rd", "Fort Hill Road"],
      ["Mt. Hope Tpke", "Mount Hope Turnpike"],
      ["Oak Aly", "Oak Alley"],
      ["Oak Xing", "Oak Crossing"],
      ["Long Island Expy", "Long Island Expressway"],
      ["Oak Cv", "Oak Cove"],
      ["1st St", "First Street"],
      ["Elm St Ext", "Elm Street Extension"],
      ["E St. Louis St", "East Saint Louis Street"],
      ["Ave. E", "Avenue E"],
      ["Hwy 5 N", "Highway 5 North"],
      ["E Broadway", "East Broadway"],
      ["E St NE", "E Street Northeast"],
      ["Old N Rd", "Old North Road"],
    ];
    for (const [short, full] of pairs) expect(normalizeStreet(short), short).toBe(normalizeStreet(full));
  });

  it("keeps two different streets different", () => {
    const pairs: readonly [string, string][] = [
      ["E Street", "East Street"],
      ["N St", "North St"],
      ["E Street NE", "East Street NE"],
      ["Avenue E", "East Avenue"],
      ["Avenue N", "Avenue North"],
      ["St. John Street", "Street John St"],
      ["Elm Saint", "Elm Street"],
      ["Park Avenue", "Parks Avenue"],
      ["NE 5th Ave", "NW 5th Ave"],
    ];
    for (const [one, other] of pairs) expect(normalizeStreet(one), one).not.toBe(normalizeStreet(other));
  });

  it("has each word of the table under one key only, in lower case", () => {
    const all = Object.entries(STREET_WORDS).flatMap(([key, forms]) => [key, ...forms]);
    expect(all.filter((word, index) => all.indexOf(word) !== index)).toEqual([]);
    expect(all.filter((word) => !/^[a-z0-9]+$/.test(word))).toEqual([]);
    expect(all.length).toBeGreaterThan(350);
  });

  it("uses the table of the caller", () => {
    const words = { str: ["strasse", "straße"], pl: ["platz"] };
    expect(normalizeStreet("Linden Straße", words)).toBe(normalizeStreet("Linden Str.", words));
    expect(normalizeStreet("Linden Street", words)).toBe("linden street");
    expect(STREET_WORDS["st"]).toContain("street");
  });
});

describe("parseStreetAddress", () => {
  it("divides a street line into the house number and the street name", () => {
    expect(parseStreetAddress("12B Elm Street")).toEqual({ number: "12B", street: "Elm Street" });
    expect(parseStreetAddress(" 7, Oak Road ")).toEqual({ number: "7", street: "Oak Road" });
    expect(parseStreetAddress("Lindenstrasse 5", { order: "number-last" })).toEqual({ number: "5", street: "Lindenstrasse" });
  });

  it("gives undefined for a text with no house number at its place", () => {
    expect(parseStreetAddress("Elm Street")).toBeUndefined();
    expect(parseStreetAddress("12")).toBeUndefined();
    expect(parseStreetAddress("12 Elm Street", { order: "number-last" })).toBeUndefined();
  });

  it("keeps the street name as it is, with no separators at its ends", () => {
    expect(parseStreetAddress("12\tElm  Street,")).toEqual({ number: "12", street: "Elm  Street" });
    expect(parseStreetAddress("Elm Street, 12B ,", { order: "number-last" })).toEqual({ number: "12B", street: "Elm Street" });
    expect(parseStreetAddress("12 ,")).toBeUndefined();
  });

  it("reads a house number with a hyphen, as in Queens, New York", () => {
    expect(parseStreetAddress("79-01 Elm Street")).toEqual({ number: "79-01", street: "Elm Street" });
    expect(parseStreetAddress("12A-3B Oak Road")).toEqual({ number: "12A-3B", street: "Oak Road" });
    expect(parseStreetAddress("Lindenstrasse 5-7", { order: "number-last" })).toEqual({ number: "5-7", street: "Lindenstrasse" });
    expect(parseStreetAddress("79- Elm Street")).toBeUndefined();
    expect(parseStreetAddress("-01 Elm Street")).toBeUndefined();
    expect(parseStreetAddress("1-2-3 Elm Street")).toBeUndefined();
  });

  it("reads a number word only with the option numberWords", () => {
    expect(parseStreetAddress("One Main Plaza")).toBeUndefined();
    expect(parseStreetAddress("One Main Plaza", { numberWords: true })).toEqual({ number: "1", street: "Main Plaza" });
    expect(parseStreetAddress("TWENTY Oak Road", { numberWords: true })).toEqual({ number: "20", street: "Oak Road" });
    expect(parseStreetAddress("Lindenstrasse zero", { order: "number-last", numberWords: true })).toEqual({ number: "0", street: "Lindenstrasse" });
    expect(parseStreetAddress("Thirty Oak Road", { numberWords: true })).toBeUndefined();
    expect(parseStreetAddress("One", { numberWords: true })).toBeUndefined();
  });

  it("reads a long text of separators (a quadratic parse goes past the time limit of the test)", () => {
    const tabs = "\t".repeat(200_000);
    expect(parseStreetAddress(`0${tabs}a`)).toEqual({ number: "0", street: "a" });
    expect(parseStreetAddress(`a${tabs}`, { order: "number-last" })).toBeUndefined();
    expect(parseStreetAddress(`0${tabs}\t`)).toBeUndefined();
  });
});

describe("houseNumbers", () => {
  it("gives each number of a list, in lower case with no spaces", () => {
    expect(houseNumbers("12;14, 16 A")).toEqual(["12", "14", "16a"]);
    expect(houseNumbers(" ; ")).toEqual([]);
  });
});

describe("townBox", () => {
  const square = (west: number, south: number, size: number): Geometry => ({
    type: "Polygon",
    coordinates: [[[west, south], [west + size, south], [west + size, south + size], [west, south + size], [west, south]]],
  });
  const boundaries = [
    feature("relation/1", square(0, 0, 0.25), { boundary: "administrative", admin_level: "8", name: "Town of Exampleton" }),
    feature("relation/2", square(0.125, 0.125, 0.25), { boundary: "postal_code", postal_code: "00001" }),
    feature("relation/3", square(2, 2, 0.25), { boundary: "administrative", admin_level: "8", name: "Sampleton" }),
    feature("relation/4", square(4, 4, 0.25), { boundary: "census", name: "Exampleton" }),
  ];

  it("gives the box of the boundaries with the name and the areas with the postal code", () => {
    expect(townBox(boundaries, { name: "exampleton" })).toEqual({ west: 0, south: 0, east: 0.25, north: 0.25 });
    expect(townBox(boundaries, { name: "Exampleton", postcode: "00001" })).toEqual({ west: 0, south: 0, east: 0.375, north: 0.375 });
    expect(townBox(boundaries, { postcode: "00001" })).toEqual({ west: 0.125, south: 0.125, east: 0.375, north: 0.375 });
  });

  it("gives undefined when no boundary matches", () => {
    expect(townBox(boundaries, { name: "Testville" })).toBeUndefined();
    expect(townBox(boundaries, {})).toBeUndefined();
  });
});

describe("locateAddress: a match", () => {
  it("gives the center of the element with the street and the number, with no use of the street line", () => {
    const building = feature("way/10", { type: "Polygon", coordinates: [[position(100, 10), position(120, 10), position(120, 30), position(100, 30), position(100, 10)]] }, { "addr:housenumber": "12;14", "addr:street": "Elm St." });
    const found = locateAddress({ address: { number: "14", street: "Elm Street" }, addresses: [building, houseFeature(20)] });
    expect(found).toMatchObject({ kind: "match", ids: ["way/10"], spreadMeters: 0 });
    expect(found.kind === "match" && distanceMeters(found.point, at(110, 20))).toBeLessThan(0.01);
  });

  it("compares the numbers with no case, and gives the spread of the elements with the number", () => {
    const one = feature("node/1", { type: "Point", coordinates: position(0, 0) }, { "addr:housenumber": "12A", "addr:street": "Elm Street" });
    const two = feature("node/2", { type: "Point", coordinates: position(30, 0) }, { "addr:housenumber": "12a", "addr:street": "Elm Street" });
    const other = feature("node/3", { type: "Point", coordinates: position(500, 0) }, { "addr:housenumber": "12a", "addr:street": "Oak Road" });
    const found = locateAddress({ address: { number: "12a", street: "Elm Street" }, addresses: [one, two, other] });
    expect(found).toMatchObject({ kind: "match", ids: ["node/1", "node/2"] });
    expect(found.kind === "match" && found.spreadMeters).toBeCloseTo(30, 1);
  });
});

describe("locateAddress: the area of the address", () => {
  // Two made-up towns with the same street and number, 5 km apart.
  const near = feature("way/1", { type: "Point", coordinates: position(0, 0) }, { "addr:housenumber": "8", "addr:street": "Elm Street" });
  const far = feature("way/2", { type: "Point", coordinates: position(5000, 0) }, { "addr:housenumber": "8", "addr:street": "Elm Street", "addr:postcode": "00002", "addr:city": "Othertown" });
  const tagged = feature("way/3", { type: "Point", coordinates: position(0, 10) }, { "addr:housenumber": "8", "addr:street": "Elm Street", "addr:postcode": "00001" });
  const address = { number: "8", street: "Elm Street" };

  it("keeps the element with the same postal code or town, and gives its spread", () => {
    expect(locateAddress({ address, addresses: [near, far, tagged], area: { postcode: "00001" } })).toMatchObject({ kind: "match", ids: ["way/3"], spreadMeters: 0 });
    expect(locateAddress({ address, addresses: [near, far], area: { town: "Town of Othertown" } })).toMatchObject({ kind: "match", ids: ["way/2"] });
  });

  it("keeps the neutral elements when no element agrees, and all elements when each is against the area", () => {
    expect(locateAddress({ address, addresses: [near, far], area: { postcode: "00001" } })).toMatchObject({ kind: "match", ids: ["way/1"], spreadMeters: 0 });
    expect(locateAddress({ address, addresses: [far], area: { postcode: "00001" } })).toMatchObject({ kind: "match", ids: ["way/2"] });
  });

  it("keeps all elements with no area, so the spread tells the doubt", () => {
    const found = locateAddress({ address, addresses: [near, far] });
    expect(found).toMatchObject({ kind: "match", ids: ["way/1", "way/2"] });
    expect(found.kind === "match" && found.spreadMeters).toBeGreaterThan(4900);
  });
});

describe("locateAddress: loose features", () => {
  it("skips a feature with no correct geometry, and reads only the string tags", () => {
    const loose = [
      { type: "Feature", id: 1, geometry: null, properties: { "addr:housenumber": "24", "addr:street": "Elm Street" } },
      { type: "Feature", geometry: { type: "Point", coordinates: "no" }, properties: { "addr:housenumber": "24", "addr:street": "Elm Street" } },
      { type: "Feature", geometry: { type: "Point", coordinates: position(0, 0) }, properties: { "addr:housenumber": 24, "addr:street": "Elm Street" } },
      { type: "Feature", geometry: { type: "Point", coordinates: position(0, 0) }, properties: null },
      { type: "Feature", id: 7, geometry: { type: "Point", coordinates: position(5, 5) }, properties: { "addr:housenumber": "24", "addr:street": "Elm Street" } },
    ];
    expect(locateAddress({ address: { number: "24", street: "Elm Street" }, addresses: loose })).toMatchObject({ kind: "match", ids: ["7"], spreadMeters: 0 });
    expect(locateAddress({ address: { number: "24", street: "Elm Street" }, addresses: loose.slice(0, 4), streets: elmWays })).toEqual({ kind: "none", reason: "too-few-numbers" });
  });
});

describe("locateAddress: an interpolation", () => {
  it("interpolates between a lower and a higher number of the same parity, on the side of that parity", () => {
    for (const target of [24, 25]) {
      const found = locateAddress({ address: { number: String(target), street: "Elm Street" }, addresses: houses(range(2, 60).filter((n) => n !== target)), streets: elmWays }) as AddressInterpolation;
      expect(found).toMatchObject({ kind: "interpolation", ways: 3, chains: 1, numbers: 58, bracketed: true });
      expect(found.lineMeters).toBeCloseTo(1100, 0);
      expect(found.sameSide).toBe(target % 2 === 0 ? 29 : 28);
      expect(error(found.point, target)).toBeLessThan(0.5);
      expect(found.errorMeters?.max).toBeLessThan(0.5);
    }
  });

  it("uses a straight-line fit for a number past the known numbers", () => {
    const found = locateAddress({ address: { number: "80", street: "Elm Street" }, addresses: houses(range(2, 40)), streets: elmWays }) as AddressInterpolation;
    expect(found).toMatchObject({ kind: "interpolation", bracketed: false });
    expect(error(found.point, 80)).toBeLessThan(0.5);
  });

  it("uses the line through the two numbers when only two numbers are known", () => {
    const found = locateAddress({ address: { number: "30", street: "Elm Street" }, addresses: houses([10, 20]), streets: elmWays }) as AddressInterpolation;
    expect(found).toMatchObject({ kind: "interpolation", bracketed: false, numbers: 2 });
    expect(error(found.point, 30)).toBeLessThan(0.5);
    expect(found.errorMeters?.max).toBeCloseTo(80, 0);
  });

  it("puts a number with no known number of its parity on the side opposite to the other numbers", () => {
    const found = locateAddress({ address: { number: "7", street: "Elm Street" }, addresses: houses([2, 4, 6, 10, 12]), streets: elmWays }) as AddressInterpolation;
    expect(found).toMatchObject({ kind: "interpolation", sameSide: 0 });
    expect(error(found.point, 7)).toBeLessThan(0.5);
  });

  it("uses the line with the most known numbers, when the ways of the street make two lines", () => {
    const far = feature("way/9", { type: "LineString", coordinates: [position(5000, 0), position(6000, 0)] }, { highway: "residential", name: "Elm Street" });
    const found = locateAddress({ address: { number: "31", street: "Elm Street" }, addresses: [...houses(range(20, 40).filter((n) => n !== 31)), houseFeature(1)], streets: [far, ...elmWays] }) as AddressInterpolation;
    expect(found).toMatchObject({ kind: "interpolation", ways: 4, chains: 2 });
    expect(error(found.point, 31)).toBeLessThan(0.5);
  });

  it("finds the point of each removed number of a seeded draw within 0.5 m on a regular street", () => {
    let state = 2024;
    const next = (): number => {
      state = (state * 48271) % 2147483647;
      return state;
    };
    for (let run = 0; run < 40; run++) {
      const numbers = range(1, 120).filter(() => next() % 3 !== 0);
      const target = numbers.splice(next() % numbers.length, 1)[0] as number;
      const found = locateAddress({ address: { number: String(target), street: "Elm Street" }, addresses: houses(numbers), streets: elmWays });
      expect(found.kind, `run ${run}`).toBe("interpolation");
      expect(found.kind === "interpolation" && error(found.point, target), `run ${run}`).toBeLessThan(0.5);
    }
  });
});

describe("locateAddress: a street whose name is a letter", () => {
  it("gives no point of East Street for an address on E Street", () => {
    const addresses = [houseFeature(12, "East Street")];
    expect(locateAddress({ address: { number: "12", street: "E Street" }, addresses })).toEqual({ kind: "none", reason: "no-street-line" });
    expect(locateAddress({ address: { number: "12", street: "East St" }, addresses })).toMatchObject({ kind: "match", ids: ["node/12"] });
  });
});

describe("locateAddress: the house numbers of Queens", () => {
  /** House `h` of the block `b`: a block is 500 m long and starts at cross street `b`, and the houses are 5 m apart. */
  const place = (block: number, h: number): { x: number; y: number } => ({ x: 20 + 500 * (block - 79) + 5 * h, y: h % 2 === 0 ? 12 : -12 });
  const text = (block: number, h: number): string => `${block}-${String(h).padStart(2, "0")}`;
  const queens = (block: number, h: number): OsmFeature => {
    const { x, y } = place(block, h);
    return feature(`node/${text(block, h)}`, { type: "Point", coordinates: position(x, y) }, { "addr:housenumber": text(block, h), "addr:street": "Elm Street" });
  };
  const locate = (number: string, addresses: readonly OsmFeature[]) => locateAddress({ address: { number, street: "Elm Street" }, addresses: [...addresses], streets: elmWays });

  it("puts a house between the two houses of its own block, on its own side", () => {
    for (const house of [41, 40, 7]) {
      const near = house % 2 === 0 ? [2, 98] : [1, 99];
      const found = locate(text(79, house), [...near.map((h) => queens(79, h)), queens(79, 30), queens(79, 31), queens(80, 1), queens(80, 2)]) as AddressInterpolation;
      expect(found).toMatchObject({ kind: "interpolation", bracketed: true, numbers: 6, sameSide: 4 });
      const { x, y } = place(79, house);
      expect(distanceMeters(found.point, at(x, y))).toBeLessThan(0.5);
    }
  });

  it("finds a house from two known houses of one block", () => {
    const found = locate("79-51", [queens(79, 1), queens(79, 99)]) as AddressInterpolation;
    expect(found).toMatchObject({ kind: "interpolation", bracketed: true, numbers: 2 });
    expect(distanceMeters(found.point, at(place(79, 51).x, -12))).toBeLessThan(0.5);
  });

  it("gives different points to different houses, also for a house with three digits", () => {
    const known = [queens(79, 1), queens(79, 99), queens(80, 1), queens(80, 99)];
    const points = ["79-11", "79-51", "80-11", "79-100"].map((number) => JSON.stringify((locate(number, known) as AddressInterpolation).point));
    expect(new Set(points).size).toBe(4);
  });

  it("gives no point to a plain number on a street with the form of Queens", () => {
    expect(locate("40", [queens(79, 1), queens(79, 99), queens(80, 1)])).toEqual({ kind: "none", reason: "no-number" });
  });

  it("reads a number with a hyphen on a street of plain numbers as a range", () => {
    const row = (from: number): OsmFeature => ({ ...houseFeature(from), properties: { "addr:housenumber": `${from}-${from + 2}`, "addr:street": "Elm Street" } });
    for (const number of ["25", "25-27"]) {
      const found = locate(number, [row(11), houseFeature(20), houseFeature(21), row(31), row(41)]) as AddressInterpolation;
      expect(found).toMatchObject({ kind: "interpolation", numbers: 5, bracketed: true });
      expect(error(found.point, 25)).toBeLessThan(0.5);
    }
  });
});

describe("locateAddress: a street with ranges", () => {
  /** The building of the house `n`, with the text of its range. */
  const building = (n: number, text: string): OsmFeature => ({ ...houseFeature(n), properties: { "addr:housenumber": text, "addr:street": "Elm Street" } });
  const locate = (number: string, addresses: readonly OsmFeature[]) => locateAddress({ address: { number, street: "Elm Street" }, addresses: [...addresses], streets: elmWays });

  it("reads a range with a short end as a range", () => {
    const known = [building(121, "121-23"), building(125, "125-27"), houseFeature(131)];
    const found = locate("129", known) as AddressInterpolation;
    expect(found).toMatchObject({ kind: "interpolation", bracketed: true, numbers: 3 });
    expect(error(found.point, 129)).toBeLessThan(0.5);
  });

  it("reads two ranges with one start as ranges", () => {
    const known = [building(5, "5-7"), building(5, "5-9"), building(13, "13-15"), houseFeature(21)];
    const found = locate("17", known) as AddressInterpolation;
    expect(found).toMatchObject({ kind: "interpolation", bracketed: true, numbers: 3 });
    expect(error(found.point, 17)).toBeLessThan(0.5);
  });

  it("reads blocks and houses with no zero and no house below its block", () => {
    const blocks = ["5-11", "5-13", "5-15", "6-11", "6-13"];
    for (const texts of [blocks.slice(0, 3), [...blocks.slice(0, 2), ...blocks.slice(3)]]) {
      const known = texts.map((text, index) => building(2 * index + 1, text));
      expect(locate("5", known)).toEqual({ kind: "none", reason: "no-number" });
    }
  });
});

describe("locateAddress: no point", () => {
  it("gives the reason when the data gives no point", () => {
    expect(locateAddress({ address: { number: "24", street: "Elm Street" }, addresses: houses([2, 4]) })).toEqual({ kind: "none", reason: "no-street-line" });
    expect(locateAddress({ address: { number: "24", street: "Elm Street" }, addresses: houses([2, 2]), streets: elmWays })).toEqual({ kind: "none", reason: "too-few-numbers" });
    expect(locateAddress({ address: { number: "24", street: "Pine Lane" }, addresses: houses([2, 4]), streets: elmWays })).toEqual({ kind: "none", reason: "no-street-line" });
    expect(locateAddress({ address: { number: "A", street: "Elm Street" }, addresses: houses([2, 4]), streets: elmWays })).toEqual({ kind: "none", reason: "no-number" });
    expect(locateAddress({ address: { number: " ", street: "Elm Street" }, addresses: houses([2, 4]), streets: elmWays })).toEqual({ kind: "none", reason: "no-number" });
  });
});
