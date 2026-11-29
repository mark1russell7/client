/**
 * Answers of the monthly radiation tool of PVGIS (MRcalc), for the tests. They are cut from one answer of
 * version 5.2 with PVGIS-NSRDB at a neutral point (39.05, -95.68), read on 2026-11-29. The live answer has
 * the years 2005 to 2015. These answers keep only 2005 and 2006 (24 rows), and `year_max` tells 2006.
 */

/** The rows of 2005 and 2006: the year, the month, `H(h)_m` and `H(i_opt)_m`. */
const values: readonly (readonly [number, number, number, number])[] = [
  [2005, 1, 50.6, 80.01],
  [2005, 2, 78.35, 115.57],
  [2005, 3, 126.47, 160.44],
  [2005, 4, 156.81, 167.86],
  [2005, 5, 205.7, 196.71],
  [2005, 6, 204.33, 186.64],
  [2005, 7, 222.96, 208.54],
  [2005, 8, 167.74, 170.43],
  [2005, 9, 145.65, 171.38],
  [2005, 10, 113.53, 161.55],
  [2005, 11, 76.21, 126.43],
  [2005, 12, 61.23, 111.1],
  [2006, 1, 75.01, 131.86],
  [2006, 2, 97.39, 147.34],
  [2006, 3, 121.27, 149.28],
  [2006, 4, 166.12, 179.95],
  [2006, 5, 180.46, 170.21],
  [2006, 6, 211.87, 193.61],
  [2006, 7, 217, 202.02],
  [2006, 8, 179.52, 181.8],
  [2006, 9, 151.32, 179.15],
  [2006, 10, 100.87, 140.64],
  [2006, 11, 77.3, 129.46],
  [2006, 12, 62.43, 114.73],
];

/** The values of `H(i)_m` of the same rows, for a plane at 30 degrees (`selectrad=1&angle=30`). */
const plane: readonly number[] = [
  76.7, 111.75, 158.08, 169.31, 201.94, 192.98, 214.95, 173.23, 170.52, 156.98, 120.76, 105.16, 125.23, 142.16, 147.59, 181.28, 174.86, 200.12, 208.31,
  184.96, 178.26, 136.96, 123.56, 108.48,
];

const meteo = { radiation_db: "PVGIS-NSRDB", meteo_db: "ERA5", year_min: 2005, year_max: 2006, use_horizon: true, horizon_db: null, horizon_data: "DEM-calculated" };
const location = { latitude: 39.05, longitude: -95.68, elevation: 291.0 };
const horizontalPlane = { slope: { value: 0, optimal: "-" }, azimuth: { value: "-", optimal: "-" } };
const optimalPlane = { slope: { value: 36, optimal: true }, azimuth: { value: 0, optimal: false } };

/** An answer with `horirrad=1&optrad=1`. */
export const pvgisAnswer = {
  inputs: { location, meteo_data: meteo, plane: { fixed_horizontal: horizontalPlane, fixed_inclined_optimal: optimalPlane } },
  outputs: { monthly: values.map(([year, month, h, opt]) => ({ year, month, "H(h)_m": h, "H(i_opt)_m": opt })) },
  meta: {},
};

/** An answer with `horirrad=1&optrad=1&selectrad=1&angle=30`. MRcalc turns the plane to the south: its azimuth is 0. */
export const pvgisPlaneAnswer = {
  inputs: {
    location,
    meteo_data: meteo,
    plane: {
      fixed_horizontal: horizontalPlane,
      fixed_inclined: { slope: { value: 30.0, optimal: false }, azimuth: { value: 0, optimal: false } },
      fixed_inclined_optimal: optimalPlane,
    },
  },
  outputs: { monthly: values.map(([year, month, h, opt], index) => ({ year, month, "H(h)_m": h, "H(i_opt)_m": opt, "H(i)_m": plane[index] })) },
  meta: {},
};
