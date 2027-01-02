import { locatePoint, ringWinding, type MultiPolygon, type Polygon, type Position } from "@mark1russell7/geo";
import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  MAX_URL_LENGTH,
  OGC_RESERVED_PARAMS,
  OSM_ATTRIBUTION,
  arcgisExchange,
  arcgisPage,
  bboxParts,
  isArcgisLayerUrl,
  isOgcItemsUrl,
  isOsmArea,
  joinRings,
  ogcExchange,
  ogcItemsUrl,
  ogcPage,
  osmFeatures,
  overpassExchange,
  overpassQuery,
} from "./features.js";

// Made-up places near the point at latitude 0 and longitude 0.
const box = { west: 0, south: 0, east: 0.01, north: 0.01 };
const agent = "test-app/1.0 (test@example.org)";
const point = (lon: number, lat: number) => ({ lat, lon });
const square = [point(0, 0), point(0.004, 0), point(0.004, 0.004), point(0, 0.004), point(0, 0)];
/** The box of the tests as Overpass writes it: south, west, north and east, with 7 decimals. */
const inBox = `(${[box.south, box.west, box.north, box.east].map((value) => value.toFixed(7)).join(",")})`;

describe("overpassQuery", () => {
  it("selects one value with =, many values with an anchored pattern, and a key with each value", () => {
    const query = overpassQuery(box, [{ key: "amenity", values: ["shelter"] }, { key: "emergency", values: ["assembly_point", "a.b"] }, { key: "building" }]);
    expect(query).toBe(
      '[out:json][timeout:60];(' +
        'nwr["amenity"="shelter"]' + inBox + ';' +
        'nwr["emergency"~"^(assembly_point|a\\\\.b)$"]' + inBox + ';' +
        'nwr["building"]' + inBox + ';' +
        ');out geom;'
    );
  });

  it("gives one statement for each kind of a selector with only some kinds", () => {
    const query = overpassQuery(box, [{ key: "highway", kinds: ["way", "relation"] }], 30);
    expect(query).toContain("[timeout:30]");
    expect(query).toContain('way["highway"](');
    expect(query).toContain('relation["highway"](');
    expect(query).not.toContain("nwr");
  });

  it("refuses an empty list of values or of kinds, so a selector does not become wider", () => {
    expect(() => overpassQuery(box, [{ key: "amenity", values: [] }])).toThrow(/"amenity" has an empty list/);
    expect(() => overpassQuery(box, [{ key: "amenity", kinds: [] }])).toThrow(RangeError);
  });

  it("escapes a quote and a backslash in a key or a value", () => {
    expect(overpassQuery(box, [{ key: 'a"b', values: ["c\\d"] }])).toContain('["a\\"b"="c\\\\d"]');
  });

  it("gives two parts for a box that crosses the antimeridian", () => {
    expect(bboxParts({ west: 179.9, south: 0, east: -179.9, north: 0.1 })).toEqual([
      { west: 179.9, south: 0, east: 180, north: 0.1 },
      { west: -180, south: 0, east: -179.9, north: 0.1 },
    ]);
    const query = overpassQuery({ west: 179.9, south: 0, east: -179.9, north: 0.1 }, [{ key: "place" }]);
    expect(query.match(/nwr\["place"\]/g)).toHaveLength(2);
  });

  it("refuses no selector, a control character, a box off the map and a bad time limit", () => {
    expect(() => overpassQuery(box, [])).toThrow(RangeError);
    expect(() => overpassQuery(box, [{ key: "a\nb" }])).toThrow(/control character/);
    expect(() => overpassQuery({ ...box, north: 91 }, [{ key: "a" }])).toThrow(/not on the map/);
    expect(() => overpassQuery({ ...box, south: 0.02 }, [{ key: "a" }])).toThrow(/south/);
    expect(() => overpassQuery(box, [{ key: "a" }], 0)).toThrow(/time limit/);
  });
});

