import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { MAX_VIEW_TILES, TILE_SIZE, fitZoom, project, tilesFor } from "./mercator.js";

describe("Web Mercator", () => {
  it("puts the point 0, 0 in the middle of the world, and the antimeridian at the edge", () => {
    expect(project(0, 0, 0)).toEqual({ x: 128, y: 128 });
    expect(project(0, 180, 1).x).toBe(2 * TILE_SIZE);
    expect(project(0, -180, 3).x).toBe(0);
  });

  it("moves north up (a smaller y) and doubles the pixels at each zoom", () => {
    const low = project(10, 20, 4);
    const high = project(40, 20, 4);
    expect(high.y).toBeLessThan(low.y);
    const twice = project(10, 20, 5);
    expect(twice.x).toBeCloseTo(low.x * 2, 9);
    expect(twice.y).toBeCloseTo(low.y * 2, 9);
  });

  it("fits the points into the box with a margin, at the deepest zoom that holds them", () => {
    const points = [
      { lat: 42.36, lon: -71.06 },
      { lat: 42.66, lon: -70.62 },
    ];
    const zoom = fitZoom(points, 800, 600);
    const fits = (z: number): boolean => {
      const [a, b] = points.map((point) => project(point.lat, point.lon, z));
      return Math.abs(a!.x - b!.x) <= 800 * 0.85 && Math.abs(a!.y - b!.y) <= 600 * 0.85;
    };
    expect(fits(zoom)).toBe(true);
    expect(fits(zoom + 1)).toBe(false);
    expect(fitZoom(points, 800, 600, { deepest: 5 })).toBe(5);
  });

  it("gives the single zoom for one point or none, and 1 when nothing fits", () => {
    expect(fitZoom([{ lat: 1, lon: 1 }], 100, 100)).toBe(14);
    expect(fitZoom([], 100, 100, { single: 12 })).toBe(12);
    expect(fitZoom([{ lat: -80, lon: -170 }, { lat: 80, lon: 170 }], 10, 10)).toBe(1);
    expect(fitZoom([{ lat: 1, lon: 1 }], 100, 100, { deepest: 5 })).toBe(5);
    expect(fitZoom([{ lat: 0, lon: 0 }, { lat: 0, lon: 90 }], 256, 256, { deepest: 0 })).toBe(0);
  });

  it("uses the margin: two points that fit in 90 % of the box do not fit in 85 %", () => {
    // At the zoom 1 the world is 512 pixels wide, so 126.6 degrees are 180 pixels: 88 % of the box
    const points = [{ lat: 0, lon: 0 }, { lat: 0, lon: 126.5625 }];
    expect(fitZoom(points, 204.5, 204.5, { margin: 0.9 })).toBe(1);
    const wide = points.map(({ lat, lon }) => ({ lat, lon: lon / 2 }));
    expect(fitZoom(wide, 204.5, 204.5, { margin: 0.9 })).toBe(2);
    expect(fitZoom(wide, 204.5, 204.5)).toBe(1);
  });

  it("fits a list of 200 000 points, and refuses a point or a box that is not finite", () => {
    const many = Array.from({ length: 200_000 }, (_, index) => ({ lat: 40 + index / 1e6, lon: -70 }));
    expect(fitZoom(many, 800, 600)).toBe(fitZoom([many[0]!, many.at(-1)!], 800, 600));
    expect(() => fitZoom([{ lat: Number.NaN, lon: 0 }], 100, 100)).toThrow(RangeError);
    expect(() => fitZoom([{ lat: 1, lon: 1 }, { lat: 2, lon: 2 }], Number.NaN, 100)).toThrow(/not finite/);
    for (const deepest of [-1, 31, 2.5, Number.POSITIVE_INFINITY]) expect(() => fitZoom([], 100, 100, { deepest }), String(deepest)).toThrow(RangeError);
  });

  it("gives the deepest zoom at which the points fit, and a view at that zoom has tiles under each of its pixels", () => {
    const point = fc.record({ lat: fc.double({ min: -85, max: 85, noNaN: true }), lon: fc.double({ min: -180, max: 180, noNaN: true }) });
    fc.assert(
      fc.property(fc.array(point, { minLength: 2, maxLength: 6 }), fc.integer({ min: 64, max: 2000 }), fc.integer({ min: 64, max: 2000 }), (points, width, height) => {
        const extent = (zoom: number) => {
          const pixels = points.map(({ lat, lon }) => project(lat, lon, zoom));
          const [xs, ys] = [pixels.map(({ x }) => x), pixels.map(({ y }) => y)];
          return { left: Math.min(...xs), top: Math.min(...ys), wide: Math.max(...xs) - Math.min(...xs), high: Math.max(...ys) - Math.min(...ys) };
        };
        const fits = (zoom: number) => extent(zoom).wide <= width * 0.85 + 1e-6 && extent(zoom).high <= height * 0.85 + 1e-6;
        const zoom = fitZoom(points, width, height, { single: 17 });
        if (zoom > 1) expect(fits(zoom)).toBe(true);
        if (zoom < 17) expect(extent(zoom + 1).wide > width * 0.85 - 1e-6 || extent(zoom + 1).high > height * 0.85 - 1e-6).toBe(true);
        const { left, top } = extent(zoom);
        const tiles = tilesFor({ x: left, y: top }, width, height, zoom);
        const world = TILE_SIZE * 2 ** zoom;
        for (const [x, y] of [[0, 0], [width - 1, 0], [0, height - 1], [width - 1, height - 1]] as const) {
          if (top + y < 0 || top + y >= world) continue;
          expect(tiles.filter((tile) => tile.left <= x && x < tile.left + TILE_SIZE && tile.top <= y && y < tile.top + TILE_SIZE)).toHaveLength(1);
        }
      }),
      { numRuns: 200, seed: seedOf("geo-fit-zoom") }
    );
  });

  it("lists the tiles of a view, wraps x around the world and leaves out the rows outside it", () => {
    const tiles = tilesFor({ x: -100, y: -50 }, 300, 300, 1);
    expect(tiles).toContainEqual({ x: 1, y: 0, left: -156, top: 50 });
    expect(tiles).toContainEqual({ x: 0, y: 0, left: 100, top: 50 });
    expect(tiles.every((tile) => tile.y >= 0 && tile.y < 2)).toBe(true);
    expect(tilesFor({ x: 0, y: 0 }, 256, 256, 0)).toEqual([{ x: 0, y: 0, left: 0, top: 0 }]);
    // The south edge of the world: the view has one row of tiles, not a row under the world
    expect(tilesFor({ x: 0, y: 300 }, 256, 600, 1)).toEqual([{ x: 0, y: 1, left: 0, top: -44 }]);
    expect(tilesFor({ x: 0, y: 512 }, 256, 256, 1)).toEqual([]);
  });

  it("refuses a view that is not finite, a zoom out of range and a view with too many tiles", () => {
    expect(() => tilesFor({ x: Number.NaN, y: 0 }, 256, 256, 1)).toThrow(/not finite/);
    expect(() => tilesFor({ x: 0, y: 0 }, Number.POSITIVE_INFINITY, 256, 1)).toThrow(/not finite/);
    for (const zoom of [-1, 0.5, 31]) expect(() => tilesFor({ x: 0, y: 0 }, 256, 256, zoom), String(zoom)).toThrow(RangeError);
    expect(() => tilesFor({ x: 0, y: 0 }, TILE_SIZE * 101, TILE_SIZE * 100, 20)).toThrow(`more than ${MAX_VIEW_TILES}`);
    expect(tilesFor({ x: 0, y: 0 }, TILE_SIZE * 100, TILE_SIZE * 100, 20)).toHaveLength(MAX_VIEW_TILES);
  });

  it("puts a pole on the edge of the map, and refuses a latitude past a pole", () => {
    expect(project(90, 0, 0).y).toBeCloseTo(0, 6);
    expect(project(-90, 0, 0).y).toBeCloseTo(TILE_SIZE, 6);
    expect(project(89, 0, 3)).toEqual(project(90, 0, 3));
    expect(() => project(90.1, 0, 0)).toThrow(RangeError);
    expect(() => project(0, Number.NaN, 0)).toThrow(RangeError);
  });
});
