/**
 * The defaults of the procedures. The schemas write them in the text of an input, and the procedures use them.
 * A default is here one time, so the text and the work are the same.
 */

/** The time limit of one request, in milliseconds. */
export const DEFAULT_TIMEOUT_MS = 30_000;
/** The time limit of one request of `geo.geocode`, `geo.route`, `geo.weatherAlerts` and `geo.earthquakes`, in milliseconds. */
export const DEFAULT_SHORT_TIMEOUT_MS = 20_000;
/** The time limit of one request of `geo.archivedAlerts`, in milliseconds. The archive holds some million rows, and a query on an area takes longer than a query of a live feed. */
export const DEFAULT_ARCHIVE_TIMEOUT_MS = 60_000;

/** The time limit of an Overpass query on the server, in seconds. */
export const DEFAULT_OVERPASS_SECONDS = 60;

/** The number of features of one request of `geo.arcgisFeatures` and `geo.ogcFeatures`. */
export const DEFAULT_PAGE_SIZE = 1000;
/** The largest number of features of the output of `geo.arcgisFeatures` and `geo.ogcFeatures`. */
export const DEFAULT_MAX_FEATURES = 10_000;
/** The largest number of requests of one call of `geo.arcgisFeatures` and `geo.ogcFeatures`. */
export const DEFAULT_MAX_REQUESTS = 100;

/** The largest number of places, alerts or earthquakes of an output. */
export const DEFAULT_LIMIT = 50;
/** The time window of `geo.archivedAlerts`, in days. */
export const DEFAULT_ARCHIVE_DAYS = 30;
/** The radius of `geo.earthquakes`, in kilometres. */
export const DEFAULT_EARTHQUAKE_RADIUS_KM = 500;
/** The least magnitude of `geo.earthquakes`. */
export const DEFAULT_MIN_MAGNITUDE = 2.5;
