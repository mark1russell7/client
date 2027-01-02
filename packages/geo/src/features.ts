/**
 * The map data of an area as GeoJSON. The sources are OpenStreetMap (the Overpass API), an ArcGIS
 * feature layer and an OGC API Features collection. The request builders and the extractors are
 * pure functions. The procedures `geo.osmFeatures`, `geo.arcgisFeatures` and `geo.ogcFeatures`
 * send the requests through `polite-crawler/api`.
 */

import { withoutEndSlash } from "@mark1russell7/files/url-path";
import { isRecord } from "@mark1russell7/optional/read";
import { locatePoint, parseGeometry, rewind, type BBox, type Geometry, type MultiPolygon, type Polygon, type Position } from "@mark1russell7/geo";
import type { Exchange } from "polite-crawler/api";
import { arcgisErrorText } from "./service.js";

/** The main public Overpass server. Its policy asks for a User-Agent and for moderate use. */
export const OVERPASS_URL = "https://overpass-api.de/api/interpreter";

/** The longest URL of a request. Many servers refuse a longer URL. */
export const MAX_URL_LENGTH = 8000;

/** A kind of OpenStreetMap element. */
export type OsmKind = "node" | "way" | "relation";

/** One selector of OpenStreetMap elements: a tag key, its values (any value when absent) and the kinds of elements (each kind when absent). */
export interface OsmSelector {
  readonly key: string;
  readonly values?: readonly string[] | undefined;
  readonly kinds?: readonly OsmKind[] | undefined;
}

/** A feature of OpenStreetMap: its id (for example `way/123`), its geometry and its tags. */
export type OsmFeature = {
  readonly type: "Feature";
  readonly id: string;
  readonly geometry: Geometry;
  readonly properties: Readonly<Record<string, string>>;
};

/** An element that has no feature, and the reason. */
export type SkippedElement = { readonly id: string; readonly reason: string };

/** The features of an Overpass answer, the elements with no feature, and the facts of the data. */
export type OsmFeatures = {
  readonly collection: { readonly type: "FeatureCollection"; readonly features: readonly OsmFeature[] };
  readonly skipped: readonly SkippedElement[];
  /** This value is the time of the OpenStreetMap data of the server, when the answer has it. */
  readonly dataAt?: string | undefined;
  /** This value is the copyright text of the answer. */
  readonly attribution: string;
};

/** A feature of an ArcGIS layer, as the layer gives it in GeoJSON. */
export type ArcgisFeature = {
  readonly type: "Feature";
  readonly id?: string | number | undefined;
  readonly geometry: Geometry | null;
  readonly properties: Readonly<Record<string, unknown>> | null;
};

/** One page of the answer of an ArcGIS layer query. */
export type ArcgisPage = {
  readonly features: readonly ArcgisFeature[];
  /** This value is true when the layer has more features after this page. */
  readonly more: boolean;
};

/** The text of the OpenStreetMap license, when the answer of the server has no copyright text. */
export const OSM_ATTRIBUTION = "© OpenStreetMap contributors, ODbL 1.0";

/**
 * The tag rules that make a closed way an area, from the page "Overpass turbo/Polygon Features"
 * of the OpenStreetMap wiki. `all` makes each value an area. `only` and `except` hold the values
 * that are areas, or the values that are not areas.
 */
export const OSM_AREA_RULES: Readonly<Record<string, "all" | { readonly only: readonly string[] } | { readonly except: readonly string[] }>> = {
  building: "all",
  "building:part": "all",
  landuse: "all",
  amenity: "all",
  leisure: "all",
  boundary: "all",
  place: "all",
  shop: "all",
  tourism: "all",
  historic: "all",
  public_transport: "all",
  office: "all",
  military: "all",
  ruins: "all",
  "area:highway": "all",
  craft: "all",
  golf: "all",
  indoor: "all",
  highway: { only: ["services", "rest_area", "escape", "elevator"] },
  natural: { except: ["coastline", "cliff", "ridge", "arete", "tree_row"] },
  waterway: { only: ["riverbank", "dock", "boatyard", "dam"] },
  barrier: { only: ["city_wall", "ditch", "hedge", "retaining_wall", "wall", "spikes"] },
  railway: { only: ["station", "turntable", "roundhouse", "platform"] },
  man_made: { except: ["cutline", "embankment", "pipeline"] },
  power: { only: ["plant", "substation", "generator", "transformer"] },
  aeroway: { except: ["taxiway"] },
};

