/**
 * The lazy load of `./yaml.js` for the YAML procedures (roadmap O50).
 *
 * The `yaml` package has approximately 70 modules. The procedures `yaml.parse` and
 * `yaml.stringify` load it when they first start, so an import of `./module` or `./register` does
 * not load it. The root also exports `parseYaml` and `stringifyYaml`. These functions are
 * synchronous, thus the root keeps its static import of `./yaml.js`.
 */

/** The functions of `./yaml.js`. */
export type YamlFunctions = typeof import("./yaml.js");

/**
 * This function gives the functions of `./yaml.js`. The first use loads the module, and the runtime gives the same module
 * to each later use. The function keeps no promise of its own, because a kept promise makes a failed load last for the process.
 */
export function loadYaml(): Promise<YamlFunctions> {
  return import("./yaml.js");
}
