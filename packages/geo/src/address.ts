/**
 * The point of a street address from the map data of OpenStreetMap, with no request to a geocoder.
 * The caller fetches the boundaries, the address elements and the street lines of a box, for example with `osmFeatures`.
 * Then these functions find the point on the computer of the caller. Thus the address does not go to a server.
 * The functions are pure and use no network, so a browser bundle can use them.
 */
import { bboxCenter, bboxIntersects, bboxOfGeoJson, distanceMeters, joinLines, lineReference, parseGeometry, type BBox, type Geometry, type LatLon, type LineReference, type Position } from "@mark1russell7/geo";
import { azimuthalEquidistant, type PlanePoint } from "@mark1russell7/geo/projection";
import { leastSquares, median } from "@mark1russell7/rigor-statistics";
import { zip5 } from "./zcta.js";

/**
 * A feature of the map data, as the function `osmFeatures` or the procedure `geo.osmFeatures` gives it.
 * The functions read only the string tags, and skip a feature with no correct GeoJSON geometry.
 */
export interface MapFeature {
  readonly id?: string | number | undefined;
  readonly geometry?: unknown;
  readonly properties: Readonly<Record<string, unknown>> | null;
}

/** This function gives the value of a tag of a feature, or an empty string when the tag is not a string. */
function tagOf(feature: MapFeature, key: string): string {
  const value = feature.properties?.[key];
  return typeof value === "string" ? value : "";
}

/** This function gives the geometry of a feature, or `undefined` when it is not a correct GeoJSON geometry. */
function geometryOf(feature: MapFeature): Geometry | undefined {
  if (feature.geometry === undefined || feature.geometry === null) return undefined;
  const parsed = parseGeometry(feature.geometry);
  return parsed.tag === "ok" ? parsed.value : undefined;
}

/** A table of street words: each key is a short form, and its list has the other forms with the same meaning. */
export type StreetWords = Readonly<Record<string, readonly string[]>>;

/**
 * The words of the street names of the United States with the same meaning. `normalizeStreet` writes each form as its key.
 * A caller with street names of a different country gives its own table.
 */
export const STREET_WORDS: StreetWords = Object.freeze({
  st: ["street", "saint"],
  ave: ["avenue", "av"],
  rd: ["road"],
  dr: ["drive"],
  ln: ["lane"],
  blvd: ["boulevard"],
  pl: ["place"],
  ter: ["terrace"],
  ct: ["court"],
  cir: ["circle"],
  pkwy: ["parkway"],
  hwy: ["highway"],
  sq: ["square"],
  mt: ["mount"],
  n: ["north"],
  s: ["south"],
  e: ["east"],
  w: ["west"],
});

const shortForms = new WeakMap<StreetWords, ReadonlyMap<string, string>>();

/**
 * This function gives the words of a name in lower case, with no accents, points, commas or apostrophes. A hyphen divides
 * two words as a space does: a map has "Martin-Luther-King Street" and "Martin Luther King Street".
 */