/**
 * This function tells if a closed way with these tags is an area. The tag `area=yes` makes an
 * area, and `area=no` makes a line. Otherwise, `OSM_AREA_RULES` decides.
 */
export function isOsmArea(tags: Readonly<Record<string, string>>): boolean {
  if (tags["area"] === "yes") return true;
  if (tags["area"] === "no") return false;
  for (const [key, value] of Object.entries(tags)) {
    // A tag key can be the name of a member of each object, for example `constructor`
    const rule = Object.hasOwn(OSM_AREA_RULES, key) ? OSM_AREA_RULES[key] : undefined;
    if (rule === undefined || value === "no") continue;
    if (rule === "all") return true;
    if ("only" in rule ? rule.only.includes(value) : !rule.except.includes(value)) return true;
  }
  return false;
}

/** This function gives the parts of a box: two parts when the box crosses the antimeridian, else the box. */
export function bboxParts(box: BBox): BBox[] {
  return box.west <= box.east ? [box] : [{ ...box, east: 180 }, { ...box, west: -180 }];
}

/** This function gives a text in quotes for Overpass QL. It refuses a control character. */
function qlString(text: string): string {
  if (/[\u0000-\u001f\u007f]/.test(text)) throw new RangeError("A key or a value of a selector has a control character");
  return `"${text.replace(/[\\"]/g, "\\$&")}"`;
}

/** This function gives a number of a box for Overpass QL, with no exponent. `checkBox` refuses each value that is not on the map first. */
function qlNumber(value: number): string {
  return value.toFixed(7);
}

/** This function refuses a box that is not on the map, or that has its south north of its north. */
function checkBox(box: BBox): void {
  const { west, south, east, north } = box;
  const onMap = [west, east].every((lon) => lon >= -180 && lon <= 180) && [south, north].every((lat) => lat >= -90 && lat <= 90);
  if (!onMap || !(south <= north)) throw new RangeError("The box is not on the map, or its south is north of its north");
}

/**
 * This function gives the Overpass QL query of the elements that a selector selects in a box,
 * with their geometry (`out geom`). A box that crosses the antimeridian gives two parts.
 *
 * @throws RangeError when there is no selector, when the box is not on the map, or when a key or a value has a control character.
 * @throws RangeError when a selector has an empty list of values or of kinds. Give no list for each value or each kind.
 */
export function overpassQuery(box: BBox, selectors: readonly OsmSelector[], timeoutSeconds = 60): string {
  if (selectors.length === 0) throw new RangeError("Give at least one selector");
  if (!Number.isInteger(timeoutSeconds) || timeoutSeconds < 1) throw new RangeError("The time limit is not a positive whole number of seconds");
  checkBox(box);
  const statements: string[] = [];
  for (const part of bboxParts(box)) {
    const area = `(${qlNumber(part.south)},${qlNumber(part.west)},${qlNumber(part.north)},${qlNumber(part.east)})`;
    for (const selector of selectors) {
      if (selector.values?.length === 0 || selector.kinds?.length === 0) {
        throw new RangeError(`The selector of the key ${JSON.stringify(selector.key)} has an empty list of values or of kinds: give no list for each of them`);
      }
      const values = [...new Set(selector.values ?? [])];
      const filter =
        values.length === 0
          ? `[${qlString(selector.key)}]`
          : values.length === 1
            ? `[${qlString(selector.key)}=${qlString(values[0]!)}]`
            : `[${qlString(selector.key)}~${qlString(`^(${values.map((value) => value.replace(/[\\^$.|?*+()[\]{}]/g, "\\$&")).join("|")})$`)}]`;
      const kinds = new Set(selector.kinds ?? ["node", "way", "relation"]);
      for (const kind of kinds.size === 3 ? ["nwr"] : [...kinds]) statements.push(`${kind}${filter}${area};`);
    }
  }
  return `[out:json][timeout:${timeoutSeconds}];(${statements.join("")});out geom;`;
}

/**
 * This function gives the GET exchange of an Overpass query.
 *
 * @throws RangeError when the URL is longer than `MAX_URL_LENGTH`.
 */
export function overpassExchange(query: string, userAgent: string, baseUrl: string = OVERPASS_URL): Exchange {
  const url = new URL(baseUrl);
  url.searchParams.set("data", query);
  const text = url.toString();
  if (text.length > MAX_URL_LENGTH) throw new RangeError(`The query makes a URL of ${text.length} characters, more than ${MAX_URL_LENGTH}: give fewer selectors or values`);
  return { method: "GET", url: text, headers: { accept: "application/json", "user-agent": userAgent }, body: null };
}