describe("overpassExchange", () => {
  it("sends the query in the parameter data of a GET, with the User-Agent of the caller", () => {
    const query = overpassQuery(box, [{ key: "amenity", values: ["shelter"] }]);
    const exchange = overpassExchange(query, agent, "https://overpass.example.org/api/interpreter");
    expect(exchange.method).toBe("GET");
    expect(exchange.body).toBeNull();
    expect(exchange.headers["user-agent"]).toBe(agent);
    expect(new URL(exchange.url).searchParams.get("data")).toBe(query);
    expect(new URL(exchange.url).host).toBe("overpass.example.org");
  });

  it("refuses a URL that is too long", () => {
    expect(() => overpassExchange("x".repeat(MAX_URL_LENGTH), agent)).toThrow(/fewer selectors/);
  });
});

describe("isOsmArea", () => {
  it("follows area=yes and area=no first, then the rules of each key", () => {
    expect(isOsmArea({ building: "yes" })).toBe(true);
    expect(isOsmArea({ building: "yes", area: "no" })).toBe(false);
    expect(isOsmArea({ highway: "residential" })).toBe(false);
    expect(isOsmArea({ highway: "residential", area: "yes" })).toBe(true);
    expect(isOsmArea({ highway: "rest_area" })).toBe(true);
    expect(isOsmArea({ natural: "coastline" })).toBe(false);
    expect(isOsmArea({ natural: "water" })).toBe(true);
    expect(isOsmArea({ barrier: "fence" })).toBe(false);
    expect(isOsmArea({ amenity: "no" })).toBe(false);
    expect(isOsmArea({ name: "A" })).toBe(false);
  });
});

describe("joinRings", () => {
  it("joins lines at their ends, also a reversed line, and counts the lines with no ring", () => {
    const a: Position[] = [[0, 0], [1, 0], [1, 1]];
    const b: Position[] = [[0, 0], [0, 1], [1, 1]];
    const lone: Position[] = [[5, 5], [6, 6]];
    const { rings, open } = joinRings([a, lone, b]);
    expect(rings).toEqual([[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]]);
    expect(open).toBe(1);
  });

  it("joins a line that starts at the end of the ring", () => {
    const { rings, open } = joinRings([[[0, 0], [1, 0]], [[1, 0], [1, 1]], [[1, 1], [0, 0]]]);
    expect(rings).toEqual([[[0, 0], [1, 0], [1, 1], [0, 0]]]);
    expect(open).toBe(0);
  });

  it("gives two rings for two rings that touch at one point", () => {
    // The lines meet four at a time at 0, 0. The second line of the input leaves the first ring.
    const lines: Position[][] = [[[1, 1], [0, 0]], [[0, 0], [-1, -1]], [[-1, -1], [-1, 0], [0, 0]], [[0, 0], [1, 0], [1, 1]]];
    const { rings, open } = joinRings(lines);
    expect(open).toBe(0);
    expect(rings.map((ring) => ring.length).sort()).toEqual([4, 4]);
    for (const ring of rings) expect(new Set(ring.slice(1).map(String)).size).toBe(ring.length - 1);
  });

  it("joins 40 000 lines of one ring in random order (a quadratic join goes past the time limit of the test)", () => {
    const count = 40_000;
    const at = (index: number): Position => [Math.cos((index / count) * 2 * Math.PI), Math.sin((index / count) * 2 * Math.PI)];
    // 7919 has no common factor with the count, so each line comes one time
    const lines = Array.from({ length: count }, (_, index) => (index * 7919) % count).map((index): Position[] => [at(index), at((index + 1) % count)]);
    const { rings, open } = joinRings(lines);
    expect([rings.length, open, rings[0]?.length]).toEqual([1, 0, count + 1]);
  });

  it("gives back each ring that a cut divides into lines, in any order and direction of the lines", () => {
    const ringOf = (at: number, size: number): Position[] =>
      Array.from({ length: size + 1 }, (_, step): Position => [10 * at + (step % size === 0 ? 1 : Math.cos((2 * Math.PI * step) / size)), step % size === 0 ? 0 : Math.sin((2 * Math.PI * step) / size)]);
    const cut = fc.record({ size: fc.integer({ min: 3, max: 12 }), parts: fc.integer({ min: 1, max: 4 }), flips: fc.array(fc.boolean(), { minLength: 4, maxLength: 4 }) });
    fc.assert(
      fc.property(fc.array(cut, { minLength: 1, maxLength: 5 }), fc.integer({ min: 0, max: 1000 }), (cuts, turn) => {
        const expected = cuts.map(({ size }, at) => ringOf(at, size));
        const lines = cuts.flatMap(({ size, parts, flips }, at) => {
          const ring = ringOf(at, size);
          const step = Math.ceil(size / parts);
          return Array.from({ length: Math.ceil(size / step) }, (_, part) => {
            const line = ring.slice(part * step, part * step + step + 1);
            return flips[part] === true ? line.reverse() : line;
          });
        });
        const shift = turn % lines.length;
        const { rings, open } = joinRings([...lines.slice(shift), ...lines.slice(0, shift)]);
        const keys = (ring: readonly Position[]): string => [...new Set(ring.map(String))].sort().join(" ");
        expect(open).toBe(0);
        expect(rings.map(keys).sort()).toEqual(expected.map(keys).sort());
      }),
      { numRuns: 200, seed: seedOf("geo-join-rings") }
    );
  });
});

