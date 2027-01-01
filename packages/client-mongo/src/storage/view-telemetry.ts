/**
 * The metric of the live views: the changes that reach each partition of their source.
 *
 * Such a change costs one pass for each partition, so its cost grows with the count of the
 * partitions and not with the change.
 */

import { metrics, type Histogram, type MeterProvider } from "@opentelemetry/api";

/** The scope of the metrics of this package. */
const MONGO_SCOPE = "@procedures/mongo";

/** The histogram of the partitions that a change reached because no route told its partition. */
export const BROADCAST_PARTITIONS = "procedures.mongo.views.broadcast.partitions";

const histograms = new WeakMap<MeterProvider, Histogram>();

/**
 * This function records one change that reached each partition of its source. The attributes are
 * the collection, the operation and the class of the error of a rule that failed. They have no
 * partition and no id of a document.
 */
export function recordBroadcast(collection: string, operation: string, partitions: number, errorType?: string): void {
  const provider = metrics.getMeterProvider();
  let histogram = histograms.get(provider);
  if (histogram === undefined) {
    histogram = provider.getMeter(MONGO_SCOPE).createHistogram(BROADCAST_PARTITIONS, {
      unit: "{partition}",
      description: "The partitions that a change of a source reached, because the change told no partition.",
      advice: { explicitBucketBoundaries: [2, 10, 30, 100, 300, 1_000, 3_000, 10_000] },
    });
    histograms.set(provider, histogram);
  }
  histogram.record(partitions, { "db.collection.name": collection, "db.operation.name": operation, ...(errorType === undefined ? {} : { "error.type": errorType }) });
}
