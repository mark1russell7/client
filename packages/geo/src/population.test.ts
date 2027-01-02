import { describe, expect, it } from "vitest";
import {
  countyEstimatesUrl,
  FIRE_ZONE_EVENTS,
  ISLAND_AREAS,
  islandAreaCountsUrl,
  oldCountyPeople,
  parseCountyChange,
  parseCountyEstimates,
  parseIslandAreaCounts,
  parsePuertoRicoEstimates,
  peopleOfUgc,
  parseTownEstimates,
  parseZoneCounty,
  POPULATION_SOURCES,
  puertoRicoEstimatesUrl,
  townEstimatesUrl,
  ugcPeople,
  zoneCountyUrl,
  zonePeople,
  type CountyPeople,
} from "./population.js";

// The lines have the columns of the real files, with fewer estimate columns.
const COUNTIES = [
  "SUMLEV,REGION,DIVISION,STATE,COUNTY,STNAME,CTYNAME,POPESTIMATE2024,POPESTIMATE2025",
  "040,3,6,35,000,New Mexico,New Mexico,2130000,2135000",
  "050,3,6,35,031,New Mexico,McKinley County,70000,70500",
  "050,3,6,35,045,New Mexico,San Juan County,120000,121000",
  "050,3,6,35,013,New Mexico,Doña Ana County,225000,226000",
  "",
].join("\r\n");

const ZONES = [
  "NM|201|ABQ|Northwest Plateau|NM201|McKinley|35031|M|nw|36.4270|-108.4064",
  "NM|201|ABQ|Northwest Plateau|NM201|San Juan|35045|M|nw|36.4270|-108.4064",
  "NM|202|ABQ|Chuska Mountains|NM202|McKinley|35031|M|nw|36.0409|-108.9296",
  "NM|410|EPZ|Southern Dona Ana|NM410|Dona Ana|35013|M|s|32.3|-106.7",
  "CT|009|OKX|Southern Fairfield|CT009|Fairfield|09001|E|sw|41.2|-73.3",
  "",
].join("\n");

const TOWNS = [
  "SUMLEV,STATE,COUNTY,PLACE,COUSUB,CONCIT,PRIMGEO_FLAG,FUNCSTAT,NAME,STNAME,POPESTIMATE2025",
  "040,09,000,00000,00000,00000,0,A,Connecticut,Connecticut,3688496",
  "162,09,000,08000,00000,00000,0,A,Bridgeport city,Connecticut,152273",
  "061,09,120,00000,08070,00000,0,C,Bridgeport town,Connecticut,152273",
  "061,09,120,00000,23890,00000,0,A,Easton town,Connecticut,7700",
  "061,09,190,00000,56060,00000,0,C,Norwalk town,Connecticut,92000",
  "061,09,140,00000,68170,00000,0,C,Shelton town,Connecticut,41000",
].join("\n");

const CROSSWALK = [
  '﻿"STATEFP',
  '(INCITS38)"|"OLD_COUNTYFP',
  '(INCITS31)"|OLD_COUNTY_NAMELSAD|"NEW_COUNTYFP',
  '(INCITS31)"|NEW_COUNTY_NAMELSAD|COUSUBFP|OLD_COUSUB_GEOID|NEW_COUSUB_GEOID|COUSUB_NAMELSAD|"COUSUBNS',
  '(INCITS446)"|COUSUB_LSAD|COUSUB_FUNCSTAT|COUSUB_CLASSFP',
  "09|001|Fairfield County|120|Greater Bridgeport Planning Region|08070|0900108070|0912008070|Bridgeport town|00213396|43|C|T5",
  "09|001|Fairfield County|120|Greater Bridgeport Planning Region|23890|0900123890|0912023890|Easton town|00213427|43|A|T1",
  "09|001|Fairfield County|120|Greater Bridgeport Planning Region|00000|0900100000|0912000000|County subdivisions not defined|00000000|00|F|Z9",
  "09|001|Fairfield County|140|Naugatuck Valley Planning Region|68170|0900168170|0914068170|Shelton town|00213504|43|C|T5",
  "09|001|Fairfield County|190|Western Connecticut Planning Region|56060|0900156060|0919056060|Norwalk town|00213481|43|C|T5",
  "",
  "FUNCSTAT = Functional Status",
].join("\n");

