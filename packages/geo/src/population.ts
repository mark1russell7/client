/**
 * The people of each county of the United States, and of each public forecast zone of the National Weather Service.
 * The caller downloads the public files one time: the county totals of the Census Population Estimates, and the zone-county correlation file of the NWS.
 * Then these functions read the files, and give the people of a zone from the people of its counties.
 * A state that changed its counties (Connecticut in 2022) also needs the town totals and the county change crosswalk of the Census Bureau.
 * Then `oldCountyPeople` adds the people of the towns of each old county.
 * The functions are pure and use no network, so a browser bundle can use them.
 */
import { usState } from "@mark1russell7/geo";
import { parseCsv } from "@procedures/json/csv";

/** A source of a population table, with its license. Each row of a table names its source by `id`. */
export interface PopulationSource {
  readonly id: string;
  readonly title: string;
  readonly url: string;
  readonly by: string;
  readonly license: "us-public-domain";
  readonly terms: string;
}

/** The sources of the tables of this module, by id. */
export const POPULATION_SOURCES: Readonly<Record<PopulationSourceId, PopulationSource>> = {
  "census.pep-county": {
    id: "census.pep-county",
    title: "Annual Resident Population Estimates for Counties (co-est alldata), Population Estimates Program",
    url: "https://www2.census.gov/programs-surveys/popest/datasets/",
    by: "U.S. Census Bureau, Population Division",
    license: "us-public-domain",
    terms: "https://www.census.gov/about/policies/open-gov/open-data.html",
  },
  "census.pep-town": {
    id: "census.pep-town",
    title: "Annual Resident Population Estimates for Incorporated Places and Minor Civil Divisions (sub-est), Population Estimates Program",
    url: "https://www2.census.gov/programs-surveys/popest/datasets/",
    by: "U.S. Census Bureau, Population Division",
    license: "us-public-domain",
    terms: "https://www.census.gov/about/policies/open-gov/open-data.html",
  },
  "census.pep-pr": {
    id: "census.pep-pr",
    title: "Annual Estimates of the Resident Population by Age and Sex for Puerto Rico Municipios (cc-est agesex 72), Population Estimates Program",
    url: "https://www2.census.gov/programs-surveys/popest/datasets/",
    by: "U.S. Census Bureau, Population Division",
    license: "us-public-domain",
    terms: "https://www.census.gov/about/policies/open-gov/open-data.html",
  },
  "census.ct-crosswalk": {
    id: "census.ct-crosswalk",
    title: "Connecticut county to county subdivision crosswalk: the 8 old counties and the 9 planning regions (2022)",
    url: "https://www2.census.gov/geo/docs/reference/ct_change/",
    by: "U.S. Census Bureau, Geography Division",
    license: "us-public-domain",
    terms: "https://www.census.gov/about/policies/open-gov/open-data.html",
  },
  "census.island-areas-2020": {
    id: "census.island-areas-2020",
    title: "2020 Census of the Island Areas: Population and Housing Unit Counts, table 1 (population of each area, 2010 and 2020)",
    url: "https://www2.census.gov/programs-surveys/decennial/2020/data/island-areas/",
    by: "U.S. Census Bureau",
    license: "us-public-domain",
    terms: "https://www.census.gov/about/policies/open-gov/open-data.html",
  },
  "nws.zone-county": {
    id: "nws.zone-county",
    title: "Zone-County Correlation File of the public forecast zones",
    url: "https://www.weather.gov/gis/ZoneCounty",
    by: "National Weather Service",
    license: "us-public-domain",
    terms: "https://www.weather.gov/disclaimer",
  },
};

/** The id of a source of `POPULATION_SOURCES`. */
export type PopulationSourceId =
  | "census.pep-county"
  | "census.pep-town"
  | "census.pep-pr"
  | "census.ct-crosswalk"
  | "census.island-areas-2020"
  | "nws.zone-county";