/** This function gives the tags of an element: only the tags with a text value. */
function tagsOf(element: Readonly<Record<string, unknown>>): Record<string, string> {
  const tags: Record<string, string> = {};
  if (isRecord(element["tags"])) for (const [key, value] of Object.entries(element["tags"])) if (typeof value === "string") tags[key] = value;
  return tags;
}

/** This function gives the position of a point of Overpass, or undefined when its coordinates are absent or not on the map. */
function positionOf(point: unknown): Position | undefined {
  if (!isRecord(point)) return undefined;
  const { lat, lon } = point;
  return typeof lat === "number" && typeof lon === "number" && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? [lon, lat] : undefined;
}

/** This function gives the line of a way of Overpass (`out geom`), or undefined when a point is absent. */
function lineOf(geometry: unknown): Position[] | undefined {
  if (!Array.isArray(geometry)) return undefined;
  const line: Position[] = [];
  for (const point of geometry) {
    const position = positionOf(point);
    if (position === undefined) return undefined;
    line.push(position);
  }
  return line;
}

const samePosition = (a: Position, b: Position): boolean => a[0] === b[0] && a[1] === b[1];
const isClosed = (line: readonly Position[]): boolean => line.length >= 4 && samePosition(line[0]!, line[line.length - 1]!);

/** This function gives the key of a position in a map. Two positions with the same key are at the same place. */
const keyOf = (position: Position): string => `${position[0]},${position[1]}`;

/**
 * This function joins the lines of the members of a relation into closed rings. Two lines join where they have the same
 * end point. It also counts the lines that make no closed ring. Lines that join but do not close count as one line.
 *
 * - A ring closes when the path comes again to an end point that it has. Thus two rings that touch at one point are two rings.
 * - A path that cannot continue gives its last line back, and continues from the line before it.
 */
export function joinRings(lines: readonly (readonly Position[])[]): { rings: Position[][]; open: number } {
  const usable = lines.filter((line) => line.length >= 2);
  const ends = new Map<string, number[]>();
  usable.forEach((line, index) => {
    for (const key of new Set([keyOf(line[0]!), keyOf(line[line.length - 1]!)])) {
      const known = ends.get(key);
      if (known === undefined) ends.set(key, [index]);
      else known.push(index);
    }
  });
  const used = new Set<number>();
  // Each end point gives its lines in the input order. The place of an end point moves only forward, so the time is linear.
  const places = new Map<string, number>();
  const nextAt = (key: string): number | undefined => {
    const known = ends.get(key) ?? [];
    let place = places.get(key) ?? 0;
    while (place < known.length && used.has(known[place]!)) place += 1;
    places.set(key, place);
    return known[place];
  };
  const rings: Position[][] = [];
  let open = 0;
  for (let first = 0; first < usable.length; first += 1) {
    if (used.has(first)) continue;
    /** The lines of the path, each in the direction of the path, and the place of each start of a line in the path. */
    const path: (readonly Position[])[] = [];
    const starts = new Map<string, number>();
    let end = keyOf(usable[first]![0]!);
    let next: number | undefined = first;
    let gaveBack = false;
    for (;;) {
      if (next === undefined) {
        const last = path.pop();
        if (last === undefined) break;
        if (!gaveBack) open += 1;
        gaveBack = true;
        end = keyOf(last[0]!);
        starts.delete(end);
        if (path.length === 0) break;
      } else {
        used.add(next);
        gaveBack = false;
        const line: readonly Position[] = usable[next]!;
        const forward = keyOf(line[0]!) === end ? line : [...line].reverse();
        starts.set(end, path.length);
        path.push(forward);
        end = keyOf(forward[forward.length - 1]!);
        const start = starts.get(end);
        if (start !== undefined) {
          const loop = path.splice(start);
          for (const part of loop) starts.delete(keyOf(part[0]!));
          const ring = loop.flatMap((part, index) => (index === 0 ? [...part] : part.slice(1)));
          if (isClosed(ring)) rings.push(ring);
          else open += 1;
          if (path.length === 0) break;
        }
      }
      next = nextAt(end);
    }
  }
  return { rings, open };
}

