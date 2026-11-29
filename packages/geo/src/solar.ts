/**
 * The solar radiation at a point, from the monthly radiation tool (`MRcalc`) of PVGIS, the
 * Photovoltaic Geographical Information System of the Joint Research Centre of the European Commission.
 * The answer gives the irradiation of each month of each year, in kWh/m², on a horizontal plane and
 * on the plane at the optimal angle. With an angle, it also gives the plane at that angle.
 *
 * These functions make the request and read the answer. They use no network, so a browser bundle can use them.
 */
import { mean } from "@mark1russell7/rigor-statistics";
import type { Exchange } from "polite-crawler/api";

/** The host of the PVGIS API. */
export const PVGIS_HOST = "re.jrc.ec.europa.eu";

/** The root of the PVGIS API, on `PVGIS_HOST`. The version and the tool follow it, for example `/v5_2/MRcalc`. */
export const PVGIS_API_URL = "https://re.jrc.ec.europa.eu/api";

/** The versions of the PVGIS API that this package sends. */
export type PvgisVersion = "5.2" | "5.3";

/** The radiation databases that this package sends. */
export type PvgisDatabase = "PVGIS-NSRDB" | "PVGIS-ERA5" | "PVGIS-SARAH3";

/** The versions of the PVGIS API, as a list. */
export const PVGIS_VERSIONS: readonly PvgisVersion[] = ["5.2", "5.3"];

/** The radiation databases, as a list. */
export const PVGIS_DATABASES: readonly PvgisDatabase[] = ["PVGIS-NSRDB", "PVGIS-ERA5", "PVGIS-SARAH3"];

/** The default version. Only version 5.2 has the database PVGIS-NSRDB. */
export const PVGIS_DEFAULT_VERSION: PvgisVersion = "5.2";

/** The default database: PVGIS-NSRDB, satellite data for the Americas from 60°N to 20°S. */
export const PVGIS_DEFAULT_DATABASE: PvgisDatabase = "PVGIS-NSRDB";

/**
 * The citation of the PVGIS data, with the change that this package makes. The data is © European Union,
 * under the reuse policy of the Commission (Decision 2011/833/EU), with the license CC BY 4.0.
 */
export const PVGIS_ATTRIBUTION: string =
  "PVGIS © European Union, Joint Research Centre of the European Commission (CC BY 4.0, Commission Decision 2011/833/EU). " +
  "PVGIS-NSRDB uses the National Solar Radiation Database of NREL. " +
  "Changes: @procedures/geo calculates the monthly means and the yearly total from the monthly values of PVGIS.";

/** The options of one request of the monthly radiation. */
export interface SolarOptions {
  /** The version of the PVGIS API. The default is `PVGIS_DEFAULT_VERSION`. */
  readonly version?: PvgisVersion | undefined;
  /** The radiation database. The default is `PVGIS_DEFAULT_DATABASE`. */
  readonly database?: PvgisDatabase | undefined;
  /**
   * The slope of a plane, in degrees from 0 (horizontal) to 90 (vertical). With it, the answer also gives the
   * irradiation on that plane. The tool `MRcalc` always turns that plane to the south (azimuth 0): it ignores an azimuth input.
   */
  readonly angle?: number | undefined;
}

/** The irradiation of one month of one year, in kWh/m². */
export interface SolarMonthRow {
  readonly year: number;
  /** The month, from 1 (January) to 12 (December). */
  readonly month: number;
  /** The irradiation on a horizontal plane (`H(h)_m`). */
  readonly horizontal: number;
  /** The irradiation on the plane at the optimal angle (`H(i_opt)_m`). */
  readonly optimal: number;
  /** The irradiation on the plane at the angle of the request (`H(i)_m`), or null when the request has no angle. */
  readonly plane: number | null;
}

/** The mean irradiation of one month over the years, in kWh/m², rounded to 0.01. */
export interface SolarMonthMean {
  readonly month: number;
  readonly horizontal: number;
  readonly optimal: number;
  /** The mean on the plane at the angle of the request, or null when the request has no angle. */
  readonly plane: number | null;
}

