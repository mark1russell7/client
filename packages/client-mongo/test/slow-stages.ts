/** The stages that make a run of a view slow on a real MongoDB, in a form that the server can stop. */

/** The time of one sleep, in milliseconds. A server looks at the time limit of an operation only between two documents, and not at each one. */
const TICK_MS = 4;

/**
 * This function gives the stages that hold a run for `runMs` at least, for one document. The pipeline makes many copies of the document, and it
 * sleeps for a short time at each one. So the server stops the run soon after its `maxTimeMS`. One long sleep has no such point: the
 * run ends first. The sleep reads `tick`, so the server cannot move it before the copies. The guard of the store refuses
 * `$function`, so a test or a bench adds these stages after its own scope.
 */
export function sleepStages(runMs: number): object[] {
  const slept = { $function: { body: `function(tick) { sleep(${TICK_MS}); return 1; }`, args: ["$tick"], lang: "js" } };
  return [
    { $limit: 1 },
    { $set: { tick: { $range: [0, Math.ceil(runMs / TICK_MS)] } } },
    { $unwind: "$tick" },
    { $match: { $expr: { $eq: [slept, 1] } } },
    { $group: { _id: null, doc: { $first: "$$ROOT" } } },
    { $replaceRoot: { newRoot: "$doc" } },
    { $unset: "tick" },
  ];
}