/** This function gives a point in a closed ring: the middle of the first part of a line of latitude that is in the ring. */
function innerPointOf(ring: readonly Position[]): Position {
  const lats = [...new Set(ring.map((position) => position[1]!))].sort((a, b) => a - b);
  const lat = lats.length < 2 ? lats[0]! : (lats[0]! + lats[1]!) / 2;
  const crossings: number[] = [];
  for (let index = 1; index < ring.length; index += 1) {
    const [lonA, latA] = ring[index - 1] as [number, number];
    const [lonB, latB] = ring[index] as [number, number];
    if (latA > lat !== latB > lat) crossings.push(lonA + ((lat - latA) / (latB - latA)) * (lonB - lonA));
  }
  crossings.sort((a, b) => a - b);
  return crossings.length < 2 ? ring[0]! : [(crossings[0]! + crossings[1]!) / 2, lat];
}

/**
 * This function tells if an inner ring is in an outer ring. The first position of the inner ring that is not on the
 * border of the outer ring decides. When each position is on the border, a point in the inner ring decides.
 */
function isRingInside(inner: readonly Position[], outer: readonly Position[]): boolean {
  const polygon: Polygon = { type: "Polygon", coordinates: [outer] };
  for (const [lon, lat] of inner) {
    const location = locatePoint({ lat: lat!, lon: lon! }, polygon);
    if (location !== "boundary") return location === "inside";
  }
  const [lon, lat] = innerPointOf(inner);
  return locatePoint({ lat: lat!, lon: lon! }, polygon) !== "outside";
}

/** This function gives the area of a multipolygon relation, or a reason when it has none. */
function areaOf(members: readonly Readonly<Record<string, unknown>>[]): { geometry?: Polygon | MultiPolygon; notes: string[] } {
  const outerLines: Position[][] = [];
  const innerLines: Position[][] = [];
  const notes: string[] = [];
  for (const member of members) {
    if (member["type"] !== "way") continue;
    const line = lineOf(member["geometry"]);
    if (line === undefined) {
      notes.push("a member way has no geometry");
      continue;
    }
    (member["role"] === "inner" ? innerLines : outerLines).push(line);
  }
  const outer = joinRings(outerLines);
  const inner = joinRings(innerLines);
  if (outer.open + inner.open > 0) notes.push(`member lines with no closed ring: ${outer.open + inner.open}`);
  if (outer.rings.length === 0) return { notes: [...notes, "it has no closed outer ring"] };
  const polygons: Position[][][] = outer.rings.map((ring) => [ring]);
  for (const ring of inner.rings) {
    const home = polygons.find((polygon) => isRingInside(ring, polygon[0]!));
    if (home === undefined) notes.push("an inner ring is outside each outer ring");
    else home.push(ring);
  }
  const geometry: Polygon | MultiPolygon = polygons.length === 1 ? { type: "Polygon", coordinates: polygons[0]! } : { type: "MultiPolygon", coordinates: polygons };
  return { geometry: rewind(geometry), notes };
}

/** This function gives the geometry of one element of Overpass, or the reason when it has none. */
function geometryOf(
  element: Readonly<Record<string, unknown>>,
  tags: Readonly<Record<string, string>>,
  isArea: (tags: Readonly<Record<string, string>>) => boolean
): { geometry?: Geometry; notes: string[] } {
  if (element["type"] === "node") {
    const position = positionOf(element);
    return position === undefined ? { notes: ["it has no coordinates on the map"] } : { geometry: { type: "Point", coordinates: position }, notes: [] };
  }
  if (element["type"] === "way") {
    const line = lineOf(element["geometry"]);
    if (line === undefined || line.length < 2) return { notes: ["it has no complete geometry (use out geom)"] };
    if (isClosed(line) && isArea(tags)) return { geometry: rewind({ type: "Polygon", coordinates: [line] }), notes: [] };
    return { geometry: { type: "LineString", coordinates: line }, notes: [] };
  }
  const members = Array.isArray(element["members"]) ? element["members"].filter(isRecord) : [];
  if (tags["type"] === "multipolygon" || tags["type"] === "boundary") return areaOf(members);
  const lines = members.filter((member) => member["type"] === "way").map((member) => lineOf(member["geometry"]));
  const complete = lines.filter((line): line is Position[] => line !== undefined && line.length >= 2);
  if (complete.length === 0) return { notes: [`a relation of type ${tags["type"] ?? "unknown"} with no complete member way`] };
  const notes = complete.length < lines.length ? [`member ways with no complete geometry: ${lines.length - complete.length}`] : [];
  return { geometry: { type: "MultiLineString", coordinates: complete }, notes };
}