describe("the URLs of the population files", () => {
  it("gives the county and town totals of a vintage, and the zone-county file", () => {
    expect(countyEstimatesUrl(2025)).toBe("https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/counties/totals/co-est2025-alldata.csv");
    expect(townEstimatesUrl(2025, "09")).toBe("https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/cities/totals/sub-est2025_9.csv");
    expect(zoneCountyUrl()).toBe("https://www.weather.gov/source/gis/Shapefiles/County/bp16ap26.dbx");
    expect(() => countyEstimatesUrl(2020)).toThrow(RangeError);
    expect(() => countyEstimatesUrl(2025.5)).toThrow(RangeError);
    expect(() => townEstimatesUrl(2025, "9")).toThrow(RangeError);
    expect(() => zoneCountyUrl("../x")).toThrow(RangeError);
  });

  it("names a public-domain source for each table", () => {
    for (const source of Object.values(POPULATION_SOURCES)) expect(source.license).toBe("us-public-domain");
  });
});

describe("the county totals", () => {
  it("reads the county rows of the last year, and skips the state rows", () => {
    const rows = parseCountyEstimates(COUNTIES);
    expect(rows.map((row) => [row.fips, row.people, row.year])).toEqual([
      ["35031", 70500, 2025],
      ["35045", 121000, 2025],
      ["35013", 226000, 2025],
    ]);
    expect(rows[2]?.name).toBe("Doña Ana County");
    expect(rows[0]?.sources).toEqual(["census.pep-county"]);
    expect(parseCountyEstimates(COUNTIES, 2024)[0]?.people).toBe(70000);
  });

  it("refuses a file with no column, a quoted field and a bad count", () => {
    expect(() => parseCountyEstimates("SUMLEV,STATE\n050,35")).toThrow(/no column/);
    expect(() => parseCountyEstimates(COUNTIES, 2019)).toThrow(/POPESTIMATE2019/);
    expect(() => parseCountyEstimates(`${COUNTIES}050,3,6,35,001,New Mexico,"Bernalillo, County",1,2`)).toThrow(/quoted/);
    expect(() => parseCountyEstimates(`${COUNTIES}050,3,6,35,001,New Mexico,Bernalillo County,1,`)).toThrow(/line 6/i);
    expect(() => parseCountyEstimates(`${COUNTIES}050,3,6`)).toThrow(/line 6/i);
  });
});

describe("the municipio totals of Puerto Rico", () => {
  const TEXT = [
    "SUMLEV,MUNICIPIO,NAME,YEAR,POPESTIMATE,POPEST_MALE",
    "050,001,Adjuntas Municipio,1,18018,9000",
    "050,001,Adjuntas Municipio,6,17982,9000",
    "050,001,Adjuntas Municipio,7,17994,9000",
    "050,003,Aguada Municipio,7,38000,19000",
  ].join("\n");

  it("reads the last July 1 of the file, and an earlier year by its code", () => {
    expect(puertoRicoEstimatesUrl(2025)).toBe("https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/puerto-rico/asrh/cc-est2025-agesex-72.csv");
    expect(parsePuertoRicoEstimates(TEXT)).toEqual([
      { fips: "72001", name: "Adjuntas Municipio", state: "Puerto Rico", people: 17994, year: 2025, sources: ["census.pep-pr"] },
      { fips: "72003", name: "Aguada Municipio", state: "Puerto Rico", people: 38000, year: 2025, sources: ["census.pep-pr"] },
    ]);
    expect(parsePuertoRicoEstimates(TEXT, 2024).map((row) => row.people)).toEqual([17982]);
    expect(() => parsePuertoRicoEstimates(TEXT, 2021)).toThrow(/no row for July 1, 2021/);
    expect(() => parsePuertoRicoEstimates("SUMLEV,NAME")).toThrow(/no column/);
  });

  it("does not give the base of April 1, 2020 as an estimate", () => {
    expect(() => parsePuertoRicoEstimates(TEXT, 2019)).toThrow(/no row for July 1, 2019.*July 1, 2020/);
    // A file with only the base has no estimate
    expect(() => parsePuertoRicoEstimates(TEXT.split("\n").slice(0, 2).join("\n"))).toThrow(/no row for July 1, 2019/);
  });

  it("skips a blank line, and refuses a quoted field and a bad row", () => {
    const lines = TEXT.split("\n");
    expect(parsePuertoRicoEstimates([lines[0], "", ...lines.slice(1)].join("\n"))).toHaveLength(2);
    expect(() => parsePuertoRicoEstimates(`${TEXT}\n050,005,"Aguadilla, Municipio",7,1,1`)).toThrow(/line 6 .*quoted/i);
    expect(() => parsePuertoRicoEstimates(`${TEXT}\n050,5,Aguadilla Municipio,7,1,1`)).toThrow(/line 6 .*bad/i);
    expect(() => parsePuertoRicoEstimates(`${TEXT}\n050`)).toThrow(/line 6 .*bad year code/i);
    expect(() => parsePuertoRicoEstimates(`${TEXT.split("\n")[0]}\n`)).toThrow(/no row$/);
  });
});