function plainWords(name: string): string[] {
  return name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[.,'’]/g, "")
    .split(/[\s\p{Pd}]+/u)
    .filter((word) => word !== "");
}

/** This function gives the map from each form of a table to its key. Each form has the same steps as a name, so a form with an accent matches. */
function shortFormsOf(words: StreetWords): ReadonlyMap<string, string> {
  const known = shortForms.get(words);
  if (known !== undefined) return known;
  const forms = new Map<string, string>();
  for (const [key, others] of Object.entries(words)) for (const form of [key, ...others]) forms.set(plainWords(form).join(" "), key);
  shortForms.set(words, forms);
  return forms;
}

/**
 * This function gives the form of a street name that `locateAddress` compares. The form has lower case, and no accents,
 * points, commas or apostrophes. A hyphen is a space. Each whole word of `words` becomes its key. Thus "St. Mark's Avenue" and "Saint Marks Ave" give the same form.
 */
export function normalizeStreet(name: string, words: StreetWords = STREET_WORDS): string {
  const forms = shortFormsOf(words);
  return plainWords(name)
    .map((word) => forms.get(word) ?? word)
    .join(" ");
}

/** A street address: the house number and the name of the street. */
export interface StreetAddress {
  readonly number: string;
  readonly street: string;
  /** The unit in the building with its word, for example `Apt 4B` or `#5`. It is absent when the text has none. */
  readonly unit?: string | undefined;
}

/** The options of `parseStreetAddress`. */
export interface ParseStreetAddressOptions {
  /** The place of the house number in the text. The default is `number-first`, as in "12 Elm Street". */
  readonly order?: "number-first" | "number-last" | undefined;
  /**
   * When `true`, the function reads a number word as a house number: "One Main Plaza" gives `1`. The words are `zero` to `twenty`.
   * The default is `false`, because a street name can start with a number word: "Two Rivers Road" has no house number.
   */
  readonly numberWords?: boolean | undefined;
}

/**
 * This function divides the street line of an address into the house number and the street name.
 * A number is digits with one letter or no letter, for example `12` or `12B`.
 * A number can also have two such parts with a hyphen: `79-01` is the form of Queens, New York. A text with no number gives `undefined`.
 * With the number first, the function also reads a fraction after the number (`12 1/2`) and a unit at the end (`Apt 4B`, `Suite 200`, `#5`).
 */
export function parseStreetAddress(text: string, options: ParseStreetAddressOptions = {}): StreetAddress | undefined {
  // The function cuts the text with index loops, not with a regular expression: the time is linear in each text.
  const line = trimSeparators(text);
  let cut: number;
  let number: string;
  let street: string;
  if (options.order === "number-last") {
    cut = line.length;
    while (cut > 0 && !isSeparator(line[cut - 1])) cut -= 1;
    number = line.slice(cut);
    street = trimSeparators(line.slice(0, cut));
  } else {
    cut = 0;
    while (cut < line.length && !isSeparator(line[cut])) cut += 1;
    number = line.slice(0, cut);
    street = trimSeparators(line.slice(cut));
  }
  if (street === "") return undefined;
  if (HOUSE_NUMBER.test(number)) return options.order === "number-last" ? { number, street } : withUnit(withFraction(number, street));
  const word = options.numberWords === true ? NUMBER_WORDS.indexOf(number.toLowerCase()) : -1;
  return word >= 0 ? { number: String(word), street } : undefined;
}

/** The words before the value of a unit. */
const UNIT_WORDS: ReadonlySet<string> = new Set(["apt", "apartment", "unit", "suite", "ste", "#"]);

/** The value of a unit: one letter, or a text with a digit, for example `4B`. A word with no digit is a part of the street name. */
const UNIT_VALUE = /^#?(?:[a-z]|[a-z-]{0,3}\d[a-z\d-]{0,8})$/i;

/** This function moves a fraction at the start of the street name to the house number: `12` and `1/2 Elm Street` give `12 1/2`. */
function withFraction(number: string, street: string): StreetAddress {
  let end = 0;
  while (end < street.length && !isSeparator(street[end])) end += 1;
  const rest = trimSeparators(street.slice(end));
  const fraction = street.slice(0, end);
  return rest !== "" && /^\d{1,2}\/\d{1,2}$/.test(fraction) ? { number: `${number} ${fraction}`, street: rest } : { number, street };
}

/** This function moves a unit at the end of the street name to the field `unit`. */
function withUnit({ number, street }: StreetAddress): StreetAddress {
  let last = street.length;
  while (last > 0 && !isSeparator(street[last - 1])) last -= 1;
  const value = street.slice(last);
  if (!UNIT_VALUE.test(value)) return { number, street };
  let cut = last;
  if (!value.startsWith("#")) {
    let end = last;
    while (end > 0 && isSeparator(street[end - 1])) end -= 1;
    cut = end;
    while (cut > 0 && !isSeparator(street[cut - 1])) cut -= 1;
    if (!UNIT_WORDS.has(street.slice(cut, end).toLowerCase().replace(/\.$/, ""))) return { number, street };
  }
  const name = trimSeparators(street.slice(0, cut));
  return name === "" ? { number, street } : { number, street: name, unit: street.slice(cut) };
}

/** A house number of a street line: digits with one letter or no letter, and a second such part after a hyphen. */
const HOUSE_NUMBER = /^\d+[a-z]?(?:-\d+[a-z]?)?$/i;

/** The number words that the option `numberWords` reads. The index of a word is its value. */
const NUMBER_WORDS: readonly string[] = [
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty",
];

/** This function gives `true` for a character that divides the parts of a street line: a space or a comma. */
function isSeparator(char: string | undefined): boolean {
  return char !== undefined && (char === "," || char.trim() === "");
}

/** This function gives the text with no spaces and no commas at its start and at its end. */
function trimSeparators(text: string): string {
  let start = 0;
  let end = text.length;
  while (start < end && isSeparator(text[start])) start += 1;
  while (end > start && isSeparator(text[end - 1])) end -= 1;
  return text.slice(start, end);
}

/**
 * This function gives the house numbers of the tag `addr:housenumber` of OpenStreetMap, in lower case with no spaces.
 * A value with a list, for example `12;14`, gives each number of the list. A fraction keeps one space before it: `12 1/2`.
 */
export function houseNumbers(value: string): string[] {
  return value
    .split(/[;,]/)
    .map((part) => part.trim().replace(/\s+(?!\d+\/\d)/g, "").replace(/\s+/g, " ").toLowerCase())
    .filter((part) => part !== "");
}

/** The town of `townBox`: its name, its postal code, or both. */
export interface TownQuery {
  readonly name?: string | undefined;
  readonly postcode?: string | undefined;
}

/**
 * This function gives the box of the boundaries of a town. The boundaries are the administrative boundaries with its name,
 * and the areas with its postal code. A name match ignores the case and the first words "Town of", "City of" and similar words.
 * No match gives `undefined`. The box does not cross the line of longitude 180.
 *
 * Two towns with the same name give one box that has the two. `townBoxes` gives one box for each of them.
 */
export function townBox(boundaries: readonly MapFeature[], town: TownQuery): BBox | undefined {
  const [first, ...others] = boundaryBoxes(boundaries, town);
  return first === undefined ? undefined : others.reduce(boxOfTwo, first);
}

/**
 * This function gives the boxes of the towns that a query finds: the boundaries of `townBox`, with one box for the boundaries
 * that touch or overlap. More than one box is more than one town with the name, for example in two counties. No match gives an empty list.
 */
export function townBoxes(boundaries: readonly MapFeature[], town: TownQuery): BBox[] {
  let apart: BBox[] = [];
  for (const box of boundaryBoxes(boundaries, town)) {
    // The box of a group grows, so it can touch a box that it did not touch before
    let grown = box;
    for (let touching = apart.filter((other) => bboxIntersects(grown, other)); touching.length > 0; touching = apart.filter((other) => bboxIntersects(grown, other))) {
      apart = apart.filter((other) => !touching.includes(other));
      grown = touching.reduce(boxOfTwo, grown);
    }
    apart.push(grown);
  }
  return apart;
}

/** This function gives the box that has two boxes. */
function boxOfTwo(a: BBox, b: BBox): BBox {
  return { west: Math.min(a.west, b.west), south: Math.min(a.south, b.south), east: Math.max(a.east, b.east), north: Math.max(a.north, b.north) };
}

/** This function gives the box of each boundary of a town. A boundary can have a list of postal codes, for example `12345;12346`. */
function boundaryBoxes(boundaries: readonly MapFeature[], town: TownQuery): BBox[] {
  // An empty name or postal code is no query: else it matches each boundary with no name
  const name = townName(town.name ?? "") || undefined;
  const postcode = postcodeKey(town.postcode ?? "") || undefined;
  return boundaries
    .filter(
      (feature) =>
        (name !== undefined && tagOf(feature, "boundary") === "administrative" && townName(tagOf(feature, "name")) === name) ||
        (postcode !== undefined && tagOf(feature, "postal_code").split(";").some((code) => postcodeKey(code) === postcode)),
    )
    .map((feature) => {
      const geometry = geometryOf(feature);
      return geometry === undefined ? undefined : bboxOfGeoJson(geometry);
    })
    .filter((box): box is BBox => box !== undefined);
}

/** This function gives the form of a postal code that the functions compare. A US ZIP code has its first 5 digits: `12345-6789` is in `12345`. */
function postcodeKey(code: string): string {
  return zip5(code) ?? code.trim().toUpperCase();
}

/** This function gives the form of a town name that `townBox` compares. */
function townName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/^(?:[a-z]+\/)?(?:city|town|village|borough|township|municipality) of\s+/, "");
}