/** The monthly radiation at a point, from an answer of `MRcalc`. */
export interface SolarRadiation {
  /** The radiation database of the answer (`inputs.meteo_data.radiation_db`), for example `PVGIS-NSRDB`. */
  readonly database: string;
  /** The first and the last year of the rows. */
  readonly years: { readonly first: number; readonly last: number };
  /** The optimal slope of PVGIS, in degrees, or null when the answer does not give it. */
  readonly optimalAngle: number | null;
  /** The slope of the plane of the request, in degrees, or null when the request has no angle. */
  readonly planeAngle: number | null;
  /** The rows of the answer: one for each month of each year, in the order of the answer. */
  readonly rows: SolarMonthRow[];
  /** The mean of each month over the years: 12 records, from January to December. */
  readonly means: SolarMonthMean[];
  /** The yearly total: the sum of the 12 monthly means, in kWh/m², rounded to 0.01. */
  readonly yearly: { readonly horizontal: number; readonly optimal: number; readonly plane: number | null };
}

/** This function tells if a latitude and a longitude are on the map. */
function checkPoint(lat: number, lon: number): void {
  if (!Number.isFinite(lon) || !Number.isFinite(lat) || lon < -180 || lon > 180 || lat < -90 || lat > 90) {
    throw new RangeError("The point is not on the map: give a latitude from -90 to 90 and a longitude from -180 to 180");
  }
}

/**
 * This function tells if a version of the API has a database. Version 5.2 has PVGIS-NSRDB and PVGIS-ERA5.
 * Version 5.3 has PVGIS-ERA5 and PVGIS-SARAH3, and it refuses PVGIS-NSRDB.
 */
export function pvgisHasDatabase(version: PvgisVersion, database: PvgisDatabase): boolean {
  if (database === "PVGIS-NSRDB") return version === "5.2";
  if (database === "PVGIS-SARAH3") return version === "5.3";
  return true;
}

/**
 * This function gives the GET exchange of the monthly radiation at a point. The point goes into the URL
 * only as two numbers with 6 decimals, and the angle as a number with 2 decimals.
 *
 * @throws RangeError when the point is not on the map, or when the angle is not from 0 to 90.
 * @throws RangeError when the version of the API has no such database.
 */
export function solarExchange(lat: number, lon: number, userAgent: string, options: SolarOptions = {}, baseUrl: string = PVGIS_API_URL): Exchange {
  checkPoint(lat, lon);
  const version = options.version ?? PVGIS_DEFAULT_VERSION;
  const database = options.database ?? PVGIS_DEFAULT_DATABASE;
  if (!PVGIS_VERSIONS.includes(version)) throw new RangeError(`PVGIS has no API version ${String(version)}: give 5.2 or 5.3`);
  if (!PVGIS_DATABASES.includes(database)) throw new RangeError(`This package sends no radiation database ${String(database)}`);
  if (!pvgisHasDatabase(version, database)) throw new RangeError(`Version ${version} of the PVGIS API has no database ${database}`);
  const query = [`lat=${lat.toFixed(6)}`, `lon=${lon.toFixed(6)}`, "horirrad=1", "optrad=1"];
  if (options.angle !== undefined) {
    const angle = options.angle;
    if (!Number.isFinite(angle) || angle < 0 || angle > 90) throw new RangeError("The angle of the plane is not from 0 to 90 degrees");
    query.push("selectrad=1", `angle=${angle.toFixed(2)}`);
  }
  query.push("outputformat=json", `raddatabase=${database}`);
  const url = `${withoutTrailingSlashes(baseUrl)}/v${version.replace(".", "_")}/MRcalc?${query.join("&")}`;
  return { method: "GET", url, headers: { accept: "application/json", "user-agent": userAgent }, body: null };
}

/** This function gives a URL with no slash at its end. It uses a loop, not a regular expression, so its time is linear in the length. */
function withoutTrailingSlashes(url: string): string {
  let end = url.length;
  while (end > 0 && url[end - 1] === "/") end--;
  return url.slice(0, end);
}