describe("osmFeatures", () => {
  const answer = (elements: unknown[], extra: Record<string, unknown> = {}) => ({
    version: 0.6,
    osm3s: { timestamp_osm_base: "2026-01-01T00:00:00Z", copyright: "The data is from OpenStreetMap, ODbL 1.0." },
    elements,
    ...extra,
  });

  it("gives a point for a node, a polygon for a closed area and a line for another way", () => {
    const result = osmFeatures(
      answer([
        { type: "node", id: 1, lat: 0.001, lon: 0.002, tags: { amenity: "shelter", name: "Shelter A" } },
        { type: "way", id: 2, geometry: [...square].reverse(), tags: { building: "yes" } },
        { type: "way", id: 3, geometry: square, tags: { highway: "residential" } },
        { type: "way", id: 4, geometry: [point(0, 0), point(0.001, 0.001)], tags: { highway: "path" } },
      ])
    );
    const [shelter, building, loop, path] = result.collection.features;
    expect(shelter).toEqual({ type: "Feature", id: "node/1", geometry: { type: "Point", coordinates: [0.002, 0.001] }, properties: { amenity: "shelter", name: "Shelter A" } });
    expect(building?.geometry.type).toBe("Polygon");
    expect(ringWinding((building?.geometry as Polygon).coordinates[0]!)).toBe("counterclockwise");
    expect(loop?.geometry.type).toBe("LineString");
    expect(path?.geometry).toEqual({ type: "LineString", coordinates: [[0, 0], [0.001, 0.001]] });
    expect(result.dataAt).toBe("2026-01-01T00:00:00Z");
    expect(result.attribution).toBe("The data is from OpenStreetMap, ODbL 1.0.");
    expect(result.skipped).toEqual([]);
  });

  it("joins the ways of a multipolygon, and puts each inner ring in its outer ring", () => {
    const outerA = [point(0, 0), point(0.01, 0), point(0.01, 0.01)];
    const outerB = [point(0, 0), point(0, 0.01), point(0.01, 0.01)];
    const inner = [point(0.004, 0.004), point(0.006, 0.004), point(0.006, 0.006), point(0.004, 0.006), point(0.004, 0.004)];
    const far = [point(0.5, 0.5), point(0.6, 0.5), point(0.6, 0.6), point(0.5, 0.5)];
    const result = osmFeatures(
      answer([
        {
          type: "relation",
          id: 5,
          tags: { type: "multipolygon", landuse: "residential" },
          members: [
            { type: "way", ref: 51, role: "outer", geometry: outerA },
            { type: "way", ref: 52, role: "outer", geometry: outerB },
            { type: "way", ref: 53, role: "inner", geometry: inner },
            { type: "way", ref: 54, role: "inner", geometry: far },
            { type: "node", ref: 55, role: "label", lat: 0.005, lon: 0.005 },
          ],
        },
      ])
    );
    const feature = result.collection.features[0]!;
    expect(feature.id).toBe("relation/5");
    const polygon = feature.geometry as Polygon;
    expect(polygon.type).toBe("Polygon");
    expect(polygon.coordinates).toHaveLength(2);
    expect(ringWinding(polygon.coordinates[0]!)).toBe("counterclockwise");
    expect(ringWinding(polygon.coordinates[1]!)).toBe("clockwise");
    expect(result.skipped).toEqual([{ id: "relation/5", reason: "the feature is not complete: an inner ring is outside each outer ring" }]);
  });

  it("gives a multipolygon for two outer rings, and the lines of the ways of another relation", () => {
    const second = square.map(({ lat, lon }) => point(lon + 0.005, lat));
    const result = osmFeatures(
      answer([
        { type: "relation", id: 6, tags: { type: "multipolygon", building: "yes" }, members: [{ type: "way", role: "outer", geometry: square }, { type: "way", role: "outer", geometry: second }] },
        { type: "relation", id: 7, tags: { type: "route", route: "evacuation" }, members: [{ type: "way", role: "", geometry: [point(0, 0), point(0.001, 0)] }] },
      ])
    );
    expect(result.collection.features.map((feature) => feature.geometry.type)).toEqual(["MultiPolygon", "MultiLineString"]);
  });

  it("puts an inner ring that touches the border of a second outer ring in its own outer ring", () => {
    const ring = (west: number, south: number, size: number) => [point(west, south), point(west + size, south), point(west + size, south + size), point(west, south + size), point(west, south)];
    const members = [
      { type: "way", role: "outer", geometry: ring(0, 0, 0.02) },
      { type: "way", role: "outer", geometry: ring(0.02, 0, 0.02) },
      // The first point of the inner ring is on the line that the two outer rings share
      { type: "way", role: "inner", geometry: ring(0.02, 0.005, 0.01) },
    ];
    const [area] = osmFeatures(answer([{ type: "relation", id: 1, tags: { type: "multipolygon", natural: "water" }, members }])).collection.features;
    const geometry = area?.geometry as MultiPolygon;
    expect(geometry.coordinates.map((polygon) => [polygon[0]![0]![0], polygon.length])).toEqual([[0, 1], [0.02, 2]]);
    expect(locatePoint({ lat: 0.01, lon: 0.025 }, geometry)).toBe("outside");
  });

  it("reads a tag with the name of a member of each object", () => {
    for (const key of ["constructor", "toString", "hasOwnProperty"]) {
      expect(isOsmArea({ [key]: "yes" })).toBe(false);
      expect(osmFeatures(answer([{ type: "way", id: 1, geometry: square, tags: { [key]: "yes" } }])).collection.features[0]?.geometry.type).toBe("LineString");
    }
  });

  it("puts each element with no geometry in skipped, with its reason", () => {
    const result = osmFeatures(
      answer([
        { type: "node", id: 8, tags: {} },
        { type: "way", id: 9, nodes: [1, 2], tags: { highway: "path" } },
        { type: "relation", id: 10, tags: { type: "multipolygon" }, members: [{ type: "way", role: "outer", geometry: [point(0, 0), point(1, 1)] }] },
      ])
    );
    expect(result.collection.features).toEqual([]);
    expect(result.skipped.map((skip) => skip.id)).toEqual(["node/8", "way/9", "relation/10"]);
    expect(result.skipped[2]?.reason).toMatch(/no closed outer ring/);
  });

  it("keeps only the tags with a text value, and gives the default attribution", () => {
    const result = osmFeatures({ elements: [{ type: "node", id: 11, lat: 0, lon: 0, tags: { name: "A", bad: 3 } }] });
    expect(result.collection.features[0]?.properties).toEqual({ name: "A" });
    expect(result.attribution).toBe(OSM_ATTRIBUTION);
    expect(result.dataAt).toBeUndefined();
  });

  it("refuses an answer with no elements, and an answer with a runtime error", () => {
    expect(() => osmFeatures("<html>")).toThrow(/not an Overpass answer/);
    expect(() => osmFeatures(answer([], { remark: 'runtime error: Query timed out in "query" at line 1 after 60 seconds.' }))).toThrow(/Overpass stopped the query/);
  });

  it("skips a node out of the map, for example with the latitude 91", () => {
    const result = osmFeatures(answer([{ type: "node", id: 1, lat: 91, lon: 0, tags: { amenity: "shelter" } }, { type: "node", id: 2, lat: 0, lon: 181, tags: { amenity: "shelter" } }]));
    expect(result.collection.features).toEqual([]);
    expect(result.skipped.map(({ id, reason }) => [id, reason])).toEqual([["node/1", "it has no coordinates on the map"], ["node/2", "it has no coordinates on the map"]]);
  });

  it("skips an element with no geometry, and tells the reason", () => {
    const line = [point(0, 0), point(0.001, 0)];
    const result = osmFeatures(
      answer([
        null,
        { type: "way", id: 10, geometry: [null, point(0, 0)], tags: { highway: "path" } },
        { type: "way", id: 11, geometry: [{ lat: 0 }, point(0, 0)], tags: { highway: "path" } },
        { type: "relation", id: 12, tags: { type: "multipolygon" }, members: [{ type: "way", role: "outer" }, { type: "way", role: "outer", geometry: square }] },
        { type: "relation", id: 13 },
        { type: "relation", id: 14, tags: { type: "route" }, members: [{ type: "way", geometry: line }, { type: "way" }, { type: "node", ref: 1 }] },
      ])
    );
    expect(result.collection.features.map((item) => [item.id, item.geometry.type])).toEqual([
      ["relation/12", "Polygon"],
      ["relation/14", "MultiLineString"],
    ]);
    expect(result.skipped).toEqual([
      { id: "element/0", reason: "it is not an element: the answer has a different value there" },
      { id: "way/10", reason: "it has no complete geometry (use out geom)" },
      { id: "way/11", reason: "it has no complete geometry (use out geom)" },
      { id: "relation/12", reason: "the feature is not complete: a member way has no geometry" },
      { id: "relation/13", reason: "a relation of type unknown with no complete member way" },
      { id: "relation/14", reason: "the feature is not complete: member ways with no complete geometry: 1" },
    ]);
  });
});

