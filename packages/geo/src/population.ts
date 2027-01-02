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

/** The summary level of a county row in the county totals. The level `040` is a state row. */
const COUNTY_LEVEL = "050";

/**
 * This function reads the text of the county totals of the Census Population Estimates.
 * It gives the county rows, with the column `POPESTIMATE<year>`. The default year is the last estimate of the file.
 * A text with no needed column gives an `Error`. A quoted field or a bad county row gives an `Error` with its line number.
 */
export function parseCountyEstimates(text: string, year?: number): CountyPeople[] {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/);
  const header = cell(lines, 0).split(",").map((name) => name.trim());
  const estimates = header.filter((name) => /^POPESTIMATE\d{4}$/.test(name)).map((name) => Number(name.slice(-4)));
  const at = year ?? Math.max(...estimates);
  const columns = ["SUMLEV", "STATE", "COUNTY", "STNAME", "CTYNAME", `POPESTIMATE${at}`];
  const missing = columns.filter((name) => !header.includes(name));
  if (missing.length > 0) throw new Error(`The text is not a county totals file of the Population Estimates: it has no column ${missing.join(", ")}`);
  const [level, state, county, stateName, countyName, people] = columns.map((name) => header.indexOf(name)) as [number, number, number, number, number, number];
  const rows: CountyPeople[] = [];
  lines.forEach((line, index) => {
    if (index === 0 || line.trim() === "") return;
    if (line.includes('"')) throw new Error(`Line ${index + 1} of the county totals has a quoted field, and this reader reads no quotes`);
    const cells = line.split(",");
    if (cells[level] !== COUNTY_LEVEL) return;
    const fips = `${cell(cells, state)}${cell(cells, county)}`;
    const count = Number(cells[people]);
    if (!/^\d{5}$/.test(fips) || cells[people] === "" || !Number.isSafeInteger(count) || count < 0) {
      throw new Error(`Line ${index + 1} of the county totals has a bad FIPS code or count`);
    }
    rows.push({ fips, name: cell(cells, countyName), state: cell(cells, stateName), people: count, year: at, sources: ["census.pep-county"] });
  });
  return rows;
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
  /** The count of the zones of this county in the text of the row. `parseZoneCounty` gives it. */
  readonly countyZones?: number | undefined;
  /** The count of the counties of this zone in the text of the row. `parseZoneCounty` gives it. */
  readonly zoneCounties?: number | undefined;
}