/** The input of `locateAddress`. */
export interface LocateAddressInput {
  readonly address: StreetAddress;
  /** The address elements of the area: the features with the tags `addr:housenumber` and `addr:street`. */
  readonly addresses: readonly MapFeature[];
  /** The roads of the area: the features with the tags `highway` and `name`. Only an interpolation uses them. */
  readonly streets?: readonly MapFeature[] | undefined;
  /** The table of street words. The default is `STREET_WORDS`. */
  readonly words?: StreetWords | undefined;
  /** The town and the postal code of the address. Only a choice between elements with the same number in different towns uses them. */
  readonly area?: AddressArea | undefined;
}

/**
 * The town and the postal code of an address. Two towns of a search box can have the same street and the same number.
 * The tags `addr:postcode` and `addr:city` of an element tell which town it is in.
 */
export interface AddressArea {
  readonly postcode?: string | undefined;
  readonly town?: string | undefined;
}

/** An address element of the map has the number of the address. */
export interface AddressMatch {
  readonly kind: "match";
  /** The center of the box of the first element. */
  readonly point: LatLon;
  /** The ids of the elements with the number, for example `way/123`. An element with no id gives no id. */
  readonly ids: readonly string[];
  /** The largest distance from `point` to the center of another element with the number, in metres. */
  readonly spreadMeters: number;
  /**
   * The relation of the elements to the area of the address. It is absent when the address has no area.
   * - `agrees`: the postal code or the town of the elements is the same.
   * - `unknown`: the elements have neither tag.
   * - `against`: each element with the number has a different postal code or town, so the point is possibly in another town.
   */
  readonly area?: "agrees" | "unknown" | "against" | undefined;
}