describe("arcgisExchange", () => {
  const layerUrl = "https://gis.example.org/arcgis/rest/services/Zones/FeatureServer/0";

  it("asks for one page of GeoJSON in WGS84 that intersects the box", () => {
    const exchange = arcgisExchange({ layerUrl, bbox: box, offset: 2000, pageSize: 1000, userAgent: agent, outFields: ["ZONE", "NAME"] });
    const url = new URL(exchange.url);
    expect(url.pathname).toBe("/arcgis/rest/services/Zones/FeatureServer/0/query");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      where: "1=1",
      geometry: "0,0,0.01,0.01",
      geometryType: "esriGeometryEnvelope",
      inSR: "4326",
      spatialRel: "esriSpatialRelIntersects",
      outFields: "ZONE,NAME",
      returnGeometry: "true",
      outSR: "4326",
      resultOffset: "2000",
      resultRecordCount: "1000",
      f: "geojson",
    });
    expect(exchange.headers["user-agent"]).toBe(agent);
  });

  it("asks for no geometry, or for simplified geometries", () => {
    const none = new URL(arcgisExchange({ layerUrl, bbox: box, offset: 0, pageSize: 10, userAgent: agent, returnGeometry: false, maxAllowableOffset: 0.001 }).url);
    expect(none.searchParams.get("returnGeometry")).toBe("false");
    expect(none.searchParams.has("maxAllowableOffset")).toBe(false);
    const simple = new URL(arcgisExchange({ layerUrl, bbox: box, offset: 0, pageSize: 10, userAgent: agent, maxAllowableOffset: 0.00001 }).url);
    expect(simple.searchParams.get("returnGeometry")).toBe("true");
    expect(simple.searchParams.get("maxAllowableOffset")).toBe("0.00001");
    for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => arcgisExchange({ layerUrl, bbox: box, offset: 0, pageSize: 10, userAgent: agent, maxAllowableOffset: bad })).toThrow(/maxAllowableOffset/);
    }
  });

  it("refuses a URL that is not a layer, a box across the antimeridian and a bad page", () => {
    expect(isArcgisLayerUrl(layerUrl)).toBe(true);
    expect(isArcgisLayerUrl("https://gis.example.org/arcgis/rest/services/Zones/MapServer/3/")).toBe(true);
    expect(isArcgisLayerUrl("https://gis.example.org/arcgis/rest/services/Zones/FeatureServer")).toBe(false);
    expect(isArcgisLayerUrl(`${layerUrl}?f=json`)).toBe(false);
    expect(isArcgisLayerUrl("ftp://gis.example.org/FeatureServer/0")).toBe(false);
    expect(() => arcgisExchange({ layerUrl: "https://gis.example.org/", bbox: box, offset: 0, pageSize: 1, userAgent: agent })).toThrow(/not the URL of an ArcGIS layer/);
    expect(() => arcgisExchange({ layerUrl, bbox: { ...box, west: 1, east: -1 }, offset: 0, pageSize: 1, userAgent: agent })).toThrow(/antimeridian/);
    expect(() => arcgisExchange({ layerUrl, bbox: box, offset: -1, pageSize: 1, userAgent: agent })).toThrow(/offset/);
    expect(isArcgisLayerUrl("not a URL")).toBe(false);
    expect(() => arcgisExchange({ layerUrl, bbox: box, where: `ZONE IN (${"1,".repeat(MAX_URL_LENGTH)}1)`, offset: 0, pageSize: 1, userAgent: agent })).toThrow(new RegExp(`more than ${MAX_URL_LENGTH}`));
  });
});

