/**
 * yaml.parse procedure
 *
 * Parse YAML text into a JSON value. With `all`, the text can have more than one document, and
 * the value is the list of documents. The first start loads the `yaml` package (roadmap O50).
 * A value that JSON cannot keep gives a warning in the output.
 */

import { loadYaml } from "../../yaml-load.js";
import type { YamlParseInput, YamlParseOutput, YamlParseWarning } from "../../types.js";

/** The largest number of warnings in one output. `warningCount` gives the number of all warnings. */
const MAX_WARNINGS = 100;

/**
 * Parse YAML text into a JSON value
 */
export async function yamlParse(input: YamlParseInput): Promise<YamlParseOutput> {
  const { parseYaml } = await loadYaml();
  const warnings: YamlParseWarning[] = [];
  let count = 0;
  const value = parseYaml(input.text, {
    all: input.all,
    onWarning: (warning) => {
      count += 1;
      if (count <= MAX_WARNINGS) warnings.push(warning);
    },
  });
  return { value, ...(count > 0 ? { warnings } : {}), ...(count > MAX_WARNINGS ? { warningCount: count } : {}) };
}