/** The map has no element with the number, so the point is an interpolation along the street line. */
export interface AddressInterpolation {
  readonly kind: "interpolation";
  readonly point: LatLon;
  /** The number of ways with the street name. */
  readonly ways: number;
  /** The number of lines that the ways make when they join at their ends. */
  readonly chains: number;
  /** The length of the line of the interpolation, in metres. */
  readonly lineMeters: number;
  /** The number of different house numbers on the line of the interpolation. */
  readonly numbers: number;
  /** The number of known numbers with the parity of the number. They give the side of the street. */
  readonly sameSide: number;
  /**
   * This value is `true` when a lower and a higher number of the same parity are known, or when an element has the value of
   * the number, for example `12a` for the number 12. It is `false` when the place comes from the fit of all numbers.
   */
  readonly bracketed: boolean;
  /**
   * The distance from the end of the line to the place that the fit gives, in metres, when that place is past the end. Then `point` is at the
   * end of the line, and a large value tells that the number is possibly not on this street. It is absent for a place on the line.
   */
  readonly beyondMeters?: number | undefined;
  /**
   * The error of the method on the known numbers, in metres. The method removes each known element in turn, and finds its point from the others.
   * On a line with more than 200 known elements, it does this for 200 of them, at equal steps in the sequence of the elements.
   * This value is `undefined` when no element has another element to find its point from.
   */
  readonly errorMeters?: { readonly median: number; readonly max: number } | undefined;
}

/** The map data does not give a point for the address. */
export interface AddressMiss {
  readonly kind: "none";
  /** The reason: the address has no number, the street has no line, or the line has fewer than 2 known numbers. */
  readonly reason: "no-number" | "no-street-line" | "too-few-numbers";
}

/** The point of an address from the map data, or the reason that the data gives no point. */
export type AddressPoint = AddressMatch | AddressInterpolation | AddressMiss;

/** The most elements that the error estimate removes in turn. Each of them costs one pass over all the known numbers. */
const MAX_ERROR_SAMPLE = 200;

/** A known house number on a street line. */
interface Known {
  /** The index of the element in the elements of the street. */
  readonly element: number;
  readonly number: number;
  /** The center of the element on the plane of the street. */
  readonly at: PlanePoint;
  readonly along: number;
  readonly side: -1 | 0 | 1;
  readonly distance: number;
}