describe("the people of each zone", () => {
  const counties = parseCountyEstimates(COUNTIES);
  const zones = zonePeople(parseZoneCounty(ZONES), counties);

  it("gives an interval: the counties of one zone, an equal split, and all the counties that the zone touches", () => {
    // McKinley touches NM201 and NM202. San Juan touches only NM201.
    expect(zones.get("NM201")).toMatchObject({ read: true, low: 121000, value: 121000 + 70500 / 2, high: 191500, year: 2025, method: "equal-split" });
    expect(zones.get("NM202")).toMatchObject({ read: true, low: 0, value: 35250, high: 70500 });
    expect(zones.get("NM410")).toMatchObject({ read: true, low: 226000, value: 226000, high: 226000 });
  });

  it("keeps the people of each county: the sum of the zones is the sum of the counties", () => {
    const total = [...zones.values()].reduce((sum, zone) => sum + (zone.read ? zone.value : 0), 0);
    expect(total).toBe(70500 + 121000 + 226000);
  });

  it("gives a no read for a zone with a county that has no row", () => {
    expect(zones.get("CT009")).toEqual({ read: false, zone: "CT009", missing: ["09001"] });
  });

  it("reads the old counties from the towns, so the zone has a read", () => {
    const old = oldCountyPeople(parseCountyChange(CROSSWALK), parseTownEstimates(TOWNS));
    expect(old).toEqual([
      { fips: "09001", name: "Fairfield County", state: "Connecticut", people: 152273 + 7700 + 92000 + 41000, year: 2025, sources: ["census.pep-town", "census.ct-crosswalk"] },
    ]);
    const all = zonePeople(parseZoneCounty(ZONES), [...counties, ...old]);
    expect(all.get("CT009")).toMatchObject({ read: true, value: 292973 });
    expect(all.get("CT009")?.read && all.get("CT009")).toMatchObject({ sources: ["nws.zone-county", "census.pep-town", "census.ct-crosswalk"] });
  });

  it("refuses two rows of one county, two years and a town with no crosswalk row", () => {
    const row = counties[0] as CountyPeople;
    expect(() => zonePeople([], [row, row])).toThrow(/two rows/);
    expect(() => zonePeople([], [row, { ...row, fips: "35999", year: 2024 }])).toThrow(/years/);
    const towns = parseTownEstimates(`${TOWNS}\n061,09,110,00000,12345,00000,0,A,Other town,Connecticut,10`);
    expect(() => oldCountyPeople(parseCountyChange(CROSSWALK), towns)).toThrow(/no row in the crosswalk/);
    expect(() => parseCountyChange("no rows")).toThrow(/no row/);
    expect(() => parseZoneCounty("NM|201|ABQ|x|NM2|y|35031")).toThrow(/line 1/i);
    expect(() => parseZoneCounty("NM|201|ABQ")).toThrow(/line 1/i);
  });

  it("shows that the zone rows are possibly only a part of the file, and gives one zone from all the rows", () => {
    const rows = parseZoneCounty(ZONES);
    // The full file names each county of the state, so the zones have no sign
    expect(zones.get("NM202")).not.toHaveProperty("unnamed");
    const part = zonePeople(rows.filter((row) => row.zone === "NM202"), counties);
    expect(part.get("NM202")).toMatchObject({ read: true, low: 0, value: 35250, high: 70500, unnamed: counties.map(({ fips }) => fips).filter((fips) => fips !== "35031").sort() });
    const one = zonePeople(rows, counties, { zones: ["NM202", "NM999"] });
    expect([...one.keys()]).toEqual(["NM202"]);
    expect(one.get("NM202")).toEqual(zones.get("NM202"));
  });

  it("gives the same split for a part of the rows that still names each county", () => {
    // Without the row of NM202, McKinley has one row, but the file gives the county two zones
    const rows = parseZoneCounty(ZONES).filter((row) => row.zone !== "NM202");
    expect(zonePeople(rows, counties).get("NM201")).toEqual(zones.get("NM201"));
    // Rows with no count of the file, for example from an old store, count only the rows
    const bare = rows.map(({ countyZones: _, zoneCounties: __, ...row }) => row);
    expect(zonePeople(bare, counties).get("NM201")).toMatchObject({ low: 191500, value: 191500 });
  });

  it("tells of a county of the zone that the rows do not have", () => {
    const rows = parseZoneCounty(ZONES).filter((row) => !(row.zone === "NM201" && row.fips === "35045"));
    expect(zonePeople(rows, counties).get("NM201")).toMatchObject({ low: 0, value: 35250, high: 70500, absentCounties: 1 });
    expect(ugcPeople(rows, counties).get("NMZ201")).toMatchObject({ high: 70500, absentCounties: 1 });
    expect(zones.get("NM201")).not.toHaveProperty("absentCounties");
    expect(ugcPeople(parseZoneCounty(ZONES), counties).get("NMZ201")).not.toHaveProperty("absentCounties");
  });

  it("gives no zone for no rows", () => {
    expect(zonePeople([], []).size).toBe(0);
  });
});

