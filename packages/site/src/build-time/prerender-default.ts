/**
 * This function gives the prerender mode of a build with no `SITE_PRERENDER`. A CI job that builds all the packages for its tests reads
 * no page, and a runner has a browser. So each such job rendered 1,625 pages in 200 to 250 s, and its build took 5 times as long.
 */
export function prerenderDefault(env: Readonly<Record<string, string | undefined>>): "auto" | "off" {
  return ["", "0", "false"].includes(env["CI"] ?? "") ? "auto" : "off";
}