/** The first vintage of the county totals at the URL of `countyEstimatesUrl`, and the last vintage of the same decade. */
export const COUNTY_ESTIMATE_VINTAGES = { first: 2021, last: 2029 } as const;

/**
 * This function gives the URL of the county totals of the Census Population Estimates for a vintage.
 * The file is CSV in Latin-1, approximately 2 MB. Decode it with `new TextDecoder("latin1")`, not as UTF-8.
 * A vintage out of `COUNTY_ESTIMATE_VINTAGES` or not a whole number gives a `RangeError`. A future vintage gives a URL with no file.
 */
export function countyEstimatesUrl(vintage: number): string {
  const { first, last } = COUNTY_ESTIMATE_VINTAGES;
  if (!Number.isInteger(vintage) || vintage < first || vintage > last) throw new RangeError(`The vintage is not a whole number from ${first} to ${last}`);
  return `https://www2.census.gov/programs-surveys/popest/datasets/2020-${vintage}/counties/totals/co-est${vintage}-alldata.csv`;
}

/** The people of one county on July 1 of a year. */
export interface CountyPeople {
  /** The 5 digits of the state and county FIPS code, for example `19149`. */
  readonly fips: string;
  readonly name: string;
  readonly state: string;
  readonly people: number;
  /** The year of the estimate: the people on July 1 of this year. A row of `parseIslandAreaCounts` has the count of April 1, 2020. */
  readonly year: number;
  /** The sources of the row. A row of `oldCountyPeople` names the town totals and the crosswalk. */
  readonly sources: readonly PopulationSourceId[];
}

/** This function gives the cell at an index of a split line, or an empty text past the end of the line. */
function cell(cells: readonly string[], index: number): string {
  return cells[index] ?? "";
}

/** One data row of a file of the Population Estimates: its line, and the text of a column with no space around it. */
interface EstimateRow {
  readonly line: number;
  readonly text: (column: string) => string;
}

/**
 * This function reads a file of the Population Estimates: CSV with a header line.
 * A file with no needed column or with no data row gives an `Error`. No file of the Census Bureau is empty, so such a file is a cut download.
 */
function estimateRows(text: string, title: string, columnsOf: (header: readonly string[]) => readonly string[]): EstimateRow[] {
  const [header = [], ...lines] = parseCsv(text, { trim: true, skipEmptyLines: false });
  const missing = columnsOf(header).filter((name) => !header.includes(name));
  if (missing.length > 0) throw new Error(`The text is not a ${title} file of the Population Estimates: it has no column ${missing.join(", ")}`);
  const at = new Map(header.map((name, index): [string, number] => [name, index]));
  const rows = lines.flatMap((cells, index): EstimateRow[] =>
    cells.every((value) => value === "") ? [] : [{ line: index + 2, text: (column) => cell(cells, at.get(column) ?? -1) }],
  );
  if (rows.length === 0) throw new Error(`The ${title} file has no row`);
  return rows;
}

/** This function gives the last year of the columns `POPESTIMATE<year>`, or `undefined` when there is no such column. */
function lastEstimate(header: readonly string[]): number | undefined {
  return header.flatMap((name) => (/^POPESTIMATE\d{4}$/.test(name) ? [Number(name.slice(-4))] : [])).reduce<number | undefined>((last, year) => Math.max(last ?? year, year), undefined);
}

/** This function gives the count of people in a cell, or `undefined` when the cell does not have only digits. */
function countIn(value: string): number | undefined {
  const count = /^\d+$/.test(value) ? Number(value) : Number.NaN;
  return Number.isSafeInteger(count) ? count : undefined;
}

/** The summary level of a county row in the county totals. The level `040` is a state row. */
const COUNTY_LEVEL = "050";

/**
 * This function reads the text of the county totals of the Census Population Estimates.
 * It gives the county rows, with the column `POPESTIMATE<year>`. The default year is the last estimate of the file.
 * A text with no needed column or no row gives an `Error`. A bad county row gives an `Error` with its line number.
 */