describe("the town totals and the old counties", () => {
  const NEW_HAVEN_TOWN = "061,09,170,00000,52280,00000,0,C,New Haven town,Connecticut,135000";
  const NEW_HAVEN_ROW = "09|009|New Haven County|170|South Central Connecticut Planning Region|52280|0900952280|0917052280|New Haven town|00213473|43|C|T5";

  it("sums the towns of each old county, in the order of the FIPS codes", () => {
    const towns = parseTownEstimates([TOWNS.split("\n")[0], NEW_HAVEN_TOWN, ...TOWNS.split("\n").slice(1)].join("\n"));
    const old = oldCountyPeople(parseCountyChange(`${NEW_HAVEN_ROW}\n${CROSSWALK}`), towns);
    expect(old.map((row) => [row.fips, row.name, row.people])).toEqual([
      ["09001", "Fairfield County", 152273 + 7700 + 92000 + 41000],
      ["09009", "New Haven County", 135000],
    ]);
    expect(oldCountyPeople(parseCountyChange(CROSSWALK), [])).toEqual([]);
  });

  it("refuses two years of towns", () => {
    const towns = parseTownEstimates(TOWNS);
    const town = towns[0] as (typeof towns)[number];
    expect(() => oldCountyPeople(parseCountyChange(CROSSWALK), [town, { ...town, year: 2024 }])).toThrow(/years 2024, 2025/);
  });

  it("refuses a file with no column, a quoted field, a bad row and a bad crosswalk line", () => {
    expect(() => parseTownEstimates("SUMLEV,STATE\n061,09")).toThrow(/no column/);
    expect(() => parseTownEstimates(`${TOWNS}\n061,09,120,00000,1,00000,0,A,"Other, town",Connecticut,10`)).toThrow(/line 8 .*quoted/i);
    expect(() => parseTownEstimates(`${TOWNS}\n061,09,120,00000,1,00000,0,A,Other town,Connecticut,10`)).toThrow(/line 8 .*bad/i);
    expect(() => parseTownEstimates(`${TOWNS}\n061,09`)).toThrow(/line 8 .*bad/i);
    expect(() => parseCountyChange("09|001|Fairfield County|12|x|08070")).toThrow(/bad county or town/);
  });
});

describe("the people of each UGC code", () => {
  it("gives the counties and the zones by the codes of the alerts", () => {
    const areas = ugcPeople(parseZoneCounty(ZONES), parseCountyEstimates(COUNTIES));
    expect(areas.get("NMC031")).toEqual({ read: true, ugc: "NMC031", low: 70500, value: 70500, high: 70500, year: 2025, method: "county", sources: ["census.pep-county"] });
    expect(areas.get("NMZ201")).toMatchObject({ read: true, ugc: "NMZ201", low: 121000, value: 156250, high: 191500, method: "equal-split" });
    expect(areas.get("CTZ009")).toEqual({ read: false, ugc: "CTZ009", missing: ["09001"] });
    expect(areas.has("NM201")).toBe(false);
  });

  it("gives no code for a county of a state code that no state has", () => {
    const [county] = parseCountyEstimates(COUNTIES);
    const areas = ugcPeople([], [{ ...(county as CountyPeople), fips: "99031" }]);
    expect(areas.size).toBe(0);
  });
});