/** These options change `osmFeatures`. */
export interface OsmFeaturesOptions {
  /** This function tells if a closed way is an area. The default is `isOsmArea`. */
  readonly isArea?: ((tags: Readonly<Record<string, string>>) => boolean) | undefined;
}

/**
 * This function gives the GeoJSON features of an Overpass answer in JSON (`[out:json]` and
 * `out geom`). A node gives a point. A way gives a line, or a polygon when it is a closed area. A
 * multipolygon or a boundary relation gives a polygon or a multipolygon, and another relation
 * gives the lines of its ways. Each element with no geometry goes to `skipped`, with its reason. An item that is not an
 * element also goes there, with the id `element/<index>`.
 *
 * @throws Error when the answer is not an Overpass answer, or when it tells of a runtime error (for example a time-out).
 */
export function osmFeatures(answer: unknown, options: OsmFeaturesOptions = {}): OsmFeatures {
  if (!isRecord(answer) || !Array.isArray(answer["elements"])) throw new Error("The answer is not an Overpass answer in JSON: it has no elements");
  const remark = answer["remark"];
  if (typeof remark === "string" && /runtime error/i.test(remark)) throw new Error(`Overpass stopped the query: ${remark.slice(0, 300)}`);
  const isArea = options.isArea ?? isOsmArea;
  const features: OsmFeature[] = [];
  const skipped: SkippedElement[] = [];
  for (const [index, element] of answer["elements"].entries()) {
    if (!isRecord(element)) {
      skipped.push({ id: `element/${index}`, reason: "it is not an element: the answer has a different value there" });
      continue;
    }
    const id = `${String(element["type"])}/${String(element["id"])}`;
    const tags = tagsOf(element);
    const { geometry, notes } = geometryOf(element, tags, isArea);
    if (geometry === undefined) skipped.push({ id, reason: notes.join("; ") });
    else {
      features.push({ type: "Feature", id, geometry, properties: tags });
      if (notes.length > 0) skipped.push({ id, reason: `the feature is not complete: ${notes.join("; ")}` });
    }
  }
  const facts = isRecord(answer["osm3s"]) ? answer["osm3s"] : {};
  const dataAt = typeof facts["timestamp_osm_base"] === "string" ? facts["timestamp_osm_base"] : undefined;
  const attribution = typeof facts["copyright"] === "string" ? facts["copyright"] : OSM_ATTRIBUTION;
  return { collection: { type: "FeatureCollection", features }, skipped, ...(dataAt !== undefined ? { dataAt } : {}), attribution };
}

/** The options of one page of an ArcGIS layer query. */
export interface ArcgisQuery {
  /** This value is the URL of the layer, for example `https://host/arcgis/rest/services/Name/FeatureServer/0`. */
  readonly layerUrl: string;
  readonly bbox: BBox;
  /** This value is the SQL condition of the query. The default is `1=1`, each feature. */
  readonly where?: string | undefined;
  /** These are the fields of each feature. The default is each field. */
  readonly outFields?: readonly string[] | undefined;
  /** This value is `false` for features with no geometry: a smaller answer when only the fields count. The default is `true`. */
  readonly returnGeometry?: boolean | undefined;
  /**
   * This value is the largest distance in degrees between a geometry and its simplified form (`maxAllowableOffset`).
   * The layer simplifies each geometry. The default is no simplification. For example, 0.00001 degrees is about 1 m.
   */
  readonly maxAllowableOffset?: number | undefined;
  /** This value is the number of features before this page. */
  readonly offset: number;
  /** This value is the largest number of features of the page. */
  readonly pageSize: number;
  readonly userAgent: string;
}

/** This function tells if a URL is the URL of an ArcGIS layer: a `FeatureServer` or a `MapServer` and the number of the layer. */
export function isArcgisLayerUrl(url: string): boolean {
  if (!URL.canParse(url)) return false;
  const parsed = new URL(url);
  return (parsed.protocol === "https:" || parsed.protocol === "http:") && parsed.search === "" && parsed.hash === "" && /\/(FeatureServer|MapServer)\/\d+\/?$/.test(parsed.pathname);
}

/**
 * This function gives the GET exchange of one page of features of an ArcGIS layer in a box, as
 * GeoJSON in WGS84 (`f=geojson`, `outSR=4326`). It gives one exchange for one box: give each part
 * of `bboxParts` to its own query.
 *
 * @throws RangeError when the URL is not the URL of a layer, when the box is not on the map or crosses the antimeridian, or when the page is not valid.
 */
