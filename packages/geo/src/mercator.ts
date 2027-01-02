/**
 * Web Mercator, the projection of the slippy maps (OpenStreetMap and the others): the pixel of a
 * point at a zoom level, the zoom that fits points into a box, and the 256-pixel tiles that cover a
 * view. The functions are pure and need no network, so a browser bundle can use them.
 */

/** The size of a map tile, in pixels. */
export const TILE_SIZE = 256;

/** A position on the world map at one zoom level, in pixels from the top left corner. */
export interface Pixel {
  readonly x: number;
  readonly y: number;
}

/** This function gives the pixel of a point (degrees) at a zoom level. */
export const project = (lat: number, lon: number, zoom: number): Pixel => {
  const scale = TILE_SIZE * 2 ** zoom;
  const sin = Math.sin((lat * Math.PI) / 180);
  return {
    x: ((lon + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale,
  };
};

/** The smallest arc of longitudes that holds all the points: its west end, from -180 to 180, and its size in degrees. */
function longitudeArc(points: ReadonlyArray<{ readonly lon: number }>): { readonly west: number; readonly size: number } {
  const lons = [...new Set(points.map(({ lon }) => ((((lon + 180) % 360) + 360) % 360) - 180))].sort((a, b) => a - b);
  const first = lons[0] ?? 0;
  const last = lons[lons.length - 1] ?? 0;
  // With no wrap, the arc goes from the first to the last. A larger gap between two points puts the arc across the antimeridian.
  let arc = { west: first, size: last - first };
  for (let at = 1; at < lons.length; at += 1) {
    const size = 360 - (lons[at]! - lons[at - 1]!);
    if (size < arc.size) arc = { west: lons[at]!, size };
  }
  return arc;
}

/** The options of `fitZoom`. */
export interface FitZoomOptions {
  /** The deepest zoom to try (default 17). */
  readonly deepest?: number;
  /** The part of the box that the points can use (default 0.85: a margin of 15 %). */
  readonly margin?: number;
  /** The zoom for one point or none, which have no extent (default 14). */
  readonly single?: number;
}

/**
 * This function gives the deepest zoom at which all the points fit in a box of `width` by
 * `height` pixels, with a margin. It tries each zoom from `deepest` down, and gives 1 when none fits.
 *
 * The points can be on the two sides of the antimeridian, for example in Fiji. The function uses the smallest arc of
 * longitudes that holds them. `fitCenter` gives the middle of the same arc, for the top left corner of `tilesFor`.
 */
export const fitZoom = (
  points: ReadonlyArray<{ readonly lat: number; readonly lon: number }>,
  width: number,
  height: number,
  options: FitZoomOptions = {}
): number => {
  if (points.length <= 1) return options.single ?? 14;
  const margin = options.margin ?? 0.85;
  const { size } = longitudeArc(points);
  for (let zoom = options.deepest ?? 17; zoom > 1; zoom -= 1) {
    const ys = points.map((point) => project(point.lat, 0, zoom).y);
    if ((size / 360) * TILE_SIZE * 2 ** zoom <= width * margin && Math.max(...ys) - Math.min(...ys) <= height * margin) {
      return zoom;
    }
  }
  return 1;
};

/**
 * This function gives the pixel of the middle of the points at a zoom level, for a view that `fitZoom` fits. The top left
 * corner of a view is this pixel less half of its width and its height. For points on the two sides of the
 * antimeridian, the middle is between them, and `x` can be more than the width of the world: `tilesFor` wraps it.
 * For no points, the function gives the middle of the world.
 */
export const fitCenter = (points: ReadonlyArray<{ readonly lat: number; readonly lon: number }>, zoom: number): Pixel => {
  if (points.length === 0) return project(0, 0, zoom);
  const { west, size } = longitudeArc(points);
  const ys = points.map((point) => project(point.lat, 0, zoom).y);
  return { x: project(0, west + size / 2, zoom).x, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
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
 */
export const tilesFor = (topLeft: Pixel, width: number, height: number, zoom: number): ViewTile[] => {
  const count = 2 ** zoom;
  const out: ViewTile[] = [];
  for (let tx = Math.floor(topLeft.x / TILE_SIZE); tx * TILE_SIZE < topLeft.x + width; tx += 1) {
    for (let ty = Math.floor(topLeft.y / TILE_SIZE); ty * TILE_SIZE < topLeft.y + height; ty += 1) {
      if (ty < 0 || ty >= count) continue;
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
