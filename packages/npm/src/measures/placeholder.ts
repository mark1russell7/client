/**
 * The placeholder version of a new package. The trusted publishing of npm needs a package that exists. So the first
 * publish of a new package puts a version `0.0.0-<tag>` on the registry, before its first release.
 */

/** This function tells a placeholder version from a release. Each version `0.0.0-<tag>` is a placeholder. */
export function isPlaceholderVersion(version: string): boolean {
  return /^0\.0\.0-/.test(version);
}

/**
 * This function gives the version of the dist-tag `latest` when it is a release, else null. For a new package, npm puts
 * the first placeholder on `latest` too, and such a package has no release.
 */
export function releasedLatest(distTags: unknown): string | null {
  if (typeof distTags !== "object" || distTags === null) return null;
  const latest = (distTags as { readonly latest?: unknown }).latest;
  return typeof latest === "string" && !isPlaceholderVersion(latest) ? latest : null;
}