/**
 * This function keeps the elements with the number that agree best with the area of the address.
 * - An element agrees when its tag `addr:postcode` or `addr:city` is the same as the area.
 * - An element with a different tag is against the area. An element with neither tag is neutral.
 * - The function keeps the elements that agree. With none, it keeps the neutral elements. With none, it keeps all elements.
 * It gives the kept elements with their relation to the area.
 */
function inArea<T extends { readonly postcode: string | undefined; readonly town: string | undefined }>(hits: readonly T[], area: AddressArea | undefined): { readonly hits: readonly T[]; readonly area?: AddressMatch["area"] } {
  if (area === undefined) return { hits };
  const town = area.town === undefined ? undefined : townName(area.town);
  const fit = (hit: T): number => {
    const postcode = area.postcode === undefined || hit.postcode === undefined ? 0 : postcodeKey(hit.postcode) === postcodeKey(area.postcode) ? 1 : -1;
    const city = town === undefined || hit.town === undefined ? 0 : townName(hit.town) === town ? 1 : -1;
    return postcode < 0 || city < 0 ? -1 : Math.max(postcode, city);
  };
  for (const [level, relation] of [[1, "agrees"], [0, "unknown"]] as const) {
    const kept = hits.filter((hit) => fit(hit) === level);
    if (kept.length > 0) return { hits: kept, area: relation };
  }
  return { hits, area: "against" };
}

/** The largest difference between the first and the last number of a range. A larger one is possibly not a range. */
const MAX_RANGE_SPAN = 20;

/**
 * This function gives the numbers of a range, for example 10, 12 and 14 for `10-14`. The two ends have the same parity: a building is on one side
 * of the street. A text that is not such a range gives an empty list.
 */
function numbersOfRange(text: string): string[] {
  const [, from, to] = /^(\d{1,6})-(\d{1,6})$/.exec(text) ?? [];
  const [first, last] = [Number(from), Number(to)];
  const isRange = last > first && last - first <= MAX_RANGE_SPAN && (last - first) % 2 === 0;
  return isRange ? Array.from({ length: (last - first) / 2 + 1 }, (_, step) => String(first + 2 * step)) : [];
}

/**
 * This function tells if a hyphen in the numbers of a street makes a range. It does when more numbers have no hyphen. On a
 * street of Queens, New York, almost each number has one, and `79-01` is one house.
 */
function hasRanges(numbers: readonly string[]): boolean {
  const hyphens = numbers.filter((number) => number.includes("-")).length;
  return hyphens > 0 && numbers.length - hyphens > hyphens;
}

/**
 * This function gives the point of a street address from the address elements and the roads of the map.
 * An element with the street and the number gives the point. An element with a range, for example `10-14`, has each second number of it.
 * With no such element, the function interpolates the number along the street line.
 *
 * - The interpolation joins the ways of the street into lines with `joinLines`. It uses the line with the most known numbers.
 * - The numbers of the same parity give the side of the street and the distance from the line.
 * - A lower and a higher number of the same parity give the distance along the line. Else a straight-line fit of all numbers gives it.
 * - All measures are on one `azimuthalEquidistant` plane at the center of the box of the street.
 */