describe("arcgisPage", () => {
  const feature = { type: "Feature", id: 1, geometry: { type: "Point", coordinates: [0, 0] }, properties: { ZONE: "A" } };

  it("gives the features, and tells of more features from exceededTransferLimit", () => {
    expect(arcgisPage({ type: "FeatureCollection", features: [feature] })).toEqual({ features: [feature], more: false });
    expect(arcgisPage({ type: "FeatureCollection", features: [], properties: { exceededTransferLimit: true } }).more).toBe(true);
    expect(arcgisPage({ type: "FeatureCollection", features: [], exceededTransferLimit: true }).more).toBe(true);
  });

  it("refuses an error of ArcGIS, an answer that is not a collection and a bad feature", () => {
    expect(() => arcgisPage({ error: { code: 400, message: "Invalid query parameters", details: [] } })).toThrow(/refused the query: 400 Invalid query parameters/);
    expect(() => arcgisPage({ type: "Feature" })).toThrow(/not a GeoJSON feature collection/);
    expect(() => arcgisPage({ type: "FeatureCollection", features: [{ type: "Point" }] })).toThrow(/not a GeoJSON feature/);
    expect(() => arcgisPage({ type: "FeatureCollection", features: [{ type: "Feature", geometry: 3 }] })).toThrow(/geometry/);
    expect(() => arcgisPage({ error: {} })).toThrow(/refused the query: no code$/);
  });

  it("gives a feature with no id, no geometry and no properties", () => {
    expect(arcgisPage({ type: "FeatureCollection", features: [{ type: "Feature", id: { a: 1 }, geometry: null, properties: "none" }] }).features).toEqual([
      { type: "Feature", geometry: null, properties: null },
    ]);
  });
});