export function parseCountyEstimates(text: string, year?: number): CountyPeople[] {
  let at = year;
  const rows = estimateRows(text, "county totals", (header) => {
    at ??= lastEstimate(header);
    return ["SUMLEV", "STATE", "COUNTY", "STNAME", "CTYNAME", `POPESTIMATE${at ?? "<year>"}`];
  });
  const estimate = at as number;
  return rows.flatMap((row): CountyPeople[] => {
    if (row.text("SUMLEV") !== COUNTY_LEVEL) return [];
    const fips = `${row.text("STATE")}${row.text("COUNTY")}`;
    const people = countIn(row.text(`POPESTIMATE${estimate}`));
    if (!/^\d{5}$/.test(fips) || people === undefined) throw new Error(`Line ${row.line} of the county totals has a bad FIPS code or count`);
    return [{ fips, name: row.text("CTYNAME"), state: row.text("STNAME"), people, year: estimate, sources: ["census.pep-county"] }];
  });
}

/** The name of the current zone-county correlation file of the NWS. The NWS replaces the file a few times each year. */
export const ZONE_COUNTY_FILE = "bp16ap26";

/**
 * This function gives the URL of a zone-county correlation file of the NWS. The file is text with the separator `|` and no header line.
 * A name with a different form than `bpDDmmYY` gives a `RangeError`.
 */
export function zoneCountyUrl(file: string = ZONE_COUNTY_FILE): string {
  if (!/^bp\d{2}[a-z]{2}\d{2}$/.test(file)) throw new RangeError(`The file name ${JSON.stringify(file)} does not have the form bpDDmmYY`);
  return `https://www.weather.gov/source/gis/Shapefiles/County/${file}.dbx`;
}

const MONTHS = ["ja", "fe", "mr", "ap", "my", "jn", "jl", "au", "se", "oc", "no", "de"];

/**
 * This function gives the date from which a zone-county correlation file is valid, for example `2026-04-16` for `bp16ap26`.
 * The NWS gives the day, the month in 2 letters and the year in the name of the file. A name with a different form gives a `RangeError`.
 */
export function zoneCountyFileDate(file: string = ZONE_COUNTY_FILE): string {
  const [, day, month = "", year] = /^bp(\d{2})([a-z]{2})(\d{2})$/.exec(file) ?? [];
  const at = MONTHS.indexOf(month) + 1;
  if (at === 0) throw new RangeError(`The file name ${JSON.stringify(file)} does not have the form bpDDmmYY`);
  return `20${year}-${String(at).padStart(2, "0")}-${day}`;
}

/** One row of the zone-county correlation file: a public forecast zone and one county that it touches. */
export interface ZoneCounty {
  /** The state code and the 3 digits of the zone, for example `NM201`. */
  readonly zone: string;
  readonly name: string;
  /** The forecast office of the zone, for example `ABQ`. */
  readonly office: string;
  readonly county: string;
  readonly fips: string;
  readonly source: "nws.zone-county";
}

/**
 * This function reads the text of a zone-county correlation file of the NWS.
 * It gives one row for each line. The function skips the empty lines.
 * A line with fewer than 7 fields, a bad zone or a bad FIPS code gives an `Error` with its line number.
 * A text with no row gives an `Error`: the file of the NWS is never empty, so such a text is a cut download.
 */
export function parseZoneCounty(text: string): ZoneCounty[] {
  const rows: ZoneCounty[] = [];
  text.replace(/^﻿/, "").split(/\r?\n/).forEach((line, index) => {
    if (line.trim() === "") return;
    const cells = line.split("|").map((cell) => cell.trim());
    const [office, name, zone, county, fips] = [2, 3, 4, 5, 6].map((index) => cell(cells, index)) as [string, string, string, string, string];
    if (!/^[A-Z]{2}\d{3}$/.test(zone) || !/^\d{5}$/.test(fips)) {
      throw new Error(`Line ${index + 1} of the zone-county file has a bad zone or FIPS code`);
    }
    rows.push({ zone, name, office, county, fips, source: "nws.zone-county" });
  });
  if (rows.length === 0) throw new Error("The text is not a zone-county file: it has no row");
  return rows;
}