export function locateAddress(input: LocateAddressInput): AddressPoint {
  const words = input.words ?? STREET_WORDS;
  const street = normalizeStreet(input.address.street, words);
  const number = houseNumbers(input.address.number)[0];
  if (number === undefined) return { kind: "none", reason: "no-number" };
  // An element with no street has an empty name too, and it is on no known street
  if (street === "") return { kind: "none", reason: "no-street-line" };
  const onStreet = input.addresses
    .filter((feature) => normalizeStreet(tagOf(feature, "addr:street"), words) === street)
    .flatMap((feature) => {
      const center = centerOf(feature);
      return center === undefined ? [] : [{ id: feature.id, center, numbers: houseNumbers(tagOf(feature, "addr:housenumber")), postcode: tagOf(feature, "addr:postcode") || undefined, town: tagOf(feature, "addr:city") || undefined }];
    });
  const ranged = hasRanges(onStreet.flatMap((element) => element.numbers));
  const withRange = onStreet.map((element) => ({ ...element, range: ranged ? element.numbers.flatMap(numbersOfRange) : [] }));
  const kept = inArea(withRange.filter((element) => element.numbers.includes(number) || element.range.includes(number)), input.area);
  // An element with the number itself is nearer than an element with a range around it
  const exact = kept.hits.filter((element) => element.numbers.includes(number));
  const hits = exact.length > 0 ? exact : kept.hits;
  const first = hits[0];
  if (first !== undefined) {
    const spreadMeters = Math.max(0, ...hits.map((hit) => distanceMeters(first.center, hit.center)));
    const ids = hits.flatMap((hit) => (hit.id === undefined ? [] : [String(hit.id)]));
    return { kind: "match", point: first.center, ids, spreadMeters, ...(kept.area === undefined ? {} : { area: kept.area }) };
  }
  const target = numberValue(number);
  if (target === undefined) return { kind: "none", reason: "no-number" };
  const lines = (input.streets ?? []).filter((feature) => normalizeStreet(tagOf(feature, "name"), words) === street).flatMap((feature) => linesOf(geometryOf(feature)));
  const box = lines.length === 0 ? undefined : bboxOfGeoJson({ type: "MultiLineString", coordinates: lines });
  if (box === undefined) return { kind: "none", reason: "no-street-line" };
  const projection = azimuthalEquidistant(bboxCenter(box));
  const chains = joinLines(lines).map((line) => lineReference(line, { projection }));
  const points = withRange.flatMap((element, index) => {
    const at = projection.toPlane(element.center);
    return [...new Set([...element.numbers, ...element.range])].flatMap((text) => {
      const value = numberValue(text);
      return value === undefined ? [] : [{ element: index, number: value, center: element.center, at }];
    });
  });
  // Each known number votes for its nearest line. The line with the most votes wins, and a tie keeps the first line.
  const nearest = points.map((point) => nearestChain(chains, point.center));
  const votes = chains.map((_, index) => nearest.filter((chain) => chain === index).length);
  const chosen = votes.indexOf(Math.max(...votes));
  const chain = chains[chosen] as LineReference;
  const known: Known[] = points
    .filter((_, index) => nearest[index] === chosen)
    .map((point) => {
      const place = chain.nearest(point.center);
      return { element: point.element, number: point.number, at: point.at, along: place.alongMeters, side: place.side, distance: place.meters };
    });
  if (new Set(known.map((point) => point.number)).size < 2) return { kind: "none", reason: "too-few-numbers" };
  const estimate = estimateOn(chain, known, target);
  const elements = [...new Set(known.map((point) => point.element))];
  const sample = elements.length <= MAX_ERROR_SAMPLE ? elements : Array.from({ length: MAX_ERROR_SAMPLE }, (_, step) => elements[Math.floor((step * elements.length) / MAX_ERROR_SAMPLE)] as number);
  const errors = sample.flatMap((element) => {
    const others = known.filter((point) => point.element !== element);
    if (others.length === 0) return [];
    return known
      .filter((point) => point.element === element)
      .map((point) => {
        const found = projection.toPlane(estimateOn(chain, others, point.number).point);
        return Math.hypot(found.x - point.at.x, found.y - point.at.y);
      });
  });
  return {
    kind: "interpolation",
    point: estimate.point,
    ways: lines.length,
    chains: chains.length,
    lineMeters: chain.lengthMeters,
    numbers: new Set(known.map((point) => point.number)).size,
    sameSide: estimate.sameSide,
    bracketed: estimate.bracketed,
    ...(estimate.beyondMeters > 0 ? { beyondMeters: estimate.beyondMeters } : {}),
    errorMeters: errors.length === 0 ? undefined : { median: median(errors), max: Math.max(...errors) },
  };
}

/** This function gives the center of the box of the geometry of a feature, or `undefined` for a feature with no position. */
function centerOf(feature: MapFeature): LatLon | undefined {
  const geometry = geometryOf(feature);
  const box = geometry === undefined ? undefined : bboxOfGeoJson(geometry);
  return box === undefined ? undefined : bboxCenter(box);
}

/**
 * This function gives the lines of a geometry: one for a `LineString`, each part of a `MultiLineString`, and none for the other types.
 * It skips a line with fewer than 2 positions.
 */