/** This function tells if a value is an object that is not a list. */
function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** This function gives a field of an object, or undefined. */
function field(value: unknown, ...names: string[]): unknown {
  let at: unknown = value;
  for (const name of names) at = isObject(at) ? at[name] : undefined;
  return at;
}

/** This function gives the whole number of a field. */
function wholeNumber(value: unknown, what: string): number {
  if (typeof value !== "number" || !Number.isInteger(value)) throw new Error(`The answer of PVGIS has no whole number for ${what}`);
  return value;
}

/** This function gives the irradiation of a field of a row: a number from 0. */
function irradiation(row: Readonly<Record<string, unknown>>, key: string, index: number): number {
  const value = row[key];
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) throw new Error(`The row ${index} of the answer of PVGIS has no number from 0 for ${key}`);
  return value;
}

/** This function rounds a value to 0.01. */
function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** This function gives the slope of a plane of the answer (`inputs.plane.<name>.slope.value`), or null. */
function slopeOf(answer: unknown, name: string): number | null {
  const value = field(answer, "inputs", "plane", name, "slope", "value");
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * This function gives the monthly radiation at a point, from the answer of `solarExchange`.
 * The means are the means of each month over the years of the rows (`mean` of `@mark1russell7/rigor-statistics`).
 *
 * @param plane - True when the request has an angle: then each row needs the irradiation on that plane (`H(i)_m`).
 * @throws Error when the answer is not an answer of `MRcalc`, when a field is absent or wrong, or when a month has no row.
 */
export function solarRadiation(answer: unknown, plane = false): SolarRadiation {
  if (!isObject(answer)) throw new Error("The answer of PVGIS is not an object");
  const database = field(answer, "inputs", "meteo_data", "radiation_db");
  if (typeof database !== "string" || database === "") throw new Error("The answer of PVGIS has no radiation database (inputs.meteo_data.radiation_db)");
  const first = wholeNumber(field(answer, "inputs", "meteo_data", "year_min"), "inputs.meteo_data.year_min");
  const last = wholeNumber(field(answer, "inputs", "meteo_data", "year_max"), "inputs.meteo_data.year_max");
  const monthly = field(answer, "outputs", "monthly");
  if (!Array.isArray(monthly) || monthly.length === 0) throw new Error("The answer of PVGIS has no list of monthly rows (outputs.monthly)");
  const rows = monthly.map((row: unknown, index): SolarMonthRow => {
    if (!isObject(row)) throw new Error(`The row ${index} of the answer of PVGIS is not an object`);
    const month = wholeNumber(row["month"], `the month of the row ${index}`);
    if (month < 1 || month > 12) throw new Error(`The row ${index} of the answer of PVGIS has the month ${month}, not a month from 1 to 12`);
    return {
      year: wholeNumber(row["year"], `the year of the row ${index}`),
      month,
      horizontal: irradiation(row, "H(h)_m", index),
      optimal: irradiation(row, "H(i_opt)_m", index),
      plane: plane ? irradiation(row, "H(i)_m", index) : null,
    };
  });
  const means = Array.from({ length: 12 }, (_, at): SolarMonthMean => {
    const month = at + 1;
    const ofMonth = rows.filter((row) => row.month === month);
    if (ofMonth.length === 0) throw new Error(`The answer of PVGIS has no row for the month ${month}`);
    return {
      month,
      horizontal: round2(mean(ofMonth.map((row) => row.horizontal))),
      optimal: round2(mean(ofMonth.map((row) => row.optimal))),
      plane: plane ? round2(mean(ofMonth.map((row) => row.plane ?? 0))) : null,
    };
  });
  const total = (pick: (month: SolarMonthMean) => number): number => round2(means.reduce((sum, month) => sum + pick(month), 0));
  return {
    database,
    years: { first, last },
    optimalAngle: slopeOf(answer, "fixed_inclined_optimal"),
    planeAngle: plane ? slopeOf(answer, "fixed_inclined") : null,
    rows,
    means,
    yearly: { horizontal: total((month) => month.horizontal), optimal: total((month) => month.optimal), plane: plane ? total((month) => month.plane ?? 0) : null },
  };
}