/** The part of the people of one county that `zonePeople` gives to a zone. */
export interface ZoneCountyPart {
  readonly fips: string;
  /** The count of the zones that touch the county. */
  readonly zones: number;
  /** The people of the county. */
  readonly people: number;
}

/**
 * The people of one zone, as an interval.
 *
 * - `low` is the people of the counties that touch only this zone. Those people are surely in the zone.
 * - `high` is the people of all the counties that the zone touches.
 * - `value` splits the people of each county into equal parts, one for each zone that touches the county.
 *
 * The equal split is an estimate. The people of a county are not spread equally over its zones.
 */
export interface ZonePeople {
  readonly read: true;
  readonly zone: string;
  readonly low: number;
  readonly value: number;
  readonly high: number;
  readonly year: number;
  readonly counties: readonly ZoneCountyPart[];
  readonly method: "equal-split";
  /** The sources of the zone: the zone-county file and the sources of each county row. */
  readonly sources: readonly PopulationSourceId[];
}

/** No read of the people of a zone: a county of the zone has no row in the county table. */
export interface NoZonePeople {
  readonly read: false;
  readonly zone: string;
  /** The FIPS codes of the counties with no row, for example the old counties of Connecticut. */
  readonly missing: readonly string[];
}

/**
 * This function gives the people of each zone of the correlation rows, from the people of the counties.
 * A zone with a county that has no row in `counties` gives a no read, not a part count.
 * Two rows of `counties` with the same FIPS code, or rows of two years, give an `Error`.
 */
export function zonePeople(rows: readonly ZoneCounty[], counties: readonly CountyPeople[]): ReadonlyMap<string, ZonePeople | NoZonePeople> {
  const entries = new Map<string, { readonly row: CountyPeople; readonly zones: Set<string> }>();
  const years = new Set<number>();
  for (const row of counties) {
    if (entries.has(row.fips)) throw new Error(`The county table has two rows for the FIPS code ${row.fips}`);
    entries.set(row.fips, { row, zones: new Set<string>() });
    years.add(row.year);
  }
  if (years.size > 1) throw new Error(`The county table has the years ${[...years].sort().join(", ")}. Give the rows of one year`);
  const year = [...years][0] ?? 0;
  const countiesOf = new Map<string, Set<string>>();
  for (const row of rows) {
    entries.get(row.fips)?.zones.add(row.zone);
    const set = countiesOf.get(row.zone) ?? new Set<string>();
    set.add(row.fips);
    countiesOf.set(row.zone, set);
  }
  const result = new Map<string, ZonePeople | NoZonePeople>();
  for (const [zone, fipsSet] of countiesOf) {
    const fips = [...fipsSet].sort();
    const found = fips.flatMap((code) => {
      const entry = entries.get(code);
      return entry === undefined ? [] : [entry];
    });
    if (found.length < fips.length) {
      result.set(zone, { read: false, zone, missing: fips.filter((code) => !entries.has(code)) });
      continue;
    }
    const parts = found.map(({ row, zones }): ZoneCountyPart => ({ fips: row.fips, zones: zones.size, people: row.people }));
    result.set(zone, {
      read: true,
      zone,
      low: parts.reduce((sum, part) => sum + (part.zones === 1 ? part.people : 0), 0),
      value: parts.reduce((sum, part) => sum + part.people / part.zones, 0),
      high: parts.reduce((sum, part) => sum + part.people, 0),
      year,
      counties: parts,
      method: "equal-split",
      sources: [...new Set<PopulationSourceId>(["nws.zone-county", ...found.flatMap(({ row }) => row.sources)])],
    });
  }
  return result;
}

