import { distanceMeters, type Geometry, type LatLon } from "@mark1russell7/geo";
import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { STREET_WORDS, houseNumbers, locateAddress, normalizeStreet, parseStreetAddress, townBox, townBoxes, type AddressInterpolation } from "./address.js";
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

describe("the parts of a street line", () => {
  it("reads a fraction after the number and a unit at the end", () => {
    expect(parseStreetAddress("12 1/2 Elm Street")).toEqual({ number: "12 1/2", street: "Elm Street" });
    expect(parseStreetAddress("12 Elm Street, Apt 4B")).toEqual({ number: "12", street: "Elm Street", unit: "Apt 4B" });
    expect(parseStreetAddress("12 Elm Street Suite 200")).toEqual({ number: "12", street: "Elm Street", unit: "Suite 200" });
    expect(parseStreetAddress("12 Elm Street #5")).toEqual({ number: "12", street: "Elm Street", unit: "#5" });
  });

  it("keeps a street name that ends with a number, a letter or a word of a unit", () => {
    for (const street of ["Highway 61", "Avenue B", "Unit Road", "State Route 9", "Apt"]) expect(parseStreetAddress(`12 ${street}`)).toEqual({ number: "12", street });
  });

  it("gives each form of each street word its key, and no form has two keys", () => {
    const seen = new Map<string, string>();
    for (const [key, forms] of Object.entries(STREET_WORDS)) {
      for (const form of [key, ...forms]) {
        expect(normalizeStreet(form), form).toBe(key);
        expect(seen.get(form) ?? key, form).toBe(key);
        seen.set(form, key);
      }
    }
  });

  it("gives the same form for a form, for more spaces, for another case and for a hyphen", () => {
    const word = fc.constantFrom(...Object.entries(STREET_WORDS).flatMap(([key, forms]) => [key, ...forms]), "Elm", "Müller", "O'Hara", "42nd", "Martin");
    fc.assert(
      fc.property(fc.array(word, { minLength: 1, maxLength: 5 }), fc.constantFrom(" ", "  ", "-", "\t"), (words, gap) => {
        const form = normalizeStreet(words.join(" "));
        expect(normalizeStreet(form)).toBe(form);
        expect(normalizeStreet(words.join(gap).toUpperCase())).toBe(form);
      }),
      { numRuns: 300, seed: seedOf("geo-normalize-street") }
    );
  });

  it("gives back the number, the street and the unit that make a line", () => {
    const number = fc.tuple(fc.integer({ min: 1, max: 99_999 }), fc.constantFrom("", "A", "b", "-01", " 1/2")).map(([value, end]) => `${value}${end}`);
    const street = fc.array(fc.constantFrom("Elm", "Saint", "Main", "North", "Street", "Plaza"), { minLength: 1, maxLength: 4 }).map((words) => words.join(" "));
    const unit = fc.option(fc.constantFrom("Apt 4B", "Unit 12", "Suite A", "#5", "ste. 9"), { nil: undefined });
    fc.assert(
      fc.property(number, street, unit, fc.constantFrom(" ", ", ", "  "), (house, name, room, gap) => {
        const line = [`${house}${gap}${name}`, ...(room === undefined ? [] : [room])].join(gap);
        expect(parseStreetAddress(line)).toEqual({ number: house, street: name, ...(room === undefined ? {} : { unit: room }) });
      }),
      { numRuns: 300, seed: seedOf("geo-parse-street-address") }
    );
  });

  it("uses a form with an accent in the table of the caller", () => {
    expect(normalizeStreet("Música Calle", { mus: ["Música"] })).toBe("mus calle");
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

  it("matches a postal code with four more digits and a boundary with a list of codes", () => {
    const listed = [feature("relation/5", square(1, 1, 0.25), { boundary: "postal_code", postal_code: "00007;00008" })];
    expect(townBox(listed, { postcode: "00008-1234" })).toEqual({ west: 1, south: 1, east: 1.25, north: 1.25 });
    expect(townBox(boundaries, { postcode: " 00001-0002 " })).toEqual({ west: 0.125, south: 0.125, east: 0.375, north: 0.375 });
  });

  it("townBoxes gives one box for each town with the name, and one box for the boundaries that touch", () => {
    const again = feature("relation/6", square(8, 8, 0.25), { boundary: "administrative", name: "City of Exampleton" });
    const beside = feature("relation/7", square(8.25, 8, 0.25), { boundary: "administrative", name: "Exampleton" });
    expect(townBoxes([...boundaries, again, beside], { name: "Exampleton" })).toEqual([{ west: 0, south: 0, east: 0.25, north: 0.25 }, { west: 8, south: 8, east: 8.5, north: 8.25 }]);
    expect(townBoxes(boundaries, { name: "Testville" })).toEqual([]);
  });

  it("gives undefined when no boundary matches", () => {
    expect(townBox(boundaries, { name: " ", postcode: "" })).toBeUndefined();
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

  it("tells if the elements agree with the area", () => {
    const areaOf = (addresses: OsmFeature[], area: { postcode?: string; town?: string }) => {
      const found = locateAddress({ address, addresses, area });
      return found.kind === "match" ? found.area : found;
    };
    expect(areaOf([near, far, tagged], { postcode: "00001" })).toBe("agrees");
    expect(areaOf([tagged], { postcode: "00001-1234" })).toBe("agrees");
    expect(areaOf([near, far], { postcode: "00001" })).toBe("unknown");
    expect(areaOf([far], { postcode: "00001" })).toBe("against");
    expect(locateAddress({ address, addresses: [near, far] })).not.toHaveProperty("area");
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

  it("gives the distance past the end of the line for a number that is not on the street", () => {
    const addresses = houses(range(2, 60));
    const near = locateAddress({ address: { number: "80", street: "Elm Street" }, addresses, streets: elmWays }) as AddressInterpolation;
    expect(near).not.toHaveProperty("beyondMeters");
    const past = locateAddress({ address: { number: "9000", street: "Elm Street" }, addresses, streets: elmWays }) as AddressInterpolation;
    // House n is at 10 + 8 n metres, and the street is 1100 m long
    expect(past.beyondMeters).toBeCloseTo(10 + 8 * 9000 - 1100, -1);
  });

  it("gives no interpolation for a number with more digits than a house number has", () => {
    const found = locateAddress({ address: { number: "99999999999999999999999", street: "Elm Street" }, addresses: houses(range(2, 60)), streets: elmWays });
    expect(found).toEqual({ kind: "none", reason: "no-number" });
  });

  it("estimates the error on at most 200 elements, so 5 000 known numbers stay fast", () => {
    const found = locateAddress({ address: { number: "101", street: "Elm Street" }, addresses: houses(Array.from({ length: 5_000 }, () => 100).concat(range(1, 100))), streets: elmWays }) as AddressInterpolation;
    expect(found.kind).toBe("interpolation");
    expect(found.errorMeters).toBeDefined();
  });

  it("reads a range of an element, and keeps a hyphen of Queens as one number", () => {
    const shop = feature("way/50", { type: "Point", coordinates: position(0, 12) }, { "addr:housenumber": "10-14", "addr:street": "Elm Street" });
    const find = (number: string, addresses: OsmFeature[]) => locateAddress({ address: { number, street: "Elm Street" }, addresses });
    expect(find("12", [shop, houseFeature(20), houseFeature(22)])).toMatchObject({ kind: "match", ids: ["way/50"] });
    expect(find("11", [shop, houseFeature(20), houseFeature(22)]).kind).toBe("none");
    // The element with the number itself comes before the element with the range
    expect(find("12", [shop, houseFeature(12), houseFeature(22)])).toMatchObject({ kind: "match", ids: [houseFeature(12).id] });
    const queens = ["79-01", "79-05", "79-09"].map((number, index) => feature(`way/${index}`, { type: "Point", coordinates: position(index * 20, 12) }, { "addr:housenumber": number, "addr:street": "Elm Street" }));
    expect(find("79-05", queens)).toMatchObject({ kind: "match", ids: ["way/1"] });
    expect(find("80", queens).kind).toBe("none");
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

describe("locateAddress: no point", () => {
  it("finds no element for an address with no street name, and no boundary with an empty name", () => {
    const unnamed = feature("way/60", { type: "Point", coordinates: position(0, 0) }, { "addr:housenumber": "24" });
    expect(locateAddress({ address: { number: "24", street: " . " }, addresses: [unnamed], streets: elmWays })).toEqual({ kind: "none", reason: "no-street-line" });
  });

  it("gives the reason when the data gives no point", () => {
    expect(locateAddress({ address: { number: "24", street: "Elm Street" }, addresses: houses([2, 4]) })).toEqual({ kind: "none", reason: "no-street-line" });
    expect(locateAddress({ address: { number: "24", street: "Elm Street" }, addresses: houses([2, 2]), streets: elmWays })).toEqual({ kind: "none", reason: "too-few-numbers" });
    expect(locateAddress({ address: { number: "24", street: "Pine Lane" }, addresses: houses([2, 4]), streets: elmWays })).toEqual({ kind: "none", reason: "no-street-line" });
    expect(locateAddress({ address: { number: "A", street: "Elm Street" }, addresses: houses([2, 4]), streets: elmWays })).toEqual({ kind: "none", reason: "no-number" });
    expect(locateAddress({ address: { number: " ", street: "Elm Street" }, addresses: houses([2, 4]), streets: elmWays })).toEqual({ kind: "none", reason: "no-number" });
  });
});