/**
 * This function reads the text of a zone-county correlation file of the NWS.
 * It gives one row for each line. The function skips the empty lines. Each row has the count of the zones of its county and the
 * count of the counties of its zone, so `zonePeople` is correct also for a part of the rows.
 * A line with fewer than 7 fields, a bad zone or a bad FIPS code gives an `Error` with its line number.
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
  const { zonesOf, countiesOf } = zoneTable(rows);
  return rows.map((row) => ({ ...row, countyZones: zonesOf.get(row.fips)?.size, zoneCounties: countiesOf.get(row.zone)?.size }));
}

/** This function gives the zones of each county and the counties of each zone that the rows name. */
function zoneTable(rows: readonly ZoneCounty[]): { zonesOf: Map<string, Set<string>>; countiesOf: Map<string, Set<string>> } {
  const zonesOf = new Map<string, Set<string>>();
  const countiesOf = new Map<string, Set<string>>();
  for (const { zone, fips } of rows) {
    zonesOf.set(fips, (zonesOf.get(fips) ?? new Set<string>()).add(zone));
    countiesOf.set(zone, (countiesOf.get(zone) ?? new Set<string>()).add(fips));
  }
  return { zonesOf, countiesOf };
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
  /**
   * The FIPS codes of the counties of the same state that no zone row names. The field is absent when there is none.
   * With it, the rows are possibly only a part of the file. When the text was not complete, `low` and `value` can be too high.
   */
  readonly unnamed?: readonly string[] | undefined;
  /**
   * The count of the counties of the zone that the file has and the rows do not. The field is absent when there is none.
   * With it, `low`, `value` and `high` do not have the people of those counties, so they can be too low.
   */
  readonly absentCounties?: number | undefined;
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

/** The options of `zonePeople`. */
export interface ZonePeopleOptions {
  /** The zones of the result, for example `["NM201"]`. The default is each zone of the rows. A zone with no row has no entry. */
  readonly zones?: readonly string[] | undefined;
}

/**
 * This function gives the people of each zone of the correlation rows, from the people of the counties.
 * A zone with a county that has no row in `counties` gives a no read, not a part count.
 * Two rows of `counties` with the same FIPS code, or rows of two years, give an `Error`.
 *
 * Give all the rows of the zone-county file, and for the zones of one alert the option `zones`. A row of `parseZoneCounty` has the
 * count of the zones of its county in the file. So a part of these rows gives the same split, and the field `absentCounties` tells of a
 * county of the zone that has no row. For rows with no such count, the function counts the zones in `rows`. Then a part of the file
 * gives a `low` and a `value` that are too high. When the rows name no zone for a county of a state, each zone of that state has the
 * field `unnamed`.
 */
export function zonePeople(rows: readonly ZoneCounty[], counties: readonly CountyPeople[], options: ZonePeopleOptions = {}): ReadonlyMap<string, ZonePeople | NoZonePeople> {
  const { zonesOf, countiesOf } = zoneTable(rows);
  const entries = new Map<string, CountyPeople>();
  const years = new Set<number>();
  for (const row of counties) {
    if (entries.has(row.fips)) throw new Error(`The county table has two rows for the FIPS code ${row.fips}`);
    entries.set(row.fips, row);
    years.add(row.year);
  }
  if (years.size > 1) throw new Error(`The county table has the years ${[...years].sort().join(", ")}. Give the rows of one year`);
  const year = [...years][0] ?? 0;
  // A count of the file is never below the count of the rows, so the larger count is the better one
  const splits = new Map([...zonesOf].map(([fips, zones]) => [fips, zones.size]));
  const stated = new Map<string, number>();
  for (const { zone, fips, countyZones = 0, zoneCounties = 0 } of rows) {
    splits.set(fips, Math.max(splits.get(fips) ?? 0, countyZones));
    stated.set(zone, Math.max(stated.get(zone) ?? 0, zoneCounties));
  }
  const unnamed = new Map<string, string[]>();
  for (const code of entries.keys()) {
    if (zonesOf.has(code)) continue;
    const state = code.slice(0, 2);
    unnamed.set(state, [...(unnamed.get(state) ?? []), code].sort());
  }
  const wanted = options.zones === undefined ? undefined : new Set(options.zones);
  const result = new Map<string, ZonePeople | NoZonePeople>();
  for (const [zone, fipsSet] of countiesOf) {
    if (wanted !== undefined && !wanted.has(zone)) continue;
    const fips = [...fipsSet].sort();
    const found = fips.flatMap((code) => {
      const entry = entries.get(code);
      return entry === undefined ? [] : [entry];
    });
    if (found.length < fips.length) {
      result.set(zone, { read: false, zone, missing: fips.filter((code) => !entries.has(code)) });
      continue;
    }
    const absent = [...new Set(fips.map((code) => code.slice(0, 2)))].flatMap((state) => unnamed.get(state) ?? []);
    const parts = found.map((row): ZoneCountyPart => ({ fips: row.fips, zones: splits.get(row.fips) ?? 1, people: row.people }));
    const absentCounties = Math.max(0, (stated.get(zone) ?? 0) - fips.length);
    result.set(zone, {
      read: true,
      zone,
      low: parts.reduce((sum, part) => sum + (part.zones === 1 ? part.people : 0), 0),
      value: parts.reduce((sum, part) => sum + part.people / part.zones, 0),
      high: parts.reduce((sum, part) => sum + part.people, 0),
      year,
      counties: parts,
      method: "equal-split",
      ...(absent.length > 0 ? { unnamed: absent } : {}),
      ...(absentCounties > 0 ? { absentCounties } : {}),
      sources: [...new Set<PopulationSourceId>(["nws.zone-county", ...found.flatMap((row) => row.sources)])],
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
 * A text with no needed column gives an `Error`. A quoted field or a bad town row gives an `Error` with its line number.
 */
export function parseTownEstimates(text: string, year?: number): TownPeople[] {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/);
  const header = cell(lines, 0).split(",").map((name) => name.trim());
  const estimates = header.filter((name) => /^POPESTIMATE\d{4}$/.test(name)).map((name) => Number(name.slice(-4)));
  const at = year ?? Math.max(...estimates);
  const columns = ["SUMLEV", "STATE", "COUNTY", "COUSUB", "NAME", "STNAME", `POPESTIMATE${at}`];
  const missing = columns.filter((name) => !header.includes(name));
  if (missing.length > 0) throw new Error(`The text is not a town totals file of the Population Estimates: it has no column ${missing.join(", ")}`);
  const [level, state, county, town, name, stateName, people] = columns.map((column) => header.indexOf(column)) as [number, number, number, number, number, number, number];
  const rows: TownPeople[] = [];
  lines.forEach((line, index) => {
    if (index === 0 || line.trim() === "") return;
    if (line.includes('"')) throw new Error(`Line ${index + 1} of the town totals has a quoted field, and this reader reads no quotes`);
    const cells = line.split(",");
    if (cells[level] !== TOWN_LEVEL) return;
    const fips = `${cell(cells, state)}${cell(cells, county)}`;
    const count = Number(cells[people]);
    if (!/^\d{5}$/.test(fips) || !/^\d{5}$/.test(cell(cells, town)) || cells[people] === "" || !Number.isSafeInteger(count) || count < 0) {
      throw new Error(`Line ${index + 1} of the town totals has a bad FIPS code or count`);
    }
    rows.push({ county: fips, town: cell(cells, town), name: cell(cells, name), state: cell(cells, stateName), people: count, year: at });
  });
  return rows;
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
 * A town with no crosswalk row, or two years in `towns`, gives an `Error`.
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
 * A text with no needed column, a quoted field, a bad row or a year that the file does not have gives an `Error`.
 * The rows of the code 1 are the base of April 1, 2020, not an estimate. So a year before 2020 also gives an `Error`.
 */
export function parsePuertoRicoEstimates(text: string, year?: number): CountyPeople[] {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/);
  const header = cell(lines, 0).split(",").map((name) => name.trim());
  const columns = ["SUMLEV", "MUNICIPIO", "NAME", "YEAR", "POPESTIMATE"];
  const missing = columns.filter((name) => !header.includes(name));
  if (missing.length > 0) throw new Error(`The text is not a municipio file of the Population Estimates: it has no column ${missing.join(", ")}`);
  const [level, municipio, name, code, people] = columns.map((column) => header.indexOf(column)) as [number, number, number, number, number];
  const cells = lines.slice(1).flatMap((line, index) => {
    if (line.trim() === "") return [];
    if (line.includes('"')) throw new Error(`Line ${index + 2} of the municipio totals has a quoted field, and this reader reads no quotes`);
    const split = line.split(",");
    if (!/^\d+$/.test(cell(split, code))) throw new Error(`Line ${index + 2} of the municipio totals has a bad year code`);
    return [{ line: index + 2, cells: split, code: Number(cell(split, code)) }];
  });
  if (cells.length === 0) throw new Error("The municipio totals have no row");
  const at = year ?? Math.max(...cells.map((row) => row.code)) - FIRST_JULY_CODE + 2020;
  if (at < 2020) throw new Error(`The municipio totals have no row for July 1, ${at}: their first estimate is July 1, 2020`);
  const want = at - 2020 + FIRST_JULY_CODE;
  const rows: CountyPeople[] = [];
  for (const row of cells) {
    if (row.cells[level] !== COUNTY_LEVEL || row.code !== want) continue;
    const fips = `72${cell(row.cells, municipio)}`;
    const count = Number(row.cells[people]);
    if (!/^72\d{3}$/.test(fips) || row.cells[people] === "" || !Number.isSafeInteger(count) || count < 0) {
      throw new Error(`Line ${row.line} of the municipio totals has a bad FIPS code or count`);
    }
    rows.push({ fips, name: cell(row.cells, name), state: "Puerto Rico", people: count, year: at, sources: ["census.pep-pr"] });
  }
  if (rows.length === 0) throw new Error(`The municipio totals have no row for July 1, ${at}`);
  return rows;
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
  /**
   * The FIPS codes of the counties of the same state that no zone row names. The field is absent when there is none.
   * With it, the rows are possibly only a part of the file. When the text was not complete, `low` and `value` of a zone can be too high.
   */
  readonly unnamed?: readonly string[] | undefined;
  /** The count of the counties of a zone that the file has and the rows do not, as in `zonePeople`. Absent when there is none. */
  readonly absentCounties?: number | undefined;
  readonly sources: readonly PopulationSourceId[];
}

/** No read of the people of a UGC code: a county has no row in the county table, or the code is a fire weather zone. */
export interface NoUgcPeople {
  readonly read: false;
  readonly ugc: string;
  /** The FIPS codes of the counties with no row. */
  readonly missing: readonly string[];
  /** `fire-zone` when the code names a fire weather zone (`peopleOfUgc`). Absent for a county with no row. */
  readonly reason?: "fire-zone" | undefined;
}

/** This function gives the UGC code of a county from its FIPS code, or `undefined` for a state code that `usState` does not know. */
function countyUgc(fips: string): string | undefined {
  const state = usState(fips.slice(0, 2));
  return state === undefined ? undefined : `${state.usps}C${fips.slice(2)}`;
}

/**
 * This function gives the people of each county and each public forecast zone, by its UGC code.
 * An alert of the NWS names its areas by these codes. But a fire weather alert names fire weather zones, which have the
 * same form of code and other borders. So get the people of an area of an alert with `peopleOfUgc`, which reads the event.
 *
 * A county gets the code of its state, `C` and its 3 digits. A county that the zone rows name and that has no row in
 * `counties` gives a no read with its FIPS code. A county with a state code that `usState` does not know has no entry.
 * A zone gets its value of `zonePeople`, with the code of its state, `Z` and its 3 digits.
 * The errors are those of `zonePeople`. As for `zonePeople`, give all the rows of the zone-county file.
 */
export function ugcPeople(rows: readonly ZoneCounty[], counties: readonly CountyPeople[]): ReadonlyMap<string, UgcPeople | NoUgcPeople> {
  const result = new Map<string, UgcPeople | NoUgcPeople>();
  for (const [zone, people] of zonePeople(rows, counties)) {
    const ugc = `${zone.slice(0, 2)}Z${zone.slice(2)}`;
    result.set(
      ugc,
      people.read
        ? { read: true, ugc, low: people.low, value: people.value, high: people.high, year: people.year, method: "equal-split", ...(people.unnamed !== undefined ? { unnamed: people.unnamed } : {}), ...(people.absentCounties !== undefined ? { absentCounties: people.absentCounties } : {}), sources: people.sources }
        : { read: false, ugc, missing: people.missing },
    );
  }
  const known = new Set(counties.map(({ fips }) => fips));
  for (const fips of new Set(rows.map((row) => row.fips))) {
    const ugc = known.has(fips) ? undefined : countyUgc(fips);
    if (ugc !== undefined) result.set(ugc, { read: false, ugc, missing: [fips] });
  }
  for (const county of counties) {
    const ugc = countyUgc(county.fips);
    if (ugc === undefined) continue;
    result.set(ugc, { read: true, ugc, low: county.people, value: county.people, high: county.people, year: county.year, method: "county", sources: county.sources });
  }
  return result;
}

/** The events of the NWS alerts that name fire weather zones, not public forecast zones. */
export const FIRE_ZONE_EVENTS: readonly string[] = ["Fire Weather Watch", "Red Flag Warning"];

/**
 * This function gives the people of one area of an alert, from the result of `ugcPeople`.
 *
 * The code of a fire weather zone has the form of a public zone, for example `NMZ101`, but the zone is a different area.
 * The zone-county file has only the public zones. So a zone of an event of `FIRE_ZONE_EVENTS` gives a no read with the
 * reason `fire-zone`. A county keeps its people for each event. A code with no entry gives `undefined`.
 *
 * @param event - The name of the event of the alert, for example `Red Flag Warning`.
 */
export function peopleOfUgc(people: ReadonlyMap<string, UgcPeople | NoUgcPeople>, ugc: string, event: string): UgcPeople | NoUgcPeople | undefined {
  if (/^[A-Z]{2}Z\d{3}$/.test(ugc) && FIRE_ZONE_EVENTS.includes(event)) return { read: false, ugc, missing: [], reason: "fire-zone" };
  return people.get(ugc);
}