function linesOf(geometry: Geometry | undefined): (readonly Position[])[] {
  if (geometry === undefined) return [];
  const lines = geometry.type === "LineString" ? [geometry.coordinates] : geometry.type === "MultiLineString" ? [...geometry.coordinates] : [];
  return lines.filter((line) => line.length >= 2);
}

/**
 * This function gives the value of the digits at the start of a house number. A number that starts with no digit, or that is
 * larger than an exact whole number, gives `undefined`: one such number in the map data makes the fit of the street not finite.
 */
function numberValue(text: string): number | undefined {
  const digits = /^\d+/.exec(text);
  const value = digits === null ? Number.NaN : Number.parseInt(digits[0], 10);
  return Number.isSafeInteger(value) ? value : undefined;
}

/** This function gives the index of the line nearest to a point. A tie keeps the first line. */
function nearestChain(chains: readonly LineReference[], point: LatLon): number {
  let best = 0;
  let distance = Number.POSITIVE_INFINITY;
  chains.forEach((chain, index) => {
    const meters = chain.nearest(point).meters;
    if (meters < distance) {
      best = index;
      distance = meters;
    }
  });
  return best;
}

/** This function gives the estimated point of a house number on a line, from the known numbers of the line. */
function estimateOn(chain: LineReference, known: readonly Known[], target: number): { point: LatLon; sameSide: number; bracketed: boolean; beyondMeters: number } {
  const parity = target % 2;
  const same = known.filter((point) => point.number % 2 === parity);
  const alongs = meanAlongs(same);
  const equal = alongs.get(target);
  const lower = Math.max(...[...alongs.keys()].filter((value) => value < target));
  const higher = Math.min(...[...alongs.keys()].filter((value) => value > target));
  let along: number;
  let bracketed = true;
  if (equal !== undefined) along = equal;
  else if (Number.isFinite(lower) && Number.isFinite(higher)) {
    const low = alongs.get(lower) as number;
    along = low + ((target - lower) / (higher - lower)) * ((alongs.get(higher) as number) - low);
  } else {
    along = fitAlong(known, target);
    bracketed = false;
  }
  // The numbers of the same parity give the side and the distance. With none, the side is opposite to the other numbers.
  const sides = same.length > 0 ? same : known;
  const sum = sides.reduce((total, point) => total + point.side, 0);
  const side = (same.length > 0 ? Math.sign(sum) : -Math.sign(sum)) || 1;
  const offset = median(sides.map((point) => point.distance));
  return { point: chain.pointAt(along, side * offset), sameSide: same.length, bracketed, beyondMeters: Math.max(0, -along, along - chain.lengthMeters) };
}

/** This function gives the mean distance along the line of each house number. */
function meanAlongs(known: readonly Known[]): Map<number, number> {
  const sums = new Map<number, { total: number; count: number }>();
  for (const point of known) {
    const sum = sums.get(point.number) ?? { total: 0, count: 0 };
    sums.set(point.number, { total: sum.total + point.along, count: sum.count + 1 });
  }
  return new Map([...sums].map(([value, sum]) => [value, sum.total / sum.count]));
}

/**
 * This function gives the distance along the line of a number from a straight-line fit of all known numbers.
 * The fit is `leastSquares` of `@mark1russell7/rigor-statistics`. A fit needs 3 known numbers and full rank.
 * Else the function uses the line through the lowest and the highest number. With one number, it gives its distance.
 */
function fitAlong(known: readonly Known[], target: number): number {
  if (known.length >= 3) {
    const [intercept, slope] = leastSquares(
      known.map((point) => [point.number]),
      known.map((point) => point.along),
    ).coefficients;
    if (intercept !== undefined && slope !== undefined && Number.isFinite(intercept) && Number.isFinite(slope)) return intercept + slope * target;
  }
  const alongs = meanAlongs(known);
  const lowest = Math.min(...alongs.keys());
  const highest = Math.max(...alongs.keys());
  const low = alongs.get(lowest) as number;
  if (highest === lowest) return low;
  return low + ((target - lowest) / (highest - lowest)) * ((alongs.get(highest) as number) - low);
}