/**
 * This function gives the URL of the town totals of the Census Population Estimates for a vintage and a state.
 * The file holds the places and the minor civil divisions (towns) of the state. It is CSV in Latin-1.
 * A bad vintage gives a `RangeError`, as in `countyEstimatesUrl`. A state that is not 2 digits gives a `RangeError`.
 */
export function townEstimatesUrl(vintage: number, state: string): string {
  countyEstimatesUrl(vintage);
  if (!/^\d{2}$/.test(state)) throw new RangeError(`The state ${JSON.stringify(state)} is not a FIPS code of 2 digits`);
  return `https://www2.census.gov/programs-surveys/popest/datasets/2020-${vintage}/cities/totals/sub-est${vintage}_${Number(state)}.csv`;
}

/** The people of one town (a county subdivision) on July 1 of a year. */
export interface TownPeople {
  /** The 5 digits of the state and the county of the town in the file, for example `09120`. */
  readonly county: string;
  /** The 5 digits of the town in its county, the column `COUSUB`. */
  readonly town: string;
  readonly name: string;
  /** The name of the state, the column `STNAME`. */
  readonly state: string;
  readonly people: number;
  readonly year: number;
}

/** The summary level of a town row (a minor civil division in its county) in the town totals. */
const TOWN_LEVEL = "061";

/**
 * This function reads the text of the town totals of the Census Population Estimates.
 * It gives the rows of the level `061`, with the column `POPESTIMATE<year>`. The default year is the last estimate of the file.
 * A text with no needed column or no row gives an `Error`. A bad town row gives an `Error` with its line number.
 */
export function parseTownEstimates(text: string, year?: number): TownPeople[] {
  let at = year;
  const rows = estimateRows(text, "town totals", (header) => {
    at ??= lastEstimate(header);
    return ["SUMLEV", "STATE", "COUNTY", "COUSUB", "NAME", "STNAME", `POPESTIMATE${at ?? "<year>"}`];
  });
  const estimate = at as number;
  return rows.flatMap((row): TownPeople[] => {
    if (row.text("SUMLEV") !== TOWN_LEVEL) return [];
    const county = `${row.text("STATE")}${row.text("COUNTY")}`;
    const town = row.text("COUSUB");
    const people = countIn(row.text(`POPESTIMATE${estimate}`));
    if (!/^\d{5}$/.test(county) || !/^\d{5}$/.test(town) || people === undefined) throw new Error(`Line ${row.line} of the town totals has a bad FIPS code or count`);
    return [{ county, town, name: row.text("NAME"), state: row.text("STNAME"), people, year: estimate }];
  });
}

/** The URL of the crosswalk text of the Census Bureau from the 8 old counties of Connecticut to its 9 planning regions. */
export const CT_CROSSWALK_URL = "https://www2.census.gov/geo/docs/reference/ct_change/ct_cou_to_cousub_crosswalk.txt";

/** One row of a county change crosswalk: a town, its old county and its new county. */
export interface CountyChange {
  /** The 5 digits of the old county, for example `09001`. */
  readonly old: string;
  readonly oldName: string;
  /** The 5 digits of the new county, for example `09120`. */
  readonly new: string;
  /** The 5 digits of the town in its county, the column `COUSUBFP`. */
  readonly town: string;
}

/**
 * This function reads the text of a county change crosswalk of the Census Bureau, with the separator `|`.
 * It reads only the lines that start with a state, an old county and a name, so it skips the header and the notes.
 * It skips the rows with the town `00000`: the parts of a county with no town. A text with no row gives an `Error`.
 */
