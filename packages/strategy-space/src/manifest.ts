// The manifest of @mark1russell7/strategy-space 0.1.4, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/strategy-space",
  "version": "0.1.4",
  "entry": ".",
  "namespace": [
    "strategy",
    "space"
  ],
  "$defs": {
    "BooleanOption": {
      "type": "object",
      "properties": {
        "type": {
          "const": "boolean"
        },
        "default": {
          "type": "boolean",
          "description": "The strategy uses this value when the caller and `defaults` give no value."
        },
        "describe": {
          "type": "string",
          "description": "One short sentence that tells what the option sets. The site and the documents show it."
        },
        "noDefault": {
          "$ref": "#/$defs/NoDefault",
          "description": "This field tells why the option has no default. The catalog of an engine has this field or a `default` on each option."
        },
        "when": {
          "$ref": "#/$defs/ParamWhen",
          "description": "The option is active only when an earlier option of the same strategy has one of these values."
        }
      },
      "required": [
        "type",
        "describe"
      ]
    },
    "ClaimBreak": {
      "type": "object",
      "properties": {
        "claim": {
          "type": "string",
          "description": "The name of the claim, for example `schema`, `unknown`, `shape` or `members`."
        },
        "detail": {
          "type": "string",
          "description": "The text of the break."
        },
        "inputs": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The ids of the inputs that break the claim. The list is empty when the break has no input."
        }
      },
      "required": [
        "claim",
        "detail",
        "inputs"
      ]
    },
    "Combinator": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "min": {
          "type": "number",
          "description": "The smallest count of the arguments, a whole number of 1 or more."
        },
        "max": {
          "type": "number",
          "description": "The largest count of the arguments, a whole number of `min` or more."
        },
        "ordered": {
          "type": "boolean",
          "description": "With `true`, the order of the arguments changes the term."
        },
        "distinct": {
          "type": "boolean",
          "description": "With `true`, the arguments of a term are all different."
        },
        "spec": {
          "enum": [
            "limits",
            "object"
          ],
          "description": "The spec of a term of this combinator. With no value, a term has no spec. `object`: the term has a spec object, for example the rule that picks the best result of a portfolio. `limits`: the spec is `{ measure, limits }`. The limits are increasing numbers, one fewer than the arguments."
        },
        "summary": {
          "type": "string",
          "description": "The text that tells what the term does with its arguments."
        }
      },
      "required": [
        "name",
        "min",
        "max",
        "ordered",
        "distinct",
        "summary"
      ]
    },
    "CountOptions": {
      "type": "object",
      "properties": {
        "depth": {
          "type": "number",
          "description": "The largest depth of a term. A config has the depth 0. A term has the depth 1 more than its deepest argument."
        },
        "levels": {
          "type": "number",
          "description": "The count of the levels of each numeric param of the space."
        },
        "combinators": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Combinator"
          },
          "description": "The combinators. The default is `COMBINATORS`."
        },
        "specs": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "anyOf": [
              {
                "type": "string",
                "pattern": "^-?(0|[1-9][0-9]*)$",
                "x-procedures-codec": "bigint"
              },
              {
                "type": "array",
                "items": {
                  "type": "string",
                  "pattern": "^-?(0|[1-9][0-9]*)$",
                  "x-procedures-codec": "bigint"
                }
              }
            ]
          },
          "description": "The count of the specs of a term of each combinator, by its name. A list gives a count for each count of arguments, from `min` to `max`. The default is 1. A `dispatch` term with `m` arguments has the count of its measures times the count of the lists of `m - 1` limits."
        },
        "shapes": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The shape kinds of the input. Only the options that support each of these kinds count."
        },
        "kinds": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The list of the known shape kinds, for example `SHAPE_KIND_IDS` of `layout-contract`. A kind that is not in the list is a problem."
        }
      },
      "required": [
        "depth",
        "levels"
      ]
    },
    "DeclaredStrategy_O_S": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The name of the strategy in a message."
        },
        "defaults": {
          "type": [
            "object",
            "array"
          ]
        },
        "schema": {
          "type": [
            "boolean",
            "number",
            "string",
            "array",
            "object"
          ]
        }
      },
      "required": [
        "name",
        "defaults"
      ]
    },
    "DeclaredStrategy_object_string": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The name of the strategy in a message."
        },
        "defaults": {
          "type": [
            "object",
            "array"
          ]
        },
        "schema": {
          "type": [
            "object",
            "array"
          ]
        }
      },
      "required": [
        "name",
        "defaults"
      ]
    },
    "DistinctOptions": {
      "type": "object",
      "properties": {
        "inputs": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The ids of the inputs of the set. Each variant needs a hash on each of them."
        },
        "refused": {
          "type": "string",
          "description": "The hash that a strategy gives for an input that it refuses, for example `REFUSED_PROBE` of `layout-contract`. A refused input is not a difference."
        }
      },
      "required": [
        "inputs"
      ]
    },
    "DistinctRow": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "stage": {
          "type": "string"
        },
        "verdict": {
          "$ref": "#/$defs/DistinctVerdict"
        },
        "canonical": {
          "type": "string",
          "description": "The first id of the variants with the same hash on each input. A variant with a different id is a duplicate of it."
        },
        "sameAs": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The operators with the same hash on each input."
        },
        "undecided": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The operators with no difference on a compared input, and no equal hash on each input."
        },
        "missing": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The inputs of the set with no hash for this variant."
        },
        "differsOn": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The first input where the outputs differ from each operator, by the id of the operator."
        }
      },
      "required": [
        "id",
        "stage",
        "verdict",
        "canonical",
        "sameAs",
        "undecided",
        "missing",
        "differsOn"
      ]
    },
    "DistinctVerdict": {
      "enum": [
        "distinct",
        "no-read",
        "same"
      ]
    },
    "EnumOption_string": {
      "type": "object",
      "properties": {
        "type": {
          "const": "enum"
        },
        "values": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The values of the option, in the order of a control."
        },
        "custom": {
          "const": "function",
          "description": "With `function`, the option also takes a rule of the caller in place of a name. A control sets only the names. Each name is a known rule of the strategy."
        },
        "default": {
          "type": "string",
          "description": "The strategy uses this value when the caller and `defaults` give no value."
        },
        "describe": {
          "type": "string",
          "description": "One short sentence that tells what the option sets. The site and the documents show it."
        },
        "noDefault": {
          "$ref": "#/$defs/NoDefault",
          "description": "This field tells why the option has no default. The catalog of an engine has this field or a `default` on each option."
        },
        "when": {
          "$ref": "#/$defs/ParamWhen",
          "description": "The option is active only when an earlier option of the same strategy has one of these values."
        }
      },
      "required": [
        "type",
        "values",
        "describe"
      ]
    },
    "EnumerateOptions": {
      "anyOf": [
        {
          "$ref": "#/$defs/GridOptions"
        },
        {
          "$ref": "#/$defs/SampleOptions"
        }
      ]
    },
    "GridOptions": {
      "type": "object",
      "properties": {
        "mode": {
          "const": "grid"
        },
        "levels": {
          "type": "number"
        },
        "limit": {
          "type": "number",
          "description": "The largest count of configs. A larger grid causes a `RangeError`. The default is 100000."
        },
        "shapes": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The shape kinds of the input. Only the options that support each of these kinds count."
        },
        "kinds": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The list of the known shape kinds, for example `SHAPE_KIND_IDS` of `layout-contract`. A kind that is not in the list is a problem."
        }
      },
      "required": [
        "mode",
        "levels"
      ]
    },
    "KindOptions": {
      "type": "object",
      "properties": {
        "kinds": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The list of the known shape kinds, for example `SHAPE_KIND_IDS` of `layout-contract`. A kind that is not in the list is a problem."
        }
      }
    },
    "MemberRule": {
      "type": "object",
      "properties": {
        "min": {
          "type": "number"
        },
        "max": {
          "type": "number"
        },
        "ordered": {
          "type": "boolean"
        },
        "pool": {
          "type": "array",
          "items": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/StrategyConfig"
            }
          },
          "description": "The member lists that the option permits. Each entry is a list of whole configs of the space of the members. Without `pool`, each list of base configs with a good count is a member list. With `pool`, a config of the option has the members of one entry, and `spaceSize` counts each entry one time."
        },
        "view": {
          "const": "bounds",
          "description": "The view of the items that the members get. With `bounds`, the option gives its members the bounding box of each item. Then a shape filter checks the members with the kind `rect`, and the option itself with the kinds of the input. Without `view`, the members get the kinds of the input."
        },
        "chooses": {
          "type": "boolean",
          "description": "With `true`, the option only chooses the output of one member, for example the best member by a score. It does not change that output. Such an option needs no operator. A meta option that changes the output of its members, for example a search over their layouts, is an operator."
        }
      },
      "required": [
        "min",
        "max",
        "ordered"
      ]
    },
    "NoDefault": {
      "type": "object",
      "properties": {
        "reason": {
          "$ref": "#/$defs/NoDefaultReason"
        },
        "describe": {
          "type": "string",
          "description": "One short sentence that tells what the strategy does without a value."
        }
      },
      "required": [
        "reason",
        "describe"
      ]
    },
    "NoDefaultReason": {
      "enum": [
        "derived",
        "function",
        "required",
        "unset"
      ]
    },
    "NumberOption": {
      "type": "object",
      "properties": {
        "type": {
          "enum": [
            "integer",
            "number"
          ],
          "description": "The type `integer` takes only whole numbers."
        },
        "min": {
          "type": "number"
        },
        "max": {
          "type": "number"
        },
        "step": {
          "type": "number",
          "description": "The grain of a control and of a sweep. A value off the step is valid. Without it, the grain is free (or 1 for an integer)."
        },
        "scale": {
          "enum": [
            "linear",
            "log"
          ],
          "description": "The scale of a control and of a sweep. The default is `linear`. The scale `log` needs a `min` above 0."
        },
        "special": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "These values are valid outside the range. For example, `Infinity` sets no limit."
        },
        "marks": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "These values are the notable values of the option: the default and the values of the sweeps of the benchmark."
        },
        "values": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "These values are the only valid values of the option, in the order of a control. A control shows them as a list, and a sweep gives them. Without them, each value on the range is valid."
        },
        "default": {
          "type": "number",
          "description": "The strategy uses this value when the caller and `defaults` give no value."
        },
        "describe": {
          "type": "string",
          "description": "One short sentence that tells what the option sets. The site and the documents show it."
        },
        "noDefault": {
          "$ref": "#/$defs/NoDefault",
          "description": "This field tells why the option has no default. The catalog of an engine has this field or a `default` on each option."
        },
        "when": {
          "$ref": "#/$defs/ParamWhen",
          "description": "The option is active only when an earlier option of the same strategy has one of these values."
        }
      },
      "required": [
        "type",
        "min",
        "max",
        "describe"
      ]
    },
    "Operator": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The id of the option of the stage that this operator is."
        },
        "stage": {
          "type": "string",
          "description": "The name of the stage of the operator."
        },
        "source": {
          "enum": [
            "literature",
            "mutation",
            "ours"
          ]
        },
        "parent": {
          "type": "string",
          "description": "The id of the operator of the same stage that this operator changes. A `mutation` has a parent. The other sources can have one."
        },
        "cite": {
          "type": "string",
          "description": "The reference of a `literature` operator, for example the authors, the year and the title."
        },
        "test": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          ],
          "description": "The path of the test file or the test folder of the operator, from the root of its repository, or a list of these paths."
        },
        "summary": {
          "type": "string",
          "description": "The text that tells the mechanism of the operator."
        }
      },
      "required": [
        "id",
        "stage",
        "source",
        "test",
        "summary"
      ]
    },
    "OperatorCount": {
      "type": "object",
      "properties": {
        "total": {
          "type": "number"
        },
        "byStage": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          }
        },
        "bySource": {
          "type": "object",
          "properties": {
            "literature": {
              "type": "number"
            },
            "ours": {
              "type": "number"
            },
            "mutation": {
              "type": "number"
            }
          },
          "required": [
            "literature",
            "ours",
            "mutation"
          ]
        }
      },
      "required": [
        "total",
        "byStage",
        "bySource"
      ]
    },
    "OperatorSet": {
      "type": "object",
      "properties": {
        "schema": {
          "const": "strategy-operators/1"
        },
        "engine": {
          "type": "string",
          "description": "The `engine` of the space."
        },
        "operators": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Operator"
          }
        }
      },
      "required": [
        "schema",
        "engine",
        "operators"
      ]
    },
    "OptionIssue": {
      "type": "object",
      "properties": {
        "key": {
          "type": "string",
          "description": "The key of the option."
        },
        "value": {},
        "problem": {
          "enum": [
            "integer",
            "range",
            "type",
            "unknown",
            "value"
          ],
          "description": "The kind of the problem: no declaration, the wrong type, out of the range, not a whole number or not one of the values."
        },
        "message": {
          "type": "string",
          "description": "One sentence that tells the problem."
        }
      },
      "required": [
        "key",
        "problem",
        "message"
      ]
    },
    "OptionRef": {
      "type": "object",
      "properties": {
        "stage": {
          "type": "string"
        },
        "option": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ]
        }
      },
      "required": [
        "stage",
        "option"
      ]
    },
    "OptionSetting_O": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The key and the value of each option of the setting, for example `stretch 1.5`."
        },
        "options": {
          "type": [
            "boolean",
            "number",
            "string",
            "array",
            "object"
          ]
        }
      },
      "required": [
        "name",
        "options"
      ]
    },
    "OptionSupports": {
      "type": "object",
      "properties": {
        "shape": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The shape kinds of the boxes, as tags (for example `rect` or `circle`). Without it, the option supports each kind."
        }
      }
    },
    "OutputHashes": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "stage": {
          "type": "string"
        },
        "outputs": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          }
        }
      },
      "required": [
        "id",
        "stage",
        "outputs"
      ]
    },
    "ParamKind": {
      "enum": [
        "bool",
        "enum",
        "int",
        "real"
      ]
    },
    "ParamValue": {
      "anyOf": [
        {
          "type": "boolean"
        },
        {
          "type": "string"
        },
        {
          "type": "number"
        }
      ]
    },
    "ParamWhen": {
      "type": "object",
      "properties": {
        "param": {
          "type": "string",
          "description": "The name of an earlier param of the same option."
        },
        "in": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ParamValue"
          },
          "description": "The values of that param that make this param active."
        }
      },
      "required": [
        "param",
        "in"
      ]
    },
    "RaceDrop": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "inputs": {
          "type": "number",
          "description": "The count of the inputs that the race measured for the term."
        },
        "best": {
          "type": "string",
          "description": "The best term of the round."
        },
        "gap": {
          "type": "number",
          "description": "The mean of the cost of the term minus the cost of the best term, over the measured inputs."
        },
        "p": {
          "type": "number",
          "description": "The two-sided p of the sign-flip test of the paired differences."
        },
        "adjusted": {
          "type": "number",
          "description": "The p after the Holm correction over the terms of the round."
        }
      },
      "required": [
        "id",
        "inputs",
        "best",
        "gap",
        "p",
        "adjusted"
      ]
    },
    "RaceOptions": {
      "type": "object",
      "properties": {
        "inputs": {
          "type": "number",
          "description": "The count of the inputs. The race measures the inputs in the order 0, 1, 2 and up."
        },
        "first": {
          "type": "number",
          "description": "The count of the inputs before the first test. The default is 5."
        },
        "level": {
          "type": "number",
          "description": "The level of the test of a round, for all its terms together. The default is 0.05."
        },
        "keep": {
          "type": "number",
          "description": "The race stops when a drop leaves this count of terms or fewer. The default is 1. With the count of the terms, the race tests nothing and drops no term. So it is a screen of each term on each input."
        },
        "seed": {
          "type": "number",
          "description": "The seed of the draws of the sign-flip test. The default is 1."
        },
        "exactMax": {
          "type": "number",
          "description": "The largest count of inputs for which the test reads each sign set. The default is 16."
        },
        "runs": {
          "type": "number",
          "description": "The count of the drawn sign sets above `exactMax`. The default is 10 000."
        }
      },
      "required": [
        "inputs"
      ]
    },
    "RaceResult": {
      "type": "object",
      "properties": {
        "best": {
          "type": "string",
          "description": "The live term with the smallest mean cost. A tie goes to the first term in the order of the ids."
        },
        "live": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The live terms, by their mean cost."
        },
        "means": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          },
          "description": "The mean cost of each live term over the measured inputs."
        },
        "drops": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RaceDrop"
          },
          "description": "The dropped terms, in the order of the drops."
        },
        "inputs": {
          "type": "number",
          "description": "The count of the inputs that the race measured."
        },
        "measured": {
          "type": "number",
          "description": "The count of the calls of the cost function."
        },
        "full": {
          "type": "number",
          "description": "The count of the calls of a screen of each term on each input."
        }
      },
      "required": [
        "best",
        "live",
        "means",
        "drops",
        "inputs",
        "measured",
        "full"
      ]
    },
    "SampleOptions": {
      "type": "object",
      "properties": {
        "mode": {
          "const": "sample"
        },
        "n": {
          "type": "number",
          "description": "The count of the configs, a whole number of 0 or more."
        },
        "seed": {
          "type": "number"
        },
        "meta": {
          "enum": [
            "sample",
            "skip"
          ],
          "description": "With `skip` (the default), the sample has no meta option. With `sample`, a meta option draws its members from base samples, or one entry of its `pool`."
        },
        "maxTries": {
          "type": "number",
          "description": "The largest count of option draws. The default is the larger value of 1000 and `100 * n`."
        },
        "draw": {
          "enum": [
            "reject",
            "walk"
          ],
          "description": "How a point keeps the constraints. With `reject` (the default), a point that breaks a constraint draws again. With `walk`, a point draws its stages from the largest to the smallest. Each stage draws only from the options that keep the constraints with the stages before it. The stages of `fixed` draw before the other stages. A space whose constraints reject most draws gets its sample with `walk`. The two values give different configs for one seed. A sample of `walk` is not uniform over the valid configs. Each option of the largest stage gets an equal share, whatever count of valid configs it has. Thus a mean over this sample is not a mean of the space."
        },
        "fixed": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The options that each config of the sample has. A key is the name of a stage, and its value is the id of one option of that stage. The other stages draw as before. A stage of a product space has the name of its part before its own name, for example `pack.placement`. A fixed meta option needs `meta: \"sample\"`. A meta option of another stage of the same part goes out, because such an option replaces the fixed stage. A fixed option that the shape filter removes, or that the constraints forbid, gets a `RangeError` with the reason."
        },
        "shapes": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The shape kinds of the input. Only the options that support each of these kinds count."
        },
        "kinds": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The list of the known shape kinds, for example `SHAPE_KIND_IDS` of `layout-contract`. A kind that is not in the list is a problem."
        }
      },
      "required": [
        "mode",
        "n",
        "seed"
      ]
    },
    "ShapeFilter": {
      "type": "object",
      "properties": {
        "shapes": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The shape kinds of the input. Only the options that support each of these kinds count."
        },
        "kinds": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The list of the known shape kinds, for example `SHAPE_KIND_IDS` of `layout-contract`. A kind that is not in the list is a problem."
        }
      }
    },
    "SpaceConstraint": {
      "type": "object",
      "properties": {
        "if": {
          "$ref": "#/$defs/OptionRef"
        },
        "then": {
          "anyOf": [
            {
              "$ref": "#/$defs/OptionRef"
            },
            {
              "type": "object",
              "properties": {
                "not": {
                  "$ref": "#/$defs/OptionRef"
                }
              },
              "required": [
                "not"
              ]
            }
          ]
        }
      },
      "required": [
        "if",
        "then"
      ]
    },
    "SpaceParam": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "kind": {
          "$ref": "#/$defs/ParamKind"
        },
        "min": {
          "type": "number",
          "description": "The smallest value of an `int` or `real` param."
        },
        "max": {
          "type": "number",
          "description": "The largest value of an `int` or `real` param."
        },
        "step": {
          "type": "number",
          "description": "The step of the values from `min`. An `int` param has the step 1 by default."
        },
        "scale": {
          "enum": [
            "linear",
            "log"
          ],
          "description": "The scale of the grid and of the samples. The scale `log` needs a `min` above 0. The default is `linear`."
        },
        "values": {
          "type": "array",
          "items": {
            "anyOf": [
              {
                "type": "string"
              },
              {
                "type": "number"
              }
            ]
          },
          "description": "The values of an `enum` param."
        },
        "default": {
          "$ref": "#/$defs/ParamValue",
          "description": "The value that a config gets when it does not set the param."
        },
        "when": {
          "$ref": "#/$defs/ParamWhen",
          "description": "Without `when`, the param is active each time its option is chosen."
        }
      },
      "required": [
        "name",
        "kind",
        "default"
      ]
    },
    "SpaceSize": {
      "type": "object",
      "properties": {
        "base": {
          "type": "string",
          "pattern": "^-?(0|[1-9][0-9]*)$",
          "x-procedures-codec": "bigint",
          "description": "The count of the configs without a meta option."
        },
        "meta": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string",
              "pattern": "^-?(0|[1-9][0-9]*)$",
              "x-procedures-codec": "bigint"
            }
          ],
          "description": "The count of the configs with a meta option. The value is `null` when the count is more than `maxMeta`."
        }
      },
      "required": [
        "base",
        "meta"
      ]
    },
    "SpaceSizeOptions": {
      "type": "object",
      "properties": {
        "levels": {
          "type": "number",
          "description": "The count of the levels of each numeric param, a whole number of 1 or more."
        },
        "maxMeta": {
          "type": "string",
          "pattern": "^-?(0|[1-9][0-9]*)$",
          "x-procedures-codec": "bigint",
          "description": "The largest meta count that `spaceSize` gives. The default is `10n ** 18n`."
        },
        "shapes": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The shape kinds of the input. Only the options that support each of these kinds count."
        },
        "kinds": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The list of the known shape kinds, for example `SHAPE_KIND_IDS` of `layout-contract`. A kind that is not in the list is a problem."
        }
      },
      "required": [
        "levels"
      ]
    },
    "SpaceStage": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "options": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/StageOption"
          }
        },
        "optional": {
          "type": "boolean"
        },
        "omitUnused": {
          "type": "boolean",
          "description": "With `true`, the canonical form of a config leaves out this stage when the config does not use it. Without it, an unused optional stage is `null`. A space that gains a new optional stage with `omitUnused` keeps the id of each earlier config. Only an `optional` stage can have it."
        }
      },
      "required": [
        "name",
        "options"
      ]
    },
    "StageChoice": {
      "type": "object",
      "properties": {
        "option": {
          "type": "string"
        },
        "params": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/ParamValue"
          },
          "description": "The values of the active params. A param that is not set gets its default."
        },
        "members": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/StrategyConfig"
          },
          "description": "The members of a meta option: configs of the same space, with no meta option."
        }
      },
      "required": [
        "option"
      ]
    },
    "StageOption": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "params": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SpaceParam"
          }
        },
        "members": {
          "$ref": "#/$defs/MemberRule"
        },
        "supports": {
          "$ref": "#/$defs/OptionSupports",
          "description": "The inputs that the option supports. It describes the option, so it is not part of a config or of its id."
        },
        "identity": {
          "type": "boolean",
          "description": "With `true`, the option gives its input with no change, for example the order of the input or no local search. It needs no operator. An identity option has no params and no members. The field describes the option, so it is not part of a config or of its id."
        }
      },
      "required": [
        "id",
        "params"
      ]
    },
    "StrategyConfig": {
      "type": "object",
      "properties": {
        "space": {
          "type": "string",
          "description": "The `engine` of the space, without its version."
        },
        "stages": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "anyOf": [
              {
                "type": "null"
              },
              {
                "$ref": "#/$defs/StageChoice"
              }
            ]
          }
        }
      },
      "required": [
        "space",
        "stages"
      ]
    },
    "StrategySpace": {
      "type": "object",
      "properties": {
        "schema": {
          "const": "strategy-space/1"
        },
        "engine": {
          "type": "string",
          "description": "The name of the space. A config names the space with this value."
        },
        "version": {
          "type": "string",
          "description": "The version of the space. It is not part of a config or of its id. A record writes it."
        },
        "stages": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SpaceStage"
          }
        },
        "constraints": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SpaceConstraint"
          }
        },
        "named": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/StrategyConfig"
          },
          "description": "The named strategies of the engine, as points of the space. Old records stay comparable through them."
        },
        "parts": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/StrategySpace"
          },
          "description": "The spaces of a product space, from `productSpace`. A meta option of a part takes members of that part."
        }
      },
      "required": [
        "schema",
        "engine",
        "version",
        "stages"
      ]
    },
    "StrategyTerm": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "combinator": {
              "type": "string"
            },
            "args": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/StrategyTerm"
              }
            },
            "spec": {
              "type": "object",
              "properties": {},
              "additionalProperties": {}
            }
          },
          "required": [
            "combinator",
            "args"
          ]
        },
        {
          "type": "object",
          "properties": {
            "config": {
              "$ref": "#/$defs/StrategyConfig"
            }
          },
          "required": [
            "config"
          ]
        }
      ]
    },
    "SweepOptions": {
      "type": "object",
      "properties": {
        "count": {
          "type": "number",
          "description": "The number of values on the range of a number option. Without it, the sweep gives the `marks` of the declaration. A declaration without `marks` gets 5 values."
        },
        "special": {
          "type": "boolean",
          "description": "With `true`, a sweep of a number option on the range also gives the `special` values. The default is `false`."
        }
      }
    },
    "TermCount": {
      "type": "object",
      "properties": {
        "base": {
          "type": "string",
          "pattern": "^-?(0|[1-9][0-9]*)$",
          "x-procedures-codec": "bigint",
          "description": "The count of the configs without a meta option, the terms of the depth 0."
        },
        "upTo": {
          "type": "array",
          "items": {
            "type": "string",
            "pattern": "^-?(0|[1-9][0-9]*)$",
            "x-procedures-codec": "bigint"
          },
          "description": "The item `k` is the count of the terms of a depth of `k` or less."
        },
        "total": {
          "type": "string",
          "pattern": "^-?(0|[1-9][0-9]*)$",
          "x-procedures-codec": "bigint",
          "description": "The count of the terms of a depth of `depth` or less."
        }
      },
      "required": [
        "base",
        "upTo",
        "total"
      ]
    }
  },
  "procedures": [
    {
      "name": "canonicalConfig",
      "path": [
        "strategy",
        "space",
        "canonicalConfig"
      ],
      "description": "This function gives the canonical form of a config: each stage of the space, the active params only, the defaults, and stable numbers. An unused optional stage is `null`, and an unused stage with `omitUnused` is not in the form. The function sorts the members of an unordered meta option by their `configId`. It throws an `Error` for a config with a break of `checkConfig`.",
      "params": [
        "space",
        "config"
      ],
      "input": {
        "type": "object",
        "properties": {
          "space": {
            "$ref": "#/$defs/StrategySpace"
          },
          "config": {
            "$ref": "#/$defs/StrategyConfig"
          }
        },
        "required": [
          "space",
          "config"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/StrategyConfig"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "canonicalTerm",
      "path": [
        "strategy",
        "space",
        "canonicalTerm"
      ],
      "description": "This function gives the canonical form of a term. It sorts the arguments of each term of an unordered combinator by their canonical JSON. Two terms that differ only in the order of such arguments give the same form. A tie of a `portfolio` goes to the first argument of this form.",
      "params": [
        "term",
        "combinators",
        "space"
      ],
      "input": {
        "type": "object",
        "properties": {
          "term": {
            "$ref": "#/$defs/StrategyTerm"
          },
          "combinators": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Combinator"
            }
          },
          "space": {
            "$ref": "#/$defs/StrategySpace"
          }
        },
        "required": [
          "term"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/StrategyTerm"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "checkCombinators",
      "path": [
        "strategy",
        "space",
        "checkCombinators"
      ],
      "description": "This function gives the breaks of a list of combinators. The claims are `combinator`, `duplicate` and `arity`.",
      "params": [
        "combinators"
      ],
      "input": {
        "type": "object",
        "properties": {
          "combinators": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Combinator"
            }
          }
        },
        "required": [
          "combinators"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/ClaimBreak"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "checkConfig",
      "path": [
        "strategy",
        "space",
        "checkConfig"
      ],
      "description": "This function checks one config of a space. It gives one break for each problem. An empty list tells that the config is good. The `claim` of a break is the kind of the problem, for example `missing`, `unknown`, `inactive`, `param`, `constraint`, `members` or `depth`.",
      "params": [
        "space",
        "config",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "space": {
            "$ref": "#/$defs/StrategySpace"
          },
          "config": {
            "$ref": "#/$defs/StrategyConfig"
          },
          "options": {
            "$ref": "#/$defs/ShapeFilter"
          }
        },
        "required": [
          "space",
          "config"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/ClaimBreak"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "checkOperators",
      "path": [
        "strategy",
        "space",
        "checkOperators"
      ],
      "params": [
        "space",
        "set"
      ],
      "input": {
        "type": "object",
        "properties": {
          "space": {
            "$ref": "#/$defs/StrategySpace"
          },
          "set": {
            "$ref": "#/$defs/OperatorSet"
          }
        },
        "required": [
          "space",
          "set"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/ClaimBreak"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "checkOptions",
      "path": [
        "strategy",
        "space",
        "checkOptions"
      ],
      "description": "This function examines option values against the schema of a strategy. It gives one issue for each key without a declaration. It also gives one issue for each value of the wrong type, out of the range, not whole or not one of the values. It changes no value. A strategy without a schema gives no issue.",
      "params": [
        "strategy",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "strategy": {
            "$ref": "#/$defs/DeclaredStrategy_O_S"
          },
          "options": {
            "type": [
              "boolean",
              "number",
              "string",
              "array",
              "object"
            ]
          }
        },
        "required": [
          "strategy",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/OptionIssue"
        }
      },
      "generics": [
        "O"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "checkSchema",
      "path": [
        "strategy",
        "space",
        "checkSchema"
      ],
      "description": "This function examines the schema of a strategy. It gives one message for each option of `defaults` without a declaration. It also gives one message for each bad declaration, and for each value of `defaults` that does not fit its declaration. A good schema gives an empty list.",
      "params": [
        "strategy"
      ],
      "input": {
        "type": "object",
        "properties": {
          "strategy": {
            "$ref": "#/$defs/DeclaredStrategy_object_string"
          }
        },
        "required": [
          "strategy"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "string"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "checkSpace",
      "path": [
        "strategy",
        "space",
        "checkSpace"
      ],
      "description": "This function checks a space. It gives one break for each problem. An empty list tells that the space is good. It finds duplicate names, empty ranges, defaults out of range, enums without values, bad log scales, unknown names and bad named configs. It also checks each entry of a `pool`: the count of its members, each member and a repeated entry. The `inputs` of a break of a named config have the name of the config. With `kinds`, a shape kind of a `supports` that is not in the list gives the claim `shape`.",
      "params": [
        "space",
        "kindOptions"
      ],
      "input": {
        "type": "object",
        "properties": {
          "space": {
            "$ref": "#/$defs/StrategySpace"
          },
          "kindOptions": {
            "$ref": "#/$defs/KindOptions"
          }
        },
        "required": [
          "space"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/ClaimBreak"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "checkTerm",
      "path": [
        "strategy",
        "space",
        "checkTerm"
      ],
      "description": "This function gives the breaks of a term. The claims are the claims of `checkConfig` for each config, and `combinator`, `arity`, `distinct`, `spec` and `budget`. The `inputs` of a break have the path of the term, for example `0.1` for the second argument of the first argument. The root has the path `\"\"`.",
      "params": [
        "space",
        "term",
        "combinators"
      ],
      "input": {
        "type": "object",
        "properties": {
          "space": {
            "$ref": "#/$defs/StrategySpace"
          },
          "term": {
            "$ref": "#/$defs/StrategyTerm"
          },
          "combinators": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Combinator"
            }
          }
        },
        "required": [
          "space",
          "term"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/ClaimBreak"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "clampOptions",
      "path": [
        "strategy",
        "space",
        "clampOptions"
      ],
      "description": "This function moves each number option into the range of its declaration, for a control. An integer option gets the nearest whole number. An option with a list of `values` gets the nearest value of the list. A special value stays. The function keeps each other value as it is. `checkOptions` reports the values that this function cannot correct.",
      "params": [
        "strategy",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "strategy": {
            "$ref": "#/$defs/DeclaredStrategy_O_S"
          },
          "options": {
            "type": [
              "boolean",
              "number",
              "string",
              "array",
              "object"
            ]
          }
        },
        "required": [
          "strategy",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": [
          "boolean",
          "number",
          "string",
          "array",
          "object"
        ]
      },
      "generics": [
        "O"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "configId",
      "path": [
        "strategy",
        "space",
        "configId"
      ],
      "description": "This function gives the id of a config: the first 16 hex characters of the SHA-256 of `canonicalJson` of `canonicalConfig`. Two spellings of one config get one id. The version of the space is not part of the id.",
      "params": [
        "space",
        "config"
      ],
      "input": {
        "type": "object",
        "properties": {
          "space": {
            "$ref": "#/$defs/StrategySpace"
          },
          "config": {
            "$ref": "#/$defs/StrategyConfig"
          }
        },
        "required": [
          "space",
          "config"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "string"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "countOperators",
      "path": [
        "strategy",
        "space",
        "countOperators"
      ],
      "description": "This function gives the count of the operators of a set, by stage and by source. It counts each operator of the set. `checkOperators` refuses an operator of an option that `needsOperator` refuses. So a good set counts only the mechanisms.",
      "params": [
        "set"
      ],
      "input": {
        "type": "object",
        "properties": {
          "set": {
            "$ref": "#/$defs/OperatorSet"
          }
        },
        "required": [
          "set"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/OperatorCount"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "countSpace",
      "path": [
        "strategy",
        "space",
        "countSpace"
      ],
      "description": "This function gives the count of the terms of a space to a depth. The base is the count of the configs without a meta option. The terms of a depth of `k - 1` or less give the argument lists of each combinator. Each list counts once for each spec. The count of a depth of `k` or less is the base plus these terms. Two terms with a different tree count as two terms, also when they give the same layout.",
      "params": [
        "space",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "space": {
            "$ref": "#/$defs/StrategySpace"
          },
          "options": {
            "$ref": "#/$defs/CountOptions"
          }
        },
        "required": [
          "space",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/TermCount"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "declarationIssues",
      "path": [
        "strategy",
        "space",
        "declarationIssues"
      ],
      "description": "This function gives the problems of one declaration: a bad range, a bad step, or marks and a default that do not fit.",
      "params": [
        "key",
        "d"
      ],
      "input": {
        "type": "object",
        "properties": {
          "key": {
            "type": "string"
          },
          "d": {
            "anyOf": [
              {
                "$ref": "#/$defs/BooleanOption"
              },
              {
                "$ref": "#/$defs/EnumOption_string"
              },
              {
                "$ref": "#/$defs/NumberOption"
              },
              {
                "type": "object",
                "properties": {
                  "type": {
                    "enum": [
                      "function",
                      "list",
                      "object",
                      "strategy"
                    ]
                  },
                  "step": {
                    "type": "string",
                    "description": "The step of the strategy, for the type `strategy`. A control lists the strategies of this step of a registry."
                  },
                  "kinds": {
                    "type": "array",
                    "items": {
                      "type": "string"
                    },
                    "description": "The kinds of strategy that the option takes, for the type `strategy`. Without them, the option takes each kind."
                  },
                  "optionsKey": {
                    "type": "string",
                    "description": "The key of the option that holds the options of the chosen strategy, for the type `strategy`."
                  },
                  "inlineOptions": {
                    "type": "boolean",
                    "description": "The value `true` lets a value hold its options: a key, or an object with the fields `strategy`, `options` and `id`. This field is for the type `strategy`, and also for an item of a list."
                  },
                  "optIn": {
                    "type": "boolean",
                    "description": "The value `false` leaves out the opt-in strategies, because the option finds only the default set of the engine. This field is for the type `strategy`."
                  },
                  "needs": {
                    "type": "object",
                    "properties": {},
                    "additionalProperties": {
                      "type": "string"
                    },
                    "description": "For each dimension of `supports`, the value that a chosen strategy must take. This field is for the type `strategy`, and also for an item of a list."
                  },
                  "min": {
                    "type": "number",
                    "description": "The smallest number of items, for the type `list`."
                  },
                  "max": {
                    "type": "number",
                    "description": "The largest number of items, for the type `list`."
                  },
                  "default": {
                    "description": "The strategy uses this value when the caller and `defaults` give no value."
                  },
                  "describe": {
                    "type": "string",
                    "description": "One short sentence that tells what the option sets. The site and the documents show it."
                  },
                  "noDefault": {
                    "$ref": "#/$defs/NoDefault",
                    "description": "This field tells why the option has no default. The catalog of an engine has this field or a `default` on each option."
                  },
                  "when": {
                    "$ref": "#/$defs/ParamWhen",
                    "description": "The option is active only when an earlier option of the same strategy has one of these values."
                  }
                },
                "required": [
                  "type",
                  "describe"
                ],
                "additionalProperties": false
              }
            ],
            "description": "The procedure does not take ValueOption.of: it is not JSON."
          }
        },
        "required": [
          "key",
          "d"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "string"
        }
      },
      "omitted": [
        "d.of"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "dispatchIndex",
      "path": [
        "strategy",
        "space",
        "dispatchIndex"
      ],
      "description": "This function gives the index of the argument of a `dispatch` term for a value of its measure. A band includes its upper limit. So the value `limits[i]` goes to the argument `i`, and a value above the last limit goes to the last argument.",
      "params": [
        "limits",
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "limits": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "value": {
            "type": "number"
          }
        },
        "required": [
          "limits",
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "number"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "distinctCount",
      "path": [
        "strategy",
        "space",
        "distinctCount"
      ],
      "description": "This function gives the count of the distinct variants: the canonical variants with the verdict `distinct`. A duplicate does not count.",
      "params": [
        "rows"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rows": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/DistinctRow"
            }
          }
        },
        "required": [
          "rows"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "number"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "distinctness",
      "path": [
        "strategy",
        "space",
        "distinctness"
      ],
      "description": "This function gives the verdict of the gate on each variant, sorted by id. It compares a variant only with the operators of its stage. A stage with no operator gives `distinct` to each complete variant.",
      "params": [
        "operators",
        "variants",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "operators": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/OutputHashes"
            },
            "description": "The hashes of the existing operators."
          },
          "variants": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/OutputHashes"
            },
            "description": "The hashes of the variants that the gate examines."
          },
          "options": {
            "$ref": "#/$defs/DistinctOptions",
            "description": "The inputs of the set and the refused hash."
          }
        },
        "required": [
          "operators",
          "variants",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/DistinctRow"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "enumerateSpace",
      "path": [
        "strategy",
        "space",
        "enumerateSpace"
      ],
      "description": "This function gives configs of a space, in their canonical form. Each config keeps the constraints. The result is deterministic.",
      "params": [
        "space",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "space": {
            "$ref": "#/$defs/StrategySpace"
          },
          "options": {
            "$ref": "#/$defs/EnumerateOptions"
          }
        },
        "required": [
          "space",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/StrategyConfig"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "joinConfigs",
      "path": [
        "strategy",
        "space",
        "joinConfigs"
      ],
      "description": "This function joins configs of the parts of a product space into one config of the space `space`. The name of each stage gets the prefix `<space of the part>.`. The members of a meta option do not change.",
      "params": [
        "space",
        "parts"
      ],
      "input": {
        "type": "object",
        "properties": {
          "space": {
            "type": "string"
          },
          "parts": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/StrategyConfig"
            }
          }
        },
        "required": [
          "space",
          "parts"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/StrategyConfig"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "needsOperator",
      "path": [
        "strategy",
        "space",
        "needsOperator"
      ],
      "description": "This function tells if an option is its own mechanism, so it needs an operator. An identity option needs none. A meta option with `chooses: true` needs none. A meta option that changes the output of its members needs one.",
      "params": [
        "option"
      ],
      "input": {
        "type": "object",
        "properties": {
          "option": {
            "$ref": "#/$defs/StageOption"
          }
        },
        "required": [
          "option"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "boolean"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "optionDefaults",
      "path": [
        "strategy",
        "space",
        "optionDefaults"
      ],
      "description": "This function gives the effective default of each declared option: the value of `defaults`, else the `default` of the declaration. An option without either value stays out. The strategy gives the same output with this object as with no options.",
      "params": [
        "strategy"
      ],
      "input": {
        "type": "object",
        "properties": {
          "strategy": {
            "$ref": "#/$defs/DeclaredStrategy_O_S"
          }
        },
        "required": [
          "strategy"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": [
          "boolean",
          "number",
          "string",
          "array",
          "object"
        ]
      },
      "generics": [
        "O",
        "S"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "optionIssue",
      "path": [
        "strategy",
        "space",
        "optionIssue"
      ],
      "description": "This function gives the problem of one value against its declaration, or `undefined` when the value fits.",
      "params": [
        "key",
        "value",
        "d"
      ],
      "input": {
        "type": "object",
        "properties": {
          "key": {
            "type": "string"
          },
          "value": {},
          "d": {
            "anyOf": [
              {
                "$ref": "#/$defs/BooleanOption"
              },
              {
                "$ref": "#/$defs/EnumOption_string"
              },
              {
                "$ref": "#/$defs/NumberOption"
              },
              {
                "type": "object",
                "properties": {
                  "type": {
                    "enum": [
                      "function",
                      "list",
                      "object",
                      "strategy"
                    ]
                  },
                  "step": {
                    "type": "string",
                    "description": "The step of the strategy, for the type `strategy`. A control lists the strategies of this step of a registry."
                  },
                  "kinds": {
                    "type": "array",
                    "items": {
                      "type": "string"
                    },
                    "description": "The kinds of strategy that the option takes, for the type `strategy`. Without them, the option takes each kind."
                  },
                  "optionsKey": {
                    "type": "string",
                    "description": "The key of the option that holds the options of the chosen strategy, for the type `strategy`."
                  },
                  "inlineOptions": {
                    "type": "boolean",
                    "description": "The value `true` lets a value hold its options: a key, or an object with the fields `strategy`, `options` and `id`. This field is for the type `strategy`, and also for an item of a list."
                  },
                  "optIn": {
                    "type": "boolean",
                    "description": "The value `false` leaves out the opt-in strategies, because the option finds only the default set of the engine. This field is for the type `strategy`."
                  },
                  "needs": {
                    "type": "object",
                    "properties": {},
                    "additionalProperties": {
                      "type": "string"
                    },
                    "description": "For each dimension of `supports`, the value that a chosen strategy must take. This field is for the type `strategy`, and also for an item of a list."
                  },
                  "min": {
                    "type": "number",
                    "description": "The smallest number of items, for the type `list`."
                  },
                  "max": {
                    "type": "number",
                    "description": "The largest number of items, for the type `list`."
                  },
                  "default": {
                    "description": "The strategy uses this value when the caller and `defaults` give no value."
                  },
                  "describe": {
                    "type": "string",
                    "description": "One short sentence that tells what the option sets. The site and the documents show it."
                  },
                  "noDefault": {
                    "$ref": "#/$defs/NoDefault",
                    "description": "This field tells why the option has no default. The catalog of an engine has this field or a `default` on each option."
                  },
                  "when": {
                    "$ref": "#/$defs/ParamWhen",
                    "description": "The option is active only when an earlier option of the same strategy has one of these values."
                  }
                },
                "required": [
                  "type",
                  "describe"
                ],
                "additionalProperties": false
              }
            ],
            "description": "The procedure does not take ValueOption.of: it is not JSON."
          }
        },
        "required": [
          "key",
          "value",
          "d"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/OptionIssue"
          },
          {
            "type": "null"
          }
        ]
      },
      "omitted": [
        "d.of"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "paramActive",
      "path": [
        "strategy",
        "space",
        "paramActive"
      ],
      "description": "This function tells if a param is active for the values of the earlier params. A param without `when` is always active.",
      "params": [
        "param",
        "values"
      ],
      "input": {
        "type": "object",
        "properties": {
          "param": {
            "$ref": "#/$defs/SpaceParam"
          },
          "values": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/ParamValue"
            }
          }
        },
        "required": [
          "param",
          "values"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "boolean"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "paramAt",
      "path": [
        "strategy",
        "space",
        "paramAt"
      ],
      "description": "This function gives the value at the fraction `t` of the range of a numeric param, on its scale. A `t` out of `[0, 1]` moves to the near end. A log scale with a `min` of 0 or less is the log of `1 + x - min`. The value does not go to the step of the param.",
      "params": [
        "param",
        "t"
      ],
      "input": {
        "type": "object",
        "properties": {
          "param": {
            "$ref": "#/$defs/SpaceParam"
          },
          "t": {
            "type": "number"
          }
        },
        "required": [
          "param",
          "t"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "number"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "paramLevels",
      "path": [
        "strategy",
        "space",
        "paramLevels"
      ],
      "description": "This function gives the grid values of one param, in increasing order. An `enum` gives its values, and a `bool` gives `false` and `true`. With 1 level, a numeric param gives its default. With k levels, it gives k points from `min` to `max` on its scale and step, without repeats.",
      "params": [
        "param",
        "levels"
      ],
      "input": {
        "type": "object",
        "properties": {
          "param": {
            "$ref": "#/$defs/SpaceParam"
          },
          "levels": {
            "type": "number"
          }
        },
        "required": [
          "param",
          "levels"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/ParamValue"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "paramProblem",
      "path": [
        "strategy",
        "space",
        "paramProblem"
      ],
      "description": "This function gives the problem of a value of a param, or `undefined` for a value in its range. The corpus dimensions of `families.ts` use it.",
      "params": [
        "param",
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "param": {
            "$ref": "#/$defs/SpaceParam"
          },
          "value": {}
        },
        "required": [
          "param",
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "string"
          },
          {
            "type": "null"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "paramUnit",
      "path": [
        "strategy",
        "space",
        "paramUnit"
      ],
      "description": "This function gives the fraction of the range of a numeric param at a value, on its scale. It is the inverse of `paramAt`.",
      "params": [
        "param",
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "param": {
            "$ref": "#/$defs/SpaceParam"
          },
          "value": {
            "type": "number"
          }
        },
        "required": [
          "param",
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "number"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "paramValue",
      "path": [
        "strategy",
        "space",
        "paramValue"
      ],
      "description": "This function gives the stable form of a value of a param: a real number gets 12 significant digits, and `-0` becomes `0`.",
      "params": [
        "param",
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "param": {
            "$ref": "#/$defs/SpaceParam"
          },
          "value": {
            "$ref": "#/$defs/ParamValue"
          }
        },
        "required": [
          "param",
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ParamValue"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "productSpace",
      "path": [
        "strategy",
        "space",
        "productSpace"
      ],
      "description": "This function joins two spaces, for example a packer and a router, into the space `name`. The stages of `a` and `b` get the prefixes `<a.engine>.` and `<b.engine>.`. The constraints get the same prefixes. The named configs are the pairs `<name of a>+<name of b>`. It throws a `RangeError` when the two engines have the same name.",
      "params": [
        "a",
        "b",
        "name"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/StrategySpace"
          },
          "b": {
            "$ref": "#/$defs/StrategySpace"
          },
          "name": {
            "type": "string"
          }
        },
        "required": [
          "a",
          "b",
          "name"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/StrategySpace"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "race",
      "path": [
        "strategy",
        "space",
        "race"
      ],
      "description": "This function races terms on a set of inputs. A smaller cost is better. A cost is a finite number, for example a time or a count of crossings. After `first` inputs, each round finds the best live term by its mean. It tests the paired differences of each other live term against it. A term drops when its gap is above 0 and its Holm p is less than `level`. The next input measures only the live terms. The race stops at the last input, or when a drop leaves `keep` terms or fewer. Each test has its own seed, `deriveSeed(seed, \"race.<inputs>.<id>\")`. So the same arguments give the same result.",
      "params": [
        "ids",
        "cost",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "ids": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "cost": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (id: string, input: number) => number. It reads each parameter as {\"$ref\": \"<name>\"}: id, input.",
            "required": [
              "$proc"
            ],
            "properties": {
              "$proc": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "minItems": 1
              },
              "input": {},
              "$when": {
                "const": "$never"
              }
            },
            "x-procedures-program": {
              "params": [
                "id",
                "input"
              ],
              "inputs": [
                {
                  "type": "string"
                },
                {
                  "type": "number"
                }
              ],
              "output": {
                "type": "number"
              }
            }
          },
          "options": {
            "$ref": "#/$defs/RaceOptions"
          }
        },
        "required": [
          "ids",
          "cost",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RaceResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "spaceShapeKinds",
      "path": [
        "strategy",
        "space",
        "spaceShapeKinds"
      ],
      "description": "This function gives the shape kinds that a space accepts. The value comes from the `supports` of the options. A space accepts a kind when it has at least one config without a meta option on that kind. With `kinds`, it examines the kinds of that list, in its order. Without `kinds`, it examines the kinds that the `supports` of the space name, in the order of their first use.",
      "params": [
        "space",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "space": {
            "$ref": "#/$defs/StrategySpace"
          },
          "options": {
            "$ref": "#/$defs/KindOptions"
          }
        },
        "required": [
          "space"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "string"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "spaceSize",
      "path": [
        "strategy",
        "space",
        "spaceSize"
      ],
      "description": "This function gives the count of the grid points of a space, with `levels` levels for each numeric param. It counts only the active params and the combinations that keep the constraints. It gives the meta configs apart. A meta option with a `pool` counts each entry of the pool one time. With `shapes`, it counts only the options that support each kind of the list.",
      "params": [
        "space",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "space": {
            "$ref": "#/$defs/StrategySpace"
          },
          "options": {
            "$ref": "#/$defs/SpaceSizeOptions"
          }
        },
        "required": [
          "space",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/SpaceSize"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "splitConfig",
      "path": [
        "strategy",
        "space",
        "splitConfig"
      ],
      "description": "This function gives the config of the part `engine` of a joint config. It throws a `RangeError` when no stage has the prefix `<engine>.`.",
      "params": [
        "config",
        "engine"
      ],
      "input": {
        "type": "object",
        "properties": {
          "config": {
            "$ref": "#/$defs/StrategyConfig"
          },
          "engine": {
            "type": "string"
          }
        },
        "required": [
          "config",
          "engine"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/StrategyConfig"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "sweepGrid",
      "path": [
        "strategy",
        "space",
        "sweepGrid"
      ],
      "description": "This function gives the settings of a grid of options: each combination of the values of the sweeps of the keys. The name of a setting joins the names of its values with commas, in the order of the keys.",
      "params": [
        "strategy",
        "keys",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "strategy": {
            "$ref": "#/$defs/DeclaredStrategy_O_S"
          },
          "keys": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "options": {
            "$ref": "#/$defs/SweepOptions"
          }
        },
        "required": [
          "strategy",
          "keys"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/OptionSetting_O"
        }
      },
      "generics": [
        "O"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "sweepOf",
      "path": [
        "strategy",
        "space",
        "sweepOf"
      ],
      "description": "This function gives the settings of a sweep of one option of a strategy, from its declaration only. The name of each setting is the key and the value, for example `stretch 1.5`.",
      "params": [
        "strategy",
        "key",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "strategy": {
            "$ref": "#/$defs/DeclaredStrategy_O_S"
          },
          "key": {
            "type": "string"
          },
          "options": {
            "$ref": "#/$defs/SweepOptions"
          }
        },
        "required": [
          "strategy",
          "key"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/OptionSetting_O"
        }
      },
      "generics": [
        "O"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "sweepValues",
      "path": [
        "strategy",
        "space",
        "sweepValues"
      ],
      "description": "This function gives the values of a sweep of one option declaration. A number option gives its `marks`, or its list of `values`, or `count` values on its range and its scale. A boolean gives `false` and `true`. An enum gives its values. An option of another type has no sweep, so the function throws an error.",
      "params": [
        "declaration",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "declaration": {
            "anyOf": [
              {
                "$ref": "#/$defs/BooleanOption"
              },
              {
                "$ref": "#/$defs/EnumOption_string"
              },
              {
                "$ref": "#/$defs/NumberOption"
              },
              {
                "type": "object",
                "properties": {
                  "type": {
                    "enum": [
                      "function",
                      "list",
                      "object",
                      "strategy"
                    ]
                  },
                  "step": {
                    "type": "string",
                    "description": "The step of the strategy, for the type `strategy`. A control lists the strategies of this step of a registry."
                  },
                  "kinds": {
                    "type": "array",
                    "items": {
                      "type": "string"
                    },
                    "description": "The kinds of strategy that the option takes, for the type `strategy`. Without them, the option takes each kind."
                  },
                  "optionsKey": {
                    "type": "string",
                    "description": "The key of the option that holds the options of the chosen strategy, for the type `strategy`."
                  },
                  "inlineOptions": {
                    "type": "boolean",
                    "description": "The value `true` lets a value hold its options: a key, or an object with the fields `strategy`, `options` and `id`. This field is for the type `strategy`, and also for an item of a list."
                  },
                  "optIn": {
                    "type": "boolean",
                    "description": "The value `false` leaves out the opt-in strategies, because the option finds only the default set of the engine. This field is for the type `strategy`."
                  },
                  "needs": {
                    "type": "object",
                    "properties": {},
                    "additionalProperties": {
                      "type": "string"
                    },
                    "description": "For each dimension of `supports`, the value that a chosen strategy must take. This field is for the type `strategy`, and also for an item of a list."
                  },
                  "min": {
                    "type": "number",
                    "description": "The smallest number of items, for the type `list`."
                  },
                  "max": {
                    "type": "number",
                    "description": "The largest number of items, for the type `list`."
                  },
                  "default": {
                    "description": "The strategy uses this value when the caller and `defaults` give no value."
                  },
                  "describe": {
                    "type": "string",
                    "description": "One short sentence that tells what the option sets. The site and the documents show it."
                  },
                  "noDefault": {
                    "$ref": "#/$defs/NoDefault",
                    "description": "This field tells why the option has no default. The catalog of an engine has this field or a `default` on each option."
                  },
                  "when": {
                    "$ref": "#/$defs/ParamWhen",
                    "description": "The option is active only when an earlier option of the same strategy has one of these values."
                  }
                },
                "required": [
                  "type",
                  "describe"
                ],
                "additionalProperties": false
              }
            ],
            "description": "The procedure does not take ValueOption.of: it is not JSON."
          },
          "options": {
            "$ref": "#/$defs/SweepOptions"
          }
        },
        "required": [
          "declaration"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {}
      },
      "omitted": [
        "declaration.of"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "termDepth",
      "path": [
        "strategy",
        "space",
        "termDepth"
      ],
      "description": "This function gives the depth of a term. A config has the depth 0.",
      "params": [
        "term"
      ],
      "input": {
        "type": "object",
        "properties": {
          "term": {
            "$ref": "#/$defs/StrategyTerm"
          }
        },
        "required": [
          "term"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "number"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "listOptions",
      "reason": "overlay",
      "detail": "Its output holds ListItem<S> of the type parameter S. That type maps itself at each level of a list option, so the generator finds no end. A planned rule of the generator reads S as its default."
    },
    {
      "name": "saltelliDesign",
      "reason": "overlay",
      "detail": "The field design of its result has no description in the library. The function gets a procedure when the library describes the field."
    }
  ],
  "others": {
    "classes": [],
    "values": 5,
    "types": 55
  }
};