export function arcgisExchange(query: ArcgisQuery): Exchange {
  if (!isArcgisLayerUrl(query.layerUrl)) throw new RangeError("The URL is not the URL of an ArcGIS layer (…/FeatureServer/<n> or …/MapServer/<n>)");
  checkBox(query.bbox);
  if (query.bbox.west > query.bbox.east) throw new RangeError("The box crosses the antimeridian: give each part of bboxParts to its own query");
  if (!Number.isInteger(query.offset) || query.offset < 0 || !Number.isInteger(query.pageSize) || query.pageSize < 1) throw new RangeError("The offset or the page size is not valid");
  if (query.maxAllowableOffset !== undefined && !(Number.isFinite(query.maxAllowableOffset) && query.maxAllowableOffset > 0)) throw new RangeError("The maxAllowableOffset is not a finite number more than 0");
  const { west, south, east, north } = query.bbox;
  // The path ends with the number of the layer and at most one "/" (isArcgisLayerUrl)
  const url = new URL(query.layerUrl);
  url.pathname = `${withoutEndSlash(url.pathname)}/query`;
  const params: Record<string, string> = {
    where: query.where ?? "1=1",
    geometry: `${west},${south},${east},${north}`,
    geometryType: "esriGeometryEnvelope",
    inSR: "4326",
    spatialRel: "esriSpatialRelIntersects",
    outFields: query.outFields === undefined || query.outFields.length === 0 ? "*" : query.outFields.join(","),
    returnGeometry: query.returnGeometry === false ? "false" : "true",
    ...(query.maxAllowableOffset !== undefined && query.returnGeometry !== false ? { maxAllowableOffset: String(query.maxAllowableOffset) } : {}),
    outSR: "4326",
    resultOffset: String(query.offset),
    resultRecordCount: String(query.pageSize),
    f: "geojson",
  };
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  const text = url.toString();
  if (text.length > MAX_URL_LENGTH) throw new RangeError(`The query makes a URL of ${text.length} characters, more than ${MAX_URL_LENGTH}`);
  return { method: "GET", url: text, headers: { accept: "application/geo+json, application/json", "user-agent": query.userAgent }, body: null };
}

/** This function tells if an answer is a GeoJSON feature collection: the type `FeatureCollection` and an array of features. */
function isFeatureCollection(answer: unknown): answer is Readonly<Record<string, unknown>> & { readonly features: readonly unknown[] } {
  return isRecord(answer) && answer["type"] === "FeatureCollection" && Array.isArray(answer["features"]);
}

/**
 * This function gives the features of a GeoJSON feature collection. A feature keeps its id when the id is a string or a
 * number. A feature with no geometry has the geometry `null`.
 *
 * @throws Error when an item is not a feature, or when a geometry is not valid.
 */
function featuresOf(items: readonly unknown[]): ArcgisFeature[] {
  const features: ArcgisFeature[] = [];
  for (const feature of items) {
    if (!isRecord(feature) || feature["type"] !== "Feature") throw new Error("The answer has an item that is not a GeoJSON feature");
    const { id, geometry, properties } = feature;
    const parsed = geometry === null || geometry === undefined ? undefined : parseGeometry(geometry);
    if (parsed?.tag === "err") throw new Error(`The answer has a feature with a geometry that is not valid: ${parsed.error.message}`);
    features.push({
      type: "Feature",
      ...(typeof id === "string" || typeof id === "number" ? { id } : {}),
      geometry: parsed === undefined ? null : parsed.value,
      properties: isRecord(properties) ? properties : null,
    });
  }
  return features;
}

/**
 * This function gives the features of one page of an ArcGIS layer query (`f=geojson`), and tells
 * if the layer has more features (`exceededTransferLimit`).
 *
 * @throws Error when the answer is an ArcGIS error, or when it is not a GeoJSON feature collection.
 */
export function arcgisPage(answer: unknown): ArcgisPage {
  const error = arcgisErrorText(answer);
  if (error !== undefined) throw new Error(`The ArcGIS layer refused the query: ${error}`);
  if (!isFeatureCollection(answer)) throw new Error("The answer is not a GeoJSON feature collection");
  const features = featuresOf(answer.features);
  const more = answer["exceededTransferLimit"] === true || (isRecord(answer["properties"]) && answer["properties"]["exceededTransferLimit"] === true);
  return { features, more };
}