export function parseCountyChange(text: string): CountyChange[] {
  const rows: CountyChange[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (!/^\d{2}\|\d{3}\|/.test(line)) continue;
    const parts = line.split("|").map((part) => part.trim());
    const [state, old, oldName, next, town] = [0, 1, 2, 3, 5].map((index) => cell(parts, index)) as [string, string, string, string, string];
    if (!/^\d{3}$/.test(next) || !/^\d{5}$/.test(town)) throw new Error(`The crosswalk line ${JSON.stringify(line.slice(0, 40))} has a bad county or town`);
    if (town === "00000") continue;
    rows.push({ old: `${state}${old}`, oldName, new: `${state}${next}`, town });
  }
  if (rows.length === 0) throw new Error("The text is not a county change crosswalk: it has no row");
  return rows;
}

/**
 * This function gives the people of each old county: the sum of the people of its towns.
 * Each town of `towns` must have one crosswalk row with the same new county and town. The towns of a state cover the state, so the sum is exact.
 * A town with no crosswalk row, or two years in `towns`, gives an `Error`. An old county with only some of its towns in `towns`
 * gives an `Error` too. An old county with no town in `towns` has no row.
 */
export function oldCountyPeople(crosswalk: readonly CountyChange[], towns: readonly TownPeople[]): CountyPeople[] {
  const oldOf = new Map<string, CountyChange>(crosswalk.map((row) => [`${row.new}:${row.town}`, row]));
  const years = new Set(towns.map((town) => town.year));
  if (years.size > 1) throw new Error(`The town table has the years ${[...years].sort().join(", ")}. Give the rows of one year`);
  const sums = new Map<string, { name: string; state: string; people: number }>();
  for (const town of towns) {
    const change = oldOf.get(`${town.county}:${town.town}`);
    if (change === undefined) throw new Error(`The town ${town.county}:${town.town} (${town.name}) has no row in the crosswalk`);
    const sum = sums.get(change.old) ?? { name: change.oldName, state: town.state, people: 0 };
    sums.set(change.old, { ...sum, people: sum.people + town.people });
  }
  const counted = new Set(towns.map((town) => `${town.county}:${town.town}`));
  const absent = [...oldOf].flatMap(([key, row]) => (counted.has(key) || !sums.has(row.old) ? [] : [`${key} (${row.oldName})`]));
  // A missing town makes the sum of its old county too low, and the sum does not show it
  if (absent.length > 0) throw new Error(`The town table has no row for ${absent.length} towns of the crosswalk: ${absent.slice(0, 5).join(", ")}`);
  const year = [...years][0] ?? 0;
  return [...sums.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([fips, sum]): CountyPeople => ({ fips, name: sum.name, state: sum.state, people: sum.people, year, sources: ["census.pep-town", "census.ct-crosswalk"] }));
}

/**
 * This function gives the URL of the municipio totals by age and sex of Puerto Rico, for a vintage.
 * The county totals have no row for Puerto Rico. Each municipio of this file is a county of the zone-county file.
 * A bad vintage gives a `RangeError`, as in `countyEstimatesUrl`.
 */
export function puertoRicoEstimatesUrl(vintage: number): string {
  countyEstimatesUrl(vintage);
  return `https://www2.census.gov/programs-surveys/popest/datasets/2020-${vintage}/puerto-rico/asrh/cc-est${vintage}-agesex-72.csv`;
}

/** The year code of the first July 1 estimate (2020) in the files by age and sex. The code 1 is the base of April 1, 2020. */
const FIRST_JULY_CODE = 2;

/**
 * This function reads the text of the municipio totals by age and sex of Puerto Rico.
 * It gives one row for each municipio, with the column `POPESTIMATE` of the year. The default year is the last estimate of the file.
 * The column `YEAR` is a code: 2 is July 1, 2020, and each next code is the next July 1.
 * A text with no needed column, a bad row or a year that the file does not have gives an `Error`.
 */