describe("ogcItemsUrl", () => {
  // A made-up server, and a box in Kansas.
  const itemsUrl = "https://ogc.example.org/ogcapi/v0/collections/monitoring-locations/items";
  const kansas = { west: -97.4, south: 38.8, east: -97.3, north: 38.9 };

  it("asks for one page of the items in a box, with the filters and the properties", () => {
    const url = new URL(
      ogcItemsUrl({ itemsUrl, bbox: kansas, params: { f: "json", site_type_code: "SP" }, properties: ["id", "name"], datetime: "2024-01-01T00:00:00Z/..", limit: 500, offset: 1000 })
    );
    expect(url.origin + url.pathname).toBe(itemsUrl);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      f: "json",
      site_type_code: "SP",
      bbox: "-97.4,38.8,-97.3,38.9",
      datetime: "2024-01-01T00:00:00Z/..",
      properties: "id,name",
      limit: "500",
      offset: "1000",
    });
  });

  it("gives a CQL2 filter with its language, and no box, no offset and no properties by default", () => {
    const text = new URL(ogcItemsUrl({ itemsUrl, filter: "site_type_code = 'SP'", limit: 10 }));
    expect(Object.fromEntries(text.searchParams)).toEqual({ filter: "site_type_code = 'SP'", "filter-lang": "cql2-text", limit: "10" });
    const json = new URL(ogcItemsUrl({ itemsUrl, filter: '{"op":"=","args":[{"property":"a"},1]}', filterLang: "cql2-json", properties: [], limit: 10 }));
    expect(json.searchParams.get("filter-lang")).toBe("cql2-json");
    expect(json.searchParams.has("properties")).toBe(false);
  });

  it("keeps the parameters of the URL, and gives a box across the antimeridian as one box", () => {
    const url = new URL(ogcItemsUrl({ itemsUrl: `${itemsUrl}/?api_key=k&limit=3`, bbox: { west: 179.9, south: 0, east: -179.9, north: 0.1 }, limit: 7 }));
    expect(url.searchParams.get("api_key")).toBe("k");
    expect(url.searchParams.get("limit")).toBe("7");
    expect(url.searchParams.get("bbox")).toBe("179.9,0,-179.9,0.1");
  });

  it("tells the URL of the items of a collection", () => {
    expect(isOgcItemsUrl(itemsUrl)).toBe(true);
    expect(isOgcItemsUrl("http://localhost:5000/collections/lakes/items/")).toBe(true);
    expect(isOgcItemsUrl("https://ogc.example.org/collections/lakes")).toBe(false);
    expect(isOgcItemsUrl("https://ogc.example.org/collections//items")).toBe(false);
    expect(isOgcItemsUrl("https://ogc.example.org/items")).toBe(false);
    expect(isOgcItemsUrl(`${itemsUrl}#top`)).toBe(false);
    expect(isOgcItemsUrl("ftp://ogc.example.org/collections/lakes/items")).toBe(false);
    expect(isOgcItemsUrl("not a URL")).toBe(false);
  });

  it("refuses a URL that is not the items, a bad box, a reserved parameter, a bad page and a long URL", () => {
    expect(() => ogcItemsUrl({ itemsUrl: "https://ogc.example.org/collections/lakes", limit: 1 })).toThrow(/not the URL of the items/);
    expect(() => ogcItemsUrl({ itemsUrl, bbox: { ...kansas, south: 39 }, limit: 1 })).toThrow(/not on the map/);
    for (const name of [...OGC_RESERVED_PARAMS, ""]) expect(() => ogcItemsUrl({ itemsUrl, params: { [name]: "1" }, limit: 1 })).toThrow(/not permitted/);
    for (const limit of [0, 1.5, Number.NaN]) expect(() => ogcItemsUrl({ itemsUrl, limit })).toThrow(/limit/);
    for (const offset of [-1, 0.5]) expect(() => ogcItemsUrl({ itemsUrl, limit: 1, offset })).toThrow(/offset/);
    expect(() => ogcItemsUrl({ itemsUrl, filter: "a".repeat(MAX_URL_LENGTH), limit: 1 })).toThrow(new RegExp(`more than ${MAX_URL_LENGTH}`));
  });
});

