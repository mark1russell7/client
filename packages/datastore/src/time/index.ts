/**
 * The entry `@procedures/datastore/time`: the reads of a page over a store whose entries have a time. Such a store is an event
 * log or the values of series. The newest entry comes first.
 *
 * The functions are plain and operate in a browser. They get the reads of the store as parameters, and they load no adapter.
 */

export { cutEventLog, eventTypeOf, newestEvents, type CutLogOptions, type NewestPage, type NewestRequest } from "./events.js";
export { secondsLeft, SHORTEST_SECONDS } from "./left.js";
export { pointId, pointsPage, pointValue, timeOfPointId, type PointsPage, type PointsRequest } from "./points.js";
export { keptFor, seriesInWindow, type KeptAnswer, type WindowOptions, type WindowReads, type WindowSeries } from "./window.js";