export function parsePuertoRicoEstimates(text: string, year?: number): CountyPeople[] {
  const rows = estimateRows(text, "municipio totals", () => ["SUMLEV", "MUNICIPIO", "NAME", "YEAR", "POPESTIMATE"]).map((row) => {
    const code = countIn(row.text("YEAR"));
    if (code === undefined) throw new Error(`Line ${row.line} of the municipio totals has a bad year code`);
    return { row, year: code - FIRST_JULY_CODE + 2020 };
  });
  const at = year ?? rows.reduce((last, row) => Math.max(last, row.year), -Infinity);
  const result = rows.flatMap(({ row, year: rowYear }): CountyPeople[] => {
    if (row.text("SUMLEV") !== COUNTY_LEVEL || rowYear !== at) return [];
    const fips = `72${row.text("MUNICIPIO")}`;
    const people = countIn(row.text("POPESTIMATE"));
    if (!/^72\d{3}$/.test(fips) || people === undefined) throw new Error(`Line ${row.line} of the municipio totals has a bad FIPS code or count`);
    return [{ fips, name: row.text("NAME"), state: "Puerto Rico", people, year: at, sources: ["census.pep-pr"] }];
  });
  if (result.length === 0) throw new Error(`The municipio totals have no row for July 1, ${at}`);
  return result;
}

/** An island area of the United States with its own tables in the 2020 Census. The Population Estimates have no rows for these areas. */
export type IslandArea = "american-samoa" | "guam" | "northern-mariana-islands" | "virgin-islands";

/** The file of an island area, its name, and the FIPS code of each county row by its exact name in the table. */
interface IslandTable {
  readonly folder: string;
  readonly file: string;
  readonly state: string;
  readonly counties: Readonly<Record<string, string>>;
}

/** The tables of the island areas. The counties are those of the zone-county file of the NWS. */
const ISLAND_TABLES: Readonly<Record<IslandArea, IslandTable>> = {
  "american-samoa": {
    folder: "american-samoa",
    file: "american-samoa",
    state: "American Samoa",
    counties: { "Eastern District": "60010", "Manu'a District": "60020", "Rose Island": "60030", "Swains Island": "60040", "Western District": "60050" },
  },
  guam: { folder: "guam", file: "guam", state: "Guam", counties: { Guam: "66010" } },
  "northern-mariana-islands": {
    folder: "commonwealth-of-the-northern-mariana-islands",
    file: "commonwealth-northern-mariana-islands",
    state: "Northern Mariana Islands",
    counties: { "Northern Islands Municipality": "69085", "Rota Municipality": "69100", "Saipan Municipality": "69110", "Tinian Municipality": "69120" },
  },
  "virgin-islands": {
    folder: "us-virgin-islands",
    file: "us-virgin-islands",
    state: "Virgin Islands",
    counties: { "St. Croix Island": "78010", "St. John Island": "78020", "St. Thomas Island": "78030" },
  },
};

/** The island areas of `parseIslandAreaCounts`, in a fixed order. */
export const ISLAND_AREAS: readonly IslandArea[] = ["american-samoa", "guam", "northern-mariana-islands", "virgin-islands"];

/** The year of the island area counts: the 2020 Census counted the people on April 1, 2020. */
export const ISLAND_COUNT_YEAR = 2020;

/**
 * This function gives the URL of table 1 of the 2020 Census population counts of an island area.
 * The file is CSV in UTF-8, approximately 2 KB. Its rows give the people of 2010 and 2020 for the area and its parts.
 */
export function islandAreaCountsUrl(area: IslandArea): string {
  const { folder, file } = ISLAND_TABLES[area];
  return `https://www2.census.gov/programs-surveys/decennial/2020/data/island-areas/${folder}/population-and-housing-unit-counts/${file}-phc-table01.csv`;
}

/**
 * This function reads table 1 of the 2020 Census population counts of an island area.
 * It gives one row for each county of the zone-county file, with the people of the column `2020` and the year 2020.
 * The first data row is the total of the area. The sum of the county rows must equal it.
 * A text with no header row, a missing or repeated county row, a bad count or a wrong sum gives an `Error`.
 */