describe("ogcExchange", () => {
  it("asks for GeoJSON with the User-Agent of the caller", () => {
    const url = "https://ogc.example.org/collections/lakes/items?limit=10";
    expect(ogcExchange(url, agent)).toEqual({ method: "GET", url, headers: { accept: "application/geo+json, application/json", "user-agent": agent }, body: null });
  });

  it("refuses a URL that is not HTTP and a long URL", () => {
    expect(() => ogcExchange("file:///etc/hosts", agent)).toThrow(/not an HTTP/);
    expect(() => ogcExchange("not a URL", agent)).toThrow(/not an HTTP/);
    expect(() => ogcExchange(`https://ogc.example.org/?q=${"a".repeat(MAX_URL_LENGTH)}`, agent)).toThrow(/more than/);
  });
});

describe("ogcPage", () => {
  const pageUrl = "https://ogc.example.org/collections/lakes/items?limit=1";
  const feature = { type: "Feature", id: "KS-1", geometry: { type: "Point", coordinates: [-97.35, 38.85] }, properties: { name: "A pond" } };
  const collection = (links: unknown[], extra: Record<string, unknown> = {}) => ({ type: "FeatureCollection", features: [feature], links, ...extra });

  it("gives the features, the next link and the counts", () => {
    const next = { rel: "next", type: "application/geo+json", href: "https://ogc.example.org/collections/lakes/items?limit=1&offset=1" };
    expect(ogcPage(collection([{ rel: "self", href: pageUrl }, next], { numberMatched: 2, numberReturned: 1 }))).toEqual({
      features: [feature],
      next: next.href,
      more: true,
      numberMatched: 2,
      numberReturned: 1,
    });
    expect(ogcPage(collection([{ rel: "self", href: pageUrl }], { numberMatched: -1, numberReturned: 1.5 }))).toEqual({ features: [feature], next: null, more: false });
    expect(ogcPage({ type: "FeatureCollection", features: [] })).toEqual({ features: [], next: null, more: false });
  });

  it("takes the next link to JSON before a link to HTML, and resolves a relative link on the page URL", () => {
    const links = [
      { rel: "next", type: "text/html", href: "https://ogc.example.org/collections/lakes/items?f=html&offset=1" },
      { rel: "next", type: "application/json; charset=utf-8", href: "?offset=1&limit=1" },
    ];
    expect(ogcPage(collection(links), pageUrl).next).toBe("https://ogc.example.org/collections/lakes/items?offset=1&limit=1");
    expect(ogcPage(collection([links[0], { rel: "next", type: 3, href: "x" }]), pageUrl).next).toBe(links[0]!.href);
    expect(ogcPage(collection([{ rel: "next", href: "" }, { rel: "next" }, "link"])).next).toBeNull();
    expect(() => ogcPage(collection([links[1]]))).toThrow(/relative and there is no page URL/);
  });

  it("refuses an exception of the server, an answer that is not a collection and a bad feature", () => {
    expect(() => ogcPage({ code: "InvalidParameterValue", description: "Invalid bbox" })).toThrow(/refused the query: InvalidParameterValue Invalid bbox/);
    expect(() => ogcPage({ code: "NotFound" })).toThrow(/refused the query: NotFound$/);
    expect(() => ogcPage({ type: "Feature" })).toThrow(/not a GeoJSON feature collection/);
    expect(() => ogcPage(null)).toThrow(/not a GeoJSON feature collection/);
    expect(() => ogcPage({ type: "FeatureCollection", features: [{ type: "Point" }] })).toThrow(/not a GeoJSON feature/);
    expect(() => ogcPage({ type: "FeatureCollection", features: [{ type: "Feature", geometry: 3 }] })).toThrow(/geometry/);
  });
});
