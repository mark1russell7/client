/**
 * yaml.stringify procedure
 *
 * Write a JSON value as YAML text. `yaml.parse` of the text gives a value equal to the input.
 * The first start loads the `yaml` package (roadmap O50).
 */

import type { JsonInput } from "../../value.js";
import { loadYaml } from "../../yaml-load.js";
import type { YamlStringifyInput, YamlStringifyOutput } from "../../types.js";

/**
 * Write a JSON value as YAML text
 */
export async function yamlStringify(input: YamlStringifyInput): Promise<YamlStringifyOutput> {
  const { value, ...options } = input;
  const { stringifyYaml } = await loadYaml();
  // stringifyYaml examines the value
  return { text: stringifyYaml(value as JsonInput, options) };
}
