/** A fake of the query `sink.points`: the newest points first, at most `limit`, in a time range with its two ends. */

import type { SinkPoint, SinkPointsCall } from "../src/series/index.js";

/** This function makes the call of a fake sink over some points, and keeps each input. */
export function fakeSink(points: readonly SinkPoint[]): { readonly call: SinkPointsCall; readonly inputs: Parameters<SinkPointsCall>[0][] } {
  const inputs: Parameters<SinkPointsCall>[0][] = [];
  return {
    inputs,
    call: async (input) => {
      inputs.push(input);
      const { name, since, until = Number.POSITIVE_INFINITY, limit } = input;
      const own = points.filter(({ metric, timeMs }) => metric === name && timeMs >= since && timeMs <= until);
      return { points: [...own].sort((a, b) => b.timeMs - a.timeMs).slice(0, limit) };
    },
  };
}