/** A feature of an OGC API Features collection, as the server gives it in GeoJSON. It has the form of `ArcgisFeature`. */
export type OgcFeature = ArcgisFeature;

/** One page of the items of an OGC API Features collection. */
export type OgcPage = {
  readonly features: readonly OgcFeature[];
  /** This value is the URL of the next page (the link with the relation `next`), or `null` on the last page. */
  readonly next: string | null;
  /** This value is true when the page has a link to a next page. */
  readonly more: boolean;
  /** This value is the number of features that match the query, when the server gives it (`numberMatched`). */
  readonly numberMatched?: number | undefined;
  /** This value is the number of features in this page, when the server gives it (`numberReturned`). */
  readonly numberReturned?: number | undefined;
};

/** The language of a filter of an OGC API Features query (OGC API Features Part 3, CQL2). */
export type OgcFilterLang = "cql2-text" | "cql2-json";

/** The options of one page of the items of an OGC API Features collection. */
export interface OgcItemsQuery {
  /** This value is the URL of the items of a collection, for example `https://host/ogcapi/collections/streams/items`. */
  readonly itemsUrl: string;
  /**
   * This value is the box of the query in WGS84 longitude and latitude (CRS84). The default is no box. When `west` is more
   * than `east`, the box crosses the antimeridian, as OGC API Features Part 1 permits.
   */
  readonly bbox?: BBox | undefined;
  /**
   * These are the other query parameters: for example a filter on a property (`site_type: "spring"`), `f` or `bbox-crs`.
   * A parameter of another option is not permitted here.
   */
  readonly params?: Readonly<Record<string, string>> | undefined;
  /** This value is a CQL2 filter (OGC API Features Part 3). The default is no filter. */
  readonly filter?: string | undefined;
  /** This value is the language of `filter`. The default is `cql2-text`. */
  readonly filterLang?: OgcFilterLang | undefined;
  /** This value is the time or the interval of the query, for example `2024-01-01T00:00:00Z/..`. The default is no time. */
  readonly datetime?: string | undefined;
  /** These are the properties of each feature (`properties`). The default is each property. */
  readonly properties?: readonly string[] | undefined;
  /** This value is the largest number of features of the page (`limit`). */
  readonly limit: number;
  /**
   * This value is the number of features before this page (`offset`). Many servers accept it, but the standard pages
   * use the `next` link. The default is no offset.
   */
  readonly offset?: number | undefined;
}

/** The query parameters that the options of `OgcItemsQuery` set. The option `params` cannot set them. */
export const OGC_RESERVED_PARAMS: readonly string[] = ["bbox", "filter", "filter-lang", "datetime", "properties", "limit", "offset"];

/**
 * This function tells if a URL is the URL of the items of an OGC API Features collection: an HTTP or HTTPS URL that ends
 * with `/collections/<id>/items`. The URL can have query parameters, for example a key.
 */
export function isOgcItemsUrl(url: string): boolean {
  if (!URL.canParse(url)) return false;
  const parsed = new URL(url);
  if ((parsed.protocol !== "https:" && parsed.protocol !== "http:") || parsed.hash !== "") return false;
  const segments = parsed.pathname.split("/");
  if (segments[segments.length - 1] === "") segments.pop();
  const count = segments.length;
  return count >= 3 && segments[count - 1] === "items" && segments[count - 2] !== "" && segments[count - 3] === "collections";
}

/**
 * This function gives the URL of one page of the items of an OGC API Features collection. The URL has the box, the
 * filter, the time, the properties and the page. It keeps the query parameters of `itemsUrl`, except the parameters that it sets.
 *
 * @throws RangeError when the URL is not the URL of the items of a collection, or when the box is not on the map.
 * @throws RangeError when a parameter of `params` is not permitted, when the page is not valid, or when the URL is too long.
 */
