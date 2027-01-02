/**
 * Web Mercator, the projection of the slippy maps (OpenStreetMap and the others): the pixel of a
 * point at a zoom level, the zoom that fits points into a box, and the 256-pixel tiles that cover a
 * view. The functions are pure and need no network, so a browser bundle can use them.
 * The projection comes from `WEB_MERCATOR` of `@mark1russell7/geo/projection`.
 */

import { WEB_MERCATOR, WEB_MERCATOR_MAX_LATITUDE, WEB_MERCATOR_MAX_METERS } from "@mark1russell7/geo/projection";

/** The size of a map tile, in pixels. */
export const TILE_SIZE = 256;

/** The largest number of tiles that `tilesFor` gives. A view of 7680 by 4320 pixels has fewer than 600 tiles. */
export const MAX_VIEW_TILES = 10_000;

/** The deepest zoom that `fitZoom` and `tilesFor` accept. */
const MAX_ZOOM = 30;

/** A position on the world map at one zoom level, in pixels from the top left corner. */
export interface Pixel {
  readonly x: number;
  readonly y: number;
}

/**
 * This function gives the pixel of a point (degrees) at a zoom level. A longitude out of -180 to 180 gives a pixel out of
 * the world map, on the copy of the world next to it. The map ends at a latitude of about 85.05: a point nearer to a pole gets the
 * pixel at the edge of the map.
 *
 * @throws RangeError when the latitude is not from -90 to 90, or when the longitude is not finite.
 */
export const project = (lat: number, lon: number, zoom: number): Pixel => {
  if (!(Math.abs(lat) <= 90) || !Number.isFinite(lon)) throw new RangeError(`The point ${lat}, ${lon} is not on the map`);
  const scale = TILE_SIZE * 2 ** zoom;
  const onMap = Math.min(Math.max(lat, -WEB_MERCATOR_MAX_LATITUDE), WEB_MERCATOR_MAX_LATITUDE);
  return {
    x: ((lon + 180) / 360) * scale,
    y: (0.5 - WEB_MERCATOR.toPlane({ lat: onMap, lon: 0 }).y / (2 * WEB_MERCATOR_MAX_METERS)) * scale,
  };
};

/** The options of `fitZoom`. */
export interface FitZoomOptions {
  /** The deepest zoom to try, a whole number from 0 to 30 (default 17). */
  readonly deepest?: number;
  /** The part of the box that the points can use (default 0.85: a margin of 15 %). */
  readonly margin?: number;
  /** The zoom for points with no extent: one point, none, or the same point many times (default 14). It is not more than `deepest`. */
  readonly single?: number;
}

/** This function refuses a zoom that is not a whole number from 0 to `MAX_ZOOM`. */
function checkZoom(zoom: number): void {
  if (!Number.isInteger(zoom) || zoom < 0 || zoom > MAX_ZOOM) throw new RangeError(`The zoom ${zoom} is not a whole number from 0 to ${MAX_ZOOM}`);
}

/**
 * This function gives the deepest zoom at which all the points fit in a box of `width` by
 * `height` pixels, with a margin. It gives 1 when the points fit at no zoom from 1, or `deepest` when that is 0.
 *
 * @throws RangeError when a point is not on the map, when the box is not finite, or when `deepest` is not a whole number from 0 to 30.
 */
export const fitZoom = (
  points: ReadonlyArray<{ readonly lat: number; readonly lon: number }>,
  width: number,
  height: number,
  options: FitZoomOptions = {}
): number => {
  const deepest = options.deepest ?? 17;
  checkZoom(deepest);
  if (!Number.isFinite(width) || !Number.isFinite(height)) throw new RangeError(`The box of ${width} by ${height} pixels is not finite`);
  // The pixels at a zoom are the pixels at the zoom 0 times a power of 2, so one pass gives the extent of each zoom
  let [west, east, top, bottom] = [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
  for (const point of points) {
    const { x, y } = project(point.lat, point.lon, 0);
    west = Math.min(west, x);
    east = Math.max(east, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  const wide = east - west;
  const high = bottom - top;
  if (!(wide > 0 || high > 0)) return Math.min(options.single ?? 14, deepest);
  const margin = options.margin ?? 0.85;
  let zoom = deepest;
  while (zoom > 1 && !(wide * 2 ** zoom <= width * margin && high * 2 ** zoom <= height * margin)) zoom -= 1;
  return zoom;
};

/** A tile of a view: its tile numbers (`x` wraps around the world) and its place in the view. */
export interface ViewTile {
  readonly x: number;
  readonly y: number;
  readonly left: number;
  readonly top: number;
}

/**
 * This function gives the tiles that a view of `width` by `height` pixels needs, when the top left
 * corner of the view is at `topLeft`. Each tile has its tile numbers and its position in the view.
 * The tiles above and below the world are left out.
 *
 * @throws RangeError when the corner or the size is not finite, when the zoom is not a whole number from 0 to 30, or when the view
 * needs more than `MAX_VIEW_TILES` tiles.
 */
export const tilesFor = (topLeft: Pixel, width: number, height: number, zoom: number): ViewTile[] => {
  checkZoom(zoom);
  if (![topLeft.x, topLeft.y, width, height].every(Number.isFinite)) {
    throw new RangeError(`The view at ${topLeft.x}, ${topLeft.y} of ${width} by ${height} pixels is not finite`);
  }
  const count = 2 ** zoom;
  const columns = { first: Math.floor(topLeft.x / TILE_SIZE), end: Math.ceil((topLeft.x + width) / TILE_SIZE) };
  const rows = { first: Math.max(0, Math.floor(topLeft.y / TILE_SIZE)), end: Math.min(count, Math.ceil((topLeft.y + height) / TILE_SIZE)) };
  const tiles = Math.max(0, columns.end - columns.first) * Math.max(0, rows.end - rows.first);
  if (tiles > MAX_VIEW_TILES) throw new RangeError(`The view needs ${tiles} tiles, more than ${MAX_VIEW_TILES}`);
  const out: ViewTile[] = [];
  for (let tx = columns.first; tx < columns.end; tx += 1) {
    for (let ty = rows.first; ty < rows.end; ty += 1) {
      out.push({
        x: ((tx % count) + count) % count,
        y: ty,
        left: tx * TILE_SIZE - topLeft.x,
        top: ty * TILE_SIZE - topLeft.y,
      });
    }
  }
  return out;
};