describe("the 2020 Census counts of the island areas", () => {
  // The lines have the form of the real table 1: a title, a header in two rows with a quoted line break, CRLF and a byte order mark.
  const head = (title: string): string[] => [`﻿${title},,,,,`, ",,,,,", ',Population,,"Change \n(2020 less 2010)",,', "Geographic area,2010,2020,Number,Percent,", ", ,,,,"];
  const VIRGIN = [
    ...head("Population of the United States Virgin Islands:  2010 and 2020"),
    'United States Virgin Islands,"106,405","87,146","-19,259",-18.1,',
    ",,,,,",
    "Island and Subdistrict,,,,,",
    'St. Croix Island,"50,601","41,004","-9,597",-19.0,',
    'Christiansted subdistrict,"2,626","1,866",-760,-28.9,',
    'St. John Island,"4,170","3,881",-289,-6.9,',
    'St. Thomas Island,"51,634","42,261","-9,373",-18.2,',
  ].join("\r\n");

  it("gives the URL of each area", () => {
    expect(ISLAND_AREAS.map((area) => islandAreaCountsUrl(area).split("/island-areas/")[1])).toEqual([
      "american-samoa/population-and-housing-unit-counts/american-samoa-phc-table01.csv",
      "guam/population-and-housing-unit-counts/guam-phc-table01.csv",
      "commonwealth-of-the-northern-mariana-islands/population-and-housing-unit-counts/commonwealth-northern-mariana-islands-phc-table01.csv",
      "us-virgin-islands/population-and-housing-unit-counts/us-virgin-islands-phc-table01.csv",
    ]);
  });

  it("reads the county rows of the column 2020, and skips the parts of a county", () => {
    expect(parseIslandAreaCounts(VIRGIN, "virgin-islands")).toEqual([
      { fips: "78010", name: "St. Croix Island", state: "Virgin Islands", people: 41004, year: 2020, sources: ["census.island-areas-2020"] },
      { fips: "78020", name: "St. John Island", state: "Virgin Islands", people: 3881, year: 2020, sources: ["census.island-areas-2020"] },
      { fips: "78030", name: "St. Thomas Island", state: "Virgin Islands", people: 42261, year: 2020, sources: ["census.island-areas-2020"] },
    ]);
    const guam = [...head("Population of Guam:  2010 and 2020"), 'Guam,"159,358","153,836","-5,522",-3.5', ",,,,", 'Dededo municipality,"44,943","44,908",-35,-0.1'].join("\n");
    expect(parseIslandAreaCounts(guam, "guam").map((row) => [row.fips, row.people])).toEqual([["66010", 153836]]);
  });

  it("refuses a text with no header, a missing or repeated county, a bad count and a wrong sum", () => {
    expect(() => parseIslandAreaCounts("a,b\n1,2", "guam")).toThrow(/no header row/);
    expect(() => parseIslandAreaCounts(head("Guam").join("\n"), "guam")).toThrow(/no total row/);
    expect(() => parseIslandAreaCounts(VIRGIN.replace("St. John Island", "St. John"), "virgin-islands")).toThrow(/0 rows St. John Island, not 1/);
    expect(() => parseIslandAreaCounts(`${VIRGIN}\r\nSt. John Island,1,1,0,0,`, "virgin-islands")).toThrow(/2 rows St. John Island/);
    expect(() => parseIslandAreaCounts(VIRGIN.replace('"3,881"', "X"), "virgin-islands")).toThrow(/St. John Island .*bad count/);
    expect(() => parseIslandAreaCounts(VIRGIN.replace('"42,261"', "42260"), "virgin-islands")).toThrow(/add to 87145, not to the total 87146/);
  });
});

describe("the people of an area of an alert", () => {
  const rows = parseZoneCounty(ZONES);
  const people = ugcPeople(rows, parseCountyEstimates(COUNTIES));

  it("names a county of the zone rows that has no count", () => {
    expect(people.get("CTZ009")).toEqual({ read: false, ugc: "CTZ009", missing: ["09001"] });
    expect(people.get("CTC001")).toEqual({ read: false, ugc: "CTC001", missing: ["09001"] });
  });

  it("shows the sign of a part of the zone rows", () => {
    expect(ugcPeople(rows.filter((row) => row.zone === "NM202"), parseCountyEstimates(COUNTIES)).get("NMZ202")).toHaveProperty("unnamed");
    expect(people.get("NMZ202")).not.toHaveProperty("unnamed");
  });

  it("does not give the people of a public zone to a fire weather zone with the same code", () => {
    for (const event of FIRE_ZONE_EVENTS) expect(peopleOfUgc(people, "NMZ201", event)).toEqual({ read: false, ugc: "NMZ201", missing: [], reason: "fire-zone" });
    expect(peopleOfUgc(people, "NMZ201", "Winter Storm Warning")).toBe(people.get("NMZ201"));
    expect(peopleOfUgc(people, "NMC031", "Red Flag Warning")).toMatchObject({ read: true, method: "county" });
    expect(peopleOfUgc(people, "XXZ001", "Flood Watch")).toBeUndefined();
  });
});
