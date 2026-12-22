/** This function gives an ISO text of a time in milliseconds, with no fraction of a second. */
export function iso(ms: number): string {
  return new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");
}