export function ogcItemsUrl(query: OgcItemsQuery): string {
  if (!isOgcItemsUrl(query.itemsUrl)) throw new RangeError("The URL is not the URL of the items of an OGC API Features collection (…/collections/<id>/items)");
  if (query.bbox !== undefined) checkBox(query.bbox);
  if (!Number.isInteger(query.limit) || query.limit < 1) throw new RangeError("The limit is not a whole number from 1");
  if (query.offset !== undefined && (!Number.isInteger(query.offset) || query.offset < 0)) throw new RangeError("The offset is not a whole number from 0");
  const url = new URL(query.itemsUrl);
  for (const [name, value] of Object.entries(query.params ?? {})) {
    if (name === "" || OGC_RESERVED_PARAMS.includes(name)) throw new RangeError(`The parameter "${name}" is not permitted in params: use its option`);
    url.searchParams.set(name, value);
  }
  if (query.bbox !== undefined) {
    const { west, south, east, north } = query.bbox;
    url.searchParams.set("bbox", `${west},${south},${east},${north}`);
  }
  if (query.filter !== undefined) {
    url.searchParams.set("filter", query.filter);
    url.searchParams.set("filter-lang", query.filterLang ?? "cql2-text");
  }
  if (query.datetime !== undefined) url.searchParams.set("datetime", query.datetime);
  if (query.properties !== undefined && query.properties.length > 0) url.searchParams.set("properties", query.properties.join(","));
  url.searchParams.set("limit", String(query.limit));
  if (query.offset !== undefined) url.searchParams.set("offset", String(query.offset));
  const text = url.toString();
  if (text.length > MAX_URL_LENGTH) throw new RangeError(`The query makes a URL of ${text.length} characters, more than ${MAX_URL_LENGTH}`);
  return text;
}

/**
 * This function gives the GET exchange of one page of an OGC API Features collection: the URL of `ogcItemsUrl`, or the
 * `next` link of a page. It asks for GeoJSON.
 *
 * @throws RangeError when the URL is not an HTTP or HTTPS URL, or when it is too long.
 */
export function ogcExchange(url: string, userAgent: string): Exchange {
  if (!URL.canParse(url) || !["https:", "http:"].includes(new URL(url).protocol)) throw new RangeError("The URL is not an HTTP or HTTPS URL");
  if (url.length > MAX_URL_LENGTH) throw new RangeError(`The URL has ${url.length} characters, more than ${MAX_URL_LENGTH}`);
  return { method: "GET", url, headers: { accept: "application/geo+json, application/json", "user-agent": userAgent }, body: null };
}

/** This function gives a count of an answer when it is a whole number from 0. */
function countOf(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : undefined;
}

/** This function tells if the media type of a link is JSON or GeoJSON, or if the link has no media type. */
function isJsonLink(link: Readonly<Record<string, unknown>>): boolean {
  const type = link["type"];
  if (type === undefined) return true;
  if (typeof type !== "string") return false;
  const media = (type.split(";")[0] ?? "").trim().toLowerCase();
  return media === "application/geo+json" || media === "application/json";
}

/**
 * This function gives the features of one page of the items of an OGC API Features collection, and the URL of the next
 * page. The next page is the link with the relation `next`. A link to JSON or GeoJSON comes before a link to another
 * media type. A relative link takes its base from `pageUrl`, the URL of this page.
 *
 * @throws Error when the answer is an OGC API exception, when it is not a GeoJSON feature collection, or when a
 * feature is not valid.
 * @throws RangeError when the next link is not a URL, or when it is relative and there is no `pageUrl`.
 */
export function ogcPage(answer: unknown, pageUrl?: string): OgcPage {
  if (isRecord(answer) && answer["type"] !== "FeatureCollection" && typeof answer["code"] === "string") {
    throw new Error(`The OGC API server refused the query: ${answer["code"]} ${String(answer["description"] ?? "").slice(0, 300)}`.trim());
  }
  if (!isFeatureCollection(answer)) throw new Error("The answer is not a GeoJSON feature collection");
  const features = featuresOf(answer.features);
  const links = (Array.isArray(answer["links"]) ? answer["links"] : []).filter(
    (link): link is Readonly<Record<string, unknown>> => isRecord(link) && link["rel"] === "next" && typeof link["href"] === "string" && link["href"] !== ""
  );
  const link = links.find(isJsonLink) ?? links[0];
  let next: string | null = null;
  if (link !== undefined) {
    const href = String(link["href"]);
    if (URL.canParse(href)) next = new URL(href).toString();
    else if (pageUrl !== undefined && URL.canParse(href, pageUrl)) next = new URL(href, pageUrl).toString();
    else throw new RangeError("The next link is not a URL, or it is relative and there is no page URL");
  }
  const numberMatched = countOf(answer["numberMatched"]);
  const numberReturned = countOf(answer["numberReturned"]);
  return {
    features,
    next,
    more: next !== null,
    ...(numberMatched !== undefined ? { numberMatched } : {}),
    ...(numberReturned !== undefined ? { numberReturned } : {}),
  };
}