export function parseIslandAreaCounts(text: string, area: IslandArea): CountyPeople[] {
  const table = ISLAND_TABLES[area];
  const lines = parseCsv(text);
  const at = lines.findIndex((line) => cell(line, 0).trim() === "Geographic area");
  const column = lines[at]?.findIndex((name) => name.trim() === String(ISLAND_COUNT_YEAR)) ?? -1;
  if (column < 0) throw new Error(`The text is not table 1 of the 2020 Census of ${table.state}: it has no header row with the column 2020`);
  const counted = (line: readonly string[]): number => {
    const value = cell(line, column).trim().replaceAll(",", "");
    const count = Number(value);
    if (!/^\d+$/.test(value) || !Number.isSafeInteger(count)) throw new Error(`The row ${cell(line, 0)} of the 2020 Census of ${table.state} has a bad count`);
    return count;
  };
  const named = lines.slice(at + 1).filter((line) => cell(line, 0).trim() !== "" && cell(line, column).trim() !== "");
  const total = named[0];
  if (total === undefined) throw new Error(`The 2020 Census of ${table.state} has no total row`);
  const rows: CountyPeople[] = Object.entries(table.counties).map(([name, fips]) => {
    const found = named.filter((line) => cell(line, 0).trim() === name);
    const only = found.length === 1 ? found[0] : undefined;
    if (only === undefined) throw new Error(`The 2020 Census of ${table.state} has ${found.length} rows ${name}, not 1`);
    return { fips, name, state: table.state, people: counted(only), year: ISLAND_COUNT_YEAR, sources: ["census.island-areas-2020"] };
  });
  const sum = rows.reduce((all, row) => all + row.people, 0);
  if (sum !== counted(total)) throw new Error(`The county rows of the 2020 Census of ${table.state} add to ${sum}, not to the total ${counted(total)}`);
  return rows;
}

/** The people of the area of one UGC code of the NWS: a county, for example `NMC031`, or a public forecast zone, for example `NMZ201`. */
export interface UgcPeople {
  readonly read: true;
  readonly ugc: string;
  readonly low: number;
  readonly value: number;
  readonly high: number;
  readonly year: number;
  /** `county` for a county, with one exact count. `equal-split` for a zone, as in `zonePeople`. */
  readonly method: "county" | "equal-split";
  readonly sources: readonly PopulationSourceId[];
}

/** No read of the people of a UGC code: a county of the zone has no row in the county table. */
export interface NoUgcPeople {
  readonly read: false;
  readonly ugc: string;
  readonly missing: readonly string[];
}

/**
 * This function gives the people of each county and each public forecast zone, by its UGC code.
 * An alert of the NWS names its areas by these codes. So a sum over the areas of the alerts needs no other table.
 * A county gets the code of its state, `C` and its 3 digits.
 *
 * A county with a state code that `usState` does not know has no entry.
 * A zone gets its value of `zonePeople`, with the code of its state, `Z` and its 3 digits.
 * The errors are those of `zonePeople`.
 */
export function ugcPeople(rows: readonly ZoneCounty[], counties: readonly CountyPeople[]): ReadonlyMap<string, UgcPeople | NoUgcPeople> {
  const result = new Map<string, UgcPeople | NoUgcPeople>();
  for (const [zone, people] of zonePeople(rows, counties)) {
    const ugc = `${zone.slice(0, 2)}Z${zone.slice(2)}`;
    result.set(
      ugc,
      people.read
        ? { read: true, ugc, low: people.low, value: people.value, high: people.high, year: people.year, method: "equal-split", sources: people.sources }
        : { read: false, ugc, missing: people.missing },
    );
  }
  for (const county of counties) {
    const state = usState(county.fips.slice(0, 2));
    if (state === undefined) continue;
    const ugc = `${state.usps}C${county.fips.slice(2)}`;
    result.set(ugc, { read: true, ugc, low: county.people, value: county.people, high: county.people, year: county.year, method: "county", sources: county.sources });
  }
  return result;
}
