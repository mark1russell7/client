/**
 * The entry `@procedures/json/yaml`: the YAML functions without the rest of the package.
 *
 * This entry exports the same functions and types as the root. Its static imports reach no
 * `@procedures/client` and no `zod`. The packages are `yaml` and `@mark1russell7/optional`.
 */

export { type YamlWarning, type YamlWarningCode } from "./yaml-keep.js";
export { parseYaml, stringifyYaml, type YamlParseOptions, type YamlStringifyOptions } from "./yaml.js";
// The error of the YAML functions: the code `INVALID_YAML`
export { JsonError, type JsonErrorCode, type JsonErrorDetails, type JsonValue } from "./value.js";
