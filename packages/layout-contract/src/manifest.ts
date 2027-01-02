// The manifest of @mark1russell7/layout-contract 0.12.1, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/layout-contract",
  "version": "0.12.1",
  "entry": ".",
  "namespace": [
    "layout"
  ],
  "$defs": {
    "Balance": {
      "type": "object",
      "properties": {
        "gapCv": {
          "type": "number",
          "description": "The standard deviation of the nearest-neighbour gaps divided by their mean."
        },
        "gapMean": {
          "type": "number",
          "description": "The mean of the nearest-neighbour gaps, in layout units. With fewer than 2 boxes, the value is 0."
        },
        "centroidOffset": {
          "type": "number",
          "description": "The distance from the centroid of the free area to the center of the container, as a share of the half-diagonal."
        },
        "side": {
          "type": "object",
          "properties": {
            "top": {
              "type": "number"
            },
            "right": {
              "type": "number"
            },
            "bottom": {
              "type": "number"
            },
            "left": {
              "type": "number"
            }
          },
          "required": [
            "top",
            "right",
            "bottom",
            "left"
          ],
          "description": "The empty share of the strip at each side of the container."
        },
        "sideRange": {
          "type": "number",
          "description": "The largest value of `side` minus the smallest value."
        }
      },
      "required": [
        "gapCv",
        "gapMean",
        "centroidOffset",
        "side",
        "sideRange"
      ]
    },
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
    "Box3": {
      "type": "object",
      "properties": {
        "x": {
          "type": "number"
        },
        "y": {
          "type": "number"
        },
        "z": {
          "type": "number"
        },
        "w": {
          "type": "number"
        },
        "h": {
          "type": "number"
        },
        "d": {
          "type": "number"
        }
      },
      "required": [
        "x",
        "y",
        "z",
        "w",
        "h",
        "d"
      ]
    },
    "BoxNode": {
      "type": "object",
      "properties": {
        "box": {
          "$ref": "#/$defs/LayoutBox"
        },
        "children": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/BoxNode"
          },
          "description": "The boxes that have this box as their `parent`, in the order of the input."
        }
      },
      "required": [
        "box",
        "children"
      ]
    },
    "Carried": {
      "type": "object",
      "properties": {
        "from": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The version of each engine at the measure, by the name of the engine."
        },
        "to": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The version of each engine of the run that keeps the record. The names are the names of `from`."
        },
        "fingerprints": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The fingerprint of each strategy of the record, by its name: `fingerprintOf` of its probes, the same at the two versions."
        },
        "run": {
          "type": "string",
          "description": "The id of the run that measured the record."
        },
        "code": {
          "$ref": "#/$defs/CarriedCode",
          "description": "The facts of a change of the measure code between the measure and the run that keeps the record. Without the field, the measure code did not change."
        }
      },
      "required": [
        "from",
        "to",
        "fingerprints"
      ]
    },
    "CarriedCode": {
      "type": "object",
      "properties": {
        "from": {
          "type": "string",
          "description": "The commit of the measure code of the record. A record that a run carried before keeps this commit."
        },
        "to": {
          "type": "string",
          "description": "The commit of the run that keeps the record."
        },
        "audit": {
          "type": "number",
          "description": "The count of the pairs of the code audit. Each pair had the same record, without the times, at the two commits."
        },
        "upper": {
          "type": "number",
          "description": "The 95 % upper bound of the rate of a difference, from 0 differences in `audit` pairs (the Wilson interval). It is above 0 and not above 1."
        }
      },
      "required": [
        "from",
        "to",
        "audit",
        "upper"
      ]
    },
    "CarryFacts": {
      "type": "object",
      "properties": {
        "to": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The version of each engine of the run that keeps the record."
        },
        "fingerprints": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The fingerprint of each strategy of the record, the same at the two versions."
        },
        "from": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The version of each engine at the measure. A record that a run carried before keeps its `carried.from`, and the function ignores this value."
        },
        "run": {
          "type": "string",
          "description": "The id of the run that measured the record. A record that a run carried before keeps its `carried.run`."
        },
        "code": {
          "$ref": "#/$defs/CarriedCode",
          "description": "The facts of a change of the measure code, for a carry over such a change. A record with `carried.code` keeps its `carried.code.from`. Without this value, a record keeps its `carried.code`."
        }
      },
      "required": [
        "to",
        "fingerprints"
      ]
    },
    "CellGrid": {
      "type": "object",
      "properties": {
        "origin": {
          "type": "array",
          "prefixItems": [
            {
              "type": "number"
            },
            {
              "type": "number"
            }
          ],
          "minItems": 2,
          "maxItems": 2,
          "description": "The least x and the least y of the outer ring."
        },
        "cell": {
          "type": "number",
          "description": "The side of a cell, in the unit of the polygon."
        },
        "columns": {
          "type": "number"
        },
        "rows": {
          "type": "number"
        },
        "inside": {
          "type": "array",
          "items": {
            "type": "integer",
            "minimum": 0,
            "maximum": 255
          },
          "x-procedures-codec": "typed-array",
          "x-procedures-typed-array": "Uint8Array",
          "description": "The value 1 for each cell inside the polygon, else 0."
        }
      },
      "required": [
        "origin",
        "cell",
        "columns",
        "rows",
        "inside"
      ]
    },
    "CellItem": {
      "type": "object",
      "properties": {
        "target": {
          "type": "number",
          "description": "The weight of the item, for example the area `w` by `h` of its box in the input. It is a finite number above 0. The targets do not need a sum of 1, because `cellsOf` divides each target by the sum of the targets."
        },
        "cell": {
          "$ref": "#/$defs/Region",
          "description": "The region that the item got, in any frame. A box without a shape gives its rectangle."
        }
      },
      "required": [
        "target",
        "cell"
      ]
    },
    "Cells": {
      "type": "object",
      "properties": {
        "areaError": {
          "type": "number",
          "description": "Half the sum of the differences of the cell share and the target share, from 0 to 1."
        },
        "compactness": {
          "type": "number",
          "description": "The mean of the perimeter squared over 4 PI times the area of each cell, 1 or more."
        }
      },
      "required": [
        "areaError",
        "compactness"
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
    "ClaimBreak_2": {
      "type": "object",
      "properties": {
        "claim": {
          "type": "string",
          "description": "The name of the claim, for example `declared`, `split` or `index`."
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
    "ContainerTest": {
      "type": "object",
      "properties": {
        "exactContainer": {
          "type": "boolean",
          "description": "With `true`, a box of a shaped container with the size `fixed` must stay inside the shape, not only inside its bounding box. A circle in a circle container is tested by distance. The default is `true` since 0.4.0. With `false`, only the bounding box counts."
        }
      }
    },
    "CorpusDimension": {
      "type": "object",
      "properties": {
        "meaning": {
          "type": "string",
          "description": "The meaning of the dimension, in one sentence."
        },
        "engines": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The engines that read the dimension, for example `packing`, `highways` and `joint`."
        },
        "levels": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ParamValue"
          },
          "description": "The values of a sweep. Without them, a sweep uses the values of an `enum`, `false` and `true` of a `bool`, or the default."
        },
        "supported": {
          "anyOf": [
            {
              "$ref": "#/$defs/SupportedRange"
            },
            {
              "type": "array",
              "items": {
                "$ref": "#/$defs/ParamValue"
              }
            }
          ],
          "description": "The values that the family accepts. Without it, the family accepts each value of the dimension. A list is for an `enum` or a `bool`. A sub-range is for an `int` or a `real`. The default and each level are supported values. `resolve` and `generate` refuse a value that is not supported."
        },
        "invalidates": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The output fields that a value other than the default makes wrong, for example `known`. Then `generate` of a registry removes these fields from the output, and lists them in `invalidated`."
        },
        "precision": {
          "type": "number",
          "description": "The count of decimal places that the family uses for a value of a numeric dimension: a whole number of 0 or more. Only the `invalidates` compare reads it. The registry rounds the value and the default to it before the compare. The cells, the cell keys, `rngOf` and the value that `generate` gets do not change."
        },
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
        "meaning",
        "engines",
        "name",
        "kind",
        "default"
      ]
    },
    "CorpusEntry": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "hash": {
          "type": "string"
        }
      },
      "required": [
        "id",
        "hash"
      ]
    },
    "CorpusManifest_Spec_Claims_Input": {
      "type": "object",
      "properties": {
        "schema": {
          "const": "layout-corpus/1"
        },
        "corpus": {
          "type": "string"
        },
        "heldOut": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "const": "all"
            }
          ]
        },
        "claims": {
          "type": [
            "object",
            "array"
          ]
        },
        "specs": {
          "type": "array",
          "items": {}
        },
        "inputs": {
          "type": "array",
          "items": {}
        }
      },
      "required": [
        "schema",
        "corpus",
        "specs"
      ]
    },
    "CurveSpec": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "order": {
          "type": "array",
          "prefixItems": [
            {
              "type": "array",
              "prefixItems": [
                {
                  "enum": [
                    0,
                    1
                  ]
                },
                {
                  "enum": [
                    0,
                    1
                  ]
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            {
              "type": "array",
              "prefixItems": [
                {
                  "enum": [
                    0,
                    1
                  ]
                },
                {
                  "enum": [
                    0,
                    1
                  ]
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            {
              "type": "array",
              "prefixItems": [
                {
                  "enum": [
                    0,
                    1
                  ]
                },
                {
                  "enum": [
                    0,
                    1
                  ]
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            {
              "type": "array",
              "prefixItems": [
                {
                  "enum": [
                    0,
                    1
                  ]
                },
                {
                  "enum": [
                    0,
                    1
                  ]
                }
              ],
              "minItems": 2,
              "maxItems": 2
            }
          ],
          "minItems": 4,
          "maxItems": 4
        },
        "root": {
          "type": "array",
          "prefixItems": [
            {
              "$ref": "#/$defs/CurveSymmetry"
            },
            {
              "$ref": "#/$defs/CurveSymmetry"
            },
            {
              "$ref": "#/$defs/CurveSymmetry"
            },
            {
              "$ref": "#/$defs/CurveSymmetry"
            }
          ],
          "minItems": 4,
          "maxItems": 4
        },
        "child": {
          "type": "array",
          "prefixItems": [
            {
              "$ref": "#/$defs/CurveSymmetry"
            },
            {
              "$ref": "#/$defs/CurveSymmetry"
            },
            {
              "$ref": "#/$defs/CurveSymmetry"
            },
            {
              "$ref": "#/$defs/CurveSymmetry"
            }
          ],
          "minItems": 4,
          "maxItems": 4
        }
      },
      "required": [
        "name",
        "order",
        "root",
        "child"
      ]
    },
    "CurveSymmetry": {
      "enum": [
        "back",
        "fall",
        "flip-s",
        "flip-t",
        "half",
        "rise",
        "same",
        "swap"
      ]
    },
    "DeclaredClaim": {
      "type": "object",
      "properties": {
        "minCount": {
          "type": "number",
          "description": "A property with fewer inputs than this count is thin."
        },
        "thin": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The ids of the properties with a count below `minCount`."
        },
        "counts": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          },
          "description": "The count of the inputs for each property id."
        },
        "familyBy": {
          "anyOf": [
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            {
              "type": "object",
              "properties": {},
              "additionalProperties": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            }
          ],
          "description": "The key of the family of an input. `familyOf` gives the key of one cell. The family is the unit of a verdict."
        },
        "familyMin": {
          "type": "number",
          "description": "The minimum count of the inputs of each family. Without it, `checkDeclared` does not count the families."
        }
      },
      "required": [
        "minCount",
        "thin",
        "counts"
      ]
    },
    "DeclaredStrategy_O_S_2": {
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
    "Direction": {
      "enum": [
        "higher",
        "lower"
      ]
    },
    "EdgeKey": {
      "enum": [
        "cluster",
        "none",
        "random"
      ]
    },
    "EdgeKeyParams": {
      "type": "object",
      "properties": {
        "edgeKey": {
          "$ref": "#/$defs/EdgeKey"
        }
      },
      "required": [
        "edgeKey"
      ]
    },
    "EdgeShape": {
      "enum": [
        "bundled",
        "clustered",
        "hubChain",
        "hubs",
        "longRange",
        "random",
        "tree"
      ]
    },
    "EdgeStepParams": {
      "type": "object",
      "properties": {
        "edgeDensity": {
          "enum": [
            "dense",
            "medium",
            "sparse"
          ]
        },
        "edgeShape": {
          "$ref": "#/$defs/EdgeShape"
        },
        "groups": {
          "enum": [
            "flat",
            "nested",
            "none"
          ],
          "description": "The default is `none`."
        },
        "ports": {
          "enum": [
            "fixed",
            "free",
            "sides"
          ],
          "description": "The default is `free`."
        },
        "hubBy": {
          "enum": [
            "area",
            "random"
          ],
          "description": "The order of the hubs of `hubs` and `tree`: the largest box first, or a random order. The default is `area`."
        }
      },
      "required": [
        "edgeDensity",
        "edgeShape"
      ]
    },
    "EntryFacts": {
      "type": "object",
      "properties": {
        "source": {
          "type": "string"
        },
        "noise": {
          "enum": [
            "exact",
            "sampled",
            "timed"
          ]
        },
        "normalize": {
          "anyOf": [
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "none"
                },
                "reason": {
                  "type": "string"
                }
              },
              "required": [
                "kind",
                "reason"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "range"
                }
              },
              "required": [
                "kind"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "scale"
                },
                "half": {
                  "type": "number"
                },
                "reason": {
                  "type": "string"
                }
              },
              "required": [
                "kind",
                "half",
                "reason"
              ]
            }
          ]
        },
        "cost": {
          "type": "string"
        },
        "planned": {
          "type": "string"
        }
      },
      "required": [
        "source"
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
    "ExerciseEvidence": {
      "type": "object",
      "properties": {
        "moves": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          },
          "description": "The move counts of the candidate, by name. A record keeps each one as the trace measure `move.<name>`."
        },
        "hashes": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The output hashes of the candidate, in the order of the decision inputs."
        },
        "baseHashes": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The output hashes of the base of the candidate, in the same order."
        }
      }
    },
    "FamilyBy": {
      "anyOf": [
        {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        }
      ]
    },
    "FamilyVerdict": {
      "type": "object",
      "properties": {
        "family": {
          "type": "string"
        },
        "n": {
          "type": "number"
        },
        "mean": {
          "type": "number"
        },
        "sign": {
          "enum": [
            -1,
            0,
            1
          ],
          "description": "The value 1 tells that `b` is better, -1 that `b` is worse, and 0 a tie by `tie`."
        }
      },
      "required": [
        "family",
        "n",
        "mean",
        "sign"
      ]
    },
    "FlattenOptions": {
      "type": "object",
      "properties": {
        "sides": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Side"
          },
          "description": "The sides of a top box that can hold the port of a box inside it. The default is `right` and `left`, for rows in a column. The first side of the list wins a tie. With an empty list, an edge of a box inside a top box goes to the top box with no port."
        }
      }
    },
    "FrameAtOptions": {
      "type": "object",
      "properties": {
        "enter": {
          "enum": [
            "cut",
            "fade"
          ]
        },
        "leave": {
          "enum": [
            "cut",
            "fade"
          ]
        }
      }
    },
    "FrameBox": {
      "type": "object",
      "properties": {
        "turn": {
          "enum": [
            0,
            90
          ]
        },
        "presence": {
          "type": "number",
          "description": "The visible share of the box, from 0 (not visible) to 1 (fully visible)."
        },
        "state": {
          "enum": [
            "enter",
            "leave",
            "stay"
          ]
        },
        "id": {
          "type": "string"
        },
        "x": {
          "type": "number"
        },
        "y": {
          "type": "number"
        },
        "w": {
          "type": "number"
        },
        "h": {
          "type": "number"
        }
      },
      "required": [
        "presence",
        "state",
        "id",
        "x",
        "y",
        "w",
        "h"
      ]
    },
    "FrameSource": {
      "type": "object",
      "properties": {
        "turn": {
          "enum": [
            0,
            90
          ]
        },
        "id": {
          "type": "string"
        },
        "x": {
          "type": "number"
        },
        "y": {
          "type": "number"
        },
        "w": {
          "type": "number"
        },
        "h": {
          "type": "number"
        }
      },
      "required": [
        "id",
        "x",
        "y",
        "w",
        "h"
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
    "GridSearch": {
      "type": "object",
      "properties": {
        "distance": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "x-procedures-codec": "typed-array",
          "x-procedures-typed-array": "Float64Array",
          "description": "The length of the shortest walk to each cell, in the unit of the polygon. A cell with no walk has `Infinity`."
        },
        "previous": {
          "type": "array",
          "items": {
            "type": "integer",
            "minimum": -2147483648,
            "maximum": 2147483647
          },
          "x-procedures-codec": "typed-array",
          "x-procedures-typed-array": "Int32Array",
          "description": "The cell before each cell on its shortest walk. The start and a cell with no walk have -1."
        }
      },
      "required": [
        "distance",
        "previous"
      ]
    },
    "HashOptions": {
      "type": "object",
      "properties": {
        "grid": {
          "type": "number",
          "description": "The step of the grid of the numbers. The default is `RECORD_EPS`, so a number keeps 3 decimals. The value `0` keeps the exact numbers. A negative value or a value that is not finite causes a `RangeError`."
        },
        "skip": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names of the fields that the hash does not read, at each depth. Use it for report fields, for example a trace or a time. A field with one of these names is out of the form in each object of the value, also in an object in a list."
        }
      }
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
    "LayoutBox": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "w": {
          "type": "number"
        },
        "h": {
          "type": "number"
        },
        "x": {
          "type": "number",
          "description": "The packer writes the position. The router reads it."
        },
        "y": {
          "type": "number"
        },
        "locked": {
          "type": "boolean",
          "description": "A locked box keeps `x` and `y`. The packer reads it as an obstacle."
        },
        "rank": {
          "type": "number",
          "description": "The reading order. Without it, the order of the array is the rank."
        },
        "parent": {
          "type": "string"
        },
        "group": {
          "type": "string"
        },
        "shape": {
          "anyOf": [
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "circle"
                },
                "cx": {
                  "type": "number"
                },
                "cy": {
                  "type": "number"
                },
                "r": {
                  "type": "number"
                }
              },
              "required": [
                "kind",
                "cx",
                "cy",
                "r"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "ellipse"
                },
                "cx": {
                  "type": "number"
                },
                "cy": {
                  "type": "number"
                },
                "rx": {
                  "type": "number"
                },
                "ry": {
                  "type": "number"
                }
              },
              "required": [
                "kind",
                "cx",
                "cy",
                "rx",
                "ry"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "polygon"
                },
                "points": {
                  "type": "array",
                  "items": {
                    "type": "array",
                    "prefixItems": [
                      {
                        "type": "number"
                      },
                      {
                        "type": "number"
                      }
                    ],
                    "minItems": 2,
                    "maxItems": 2
                  }
                },
                "holes": {
                  "type": "array",
                  "items": {
                    "type": "array",
                    "items": {
                      "type": "array",
                      "prefixItems": [
                        {
                          "type": "number"
                        },
                        {
                          "type": "number"
                        }
                      ],
                      "minItems": 2,
                      "maxItems": 2
                    }
                  }
                }
              },
              "required": [
                "kind",
                "points"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "rect"
                },
                "x": {
                  "type": "number"
                },
                "y": {
                  "type": "number"
                },
                "w": {
                  "type": "number"
                },
                "h": {
                  "type": "number"
                }
              },
              "required": [
                "kind",
                "x",
                "y",
                "w",
                "h"
              ]
            }
          ],
          "description": "A region relative to the origin of the box. Without it, the box is the rectangle `w` by `h`."
        },
        "shapeKind": {
          "enum": [
            "circle",
            "free",
            "polygon",
            "rect"
          ],
          "description": "The shape kind of the box (`docs/SHAPES.md`). Without it, `shapeKindOf` gives the kind of `shape`, or `rect` without a shape. The kind `free` tells that the contract knows only the bounding box `w` by `h`."
        },
        "ports": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Port"
          }
        },
        "margin": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "$ref": "#/$defs/Sides"
            }
          ],
          "description": "A ring around the box. No other box enters it. Only a route from a port of the box enters it, at a right angle."
        },
        "turnable": {
          "type": "boolean",
          "description": "The packer can turn the box by 90 degrees. The output has the turned box and ports."
        },
        "resize": {
          "$ref": "#/$defs/Resize",
          "description": "The packer can give the box another size in these bounds. The placement has the new size. Only a `rect` box without a shape can have it."
        },
        "data": {
          "type": "object",
          "properties": {},
          "additionalProperties": {},
          "description": "The free data of the node. The grouping rule `keys` of `highways` reads `data.group`."
        }
      },
      "required": [
        "id",
        "w",
        "h"
      ]
    },
    "LayoutCell": {
      "type": "object",
      "properties": {
        "containerSize": {
          "enum": [
            "fixed",
            "freeArea",
            "freeAspect",
            "freeHeight",
            "freeWidth"
          ]
        },
        "containerShape": {
          "enum": [
            "circle",
            "convex",
            "ellipse",
            "holes",
            "polygon",
            "rect"
          ]
        },
        "obstacles": {
          "enum": [
            "center",
            "corridors",
            "edge",
            "none",
            "scattered",
            "touching",
            "wall"
          ]
        },
        "sizes": {
          "enum": [
            "bimodal",
            "extremeAspect",
            "heavyTail",
            "identical",
            "nearIdentical",
            "uniform"
          ]
        },
        "count": {
          "enum": [
            "1",
            "10",
            "100",
            "10k",
            "1k"
          ]
        },
        "mode": {
          "enum": [
            "incremental",
            "offline",
            "online"
          ]
        },
        "edgeDensity": {
          "enum": [
            "dense",
            "medium",
            "sparse"
          ]
        },
        "edgeShape": {
          "enum": [
            "bundled",
            "clustered",
            "hubChain",
            "longRange",
            "random",
            "tree"
          ]
        },
        "groups": {
          "enum": [
            "flat",
            "nested",
            "none"
          ]
        },
        "ports": {
          "enum": [
            "fixed",
            "free",
            "sides"
          ]
        },
        "itemShape": {
          "enum": [
            "circle",
            "free",
            "mixed",
            "polygon",
            "rect"
          ],
          "description": "The shape kinds of the boxes: one kind, or `mixed` for more kinds. Without it, each box is a `rect`. `itemShapeOf` gives the value."
        }
      }
    },
    "LayoutContainer": {
      "type": "object",
      "properties": {
        "w": {
          "type": "number"
        },
        "h": {
          "type": "number"
        },
        "fixed": {
          "enum": [
            "height",
            "none",
            "size",
            "width"
          ]
        },
        "aspect": {
          "type": "number",
          "description": "The target aspect: the width divided by the height. The default is 1."
        },
        "aspectWeight": {
          "type": "number",
          "description": "The weight of the aspect error in the objective. 0 gives the least area. The default is 1."
        },
        "shape": {
          "anyOf": [
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "circle"
                },
                "cx": {
                  "type": "number"
                },
                "cy": {
                  "type": "number"
                },
                "r": {
                  "type": "number"
                }
              },
              "required": [
                "kind",
                "cx",
                "cy",
                "r"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "ellipse"
                },
                "cx": {
                  "type": "number"
                },
                "cy": {
                  "type": "number"
                },
                "rx": {
                  "type": "number"
                },
                "ry": {
                  "type": "number"
                }
              },
              "required": [
                "kind",
                "cx",
                "cy",
                "rx",
                "ry"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "polygon"
                },
                "points": {
                  "type": "array",
                  "items": {
                    "type": "array",
                    "prefixItems": [
                      {
                        "type": "number"
                      },
                      {
                        "type": "number"
                      }
                    ],
                    "minItems": 2,
                    "maxItems": 2
                  }
                },
                "holes": {
                  "type": "array",
                  "items": {
                    "type": "array",
                    "items": {
                      "type": "array",
                      "prefixItems": [
                        {
                          "type": "number"
                        },
                        {
                          "type": "number"
                        }
                      ],
                      "minItems": 2,
                      "maxItems": 2
                    }
                  }
                }
              },
              "required": [
                "kind",
                "points"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "rect"
                },
                "x": {
                  "type": "number"
                },
                "y": {
                  "type": "number"
                },
                "w": {
                  "type": "number"
                },
                "h": {
                  "type": "number"
                }
              },
              "required": [
                "kind",
                "x",
                "y",
                "w",
                "h"
              ]
            }
          ],
          "description": "The shape. Without it, the container is the rectangle from 0, 0 to `w`, `h`."
        },
        "inset": {
          "type": "number",
          "description": "The space between the border and the boxes with their margins."
        }
      },
      "required": [
        "fixed"
      ]
    },
    "LayoutEdge": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "source": {
          "type": "string"
        },
        "target": {
          "type": "string"
        },
        "sourcePort": {
          "type": "string"
        },
        "targetPort": {
          "type": "string"
        },
        "data": {
          "type": "object",
          "properties": {},
          "additionalProperties": {}
        }
      },
      "required": [
        "id",
        "source",
        "target"
      ]
    },
    "LayoutFrame": {
      "type": "object",
      "properties": {
        "schema": {
          "const": "layout-frame/1"
        },
        "boxes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/FrameBox"
          }
        }
      },
      "required": [
        "schema",
        "boxes"
      ]
    },
    "LayoutGenerator": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "version": {
          "type": "number"
        },
        "params": {
          "type": "object",
          "properties": {},
          "additionalProperties": {}
        },
        "seed": {
          "type": "number"
        }
      },
      "required": [
        "name",
        "version",
        "params",
        "seed"
      ]
    },
    "LayoutInput": {
      "type": "object",
      "properties": {
        "schema": {
          "const": "layout-input/1"
        },
        "id": {
          "type": "string"
        },
        "set": {
          "type": "string"
        },
        "family": {
          "type": "string"
        },
        "seed": {
          "type": "number"
        },
        "source": {
          "type": "string",
          "description": "The origin: `made-up`, `published:<set>` or `known-best:<construction>`."
        },
        "hash": {
          "type": "string",
          "description": "The first 16 hex characters of the SHA-256 of the canonical file without this field."
        },
        "generator": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/LayoutGenerator"
            }
          ],
          "description": "The generator of the input. `null` or no value tells that a person made the input."
        },
        "steps": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/LayoutGenerator"
          },
          "description": "The steps that changed the input after its generator, in their order. `edgeStep` adds one."
        },
        "cell": {
          "$ref": "#/$defs/LayoutCell"
        },
        "step": {
          "type": "number",
          "description": "The place of the input in a sequence of changes."
        },
        "container": {
          "$ref": "#/$defs/LayoutContainer",
          "description": "A router input can have no container."
        },
        "gap": {
          "type": "number",
          "description": "The free space between two boxes with their margins. Routes use it."
        },
        "pairGaps": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PairGap"
          },
          "description": "The distances of some pairs of boxes. An entry replaces the margins and the `gap` for its pair. `canonicalInput` sorts the list."
        },
        "boxes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/LayoutBox"
          }
        },
        "edges": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/LayoutEdge"
          }
        },
        "obstacles": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Obstacle"
          }
        },
        "base": {
          "type": "string",
          "description": "A variant names its base input and its change. With `packed`, the variant is the packed output of its base input: the router routes the positions of that pack."
        },
        "change": {
          "enum": [
            "add",
            "packed",
            "remove",
            "reorder",
            "resize"
          ]
        },
        "invalidated": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The fields that a corpus registry removed, because a dimension value made them wrong (`CorpusDimension.invalidates`). The names are sorted. An input with no removed field has no `invalidated`."
        }
      },
      "required": [
        "schema",
        "id",
        "boxes"
      ]
    },
    "LayoutPicture": {
      "type": "object",
      "properties": {
        "schema": {
          "const": "layout-picture/1"
        },
        "id": {
          "type": "string",
          "description": "The id of the input of the picture."
        },
        "boxes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PictureBox"
          }
        },
        "routes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PictureRoute"
          }
        },
        "labels": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PictureLabel"
          }
        }
      },
      "required": [
        "schema",
        "boxes",
        "routes",
        "labels"
      ]
    },
    "LayoutRecord": {
      "type": "object",
      "properties": {
        "schema": {
          "const": "layout-record/1"
        },
        "stage": {
          "$ref": "#/$defs/Stage"
        },
        "step": {
          "type": "string"
        },
        "strategy": {
          "type": "string"
        },
        "options": {
          "type": "object",
          "properties": {},
          "additionalProperties": {},
          "description": "The options in full, with the defaults."
        },
        "corpus": {
          "type": "string"
        },
        "input": {
          "type": "string",
          "description": "The id of the input."
        },
        "inputHash": {
          "type": "string",
          "description": "The `hash` of the input file."
        },
        "set": {
          "type": "string"
        },
        "seed": {
          "type": "number"
        },
        "nodes": {
          "type": "number"
        },
        "edges": {
          "type": "number"
        },
        "shapes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ShapeKind"
          },
          "description": "The shape kinds of the boxes of the input, in the order of `SHAPE_KINDS`. Without it, each box is a `rect`."
        },
        "measures": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          },
          "description": "The value of each measure, by its name: `pack.*`, `route.*` or `joint.*`."
        },
        "hard": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          },
          "description": "The count of the breaks of each hard rule. A good run has 0 for each rule."
        },
        "tolerance": {
          "type": "object",
          "properties": {
            "overlap": {
              "type": "number",
              "description": "Two boxes with their margins break `no-overlap` when their insides overlap by more than this on each axis."
            },
            "through": {
              "type": "number",
              "description": "A route breaks `no-pass-through` when a part longer than this is inside a box made this much smaller."
            }
          },
          "description": "The tolerance of each hard rule of the run."
        },
        "hardRule": {
          "type": "number",
          "description": "The version of the rules that made the counts of `hard`: `HARD_RULE_VERSION` at the run. `hardRuleOf` reads it."
        },
        "deterministic": {
          "anyOf": [
            {
              "type": "boolean"
            },
            {
              "type": "null"
            }
          ],
          "description": "The value is `true` when two runs with the same seed give the same positions. A skipped record has `null`, because no run made a claim. A record with `oneRun: true` can also have `null`: the pair had no second run to compare. Each other record has a boolean."
        },
        "prediction": {
          "type": "string",
          "description": "The id of the prediction that was written before the run."
        },
        "ms": {
          "type": "number",
          "description": "The median of `msRuns`, or the time of the one run."
        },
        "msRuns": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The time of each timed repeat, in milliseconds."
        },
        "oneRun": {
          "type": "boolean",
          "description": "The value is `true` when a measure of the pair chose 1 timed repeat and no warm-up. Then `ms` is one time, so a time gate does not read this record. A bench that runs such a pair only once writes `deterministic: null`, and its record makes no claim on determinism."
        },
        "budgetMs": {
          "type": "number",
          "description": "The wall budget of the pair of a strategy and an input, in milliseconds."
        },
        "msAtLeast": {
          "type": "number",
          "description": "The lower limit of the time of a pair that a stop ended, in milliseconds. This time is censored, so a mean does not read it."
        },
        "because": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The pairs that caused a skip, for example the pairs over budget that stopped the larger inputs of a strategy."
        },
        "outputHash": {
          "type": "string",
          "description": "The first 16 hex characters of the SHA-256 of the canonical output of the stage. The packer hashes its placements by the order of the ids. The router hashes its routes by the order of the edge ids."
        },
        "env": {
          "$ref": "#/$defs/RunEnv",
          "description": "The facts of the computer of the run."
        },
        "skipped": {
          "type": "string",
          "description": "The reason when the strategy did not run, for example an input over its `maxNodes`. Then the record has no measures."
        },
        "commit": {
          "type": "string"
        },
        "carried": {
          "$ref": "#/$defs/Carried",
          "description": "The facts of a carry: a later run kept this record after an engine release, with no new measure (L147). Without the field, the engines of the run of the record measured it. The measures, the hashes and the times stay the values of the versions of `carried.from`."
        }
      },
      "required": [
        "schema",
        "stage",
        "step",
        "strategy",
        "options",
        "corpus",
        "input",
        "inputHash",
        "set",
        "seed",
        "nodes",
        "edges",
        "measures",
        "hard",
        "deterministic",
        "ms"
      ]
    },
    "ManifestField": {
      "type": "object",
      "properties": {
        "key": {
          "type": "string"
        },
        "value": {
          "description": "The value. With `rows`, it is an array, and each item gets its own line."
        },
        "rows": {
          "type": "boolean"
        },
        "style": {
          "enum": [
            "compact",
            "spaced"
          ],
          "description": "The style of the value or of each item. The default is the style of the options."
        }
      },
      "required": [
        "key"
      ]
    },
    "ManifestTextOptions": {
      "type": "object",
      "properties": {
        "style": {
          "enum": [
            "compact",
            "spaced"
          ],
          "description": "The style of each field with no style of its own. The default is `spaced`."
        },
        "emptyRows": {
          "enum": [
            "brackets",
            "line"
          ],
          "description": "The text of a list with no item: `[]` (the default), or `[` and `]` with an empty line between them."
        }
      }
    },
    "Margin": {
      "anyOf": [
        {
          "type": "number"
        },
        {
          "$ref": "#/$defs/Sides"
        }
      ]
    },
    "MeasureEntry_Id": {
      "type": "object",
      "properties": {
        "source": {
          "type": "string",
          "description": "The npm name of the package that computes the measure."
        },
        "noise": {
          "$ref": "#/$defs/NoiseKind"
        },
        "normalize": {
          "$ref": "#/$defs/MeasureNormalize"
        },
        "cost": {
          "type": "string",
          "description": "The cost of one read of the measure. Without it, the cost is not known."
        },
        "planned": {
          "type": "string",
          "description": "The reason that no code computes the measure yet. A planned measure has a spec and no value. An objective refuses a planned measure, and `normalizeMeasure` throws an error for it."
        },
        "id": {
          "type": "string"
        },
        "unit": {
          "type": "string"
        },
        "direction": {
          "$ref": "#/$defs/Direction"
        },
        "min": {
          "type": "number",
          "description": "The lowest value."
        },
        "max": {
          "type": "number",
          "description": "The highest value. The value `Infinity` tells that the measure has no upper limit."
        },
        "family": {
          "type": "string",
          "description": "The family of the measure in the measure note of its engine."
        },
        "floor": {
          "type": "number",
          "description": "The best value. Without it, the measure has no floor."
        },
        "tol": {
          "type": "number",
          "description": "The absolute tolerance at the floor."
        },
        "minEffect": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "type": "object",
              "properties": {
                "rel": {
                  "type": "number"
                }
              },
              "required": [
                "rel"
              ]
            }
          ],
          "description": "The smallest change that counts as better or worse. A number is an absolute change. `{ rel }` is a share of the larger of the two values. `docs/JOINT-MEASURES.md` gives the reason of each joint value."
        },
        "role": {
          "enum": [
            "change-guard",
            "diagnostic",
            "guard",
            "time"
          ],
          "description": "The role of the measure in the joint selector."
        },
        "shapes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ShapeKind"
          },
          "description": "The shape kinds of the boxes that the measure supports. Without it, the measure supports only `rect`. `checkShapes` refuses the other kinds."
        },
        "bound": {
          "$ref": "#/$defs/ShapeBound",
          "description": "The kinds where the value is a bound of the true value, and its side. A kind is in `shapes` or in `bound.shapes`, not in the two lists. `checkShapes` refuses a bound kind by default and with `{ level: \"safe\" }`. With `{ level: \"bound\" }`, it accepts it. `docs/SHAPES.md` tells what a bound value proves for each `direction`."
        }
      },
      "required": [
        "source",
        "noise",
        "normalize",
        "id",
        "unit",
        "direction",
        "min",
        "max"
      ]
    },
    "MeasureEntry_S_cell_areaError_S_cell_compactness": {
      "type": "object",
      "properties": {
        "source": {
          "type": "string",
          "description": "The npm name of the package that computes the measure."
        },
        "noise": {
          "$ref": "#/$defs/NoiseKind"
        },
        "normalize": {
          "$ref": "#/$defs/MeasureNormalize"
        },
        "cost": {
          "type": "string",
          "description": "The cost of one read of the measure. Without it, the cost is not known."
        },
        "planned": {
          "type": "string",
          "description": "The reason that no code computes the measure yet. A planned measure has a spec and no value. An objective refuses a planned measure, and `normalizeMeasure` throws an error for it."
        },
        "id": {
          "anyOf": [
            {
              "type": "string",
              "description": "A text of the form `${S}.cell.areaError`."
            },
            {
              "type": "string",
              "description": "A text of the form `${S}.cell.compactness`."
            }
          ]
        },
        "unit": {
          "type": "string"
        },
        "direction": {
          "$ref": "#/$defs/Direction"
        },
        "min": {
          "type": "number",
          "description": "The lowest value."
        },
        "max": {
          "type": "number",
          "description": "The highest value. The value `Infinity` tells that the measure has no upper limit."
        },
        "family": {
          "type": "string",
          "description": "The family of the measure in the measure note of its engine."
        },
        "floor": {
          "type": "number",
          "description": "The best value. Without it, the measure has no floor."
        },
        "tol": {
          "type": "number",
          "description": "The absolute tolerance at the floor."
        },
        "minEffect": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "type": "object",
              "properties": {
                "rel": {
                  "type": "number"
                }
              },
              "required": [
                "rel"
              ]
            }
          ],
          "description": "The smallest change that counts as better or worse. A number is an absolute change. `{ rel }` is a share of the larger of the two values. `docs/JOINT-MEASURES.md` gives the reason of each joint value."
        },
        "role": {
          "enum": [
            "change-guard",
            "diagnostic",
            "guard",
            "time"
          ],
          "description": "The role of the measure in the joint selector."
        },
        "shapes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ShapeKind"
          },
          "description": "The shape kinds of the boxes that the measure supports. Without it, the measure supports only `rect`. `checkShapes` refuses the other kinds."
        },
        "bound": {
          "$ref": "#/$defs/ShapeBound",
          "description": "The kinds where the value is a bound of the true value, and its side. A kind is in `shapes` or in `bound.shapes`, not in the two lists. `checkShapes` refuses a bound kind by default and with `{ level: \"safe\" }`. With `{ level: \"bound\" }`, it accepts it. `docs/SHAPES.md` tells what a bound value proves for each `direction`."
        }
      },
      "required": [
        "source",
        "noise",
        "normalize",
        "id",
        "unit",
        "direction",
        "min",
        "max"
      ]
    },
    "MeasureNormalize": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "none"
            },
            "reason": {
              "type": "string"
            }
          },
          "required": [
            "kind",
            "reason"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "range"
            }
          },
          "required": [
            "kind"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "scale"
            },
            "half": {
              "type": "number"
            },
            "reason": {
              "type": "string"
            }
          },
          "required": [
            "kind",
            "half",
            "reason"
          ]
        }
      ]
    },
    "MeasureSpec_Id": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "unit": {
          "type": "string"
        },
        "direction": {
          "$ref": "#/$defs/Direction"
        },
        "min": {
          "type": "number",
          "description": "The lowest value."
        },
        "max": {
          "type": "number",
          "description": "The highest value. The value `Infinity` tells that the measure has no upper limit."
        },
        "family": {
          "type": "string",
          "description": "The family of the measure in the measure note of its engine."
        },
        "floor": {
          "type": "number",
          "description": "The best value. Without it, the measure has no floor."
        },
        "tol": {
          "type": "number",
          "description": "The absolute tolerance at the floor."
        },
        "minEffect": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "type": "object",
              "properties": {
                "rel": {
                  "type": "number"
                }
              },
              "required": [
                "rel"
              ]
            }
          ],
          "description": "The smallest change that counts as better or worse. A number is an absolute change. `{ rel }` is a share of the larger of the two values. `docs/JOINT-MEASURES.md` gives the reason of each joint value."
        },
        "role": {
          "enum": [
            "change-guard",
            "diagnostic",
            "guard",
            "time"
          ],
          "description": "The role of the measure in the joint selector."
        },
        "shapes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ShapeKind"
          },
          "description": "The shape kinds of the boxes that the measure supports. Without it, the measure supports only `rect`. `checkShapes` refuses the other kinds."
        },
        "bound": {
          "$ref": "#/$defs/ShapeBound",
          "description": "The kinds where the value is a bound of the true value, and its side. A kind is in `shapes` or in `bound.shapes`, not in the two lists. `checkShapes` refuses a bound kind by default and with `{ level: \"safe\" }`. With `{ level: \"bound\" }`, it accepts it. `docs/SHAPES.md` tells what a bound value proves for each `direction`."
        }
      },
      "required": [
        "id",
        "unit",
        "direction",
        "min",
        "max"
      ]
    },
    "MeasureSpec_S_balance_gapCv_S_balance_gapMean_S_balance_centroidOffset_S_balance_side_top_S_balance_side_right_S_balance_side_bottom_S_balance_side_left_S_balance_sideRange_S_stability_procrustes_S_stability_seed": {
      "type": "object",
      "properties": {
        "id": {
          "anyOf": [
            {
              "type": "string",
              "description": "A text of the form `${S}.balance.centroidOffset`."
            },
            {
              "type": "string",
              "description": "A text of the form `${S}.balance.gapCv`."
            },
            {
              "type": "string",
              "description": "A text of the form `${S}.balance.gapMean`."
            },
            {
              "type": "string",
              "description": "A text of the form `${S}.balance.side.bottom`."
            },
            {
              "type": "string",
              "description": "A text of the form `${S}.balance.side.left`."
            },
            {
              "type": "string",
              "description": "A text of the form `${S}.balance.side.right`."
            },
            {
              "type": "string",
              "description": "A text of the form `${S}.balance.side.top`."
            },
            {
              "type": "string",
              "description": "A text of the form `${S}.balance.sideRange`."
            },
            {
              "type": "string",
              "description": "A text of the form `${S}.stability.procrustes`."
            },
            {
              "type": "string",
              "description": "A text of the form `${S}.stability.seed`."
            }
          ]
        },
        "unit": {
          "type": "string"
        },
        "direction": {
          "$ref": "#/$defs/Direction"
        },
        "min": {
          "type": "number",
          "description": "The lowest value."
        },
        "max": {
          "type": "number",
          "description": "The highest value. The value `Infinity` tells that the measure has no upper limit."
        },
        "family": {
          "type": "string",
          "description": "The family of the measure in the measure note of its engine."
        },
        "floor": {
          "type": "number",
          "description": "The best value. Without it, the measure has no floor."
        },
        "tol": {
          "type": "number",
          "description": "The absolute tolerance at the floor."
        },
        "minEffect": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "type": "object",
              "properties": {
                "rel": {
                  "type": "number"
                }
              },
              "required": [
                "rel"
              ]
            }
          ],
          "description": "The smallest change that counts as better or worse. A number is an absolute change. `{ rel }` is a share of the larger of the two values. `docs/JOINT-MEASURES.md` gives the reason of each joint value."
        },
        "role": {
          "enum": [
            "change-guard",
            "diagnostic",
            "guard",
            "time"
          ],
          "description": "The role of the measure in the joint selector."
        },
        "shapes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ShapeKind"
          },
          "description": "The shape kinds of the boxes that the measure supports. Without it, the measure supports only `rect`. `checkShapes` refuses the other kinds."
        },
        "bound": {
          "$ref": "#/$defs/ShapeBound",
          "description": "The kinds where the value is a bound of the true value, and its side. A kind is in `shapes` or in `bound.shapes`, not in the two lists. `checkShapes` refuses a bound kind by default and with `{ level: \"safe\" }`. With `{ level: \"bound\" }`, it accepts it. `docs/SHAPES.md` tells what a bound value proves for each `direction`."
        }
      },
      "required": [
        "id",
        "unit",
        "direction",
        "min",
        "max"
      ]
    },
    "MeasureSpec_S_cell_areaError_S_cell_compactness": {
      "type": "object",
      "properties": {
        "id": {
          "anyOf": [
            {
              "type": "string",
              "description": "A text of the form `${S}.cell.areaError`."
            },
            {
              "type": "string",
              "description": "A text of the form `${S}.cell.compactness`."
            }
          ]
        },
        "unit": {
          "type": "string"
        },
        "direction": {
          "$ref": "#/$defs/Direction"
        },
        "min": {
          "type": "number",
          "description": "The lowest value."
        },
        "max": {
          "type": "number",
          "description": "The highest value. The value `Infinity` tells that the measure has no upper limit."
        },
        "family": {
          "type": "string",
          "description": "The family of the measure in the measure note of its engine."
        },
        "floor": {
          "type": "number",
          "description": "The best value. Without it, the measure has no floor."
        },
        "tol": {
          "type": "number",
          "description": "The absolute tolerance at the floor."
        },
        "minEffect": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "type": "object",
              "properties": {
                "rel": {
                  "type": "number"
                }
              },
              "required": [
                "rel"
              ]
            }
          ],
          "description": "The smallest change that counts as better or worse. A number is an absolute change. `{ rel }` is a share of the larger of the two values. `docs/JOINT-MEASURES.md` gives the reason of each joint value."
        },
        "role": {
          "enum": [
            "change-guard",
            "diagnostic",
            "guard",
            "time"
          ],
          "description": "The role of the measure in the joint selector."
        },
        "shapes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ShapeKind"
          },
          "description": "The shape kinds of the boxes that the measure supports. Without it, the measure supports only `rect`. `checkShapes` refuses the other kinds."
        },
        "bound": {
          "$ref": "#/$defs/ShapeBound",
          "description": "The kinds where the value is a bound of the true value, and its side. A kind is in `shapes` or in `bound.shapes`, not in the two lists. `checkShapes` refuses a bound kind by default and with `{ level: \"safe\" }`. With `{ level: \"bound\" }`, it accepts it. `docs/SHAPES.md` tells what a bound value proves for each `direction`."
        }
      },
      "required": [
        "id",
        "unit",
        "direction",
        "min",
        "max"
      ]
    },
    "MeasureSurvey": {
      "type": "object",
      "properties": {
        "schema": {
          "const": "measure-survey/1"
        },
        "date": {
          "type": "string",
          "description": "The day of the survey, as `YYYY-MM-DD`."
        },
        "sources": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SurveySource"
          }
        }
      },
      "required": [
        "schema",
        "date",
        "sources"
      ]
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
    "NoiseKind": {
      "enum": [
        "exact",
        "sampled",
        "timed"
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
    "Obstacle": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "region": {
          "$ref": "#/$defs/Region"
        },
        "move": {
          "type": "object",
          "properties": {
            "cost": {
              "type": "number"
            }
          },
          "required": [
            "cost"
          ]
        }
      },
      "required": [
        "id",
        "region"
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
    "OutputGridClass": {
      "enum": [
        "fractional",
        "near-whole",
        "untested",
        "whole"
      ]
    },
    "OutputGridCounts": {
      "type": "object",
      "properties": {
        "inputs": {
          "type": "number"
        },
        "fractionalInputs": {
          "type": "number"
        },
        "nearWholeInputs": {
          "type": "number"
        }
      },
      "required": [
        "inputs",
        "fractionalInputs",
        "nearWholeInputs"
      ]
    },
    "OutputGroup": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The id of the group: its first member."
        },
        "members": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The ids of the candidates of the group, in sorted order."
        }
      },
      "required": [
        "id",
        "members"
      ]
    },
    "OwnerDimensionSpec": {
      "type": "object",
      "properties": {
        "default": {
          "$ref": "#/$defs/ParamValue",
          "description": "The value that a config gets when it does not set the param."
        },
        "when": {
          "$ref": "#/$defs/ParamWhen",
          "description": "Without `when`, the param is active each time its option is chosen."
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
        "meaning": {
          "type": "string",
          "description": "The meaning of the dimension, in one sentence."
        },
        "engines": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The engines that read the dimension, for example `packing`, `highways` and `joint`."
        },
        "levels": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ParamValue"
          },
          "description": "The values of a sweep. Without them, a sweep uses the values of an `enum`, `false` and `true` of a `bool`, or the default."
        },
        "supported": {
          "anyOf": [
            {
              "$ref": "#/$defs/SupportedRange"
            },
            {
              "type": "array",
              "items": {
                "$ref": "#/$defs/ParamValue"
              }
            }
          ],
          "description": "The values that the family accepts. Without it, the family accepts each value of the dimension. A list is for an `enum` or a `bool`. A sub-range is for an `int` or a `real`. The default and each level are supported values. `resolve` and `generate` refuse a value that is not supported."
        },
        "invalidates": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The output fields that a value other than the default makes wrong, for example `known`. Then `generate` of a registry removes these fields from the output, and lists them in `invalidated`."
        },
        "precision": {
          "type": "number",
          "description": "The count of decimal places that the family uses for a value of a numeric dimension: a whole number of 0 or more. Only the `invalidates` compare reads it. The registry rounds the value and the default to it before the compare. The cells, the cell keys, `rngOf` and the value that `generate` gets do not change."
        },
        "kind": {
          "$ref": "#/$defs/ParamKind"
        }
      },
      "required": [
        "default",
        "meaning",
        "engines",
        "kind"
      ]
    },
    "PackHard": {
      "type": "object",
      "properties": {
        "no-overlap": {
          "type": "number"
        },
        "in-container": {
          "type": "number"
        },
        "locked-kept": {
          "type": "number"
        },
        "complete": {
          "type": "number"
        },
        "size-kept": {
          "type": "number",
          "description": "The count of the placements whose size or shape does not fit their box (`countResizeBreaks`). `packHard` gives it only when a box of the input has `resize` or a placement has `w`, `h` or `shape`. Thus the counts of the other inputs do not change."
        }
      },
      "required": [
        "no-overlap",
        "in-container",
        "locked-kept",
        "complete"
      ]
    },
    "PackInput": {
      "type": "object",
      "properties": {
        "container": {
          "$ref": "#/$defs/LayoutContainer"
        },
        "items": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/LayoutBox"
          }
        },
        "obstacles": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Obstacle"
          }
        },
        "gap": {
          "type": "number"
        },
        "pairGaps": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PairGap"
          }
        },
        "links": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PackLink"
          },
          "description": "The links between the items. An input without `links` has no graph, and the links have no effect on an order that does not read them."
        }
      },
      "required": [
        "container",
        "items"
      ]
    },
    "PackInputOptions": {
      "type": "object",
      "properties": {
        "links": {
          "type": "boolean",
          "description": "With `true`, the packer input gets the links of `packLinks`. The default is `false`, so the input has no `links`."
        }
      }
    },
    "PackLink": {
      "type": "object",
      "properties": {
        "a": {
          "type": "number"
        },
        "b": {
          "type": "number"
        },
        "weight": {
          "type": "number"
        }
      },
      "required": [
        "a",
        "b"
      ]
    },
    "PackOutput": {
      "type": "object",
      "properties": {
        "placements": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Placement"
          }
        },
        "overflow": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The ids of the items that the packer did not place."
        },
        "size": {
          "type": "object",
          "properties": {
            "w": {
              "type": "number"
            },
            "h": {
              "type": "number"
            }
          },
          "required": [
            "w",
            "h"
          ],
          "description": "The size of the container after the pack. For a free size, the size that the search found."
        },
        "moved": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "id": {
                "type": "string"
              },
              "x": {
                "type": "number"
              },
              "y": {
                "type": "number"
              }
            },
            "required": [
              "id",
              "x",
              "y"
            ]
          },
          "description": "The new top-left corner of the bounding box of each obstacle that moved."
        },
        "trace": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/StageTrace"
          }
        }
      },
      "required": [
        "placements",
        "overflow",
        "size",
        "moved"
      ]
    },
    "PairGap": {
      "type": "object",
      "properties": {
        "a": {
          "type": "string"
        },
        "b": {
          "type": "string"
        },
        "gap": {
          "type": "number",
          "description": "The minimum distance between the two boxes, in units: a finite number of 0 or more."
        },
        "lanes": {
          "type": "number",
          "description": "The count of the channels that the gap has space for. It is information only: a whole number of 0 or more."
        }
      },
      "required": [
        "a",
        "b",
        "gap"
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
    "PathArc": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "arc"
        },
        "center": {
          "$ref": "#/$defs/Point"
        },
        "radius": {
          "type": "number"
        },
        "start": {
          "type": "number"
        },
        "sweep": {
          "type": "number"
        },
        "to": {
          "$ref": "#/$defs/Point"
        }
      },
      "required": [
        "kind",
        "center",
        "radius",
        "start",
        "sweep",
        "to"
      ]
    },
    "PathCubic": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "cubic"
        },
        "c1": {
          "$ref": "#/$defs/Point"
        },
        "c2": {
          "$ref": "#/$defs/Point"
        },
        "to": {
          "$ref": "#/$defs/Point"
        }
      },
      "required": [
        "kind",
        "c1",
        "c2",
        "to"
      ]
    },
    "PathLine": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "line"
        },
        "to": {
          "$ref": "#/$defs/Point"
        }
      },
      "required": [
        "kind",
        "to"
      ]
    },
    "PathMove": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "move"
        },
        "to": {
          "$ref": "#/$defs/Point"
        }
      },
      "required": [
        "kind",
        "to"
      ]
    },
    "PathSegment": {
      "anyOf": [
        {
          "$ref": "#/$defs/PathArc"
        },
        {
          "$ref": "#/$defs/PathCubic"
        },
        {
          "$ref": "#/$defs/PathLine"
        },
        {
          "$ref": "#/$defs/PathMove"
        }
      ]
    },
    "PathTangent": {
      "type": "object",
      "properties": {
        "point": {
          "$ref": "#/$defs/Point"
        },
        "direction": {
          "$ref": "#/$defs/Point",
          "description": "A unit vector along the path, in the direction from its start to its end. A path with no length gives the vector 0, 0."
        }
      },
      "required": [
        "point",
        "direction"
      ]
    },
    "PickSpec": {
      "type": "object",
      "properties": {
        "direction": {
          "$ref": "#/$defs/Direction"
        },
        "minEffect": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "type": "object",
              "properties": {
                "rel": {
                  "type": "number"
                }
              },
              "required": [
                "rel"
              ]
            }
          ],
          "description": "The smallest change that counts as better or worse. A number is an absolute change. `{ rel }` is a share of the larger of the two values. `docs/JOINT-MEASURES.md` gives the reason of each joint value."
        }
      },
      "required": [
        "direction"
      ]
    },
    "PictureBox": {
      "type": "object",
      "properties": {
        "parent": {
          "type": "string",
          "description": "The box that contains this box. A parent comes before its children in the list."
        },
        "shape": {
          "anyOf": [
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "circle"
                },
                "cx": {
                  "type": "number"
                },
                "cy": {
                  "type": "number"
                },
                "r": {
                  "type": "number"
                }
              },
              "required": [
                "kind",
                "cx",
                "cy",
                "r"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "ellipse"
                },
                "cx": {
                  "type": "number"
                },
                "cy": {
                  "type": "number"
                },
                "rx": {
                  "type": "number"
                },
                "ry": {
                  "type": "number"
                }
              },
              "required": [
                "kind",
                "cx",
                "cy",
                "rx",
                "ry"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "polygon"
                },
                "points": {
                  "type": "array",
                  "items": {
                    "type": "array",
                    "prefixItems": [
                      {
                        "type": "number"
                      },
                      {
                        "type": "number"
                      }
                    ],
                    "minItems": 2,
                    "maxItems": 2
                  }
                },
                "holes": {
                  "type": "array",
                  "items": {
                    "type": "array",
                    "items": {
                      "type": "array",
                      "prefixItems": [
                        {
                          "type": "number"
                        },
                        {
                          "type": "number"
                        }
                      ],
                      "minItems": 2,
                      "maxItems": 2
                    }
                  }
                }
              },
              "required": [
                "kind",
                "points"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "rect"
                },
                "x": {
                  "type": "number"
                },
                "y": {
                  "type": "number"
                },
                "w": {
                  "type": "number"
                },
                "h": {
                  "type": "number"
                }
              },
              "required": [
                "kind",
                "x",
                "y",
                "w",
                "h"
              ]
            }
          ],
          "description": "The region of the box, relative to its top-left corner, as `LayoutBox.shape`. Without it, the box is its rectangle."
        },
        "data": {
          "type": "object",
          "properties": {},
          "additionalProperties": {},
          "description": "The free data of the box. A viewer chooses the look of the box from it."
        },
        "id": {
          "type": "string"
        },
        "x": {
          "type": "number"
        },
        "y": {
          "type": "number"
        },
        "w": {
          "type": "number"
        },
        "h": {
          "type": "number"
        }
      },
      "required": [
        "id",
        "x",
        "y",
        "w",
        "h"
      ]
    },
    "PictureLabel": {
      "type": "object",
      "properties": {
        "box": {
          "type": "string",
          "description": "The box that the label names. A label has at most one of `box` and `route`."
        },
        "route": {
          "type": "string",
          "description": "The route that the label names."
        },
        "lines": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "lineHeight": {
          "type": "number",
          "description": "The height of each line. A finite number above 0."
        },
        "font": {
          "type": "string",
          "description": "The font of the measure, as the CSS property `font`."
        },
        "align": {
          "enum": [
            "center",
            "left",
            "right"
          ],
          "description": "The place of each line in the width `w`. The default is `left`."
        },
        "data": {
          "type": "object",
          "properties": {},
          "additionalProperties": {}
        },
        "id": {
          "type": "string"
        },
        "x": {
          "type": "number"
        },
        "y": {
          "type": "number"
        },
        "w": {
          "type": "number"
        },
        "h": {
          "type": "number"
        }
      },
      "required": [
        "lines",
        "lineHeight",
        "font",
        "id",
        "x",
        "y",
        "w",
        "h"
      ]
    },
    "PictureParts": {
      "type": "object",
      "properties": {
        "routes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PictureRouteSource"
          }
        },
        "labels": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PictureLabel"
          }
        }
      }
    },
    "PictureRoute": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The id of the edge."
        },
        "source": {
          "type": "string"
        },
        "target": {
          "type": "string"
        },
        "path": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PathSegment"
          },
          "description": "The path from the source to the target. A polyline is a path of lines (`pathOf`)."
        },
        "data": {
          "type": "object",
          "properties": {},
          "additionalProperties": {},
          "description": "The free data of the edge. A viewer chooses the look of the route from it."
        }
      },
      "required": [
        "id",
        "source",
        "target",
        "path"
      ]
    },
    "PictureRouteSource": {
      "type": "object",
      "properties": {
        "edge": {
          "type": "string"
        },
        "points": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Point"
          }
        },
        "path": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PathSegment"
          }
        }
      },
      "required": [
        "edge",
        "points"
      ]
    },
    "PlacedBox": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "x": {
          "type": "number"
        },
        "y": {
          "type": "number"
        },
        "w": {
          "type": "number"
        },
        "h": {
          "type": "number"
        }
      },
      "required": [
        "id",
        "x",
        "y",
        "w",
        "h"
      ]
    },
    "PlacedCircle": {
      "type": "object",
      "properties": {
        "cx": {
          "type": "number"
        },
        "cy": {
          "type": "number"
        },
        "r": {
          "type": "number"
        }
      },
      "required": [
        "cx",
        "cy",
        "r"
      ]
    },
    "Placement": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "x": {
          "type": "number"
        },
        "y": {
          "type": "number"
        },
        "turn": {
          "enum": [
            0,
            90
          ]
        },
        "w": {
          "type": "number"
        },
        "h": {
          "type": "number"
        },
        "shape": {
          "anyOf": [
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "circle"
                },
                "cx": {
                  "type": "number"
                },
                "cy": {
                  "type": "number"
                },
                "r": {
                  "type": "number"
                }
              },
              "required": [
                "kind",
                "cx",
                "cy",
                "r"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "ellipse"
                },
                "cx": {
                  "type": "number"
                },
                "cy": {
                  "type": "number"
                },
                "rx": {
                  "type": "number"
                },
                "ry": {
                  "type": "number"
                }
              },
              "required": [
                "kind",
                "cx",
                "cy",
                "rx",
                "ry"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "polygon"
                },
                "points": {
                  "type": "array",
                  "items": {
                    "type": "array",
                    "prefixItems": [
                      {
                        "type": "number"
                      },
                      {
                        "type": "number"
                      }
                    ],
                    "minItems": 2,
                    "maxItems": 2
                  }
                },
                "holes": {
                  "type": "array",
                  "items": {
                    "type": "array",
                    "items": {
                      "type": "array",
                      "prefixItems": [
                        {
                          "type": "number"
                        },
                        {
                          "type": "number"
                        }
                      ],
                      "minItems": 2,
                      "maxItems": 2
                    }
                  }
                }
              },
              "required": [
                "kind",
                "points"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "rect"
                },
                "x": {
                  "type": "number"
                },
                "y": {
                  "type": "number"
                },
                "w": {
                  "type": "number"
                },
                "h": {
                  "type": "number"
                }
              },
              "required": [
                "kind",
                "x",
                "y",
                "w",
                "h"
              ]
            }
          ],
          "description": "The shape of the placed box, relative to its origin, as `LayoutBox.shape`. Only a box with `resize.reshape` can get it (`size-kept`). The shape stays inside the box: `w` by `h` of the placement, or of the box without them."
        }
      },
      "required": [
        "id",
        "x",
        "y"
      ]
    },
    "Point": {
      "type": "object",
      "properties": {
        "x": {
          "type": "number"
        },
        "y": {
          "type": "number"
        }
      },
      "required": [
        "x",
        "y"
      ]
    },
    "Point3": {
      "type": "object",
      "properties": {
        "x": {
          "type": "number"
        },
        "y": {
          "type": "number"
        },
        "z": {
          "type": "number"
        }
      },
      "required": [
        "x",
        "y",
        "z"
      ]
    },
    "PolygonGridOptions": {
      "type": "object",
      "properties": {
        "holes": {
          "type": "array",
          "items": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            }
          },
          "description": "The rings of the holes of the polygon. A cell inside a hole is not inside the polygon."
        },
        "largest": {
          "type": "number",
          "description": "The greatest count of cells. When the grid has more cells, the side of a cell doubles until it fits. The default is 4,000,000."
        }
      }
    },
    "PolylinePlace": {
      "type": "object",
      "properties": {
        "point": {
          "$ref": "#/$defs/Point",
          "description": "The point of the polyline nearest to the point."
        },
        "along": {
          "type": "number",
          "description": "The length of the polyline from its first point to `point`."
        },
        "distance": {
          "type": "number",
          "description": "The distance from the point to `point`. It is the same float as `pointPolylineDistance`."
        },
        "segment": {
          "type": "number",
          "description": "The index of the first point of the segment of `point`. A polyline of one point gives 0."
        },
        "side": {
          "enum": [
            -1,
            0,
            1
          ],
          "description": "The side of the point: the exact sign of the cross product of the segment and the vector from its start to the point. A point on the line of the segment gives 0. A polyline of one point gives 0."
        }
      },
      "required": [
        "point",
        "along",
        "distance",
        "segment",
        "side"
      ]
    },
    "Port": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "side": {
          "enum": [
            "bottom",
            "left",
            "right",
            "top"
          ]
        },
        "x": {
          "type": "number"
        },
        "y": {
          "type": "number"
        },
        "along": {
          "type": "number",
          "description": "The place of the port on its `side`: a fraction from 0 to 1, from the start of the side. The start of `left` and `right` is the top end. The start of `top` and `bottom` is the left end. It needs a `side`. A port with `along` has no `x` and no `y`."
        }
      },
      "required": [
        "id"
      ]
    },
    "ProcrustesOptions": {
      "type": "object",
      "properties": {
        "unit": {
          "type": "number",
          "description": "The unit of the result: the width `W` of the base, as in `joint.stability.mean`. A finite number above 0."
        },
        "rotate": {
          "type": "boolean",
          "description": "With `true` (the default), the alignment also rotates. With `false`, it only moves."
        }
      },
      "required": [
        "unit"
      ]
    },
    "Rect": {
      "type": "object",
      "properties": {
        "x": {
          "type": "number"
        },
        "y": {
          "type": "number"
        },
        "w": {
          "type": "number"
        },
        "h": {
          "type": "number"
        }
      },
      "required": [
        "x",
        "y",
        "w",
        "h"
      ]
    },
    "Region": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "circle"
            },
            "cx": {
              "type": "number"
            },
            "cy": {
              "type": "number"
            },
            "r": {
              "type": "number"
            }
          },
          "required": [
            "kind",
            "cx",
            "cy",
            "r"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "ellipse"
            },
            "cx": {
              "type": "number"
            },
            "cy": {
              "type": "number"
            },
            "rx": {
              "type": "number"
            },
            "ry": {
              "type": "number"
            }
          },
          "required": [
            "kind",
            "cx",
            "cy",
            "rx",
            "ry"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "polygon"
            },
            "points": {
              "type": "array",
              "items": {
                "type": "array",
                "prefixItems": [
                  {
                    "type": "number"
                  },
                  {
                    "type": "number"
                  }
                ],
                "minItems": 2,
                "maxItems": 2
              }
            },
            "holes": {
              "type": "array",
              "items": {
                "type": "array",
                "items": {
                  "type": "array",
                  "prefixItems": [
                    {
                      "type": "number"
                    },
                    {
                      "type": "number"
                    }
                  ],
                  "minItems": 2,
                  "maxItems": 2
                }
              }
            }
          },
          "required": [
            "kind",
            "points"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "rect"
            },
            "x": {
              "type": "number"
            },
            "y": {
              "type": "number"
            },
            "w": {
              "type": "number"
            },
            "h": {
              "type": "number"
            }
          },
          "required": [
            "kind",
            "x",
            "y",
            "w",
            "h"
          ]
        }
      ]
    },
    "Resize": {
      "type": "object",
      "properties": {
        "minW": {
          "type": "number"
        },
        "maxW": {
          "type": "number"
        },
        "minH": {
          "type": "number"
        },
        "maxH": {
          "type": "number"
        },
        "aspect": {
          "enum": [
            "free",
            "keep"
          ]
        },
        "reshape": {
          "type": "boolean",
          "description": "With `true`, the placement can give the box a shape (`Placement.shape`), for example the polygon cell of a Voronoi treemap. The bounds of the size also limit the bounds of that shape."
        }
      }
    },
    "Rotation3": {
      "type": "object",
      "properties": {
        "x": {
          "type": "number"
        },
        "y": {
          "type": "number"
        },
        "z": {
          "type": "number"
        },
        "w": {
          "type": "number"
        }
      },
      "required": [
        "x",
        "y",
        "z",
        "w"
      ]
    },
    "RuleLevel": {
      "enum": [
        "exact",
        "none",
        "safe"
      ]
    },
    "RunEnv": {
      "type": "object",
      "properties": {
        "node": {
          "type": "string"
        },
        "os": {
          "type": "string"
        },
        "arch": {
          "type": "string"
        },
        "runner": {
          "type": "string",
          "description": "The name of the runner, for example `ubuntu-latest` or `local`."
        },
        "cpu": {
          "type": "string",
          "description": "The model of the processor."
        },
        "cpus": {
          "type": "number",
          "description": "The count of the logical processors."
        },
        "mode": {
          "type": "string",
          "description": "The mode of the timing, for example `process` or `fresh` of `paired-time/1`. Each timing record names its mode."
        },
        "context": {
          "type": "string",
          "description": "The context of the run, for example `ci` or `local`, with the Node flags."
        }
      },
      "required": [
        "node",
        "os",
        "arch",
        "runner",
        "cpu",
        "cpus"
      ]
    },
    "RunFacts": {
      "type": "object",
      "properties": {
        "step": {
          "type": "string"
        },
        "hardRule": {
          "type": "number",
          "description": "The version of the rules that made the counts of `hard`: `HARD_RULE_VERSION` at the run. `hardRuleOf` reads it."
        },
        "stage": {
          "$ref": "#/$defs/Stage"
        },
        "strategy": {
          "type": "string"
        },
        "options": {
          "type": "object",
          "properties": {},
          "additionalProperties": {},
          "description": "The options in full, with the defaults."
        },
        "corpus": {
          "type": "string"
        },
        "seed": {
          "type": "number"
        },
        "measures": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          },
          "description": "The value of each measure, by its name: `pack.*`, `route.*` or `joint.*`."
        },
        "hard": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          },
          "description": "The count of the breaks of each hard rule. A good run has 0 for each rule."
        },
        "tolerance": {
          "type": "object",
          "properties": {
            "overlap": {
              "type": "number",
              "description": "Two boxes with their margins break `no-overlap` when their insides overlap by more than this on each axis."
            },
            "through": {
              "type": "number",
              "description": "A route breaks `no-pass-through` when a part longer than this is inside a box made this much smaller."
            }
          },
          "description": "The tolerance of each hard rule of the run."
        },
        "deterministic": {
          "anyOf": [
            {
              "type": "boolean"
            },
            {
              "type": "null"
            }
          ],
          "description": "The value is `true` when two runs with the same seed give the same positions. A skipped record has `null`, because no run made a claim. A record with `oneRun: true` can also have `null`: the pair had no second run to compare. Each other record has a boolean."
        },
        "prediction": {
          "type": "string",
          "description": "The id of the prediction that was written before the run."
        },
        "ms": {
          "type": "number",
          "description": "The median of `msRuns`, or the time of the one run."
        },
        "msRuns": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The time of each timed repeat, in milliseconds."
        },
        "oneRun": {
          "type": "boolean",
          "description": "The value is `true` when a measure of the pair chose 1 timed repeat and no warm-up. Then `ms` is one time, so a time gate does not read this record. A bench that runs such a pair only once writes `deterministic: null`, and its record makes no claim on determinism."
        },
        "budgetMs": {
          "type": "number",
          "description": "The wall budget of the pair of a strategy and an input, in milliseconds."
        },
        "msAtLeast": {
          "type": "number",
          "description": "The lower limit of the time of a pair that a stop ended, in milliseconds. This time is censored, so a mean does not read it."
        },
        "because": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The pairs that caused a skip, for example the pairs over budget that stopped the larger inputs of a strategy."
        },
        "outputHash": {
          "type": "string",
          "description": "The first 16 hex characters of the SHA-256 of the canonical output of the stage. The packer hashes its placements by the order of the ids. The router hashes its routes by the order of the edge ids."
        },
        "env": {
          "$ref": "#/$defs/RunEnv",
          "description": "The facts of the computer of the run."
        },
        "skipped": {
          "type": "string",
          "description": "The reason when the strategy did not run, for example an input over its `maxNodes`. Then the record has no measures."
        },
        "commit": {
          "type": "string"
        },
        "carried": {
          "$ref": "#/$defs/Carried",
          "description": "The facts of a carry: a later run kept this record after an engine release, with no new measure (L147). Without the field, the engines of the run of the record measured it. The measures, the hashes and the times stay the values of the versions of `carried.from`."
        }
      },
      "required": [
        "step",
        "stage",
        "strategy",
        "options",
        "corpus",
        "seed",
        "measures",
        "hard",
        "deterministic",
        "ms"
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
    "SelectCandidate": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "values": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          }
        }
      },
      "required": [
        "id",
        "values"
      ]
    },
    "SelectLevel": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "spec": {
          "$ref": "#/$defs/PickSpec"
        }
      },
      "required": [
        "id",
        "spec"
      ]
    },
    "Selection": {
      "type": "object",
      "properties": {
        "winner": {
          "type": "string"
        },
        "kept": {
          "type": "array",
          "items": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "description": "The ids of the candidates that stay in after each level, in the given order."
        }
      },
      "required": [
        "winner",
        "kept"
      ]
    },
    "ShapeBound": {
      "type": "object",
      "properties": {
        "shapes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ShapeKind"
          }
        },
        "side": {
          "enum": [
            "lower",
            "upper"
          ]
        }
      },
      "required": [
        "shapes",
        "side"
      ]
    },
    "ShapeCheck": {
      "type": "object",
      "properties": {
        "level": {
          "enum": [
            "bound",
            "exact",
            "safe"
          ],
          "description": "The lowest level that `checkShapes` accepts. The default `exact` refuses a kind with only a safe count or a bound value. The value `safe` also accepts a kind of `safe`, as in 0.2.16. Use it only when the run claims that a rule has no break. The value `bound` also accepts a kind of `safe` and a kind of `bound.shapes`. Use it only when the run reads each bound value for the proofs of its side (`docs/SHAPES.md`)."
        }
      }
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
    "ShapeInput": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "boxes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/LayoutBox"
          }
        },
        "obstacles": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Obstacle"
          }
        },
        "container": {
          "$ref": "#/$defs/LayoutContainer",
          "description": "A router input can have no container."
        }
      },
      "required": [
        "id",
        "boxes"
      ]
    },
    "ShapeKind": {
      "enum": [
        "circle",
        "free",
        "polygon",
        "rect"
      ]
    },
    "ShapeLevel": {
      "enum": [
        "bound",
        "exact",
        "none",
        "safe"
      ]
    },
    "ShapeLimit": {
      "type": "object",
      "properties": {
        "reads": {
          "enum": [
            "container",
            "neighbours"
          ]
        },
        "because": {
          "type": "string",
          "description": "The reason, in words."
        },
        "until": {
          "type": "string",
          "description": "The date of the fix, as `YYYY-MM-DD`."
        }
      },
      "required": [
        "reads",
        "because",
        "until"
      ]
    },
    "ShapeLink": {
      "type": "object",
      "properties": {
        "source": {
          "type": "string"
        },
        "target": {
          "type": "string"
        },
        "points": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Point"
          }
        }
      },
      "required": [
        "source",
        "target",
        "points"
      ]
    },
    "ShapeSupport_string": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "shapes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ShapeKind"
          },
          "description": "The kinds with an exact count or value."
        },
        "safe": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ShapeKind"
          },
          "description": "The kinds with a safe count: the rule can count a break that is not real, but it does not miss a real break. Thus a safe count of 0 tells that the rule has no break. A kind is in `shapes` or in `safe`, not in the two lists."
        },
        "bound": {
          "$ref": "#/$defs/ShapeBound",
          "description": "The kinds where the value of a measure is a bound of the true value, not the exact value. `ShapeBound` tells the side. A kind is in one list only: `shapes`, `safe` or `bound.shapes`. `docs/SHAPES.md` tells what a bound value proves."
        },
        "limit": {
          "$ref": "#/$defs/ShapeLimit",
          "description": "The inputs where the exact count of this rule is only safe, with the reason and the date of the fix. `inputShapeLevel` reads it."
        }
      },
      "required": [
        "id"
      ]
    },
    "Side": {
      "enum": [
        "bottom",
        "left",
        "right",
        "top"
      ]
    },
    "Sides": {
      "type": "object",
      "properties": {
        "top": {
          "type": "number"
        },
        "right": {
          "type": "number"
        },
        "bottom": {
          "type": "number"
        },
        "left": {
          "type": "number"
        }
      },
      "required": [
        "top",
        "right",
        "bottom",
        "left"
      ]
    },
    "SizeBounds": {
      "type": "object",
      "properties": {
        "minW": {
          "type": "number"
        },
        "maxW": {
          "type": "number"
        },
        "minH": {
          "type": "number"
        },
        "maxH": {
          "type": "number"
        },
        "aspect": {
          "enum": [
            "free",
            "keep"
          ],
          "description": "With `keep`, the ratio of the width to the height stays the ratio of `w` to `h` of the box."
        }
      },
      "required": [
        "minW",
        "maxW",
        "minH",
        "maxH",
        "aspect"
      ]
    },
    "SizedRect": {
      "type": "object",
      "properties": {
        "x": {
          "type": "number"
        },
        "y": {
          "type": "number"
        },
        "width": {
          "type": "number"
        },
        "height": {
          "type": "number"
        }
      },
      "required": [
        "x",
        "y",
        "width",
        "height"
      ]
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
    "SplitCorpus": {
      "type": "object",
      "properties": {
        "corpus": {
          "type": "string"
        },
        "specs": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "seeds": {
                "type": "array",
                "items": {
                  "type": "number"
                }
              }
            },
            "required": [
              "seeds"
            ]
          }
        },
        "inputs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/CorpusEntry"
          }
        }
      },
      "required": [
        "corpus",
        "specs",
        "inputs"
      ]
    },
    "SplitFold": {
      "type": "object",
      "properties": {
        "train": {
          "type": "array",
          "items": {
            "type": "number"
          }
        },
        "heldOut": {
          "type": "array",
          "items": {
            "type": "number"
          }
        }
      },
      "required": [
        "train",
        "heldOut"
      ]
    },
    "Stage": {
      "enum": [
        "joint",
        "pack",
        "route"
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
    "StageTrace": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "ms": {
          "type": "number"
        },
        "measures": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          }
        }
      },
      "required": [
        "id"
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
    "SupportedRange": {
      "type": "object",
      "properties": {
        "min": {
          "type": "number"
        },
        "max": {
          "type": "number"
        }
      }
    },
    "SurveyFindings": {
      "type": "object",
      "properties": {
        "ids": {
          "type": "number",
          "description": "The count of the distinct ids over all sources."
        },
        "bySource": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          },
          "description": "The count of the measures of each source."
        },
        "conflicts": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "id": {
                "type": "string"
              },
              "field": {
                "enum": [
                  "direction",
                  "unit"
                ]
              },
              "sources": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            },
            "required": [
              "id",
              "field",
              "sources"
            ]
          },
          "description": "The ids that two sources declare, with another unit or direction."
        },
        "twins": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/TwinConflict"
          },
          "description": "The twins of two sources with another unit or another direction."
        },
        "noRange": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The ids without a range. An objective cannot normalize them with the rule `range` or `scale`."
        },
        "units": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          },
          "description": "The distinct units, with the count of the measures of each."
        }
      },
      "required": [
        "ids",
        "bySource",
        "conflicts",
        "twins",
        "noRange",
        "units"
      ]
    },
    "SurveyMeasure": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "unit": {
          "type": "string"
        },
        "direction": {
          "$ref": "#/$defs/Direction"
        },
        "family": {
          "type": "string"
        },
        "min": {
          "type": "number"
        },
        "max": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The highest value. JSON has no `Infinity`, so `null` tells that the measure has no upper limit."
        }
      },
      "required": [
        "id",
        "unit",
        "direction"
      ]
    },
    "SurveySource": {
      "type": "object",
      "properties": {
        "package": {
          "type": "string"
        },
        "version": {
          "type": "string"
        },
        "measures": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SurveyMeasure"
          }
        }
      },
      "required": [
        "package",
        "version",
        "measures"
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
    "Transform3": {
      "type": "object",
      "properties": {
        "position": {
          "$ref": "#/$defs/Point3"
        },
        "rotation": {
          "$ref": "#/$defs/Rotation3"
        }
      },
      "required": [
        "position",
        "rotation"
      ]
    },
    "TwinConflict": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "field": {
          "enum": [
            "direction",
            "unit"
          ]
        },
        "values": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "id": {
                "type": "string"
              },
              "source": {
                "type": "string"
              },
              "value": {
                "type": "string"
              }
            },
            "required": [
              "id",
              "source",
              "value"
            ]
          },
          "description": "The id and the value of each measure of the twins."
        }
      },
      "required": [
        "name",
        "field",
        "values"
      ]
    },
    "Verdict": {
      "enum": [
        "better",
        "tie",
        "worse"
      ]
    },
    "VerdictBreadth": {
      "type": "object",
      "properties": {
        "against": {
          "type": "number",
          "description": "The count of the families with a sign against the side. A stratified mean of exactly 0 has no side, so this count is 0."
        },
        "of": {
          "type": "number",
          "description": "The count of the families."
        },
        "ties": {
          "type": "number",
          "description": "The count of the families with the sign 0."
        }
      },
      "required": [
        "against",
        "of",
        "ties"
      ]
    },
    "VerdictInterval": {
      "type": "object",
      "properties": {
        "mean": {
          "type": "number"
        },
        "lo": {
          "type": "number"
        },
        "hi": {
          "type": "number"
        }
      },
      "required": [
        "mean",
        "lo",
        "hi"
      ]
    },
    "VerdictLabel": {
      "enum": [
        "better",
        "depends on the mix",
        "no verdict",
        "worse"
      ]
    },
    "VerdictOptions_R": {
      "type": "object",
      "properties": {
        "by": {
          "const": "family",
          "description": "The unit of the verdict. The family is the only unit."
        },
        "family": {
          "type": "object",
          "description": "The hook that gives the family of a record, for example `familyOf` of the cell of its input.",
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
              "record"
            ],
            "inputs": [
              {
                "$ref": "#/$defs/VerdictRecord"
              }
            ],
            "output": {
              "type": "string"
            }
          }
        },
        "measure": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string"
            },
            "direction": {
              "$ref": "#/$defs/Direction"
            }
          },
          "required": [
            "id",
            "direction"
          ],
          "description": "The measure. Its direction tells which side is better."
        },
        "a": {
          "$ref": "#/$defs/VerdictSide_R",
          "description": "The baseline side."
        },
        "b": {
          "$ref": "#/$defs/VerdictSide_R",
          "description": "The candidate side. A positive difference tells that `b` is better than `a`."
        },
        "tie": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "type": "object",
              "properties": {
                "rel": {
                  "type": "number"
                }
              },
              "required": [
                "rel"
              ]
            }
          ],
          "description": "The minimum effect of the sign of a family, as `minEffect` of `MeasureSpec`. A smaller change of the family mean is a tie. `compareMeasure` compares the two family means, so the smallest tie is one grid step of `RECORD_EPS`."
        },
        "level": {
          "type": "number",
          "description": "The significance level, from 0 to 1. The permutation p must be below it. The intervals have the level `1 - level`."
        },
        "runs": {
          "type": "number",
          "description": "The count of the samples of each bootstrap. The default is `VERDICT_RUNS`."
        },
        "draws": {
          "type": "number",
          "description": "The count of the random sign sets above the exact limit. The default is `VERDICT_DRAWS`."
        },
        "seed": {
          "type": "number",
          "description": "The seed of the bootstraps and of the random sign sets. The default is `VERDICT_SEED`."
        },
        "exactMax": {
          "type": "number",
          "description": "The largest count of inputs for the exact test. The default is `VERDICT_EXACT_MAX`. The value 0 always uses draws."
        }
      },
      "required": [
        "by",
        "family",
        "measure",
        "a",
        "b",
        "tie",
        "level"
      ]
    },
    "VerdictPermutation": {
      "type": "object",
      "properties": {
        "p": {
          "type": "number"
        },
        "exact": {
          "type": "boolean"
        },
        "draws": {
          "type": "number"
        },
        "seed": {
          "type": "number"
        }
      },
      "required": [
        "p",
        "exact",
        "draws",
        "seed"
      ]
    },
    "VerdictRecord": {
      "type": "object",
      "properties": {
        "input": {
          "type": "string",
          "description": "The id of the input."
        },
        "strategy": {
          "type": "string"
        },
        "seed": {
          "type": "number"
        },
        "measures": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          },
          "description": "The value of each measure, by its name: `pack.*`, `route.*` or `joint.*`."
        },
        "skipped": {
          "type": "string"
        }
      },
      "required": [
        "input",
        "strategy",
        "seed",
        "measures"
      ]
    },
    "VerdictResult": {
      "type": "object",
      "properties": {
        "measure": {
          "type": "string"
        },
        "n": {
          "type": "number",
          "description": "The count of the paired inputs."
        },
        "stratified": {
          "$ref": "#/$defs/VerdictInterval",
          "description": "The mean of the family means, with a bootstrap of the seeds inside each family."
        },
        "pooled": {
          "$ref": "#/$defs/VerdictInterval",
          "description": "The mean of the inputs, with a bootstrap of the inputs."
        },
        "permutation": {
          "$ref": "#/$defs/VerdictPermutation"
        },
        "families": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/FamilyVerdict"
          },
          "description": "The families, in sort order."
        },
        "signTest": {
          "$ref": "#/$defs/VerdictSignTest"
        },
        "agree": {
          "type": "boolean",
          "description": "`true` only when the two means have the same sign, the two intervals are clear of 0 and the permutation p is below `level`."
        },
        "label": {
          "$ref": "#/$defs/VerdictLabel"
        },
        "scope": {
          "const": "these families",
          "description": "The scope of the claim: the families of the corpus, not a new kind of input."
        },
        "breadth": {
          "$ref": "#/$defs/VerdictBreadth",
          "description": "The count of the families against the side of the verdict, of all the families and of the ties."
        },
        "summary": {
          "type": "string",
          "description": "The label, the scope and the breadth in one line, for example `better on these families, worse on 2 of 6 (1 tie)`."
        },
        "dropped": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The inputs without a pair: one side has no record, a skipped record or no value of the measure."
        }
      },
      "required": [
        "measure",
        "n",
        "stratified",
        "pooled",
        "permutation",
        "families",
        "signTest",
        "agree",
        "label",
        "scope",
        "breadth",
        "summary",
        "dropped"
      ]
    },
    "VerdictSide_R": {
      "anyOf": [
        {
          "type": "string"
        },
        {
          "type": "object",
          "description": "One call of a pure procedure, as data, for the function (record: R) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: record.",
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
              "record"
            ],
            "inputs": [
              {
                "$ref": "#/$defs/VerdictRecord"
              }
            ],
            "output": {
              "type": "boolean"
            }
          }
        }
      ]
    },
    "VerdictSignTest": {
      "type": "object",
      "properties": {
        "wins": {
          "type": "number"
        },
        "losses": {
          "type": "number"
        },
        "ties": {
          "type": "number"
        },
        "p": {
          "type": "number"
        }
      },
      "required": [
        "wins",
        "losses",
        "ties",
        "p"
      ]
    }
  },
  "procedures": [
    {
      "name": "DEFAULT_RNG",
      "path": [
        "layout",
        "DEFAULT_RNG"
      ],
      "description": "The random numbers of the default factory: `mulberry32` of `random.ts`. Its stream is pinned in `families.test.ts`. The procedure calls the function that it gives one time, and gives the result.",
      "params": [
        "seed"
      ],
      "secondCall": [],
      "input": {
        "type": "object",
        "properties": {
          "seed": {
            "type": "number"
          }
        },
        "required": [
          "seed"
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
      "name": "addPoints3",
      "path": [
        "layout",
        "addPoints3"
      ],
      "description": "This function gives the sum of two vectors.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/Point3"
          },
          "b": {
            "$ref": "#/$defs/Point3"
          }
        },
        "required": [
          "a",
          "b"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Point3"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "applyPack",
      "path": [
        "layout",
        "applyPack"
      ],
      "description": "This function gives the input with the output of a packer applied. Each placed box gets its position. A turned box gets its turned size, ports, margin and shape. Each moved obstacle moves. The container gets the size of the output. The router reads this result. It does not read `turn`.",
      "params": [
        "input",
        "output"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/LayoutInput"
          },
          "output": {
            "$ref": "#/$defs/PackOutput"
          }
        },
        "required": [
          "input",
          "output"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LayoutInput"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "applySymmetry",
      "path": [
        "layout",
        "applySymmetry"
      ],
      "description": "This function gives a point of the square `[0, size] x [0, size]` after a symmetry. The cell `(x, y)` of a grid of side `n` goes to a cell of the same grid with `size = n - 1`.",
      "params": [
        "symmetry",
        "s",
        "t",
        "size"
      ],
      "input": {
        "type": "object",
        "properties": {
          "symmetry": {
            "$ref": "#/$defs/CurveSymmetry"
          },
          "s": {
            "type": "number"
          },
          "t": {
            "type": "number"
          },
          "size": {
            "type": "number"
          }
        },
        "required": [
          "symmetry",
          "s",
          "t"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "prefixItems": [
          {
            "type": "number"
          },
          {
            "type": "number"
          }
        ],
        "minItems": 2,
        "maxItems": 2
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "balanceMeasureSpecs",
      "path": [
        "layout",
        "balanceMeasureSpecs"
      ],
      "description": "This function gives the specs of the balance and stability measures, with the prefix of the stage. The balance measures read the area of each box, so they support only `rect`. The stability measures read only the centers. `balance.gapMean` has no better side. An objective gives it a target, so its role is `diagnostic`, and the joint selector does not rank by it.",
      "params": [
        "stage"
      ],
      "input": {
        "type": "object",
        "properties": {
          "stage": {
            "type": "string"
          }
        },
        "required": [
          "stage"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/MeasureSpec_S_balance_gapCv_S_balance_gapMean_S_balance_centroidOffset_S_balance_side_top_S_balance_side_right_S_balance_side_bottom_S_balance_side_left_S_balance_sideRange_S_stability_procrustes_S_stability_seed"
        }
      },
      "generics": [
        "S"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "balanceMeasures",
      "path": [
        "layout",
        "balanceMeasures"
      ],
      "description": "This function gives the balance values as measures, with the prefix of the stage, for example `pack.balance.gapCv`.",
      "params": [
        "stage",
        "balance"
      ],
      "input": {
        "type": "object",
        "properties": {
          "stage": {
            "type": "string"
          },
          "balance": {
            "$ref": "#/$defs/Balance"
          }
        },
        "required": [
          "stage",
          "balance"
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
        "S"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "balanceOf",
      "path": [
        "layout",
        "balanceOf"
      ],
      "description": "This function gives the balance of the placed boxes in the container: the evenness of the gaps and the place of the free space. The boxes do not overlap, as in the output of a packer. The area of a box outside the container does not count. `docs/BALANCE.md` gives the definitions and the reasons.",
      "params": [
        "boxes",
        "container"
      ],
      "input": {
        "type": "object",
        "properties": {
          "boxes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Rect"
            }
          },
          "container": {
            "$ref": "#/$defs/Rect"
          }
        },
        "required": [
          "boxes",
          "container"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Balance"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "boundsOf",
      "path": [
        "layout",
        "boundsOf"
      ],
      "description": "This function gives the bounding box of a region.",
      "params": [
        "region"
      ],
      "input": {
        "type": "object",
        "properties": {
          "region": {
            "$ref": "#/$defs/Region"
          }
        },
        "required": [
          "region"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Rect"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "boundsOf3",
      "path": [
        "layout",
        "boundsOf3"
      ],
      "description": "This function gives the smallest box that holds each point, or `undefined` for no points.",
      "params": [
        "points"
      ],
      "input": {
        "type": "object",
        "properties": {
          "points": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Point3"
            }
          }
        },
        "required": [
          "points"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Box3"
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
      "name": "box3Center",
      "path": [
        "layout",
        "box3Center"
      ],
      "description": "This function gives the center of a box.",
      "params": [
        "box"
      ],
      "input": {
        "type": "object",
        "properties": {
          "box": {
            "$ref": "#/$defs/Box3"
          }
        },
        "required": [
          "box"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Point3"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "box3Corners",
      "path": [
        "layout",
        "box3Corners"
      ],
      "description": "This function gives the 8 corners of a box. The corner at the index `i` has the largest x when bit 0 of `i` is 1. Bit 1 gives the largest y, and bit 2 gives the largest z. Thus the corner 0 is the corner of the box record.",
      "params": [
        "box"
      ],
      "input": {
        "type": "object",
        "properties": {
          "box": {
            "$ref": "#/$defs/Box3"
          }
        },
        "required": [
          "box"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Point3"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "box3Volume",
      "path": [
        "layout",
        "box3Volume"
      ],
      "description": "This function gives the volume of a box.",
      "params": [
        "box"
      ],
      "input": {
        "type": "object",
        "properties": {
          "box": {
            "$ref": "#/$defs/Box3"
          }
        },
        "required": [
          "box"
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
      "name": "boxArea",
      "path": [
        "layout",
        "boxArea"
      ],
      "description": "This function gives the exact area of a box, or `undefined` when the contract knows only its bounding box. A box with `shape` gives `regionArea` of the shape. A `rect` box without `shape` gives `w` by `h`. A box of the kind `free` gives `undefined`, also with a shape. Thus a box with an ellipse shape gives `undefined`, because `shapeKindOf` makes an ellipse `free`. A box of another kind without `shape` is a bad input, and gives `undefined`.",
      "params": [
        "box"
      ],
      "input": {
        "type": "object",
        "properties": {
          "box": {
            "$ref": "#/$defs/LayoutBox"
          }
        },
        "required": [
          "box"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "number"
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
      "name": "boxCenterDistance",
      "path": [
        "layout",
        "boxCenterDistance"
      ],
      "description": "This function gives the distance between the centers of two rectangles.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/Rect"
          },
          "b": {
            "$ref": "#/$defs/Rect"
          }
        },
        "required": [
          "a",
          "b"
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
      "name": "boxTree",
      "path": [
        "layout",
        "boxTree"
      ],
      "description": "This function gives the tree of the boxes of an input. Each box with no `parent` is a root, in the order of the input. The children of a box are in the order of the input too. An adapter of a layout engine makes the nodes of the engine from this tree.",
      "params": [
        "boxes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "boxes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/LayoutBox"
            }
          }
        },
        "required": [
          "boxes"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/BoxNode"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "canonicalConfig",
      "path": [
        "layout",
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
      "name": "canonicalInput",
      "path": [
        "layout",
        "canonicalInput"
      ],
      "description": "This function gives the canonical form of an input. `documentHash` uses it for each `layout-input/1` document. Each pair of `pairGaps` gets `a` before `b`, and the list is sorted by `a` and then by `b`. An input without `pairGaps` is the same object, so its hash does not change.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/LayoutInput"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LayoutInput"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "canonicalJson",
      "path": [
        "layout",
        "canonicalJson"
      ],
      "description": "This function gives the canonical form of a value: sorted keys and no whitespace, with the numbers of `JSON.stringify`. A key with the value `undefined` is not in the form. An `undefined` in an array becomes `null`. Its home is `canonicalJson` of `@mark1russell7/rigor-generators`, with the option `form: \"json\"`. So a value with a method `toJSON`, for example a `Date`, gives the form of the result of that method. A function, a symbol and a cycle cause a `TypeError`.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {}
        },
        "required": [
          "value"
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
      "name": "carryRecord",
      "path": [
        "layout",
        "carryRecord"
      ],
      "description": "This function gives a record that a run keeps after an engine release, with the field `carried` (L147). With `facts.code`, the run keeps the record over a change of the measure code. Then the engine versions can be the same. A record that a run carried before keeps the versions and the run of its measure, so `carried.from` always names the measure. The function throws a `RangeError` for a skipped record: a skip makes no claim on an output, so the run measures the pair again. It also throws a `RangeError` when `checkLayoutRecord` refuses the field `carried` of the result.",
      "params": [
        "record",
        "facts"
      ],
      "input": {
        "type": "object",
        "properties": {
          "record": {
            "$ref": "#/$defs/LayoutRecord"
          },
          "facts": {
            "$ref": "#/$defs/CarryFacts"
          }
        },
        "required": [
          "record",
          "facts"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LayoutRecord"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "catalogKey",
      "path": [
        "layout",
        "catalogKey"
      ],
      "description": "This function gives the key of a strategy from its step and its id.",
      "params": [
        "id",
        "step"
      ],
      "input": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string"
          },
          "step": {
            "type": "string"
          }
        },
        "required": [
          "id"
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
      "name": "cellCenter",
      "path": [
        "layout",
        "cellCenter"
      ],
      "description": "This function gives the center of a cell of a grid.",
      "params": [
        "grid",
        "index"
      ],
      "input": {
        "type": "object",
        "properties": {
          "grid": {
            "$ref": "#/$defs/CellGrid"
          },
          "index": {
            "type": "number"
          }
        },
        "required": [
          "grid",
          "index"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "prefixItems": [
          {
            "type": "number"
          },
          {
            "type": "number"
          }
        ],
        "minItems": 2,
        "maxItems": 2
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "cellMeasureEntries",
      "path": [
        "layout",
        "cellMeasureEntries"
      ],
      "description": "This function gives the registry entries of the cell measures, with the prefix of the stage. `areaError` uses the rule `range`. `compactness` uses the rule `scale`: a square has the loss 0.5. The cost of each is `n`. Each makes one pass over the corners of the cells. The cells of a Voronoi diagram have a count of corners in the order of `n`.",
      "params": [
        "stage"
      ],
      "input": {
        "type": "object",
        "properties": {
          "stage": {
            "type": "string"
          }
        },
        "required": [
          "stage"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/MeasureEntry_S_cell_areaError_S_cell_compactness"
        }
      },
      "generics": [
        "S"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "cellMeasureSpecs",
      "path": [
        "layout",
        "cellMeasureSpecs"
      ],
      "description": "This function gives the specs of the cell measures, with the prefix of the stage. The family is `cell`. The measures read the exact area and perimeter of each cell, so they support `rect`, `polygon` and `circle`. A `free` box has only its bounding box, so it is not supported.",
      "params": [
        "stage"
      ],
      "input": {
        "type": "object",
        "properties": {
          "stage": {
            "type": "string"
          }
        },
        "required": [
          "stage"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/MeasureSpec_S_cell_areaError_S_cell_compactness"
        }
      },
      "generics": [
        "S"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "cellMeasures",
      "path": [
        "layout",
        "cellMeasures"
      ],
      "description": "This function gives the cell values as measures, with the prefix of the stage, for example `pack.cell.areaError`.",
      "params": [
        "stage",
        "cells"
      ],
      "input": {
        "type": "object",
        "properties": {
          "stage": {
            "type": "string"
          },
          "cells": {
            "$ref": "#/$defs/Cells"
          }
        },
        "required": [
          "stage",
          "cells"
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
        "S"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "cellNear",
      "path": [
        "layout",
        "cellNear"
      ],
      "description": "This function gives the cell inside the polygon that is nearest to a point, within `reach` cells of the cell of the point. It gives -1 when no cell inside the polygon is so near.",
      "params": [
        "grid",
        "arg1",
        "reach"
      ],
      "input": {
        "type": "object",
        "properties": {
          "grid": {
            "$ref": "#/$defs/CellGrid",
            "description": "The grid of the polygon"
          },
          "arg1": {
            "type": "array",
            "prefixItems": [
              {
                "type": "number"
              },
              {
                "type": "number"
              }
            ],
            "minItems": 2,
            "maxItems": 2,
            "description": "The point"
          },
          "reach": {
            "type": "number",
            "description": "The greatest count of cells from the cell of the point, on each axis. The default is 4."
          }
        },
        "required": [
          "grid",
          "arg1"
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
      "name": "cellsOf",
      "path": [
        "layout",
        "cellsOf"
      ],
      "description": "This function gives the cell measures of the placed items in a container of the area `containerArea`.",
      "params": [
        "items",
        "containerArea"
      ],
      "input": {
        "type": "object",
        "properties": {
          "items": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/CellItem"
            }
          },
          "containerArea": {
            "type": "number"
          }
        },
        "required": [
          "items",
          "containerArea"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Cells"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "chainPolylines",
      "path": [
        "layout",
        "chainPolylines"
      ],
      "description": "This function joins polylines at their shared end points into longer polylines, for example the ways of one street. Two ends join only when their coordinates are equal. A join reverses a polyline when its direction is opposite. The first polyline that is left starts each chain, and the chain grows at both ends with the first polyline that touches an end. Thus a branch point keeps one branch in the chain, and the other branches start their own chains. An empty polyline gives no chain.",
      "params": [
        "lines"
      ],
      "input": {
        "type": "object",
        "properties": {
          "lines": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Point"
              }
            }
          }
        },
        "required": [
          "lines"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Point"
          }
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
        "layout",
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
      "name": "checkDeclared",
      "path": [
        "layout",
        "checkDeclared"
      ],
      "description": "This function checks the claim `claims.declared` against the inputs. It gives one break `declared` for each problem. An empty list tells that the claim is true.",
      "params": [
        "inputs",
        "declares",
        "claim",
        "ids",
        "cellOf"
      ],
      "input": {
        "type": "object",
        "properties": {
          "inputs": {
            "type": "array",
            "items": {},
            "x-procedures-codec": "iterable"
          },
          "declares": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function Declares<I>. It reads each parameter as {\"$ref\": \"<name>\"}: input.",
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
                "input"
              ],
              "inputs": [
                {}
              ],
              "output": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            }
          },
          "claim": {
            "$ref": "#/$defs/DeclaredClaim"
          },
          "ids": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "cellOf": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (input: I) => Readonly<Record<string, unknown>> | undefined. It reads each parameter as {\"$ref\": \"<name>\"}: input.",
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
                "input"
              ],
              "inputs": [
                {}
              ],
              "output": {
                "type": "object",
                "properties": {},
                "additionalProperties": {}
              },
              "undefinedForNull": true
            }
          }
        },
        "required": [
          "inputs",
          "declares",
          "claim"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/ClaimBreak_2"
        }
      },
      "generics": [
        "I"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "checkInput",
      "path": [
        "layout",
        "checkInput"
      ],
      "description": "This function gives the problems of an input file. An empty list tells that the file is good. A problem is a bad input, not a break of a hard rule. Thus an engine refuses the input. In `pairGaps`, an unknown box, a pair of one box, a repeated pair in either order, a bad `gap` and bad `lanes` are problems. A port with `along` and no `side`, with `x` or `y`, or with a value outside [0, 1] is a problem.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/LayoutInput"
          }
        },
        "required": [
          "input"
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
      "name": "checkLayoutRecord",
      "path": [
        "layout",
        "checkLayoutRecord"
      ],
      "description": "This function gives the problems of one `layout-record/1` value. An empty list means a good record. A record that has `skipped` has `deterministic: null`. An old skipped record with a boolean is also correct. A record without `skipped` has a boolean, or `null` when it has `oneRun: true`. The check accepts fields that the format does not know.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {}
        },
        "required": [
          "value"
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
      "name": "checkOptions",
      "path": [
        "layout",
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
            "$ref": "#/$defs/DeclaredStrategy_O_S_2"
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
      "name": "checkPath",
      "path": [
        "layout",
        "checkPath"
      ],
      "description": "This function gives the problems of a path. An empty list means a good path. A good path starts with its one `move`, and each number of it is finite. An arc has a radius of 0 or more. An arc starts at the end of the segment before, and it ends at its `to`, to 1e-6 of its radius plus 1.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {}
        },
        "required": [
          "value"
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
      "name": "checkPicture",
      "path": [
        "layout",
        "checkPicture"
      ],
      "description": "This function gives the problems of one `layout-picture/1` value. An empty list means a good picture. Each id occurs one time in its list, each number is finite, and a size is 0 or more. A parent is a box before its child in the list. The source and the target of a route are boxes of the picture, and its path has no problem of `checkPath`.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {}
        },
        "required": [
          "value"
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
      "name": "checkRegistry",
      "path": [
        "layout",
        "checkRegistry"
      ],
      "description": "This function gives the faults of a list of registry entries, as plain text. An empty list tells that the entries are good. It examines the unique ids, the unit, the range, the floor, the noise, the normalization, the cost, the source and the planned reason.",
      "params": [
        "entries"
      ],
      "input": {
        "type": "object",
        "properties": {
          "entries": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/MeasureEntry_Id"
            }
          }
        },
        "required": [
          "entries"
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
      "name": "checkSchema",
      "path": [
        "layout",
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
      "name": "checkShapes",
      "path": [
        "layout",
        "checkShapes"
      ],
      "description": "This function checks that each measure and each rule of a run supports each shape kind of the input. An empty list tells that the run is good. Each break has the claim `shape`, the id of the input, and the first 5 ids of the boxes of the kind. By default, a kind of `safe` or of `bound.shapes` is a break, because the result is not exact. With the level `safe`, a kind of `safe` is not a break. With the level `bound`, a kind of `safe` and a kind of `bound.shapes` are not a break.",
      "params": [
        "input",
        "uses",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/ShapeInput"
          },
          "uses": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ShapeSupport_string"
            }
          },
          "options": {
            "$ref": "#/$defs/ShapeCheck"
          }
        },
        "required": [
          "input",
          "uses"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/ClaimBreak_2"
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
        "layout",
        "checkSpace"
      ],
      "description": "This function checks a space with `checkSpace` of `@mark1russell7/strategy-space`. Without `kinds`, a shape kind of a `supports` that is not in `SHAPE_KIND_IDS` gives the claim `shape`.",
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
          "$ref": "#/$defs/ClaimBreak_2"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "checkSplit",
      "path": [
        "layout",
        "checkSplit"
      ],
      "description": "This function checks a split file against a manifest. It gives one break `split` for each problem. An empty list tells that the file is good.",
      "params": [
        "split",
        "corpus",
        "name"
      ],
      "input": {
        "type": "object",
        "properties": {
          "split": {},
          "corpus": {
            "$ref": "#/$defs/SplitCorpus"
          },
          "name": {
            "type": "string"
          }
        },
        "required": [
          "split",
          "corpus"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/ClaimBreak_2"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "checkSurvey",
      "path": [
        "layout",
        "checkSurvey"
      ],
      "description": "This function gives the faults of a survey, as plain text. An empty list tells that the survey is good.",
      "params": [
        "v"
      ],
      "input": {
        "type": "object",
        "properties": {
          "v": {}
        },
        "required": [
          "v"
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
      "name": "circleOverlaps",
      "path": [
        "layout",
        "circleOverlaps"
      ],
      "description": "This function counts the pairs of placed circles that break `no-overlap`, by the distance of their centers. Each other box does not count.",
      "params": [
        "boxes",
        "tolerance",
        "pairGaps",
        "gap"
      ],
      "input": {
        "type": "object",
        "properties": {
          "boxes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/LayoutBox"
            }
          },
          "tolerance": {
            "type": "number"
          },
          "pairGaps": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PairGap"
            }
          },
          "gap": {
            "type": "number"
          }
        },
        "required": [
          "boxes"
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
      "name": "circlesOutside",
      "path": [
        "layout",
        "circlesOutside"
      ],
      "description": "This function counts the placed circles that go out of a circle container, by the distance of the centers.",
      "params": [
        "input",
        "tolerance"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/LayoutInput"
          },
          "tolerance": {
            "type": "number"
          }
        },
        "required": [
          "input"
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
      "name": "clampOptions",
      "path": [
        "layout",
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
            "$ref": "#/$defs/DeclaredStrategy_O_S_2"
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
      "name": "clipPolyline",
      "path": [
        "layout",
        "clipPolyline"
      ],
      "description": "This function gives the parts of a polyline inside a rectangle, by the steps of Liang and Barsky for each segment.",
      "params": [
        "points",
        "rect"
      ],
      "input": {
        "type": "object",
        "properties": {
          "points": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Point"
            }
          },
          "rect": {
            "$ref": "#/$defs/Rect"
          }
        },
        "required": [
          "points",
          "rect"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Point"
          }
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "clipRing",
      "path": [
        "layout",
        "clipRing"
      ],
      "description": "This function gives the part of a ring in the half-plane `a * x + b * y <= c`, by the steps of Sutherland and Hodgman. The corners keep their order. A new corner goes where a side crosses the line. A ring with no part in the half-plane gives an empty ring. The part of a convex ring is convex. The part of a concave ring can have sides of length 0 on the line.",
      "params": [
        "ring",
        "a",
        "b",
        "c"
      ],
      "input": {
        "type": "object",
        "properties": {
          "ring": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            }
          },
          "a": {
            "type": "number"
          },
          "b": {
            "type": "number"
          },
          "c": {
            "type": "number"
          }
        },
        "required": [
          "ring",
          "a",
          "b",
          "c"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "prefixItems": [
            {
              "type": "number"
            },
            {
              "type": "number"
            }
          ],
          "minItems": 2,
          "maxItems": 2
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "clipRingToRect",
      "path": [
        "layout",
        "clipRingToRect"
      ],
      "description": "This function gives the part of a ring inside a rectangle: `clipRing` with each side of the rectangle. A ring with no part inside gives an empty ring. The part of a concave ring can have sides of length 0 on the border.",
      "params": [
        "ring",
        "rect"
      ],
      "input": {
        "type": "object",
        "properties": {
          "ring": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            }
          },
          "rect": {
            "$ref": "#/$defs/Rect"
          }
        },
        "required": [
          "ring",
          "rect"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "prefixItems": [
            {
              "type": "number"
            },
            {
              "type": "number"
            }
          ],
          "minItems": 2,
          "maxItems": 2
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "compareMeasure",
      "path": [
        "layout",
        "compareMeasure"
      ],
      "description": "This function compares the value `candidate` with the value `baseline` of one measure on one input. The compare uses whole grid steps of `RECORD_EPS`. Thus a live value and its rounded record give the same verdict. A change of at most the threshold of `minEffectOf` in grid steps is a tie. A swap of the two values swaps better and worse. Two equal values are a tie, also two infinite values. A value `NaN` is an error.",
      "params": [
        "candidate",
        "baseline",
        "spec"
      ],
      "input": {
        "type": "object",
        "properties": {
          "candidate": {
            "type": "number"
          },
          "baseline": {
            "type": "number"
          },
          "spec": {
            "type": "object",
            "properties": {
              "direction": {
                "$ref": "#/$defs/Direction"
              },
              "minEffect": {
                "anyOf": [
                  {
                    "type": "number"
                  },
                  {
                    "type": "object",
                    "properties": {
                      "rel": {
                        "type": "number"
                      }
                    },
                    "required": [
                      "rel"
                    ]
                  }
                ],
                "description": "The smallest change that counts as better or worse. A number is an absolute change. `{ rel }` is a share of the larger of the two values. `docs/JOINT-MEASURES.md` gives the reason of each joint value."
              }
            },
            "required": [
              "direction"
            ]
          }
        },
        "required": [
          "candidate",
          "baseline",
          "spec"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Verdict"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "composeRotations3",
      "path": [
        "layout",
        "composeRotations3"
      ],
      "description": "This function gives the rotation `inner`, then the rotation `outer`, as one rotation. It is the quaternion product of `outer` and `inner`.",
      "params": [
        "outer",
        "inner"
      ],
      "input": {
        "type": "object",
        "properties": {
          "outer": {
            "$ref": "#/$defs/Rotation3"
          },
          "inner": {
            "$ref": "#/$defs/Rotation3"
          }
        },
        "required": [
          "outer",
          "inner"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Rotation3"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "composeTransforms3",
      "path": [
        "layout",
        "composeTransforms3"
      ],
      "description": "This function gives the transform `inner`, then the transform `outer`, as one transform. Thus `inner` is the place of a part in its parent, and `outer` is the place of the parent.",
      "params": [
        "outer",
        "inner"
      ],
      "input": {
        "type": "object",
        "properties": {
          "outer": {
            "$ref": "#/$defs/Transform3"
          },
          "inner": {
            "$ref": "#/$defs/Transform3"
          }
        },
        "required": [
          "outer",
          "inner"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Transform3"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "configId",
      "path": [
        "layout",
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
      "name": "convexCorners",
      "path": [
        "layout",
        "convexCorners"
      ],
      "description": "This function gives the corners of a convex region, or `undefined` for each other region. A `rect` gives its 4 corners. A `polygon` without holes gives its points when it has 3 or more corners, an area over 0, and each turn to the same side. The turns use exact signs. A corner on a straight side is permitted. A circle and an ellipse give `undefined`.",
      "params": [
        "region"
      ],
      "input": {
        "type": "object",
        "properties": {
          "region": {
            "$ref": "#/$defs/Region"
          }
        },
        "required": [
          "region"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            }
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
      "name": "convexOverlap",
      "path": [
        "layout",
        "convexOverlap"
      ],
      "description": "This function gives the least overlap of two convex rings over the normals of their sides, in the units of the corners. By the separating axis theorem, a value of 0 or less tells that a line separates the rings. For two rectangles, the value is the lesser axis of `overlapOf`. A side of length 0 gives no normal. The rings come from `convexCorners`.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            }
          },
          "b": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            }
          }
        },
        "required": [
          "a",
          "b"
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
      "name": "cornersInConvex",
      "path": [
        "layout",
        "cornersInConvex"
      ],
      "description": "This function tells if each corner of the ring `inner` is inside the convex ring `outer` made smaller by `inset`, with the tolerance `tolerance`. For a convex `outer`, this test is exact: a polygon is inside a convex region when each of its corners is inside. The ring `outer` comes from `convexCorners`, in either direction of its corners.",
      "params": [
        "inner",
        "outer",
        "inset",
        "tolerance"
      ],
      "input": {
        "type": "object",
        "properties": {
          "inner": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            }
          },
          "outer": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            }
          },
          "inset": {
            "type": "number"
          },
          "tolerance": {
            "type": "number"
          }
        },
        "required": [
          "inner",
          "outer"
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
      "name": "corpusHashOf",
      "path": [
        "layout",
        "corpusHashOf"
      ],
      "description": "This function gives the hash of a corpus: the first 16 hex characters of a SHA-256. The text of the SHA-256 is `canonicalJson` of the corpus id and the `[id, hash]` of each input, in the order of the manifest. A change of one input changes the hash.",
      "params": [
        "corpus",
        "inputs"
      ],
      "input": {
        "type": "object",
        "properties": {
          "corpus": {
            "type": "string"
          },
          "inputs": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/CorpusEntry"
            }
          }
        },
        "required": [
          "corpus",
          "inputs"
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
      "name": "corpusManifestText",
      "path": [
        "layout",
        "corpusManifestText"
      ],
      "description": "This function gives the text of a corpus manifest. The fields come in the order `schema`, `corpus`, `heldOut`, `claims`, `specs` and `inputs`. A field with no value is not in the text. `specs` and `inputs` have one line for each item.",
      "params": [
        "manifest",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "manifest": {
            "$ref": "#/$defs/CorpusManifest_Spec_Claims_Input"
          },
          "options": {
            "$ref": "#/$defs/ManifestTextOptions"
          }
        },
        "required": [
          "manifest"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "string"
      },
      "generics": [
        "Spec",
        "Claims",
        "Input"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "countLinksThroughShapes",
      "path": [
        "layout",
        "countLinksThroughShapes"
      ],
      "description": "This function counts the routes that go through a placed box that is not one of their two ends, by `segmentThroughShape`. A route counts once, also when it goes through more than one box.",
      "params": [
        "boxes",
        "links",
        "tolerance"
      ],
      "input": {
        "type": "object",
        "properties": {
          "boxes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/LayoutBox"
            }
          },
          "links": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ShapeLink"
            }
          },
          "tolerance": {
            "type": "number"
          }
        },
        "required": [
          "boxes",
          "links"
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
      "name": "countObstacleHits",
      "path": [
        "layout",
        "countObstacleHits"
      ],
      "description": "This function counts the pairs of a placed box and an obstacle that overlap by more than `tolerance`. The box counts with its margin. A box with a shape counts as its bounding box.",
      "params": [
        "boxes",
        "obstacles",
        "tolerance"
      ],
      "input": {
        "type": "object",
        "properties": {
          "boxes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/LayoutBox"
            }
          },
          "obstacles": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Obstacle"
            }
          },
          "tolerance": {
            "type": "number"
          }
        },
        "required": [
          "boxes"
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
      "name": "countOutside",
      "path": [
        "layout",
        "countOutside"
      ],
      "description": "This function counts the placed boxes that go out of the container. Each box with its margin must stay inside the container made smaller by `inset`. Only the fixed sides of the size count. A shaped container counts as its bounding box.",
      "params": [
        "input",
        "tolerance",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/LayoutInput"
          },
          "tolerance": {
            "type": "number"
          },
          "options": {
            "$ref": "#/$defs/ContainerTest"
          }
        },
        "required": [
          "input"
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
      "name": "countOverlaps",
      "path": [
        "layout",
        "countOverlaps"
      ],
      "description": "This function counts the pairs of placed boxes that break `no-overlap`. `shapesOverlap` is the rule for one pair. Two circles count by the distance of their centers. Each other pair counts by the bounding boxes, so a circle beside another shape is an upper bound (roadmap item L107). A pair with a convex polygon and no margin also needs an overlap on the normal of each side, so it is exact (version 3).",
      "params": [
        "boxes",
        "tolerance",
        "pairGaps"
      ],
      "input": {
        "type": "object",
        "properties": {
          "boxes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/LayoutBox"
            }
          },
          "tolerance": {
            "type": "number"
          },
          "pairGaps": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PairGap"
            }
          }
        },
        "required": [
          "boxes"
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
      "name": "countPortsOffBorder",
      "path": [
        "layout",
        "countPortsOffBorder"
      ],
      "description": "This function counts the fixed ports that are not on the border of their box, with the epsilon of a written file. A port without a side does not count.",
      "params": [
        "boxes",
        "eps"
      ],
      "input": {
        "type": "object",
        "properties": {
          "boxes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/LayoutBox"
            }
          },
          "eps": {
            "type": "number"
          }
        },
        "required": [
          "boxes"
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
      "name": "countResizeBreaks",
      "path": [
        "layout",
        "countResizeBreaks"
      ],
      "description": "This function counts the placements with a size outside the bounds of their box (`sizeFits`), or with a shape that does not fit (`shapeFits`). The bounds are in the axes of the placed box: a turned box has the turned bounds. A placement without `w` or `h` keeps that size of the box. A placement with a shape on a box without `resize.reshape` counts. A placement counts one time, also when its size and its shape both break. A placement of an id that is not in the input does not count.",
      "params": [
        "input",
        "output"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/LayoutInput"
          },
          "output": {
            "$ref": "#/$defs/PackOutput"
          }
        },
        "required": [
          "input",
          "output"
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
      "name": "cross3",
      "path": [
        "layout",
        "cross3"
      ],
      "description": "This function gives the cross product of `a` and `b`. In a right-handed system, x cross y is z.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/Point3"
          },
          "b": {
            "$ref": "#/$defs/Point3"
          }
        },
        "required": [
          "a",
          "b"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Point3"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "crossingPoint",
      "path": [
        "layout",
        "crossingPoint"
      ],
      "description": "This function gives the point where the segments `ab` and `cd` cross, or `undefined`. It gives a point exactly when `segmentsCross` is true, so a touch at an end and collinear segments give `undefined`. The point comes from float cross products. For an input that is almost collinear, the point stays on `ab`.",
      "params": [
        "a",
        "b",
        "c",
        "d"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/Point"
          },
          "b": {
            "$ref": "#/$defs/Point"
          },
          "c": {
            "$ref": "#/$defs/Point"
          },
          "d": {
            "$ref": "#/$defs/Point"
          }
        },
        "required": [
          "a",
          "b",
          "c",
          "d"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Point"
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
      "name": "cubicAt",
      "path": [
        "layout",
        "cubicAt"
      ],
      "description": "This function gives the point at the parameter `t` of the cubic Bezier curve with the control points `p0`, `p1`, `p2` and `p3`.",
      "params": [
        "p0",
        "p1",
        "p2",
        "p3",
        "t"
      ],
      "input": {
        "type": "object",
        "properties": {
          "p0": {
            "$ref": "#/$defs/Point"
          },
          "p1": {
            "$ref": "#/$defs/Point"
          },
          "p2": {
            "$ref": "#/$defs/Point"
          },
          "p3": {
            "$ref": "#/$defs/Point"
          },
          "t": {
            "type": "number"
          }
        },
        "required": [
          "p0",
          "p1",
          "p2",
          "p3",
          "t"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Point"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "curveCell",
      "path": [
        "layout",
        "curveCell"
      ],
      "description": "This function gives the cell `[x, y]` at the place `index` along a curve on a grid of `side` cells on each side. The side is a power of 2, and the index is a whole number from 0 to `side * side - 1`. Other values are a `RangeError`. The cost is `O(log side)`.",
      "params": [
        "curve",
        "index",
        "side"
      ],
      "input": {
        "type": "object",
        "properties": {
          "curve": {
            "$ref": "#/$defs/CurveSpec"
          },
          "index": {
            "type": "number"
          },
          "side": {
            "type": "number"
          }
        },
        "required": [
          "curve",
          "index",
          "side"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "prefixItems": [
          {
            "type": "number"
          },
          {
            "type": "number"
          }
        ],
        "minItems": 2,
        "maxItems": 2
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "curveCells",
      "path": [
        "layout",
        "curveCells"
      ],
      "description": "This function gives each cell of a grid of side `side` in the order of a curve. The cost is `O(side^2 log side)`. A side that is not a power of 2 is a `RangeError`.",
      "params": [
        "curve",
        "side"
      ],
      "input": {
        "type": "object",
        "properties": {
          "curve": {
            "$ref": "#/$defs/CurveSpec"
          },
          "side": {
            "type": "number"
          }
        },
        "required": [
          "curve",
          "side"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "prefixItems": [
            {
              "type": "number"
            },
            {
              "type": "number"
            }
          ],
          "minItems": 2,
          "maxItems": 2
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "curveIndex",
      "path": [
        "layout",
        "curveIndex"
      ],
      "description": "This function gives the place along a curve of the cell `(x, y)` of a grid of `side` cells on each side. It is the inverse of `curveCell`. A side that is not a power of 2, or a cell outside the grid, is a `RangeError`. The cost is `O(log side)`.",
      "params": [
        "curve",
        "x",
        "y",
        "side"
      ],
      "input": {
        "type": "object",
        "properties": {
          "curve": {
            "$ref": "#/$defs/CurveSpec"
          },
          "x": {
            "type": "number"
          },
          "y": {
            "type": "number"
          },
          "side": {
            "type": "number"
          }
        },
        "required": [
          "curve",
          "x",
          "y",
          "side"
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
      "name": "declarationIssues",
      "path": [
        "layout",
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
      "name": "declaredClaimOf",
      "path": [
        "layout",
        "declaredClaimOf"
      ],
      "description": "This function reads the field `claims.declared` of a manifest. A manifest without it gives `undefined`. It throws an `Error` for a claim without a whole `minCount`, a list `thin` of ids and a whole count for each id.",
      "params": [
        "manifest"
      ],
      "input": {
        "type": "object",
        "properties": {
          "manifest": {
            "type": [
              "object",
              "array"
            ]
          }
        },
        "required": [
          "manifest"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/DeclaredClaim"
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
      "name": "declaredCounts",
      "path": [
        "layout",
        "declaredCounts"
      ],
      "description": "This function gives the count of the inputs for each property id. Each id of `ids` has a count, also when the count is 0. An id from `declares` that is not in `ids` comes after the ids of `ids`, in the order of the first input that declares it.",
      "params": [
        "inputs",
        "declares",
        "ids"
      ],
      "input": {
        "type": "object",
        "properties": {
          "inputs": {
            "type": "array",
            "items": {},
            "x-procedures-codec": "iterable"
          },
          "declares": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function Declares<I>. It reads each parameter as {\"$ref\": \"<name>\"}: input.",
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
                "input"
              ],
              "inputs": [
                {}
              ],
              "output": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            }
          },
          "ids": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "inputs",
          "declares"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "type": "number"
        }
      },
      "generics": [
        "I"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "decodeOptionValue",
      "path": [
        "layout",
        "decodeOptionValue"
      ],
      "description": "This function gives the value of an option for a call of the engine, from its JSON form. The strings `\"Infinity\"` and `\"-Infinity\"` become numbers in a number option, and in a list of numbers. Each other value stays as it is.",
      "params": [
        "value",
        "declaration"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {},
          "declaration": {
            "anyOf": [
              {
                "type": "object",
                "properties": {
                  "type": {
                    "const": "boolean"
                  }
                },
                "required": [
                  "type"
                ]
              },
              {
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
                  }
                },
                "required": [
                  "type",
                  "values"
                ]
              },
              {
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
                  }
                },
                "required": [
                  "type",
                  "min",
                  "max"
                ]
              },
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
            "description": "The procedure does not take the members of the type that are not JSON: Omit. The procedure does not take ValueOption.of: it is not JSON."
          }
        },
        "required": [
          "value",
          "declaration"
        ],
        "additionalProperties": false
      },
      "output": {},
      "omitted": [
        "declaration.of"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "defaultNormalize",
      "path": [
        "layout",
        "defaultNormalize"
      ],
      "description": "This function gives the default normalization of a spec: `range` when `min` and `max` are finite, else `none` with the reason `NO_FINITE_RANGE`.",
      "params": [
        "spec"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "type": "object",
            "properties": {
              "min": {
                "type": "number",
                "description": "The lowest value."
              },
              "max": {
                "type": "number",
                "description": "The highest value. The value `Infinity` tells that the measure has no upper limit."
              }
            },
            "required": [
              "min",
              "max"
            ]
          }
        },
        "required": [
          "spec"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/MeasureNormalize"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "dimensionAt",
      "path": [
        "layout",
        "dimensionAt"
      ],
      "description": "This function gives the value at the fraction `t` of the range of a numeric dimension, on its scale. A slider of a site uses it. A log scale with a `min` of 0 or less is the log of `1 + x - min`. An `int` dimension gives a whole number.",
      "params": [
        "dim",
        "t"
      ],
      "input": {
        "type": "object",
        "properties": {
          "dim": {
            "$ref": "#/$defs/SpaceParam"
          },
          "t": {
            "type": "number"
          }
        },
        "required": [
          "dim",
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
      "name": "dimensionSupports",
      "path": [
        "layout",
        "dimensionSupports"
      ],
      "description": "This function tells if a family accepts a value of a dimension. A site uses it to show the values that a family does not support. It gives `false` for a bad value, and for a value outside `supported`. Without `supported`, it gives `true` for each good value.",
      "params": [
        "dim",
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "dim": {
            "$ref": "#/$defs/CorpusDimension"
          },
          "value": {}
        },
        "required": [
          "dim",
          "value"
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
      "name": "dimensionUnit",
      "path": [
        "layout",
        "dimensionUnit"
      ],
      "description": "This function gives the fraction of the range of a numeric dimension at a value, on its scale. It is the inverse of `dimensionAt`.",
      "params": [
        "dim",
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "dim": {
            "$ref": "#/$defs/SpaceParam"
          },
          "value": {
            "type": "number"
          }
        },
        "required": [
          "dim",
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
      "name": "distance3",
      "path": [
        "layout",
        "distance3"
      ],
      "description": "This function gives the distance between two points.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/Point3"
          },
          "b": {
            "$ref": "#/$defs/Point3"
          }
        },
        "required": [
          "a",
          "b"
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
      "name": "documentHash",
      "path": [
        "layout",
        "documentHash"
      ],
      "description": "This function gives the hash of a document. It uses the rule of `outputHash`, but the form does not include the field `hash` of the document. With the default grid, it is the input hash of `docs/FORMAT.md` of `packing`. A document with the schema `layout-input/1` goes through `canonicalInput` first. Thus the order of its `pairGaps` does not change the hash.",
      "params": [
        "doc",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "doc": {
            "type": [
              "object",
              "array"
            ]
          },
          "options": {
            "$ref": "#/$defs/HashOptions"
          }
        },
        "required": [
          "doc"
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
      "name": "dot3",
      "path": [
        "layout",
        "dot3"
      ],
      "description": "This function gives the dot product of two vectors.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/Point3"
          },
          "b": {
            "$ref": "#/$defs/Point3"
          }
        },
        "required": [
          "a",
          "b"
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
      "name": "dropIndex",
      "path": [
        "layout",
        "dropIndex"
      ],
      "description": "This function gives the index at which a point goes among the items of a list on the screen. The reading order is the rows from top to bottom, and each row from left to right. The index is that of the first item whose center comes after the point, from 0 to the number of items. A center within `rowTolerance` of the point on the vertical axis is in the row of the point. The tolerance has the units of the points: on a screen, the default 24 is 24 pixels.",
      "params": [
        "point",
        "centers",
        "rowTolerance"
      ],
      "input": {
        "type": "object",
        "properties": {
          "point": {
            "$ref": "#/$defs/Point"
          },
          "centers": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Point"
            }
          },
          "rowTolerance": {
            "type": "number"
          }
        },
        "required": [
          "point",
          "centers"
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
      "name": "edgeKeyStep",
      "path": [
        "layout",
        "edgeKeyStep"
      ],
      "description": "This function gives the input with a stated key on each edge. The edges stay the same in all but `data.collection`, so the 3 values of `edgeKey` read one factor. The key of an edge depends on its target box, as in `edgeStep`. The value `cluster` uses the clusters of `edgeStep` with the same seed and box order, so this step comes directly after `edgeStep`. On the shape `bundled` it gives the keys of `edgeStep`. The value `random` uses the stream `edge-key`, so it does not change the numbers of `edgeStep`. The function appends its stamp to `steps`, and removes the old `hash`. It throws a `RangeError` for an edge with an unknown target.",
      "params": [
        "input",
        "params",
        "seed"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/LayoutInput"
          },
          "params": {
            "$ref": "#/$defs/EdgeKeyParams"
          },
          "seed": {
            "type": "number"
          }
        },
        "required": [
          "input",
          "params"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LayoutInput"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "edgeStep",
      "path": [
        "layout",
        "edgeStep"
      ],
      "description": "This function gives the input with edges, groups and ports from its topology alone: a joint input has no positions before the pack. The random numbers come from the steps `edges` and `ports` of `seed`. The function appends its stamp to `steps`, and removes the old `hash`. The rules of each shape are in `docs/JOINT-CORPUS.md`.",
      "params": [
        "input",
        "params",
        "seed"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/LayoutInput"
          },
          "params": {
            "$ref": "#/$defs/EdgeStepParams"
          },
          "seed": {
            "type": "number"
          }
        },
        "required": [
          "input",
          "params"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LayoutInput"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "encodeOptionValue",
      "path": [
        "layout",
        "encodeOptionValue"
      ],
      "description": "This function gives the JSON form of the value of an option. It is the inverse of `decodeOptionValue`.",
      "params": [
        "value",
        "declaration"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {},
          "declaration": {
            "anyOf": [
              {
                "type": "object",
                "properties": {
                  "type": {
                    "const": "boolean"
                  }
                },
                "required": [
                  "type"
                ]
              },
              {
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
                  }
                },
                "required": [
                  "type",
                  "values"
                ]
              },
              {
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
                  }
                },
                "required": [
                  "type",
                  "min",
                  "max"
                ]
              },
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
            "description": "The procedure does not take the members of the type that are not JSON: Omit. The procedure does not take ValueOption.of: it is not JSON."
          }
        },
        "required": [
          "value",
          "declaration"
        ],
        "additionalProperties": false
      },
      "output": {},
      "omitted": [
        "declaration.of"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "enumerateSpace",
      "path": [
        "layout",
        "enumerateSpace"
      ],
      "description": "This function gives the configs of a grid or a sample with `enumerateSpace` of `@mark1russell7/strategy-space`. Without `kinds`, a shape kind that is not in `SHAPE_KIND_IDS` causes an error.",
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
      "name": "exercised",
      "path": [
        "layout",
        "exercised"
      ],
      "description": "This function tells if a candidate is exercised. It gives `true` when a move count is more than 0. It also gives `true` when `hashes` and `baseHashes` are different at one place or more. Without evidence, it gives `false`. The function throws a `RangeError` when only one of the two lists is given, or when their lengths are different.",
      "params": [
        "evidence"
      ],
      "input": {
        "type": "object",
        "properties": {
          "evidence": {
            "$ref": "#/$defs/ExerciseEvidence"
          }
        },
        "required": [
          "evidence"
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
      "name": "familyKind",
      "path": [
        "layout",
        "familyKind"
      ],
      "description": "This function gives the `kind` of the cells of a version of a family: `<name>@<version>`, for example `rect-grid@2`. Thus two versions do not share a family key.",
      "params": [
        "name",
        "version"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "version": {
            "type": "number"
          }
        },
        "required": [
          "name",
          "version"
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
      "name": "familyOf",
      "path": [
        "layout",
        "familyOf"
      ],
      "description": "This function gives the family key of a cell. It throws a `RangeError` when the cell does not have a dimension of the key. In the map form, it also throws for a cell without `kind`, and for a kind with no entry and no entry `\"*\"`. For example, `{ \"rect-grid\": [\"obstacles\"], \"*\": [] }` gives `rect-grid/wall` for a `rect-grid` cell and `gallery` for a `gallery` cell.",
      "params": [
        "cell",
        "familyBy"
      ],
      "input": {
        "type": "object",
        "properties": {
          "cell": {
            "type": "object",
            "properties": {},
            "additionalProperties": {}
          },
          "familyBy": {
            "$ref": "#/$defs/FamilyBy"
          }
        },
        "required": [
          "cell",
          "familyBy"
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
      "name": "fingerprintOf",
      "path": [
        "layout",
        "fingerprintOf"
      ],
      "description": "This function gives the fingerprint of the outputs of one strategy: one hash of the hashes of its probes. The key of `hashes` is the id of a probe, and its value is the hash of the probe, from `probeHash`. The order of the keys does not change the fingerprint. A new probe, a probe less or a changed hash changes it. The function throws a `RangeError` when there is no probe.",
      "params": [
        "hashes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "hashes": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "string"
            }
          }
        },
        "required": [
          "hashes"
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
      "name": "fixedPointMove",
      "path": [
        "layout",
        "fixedPointMove"
      ],
      "description": "This function gives the move of an engine from a start frame: `frameMove(start, run(start))`. The gate of a start: a start that is a fixed point of the engine gives 0.",
      "params": [
        "start",
        "run"
      ],
      "input": {
        "type": "object",
        "properties": {
          "start": {
            "$ref": "#/$defs/LayoutFrame"
          },
          "run": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (start: LayoutFrame) => LayoutFrame. It reads each parameter as {\"$ref\": \"<name>\"}: start.",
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
                "start"
              ],
              "inputs": [
                {
                  "$ref": "#/$defs/LayoutFrame"
                }
              ],
              "output": {
                "$ref": "#/$defs/LayoutFrame"
              }
            }
          }
        },
        "required": [
          "start",
          "run"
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
      "name": "flatPortId",
      "path": [
        "layout",
        "flatPortId"
      ],
      "description": "This function gives the id of the port that `flattenInput` makes for a box inside a top box, on a side of the top box.",
      "params": [
        "box",
        "side"
      ],
      "input": {
        "type": "object",
        "properties": {
          "box": {
            "type": "string"
          },
          "side": {
            "$ref": "#/$defs/Side"
          }
        },
        "required": [
          "box",
          "side"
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
      "name": "flattenInput",
      "path": [
        "layout",
        "flattenInput"
      ],
      "description": "This function gives the input of the top boxes of an input, for a router that does not go into a box. The top boxes are the boxes with no `parent`. Each top box is one obstacle, and a box inside it becomes a port on its border.",
      "params": [
        "input",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/LayoutInput"
          },
          "options": {
            "$ref": "#/$defs/FlattenOptions"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LayoutInput"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "fnv1a32",
      "path": [
        "layout",
        "fnv1a32"
      ],
      "description": "This function gives the FNV-1a hash of 32 bits of the UTF-8 bytes of a string. A lone surrogate gives the 3 bytes of its code. Its home is `fnv1a32` of `@mark1russell7/rigor-generators`, with the option `input: \"wtf8\"`. This function keeps the name and the signature of the API.",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          }
        },
        "required": [
          "text"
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
      "name": "frameAt",
      "path": [
        "layout",
        "frameAt"
      ],
      "description": "This function gives the frame at the time `t` of the change from `from` to `to`. The time is a number from 0 to 1. A box in the two frames moves on a straight line, and its size and presence change on a straight line. It keeps the turn of `from` before the time 1.",
      "params": [
        "from",
        "to",
        "t",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "from": {
            "$ref": "#/$defs/LayoutFrame"
          },
          "to": {
            "$ref": "#/$defs/LayoutFrame"
          },
          "t": {
            "type": "number"
          },
          "options": {
            "$ref": "#/$defs/FrameAtOptions"
          }
        },
        "required": [
          "from",
          "to",
          "t"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LayoutFrame"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "frameMove",
      "path": [
        "layout",
        "frameMove"
      ],
      "description": "This function gives the move from `a` to `b`: the sum of the distances of the box centers, over the ids in the two frames. A box that enters or leaves does not move, so it adds nothing. A start frame that an engine does not change gives 0.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/LayoutFrame"
          },
          "b": {
            "$ref": "#/$defs/LayoutFrame"
          }
        },
        "required": [
          "a",
          "b"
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
      "name": "frameOf",
      "path": [
        "layout",
        "frameOf"
      ],
      "description": "This function makes a frame of a layout. Each box has the state `stay` and the presence 1.",
      "params": [
        "boxes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "boxes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/FrameSource"
            }
          }
        },
        "required": [
          "boxes"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LayoutFrame"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "grow",
      "path": [
        "layout",
        "grow"
      ],
      "description": "This function gives the rectangle made larger by the margin on each side.",
      "params": [
        "rect",
        "margin"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rect": {
            "$ref": "#/$defs/Rect"
          },
          "margin": {
            "anyOf": [
              {
                "type": "number"
              },
              {
                "$ref": "#/$defs/Sides"
              }
            ]
          }
        },
        "required": [
          "rect"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Rect"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "hardRuleOf",
      "path": [
        "layout",
        "hardRuleOf"
      ],
      "description": "This function gives the version of the rules that made the counts of `hard` of a record. A record without `hardRule` has version 1. On version 1, a count on a circle is by its bounding box. So it is an upper bound, and a count over 0 proves nothing.",
      "params": [
        "record"
      ],
      "input": {
        "type": "object",
        "properties": {
          "record": {
            "type": "object",
            "properties": {
              "hardRule": {
                "type": "number",
                "description": "The version of the rules that made the counts of `hard`: `HARD_RULE_VERSION` at the run. `hardRuleOf` reads it."
              }
            }
          }
        },
        "required": [
          "record"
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
      "name": "hilbertCell",
      "path": [
        "layout",
        "hilbertCell"
      ],
      "description": "This function gives the cell at the place `index` along the Hilbert curve on a grid of side `side`.",
      "params": [
        "index",
        "side"
      ],
      "input": {
        "type": "object",
        "properties": {
          "index": {
            "type": "number"
          },
          "side": {
            "type": "number"
          }
        },
        "required": [
          "index",
          "side"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "prefixItems": [
          {
            "type": "number"
          },
          {
            "type": "number"
          }
        ],
        "minItems": 2,
        "maxItems": 2
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "hilbertIndex",
      "path": [
        "layout",
        "hilbertIndex"
      ],
      "description": "This function gives the place along the Hilbert curve of the cell `(x, y)` of a grid of side `side`.",
      "params": [
        "x",
        "y",
        "side"
      ],
      "input": {
        "type": "object",
        "properties": {
          "x": {
            "type": "number"
          },
          "y": {
            "type": "number"
          },
          "side": {
            "type": "number"
          }
        },
        "required": [
          "x",
          "y",
          "side"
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
      "name": "inSight",
      "path": [
        "layout",
        "inSight"
      ],
      "description": "This function tells if the straight line between two points stays in the cells inside the polygon. It samples the line at each half cell.",
      "params": [
        "grid",
        "arg1",
        "arg2"
      ],
      "input": {
        "type": "object",
        "properties": {
          "grid": {
            "$ref": "#/$defs/CellGrid"
          },
          "arg1": {
            "type": "array",
            "prefixItems": [
              {
                "type": "number"
              },
              {
                "type": "number"
              }
            ],
            "minItems": 2,
            "maxItems": 2
          },
          "arg2": {
            "type": "array",
            "prefixItems": [
              {
                "type": "number"
              },
              {
                "type": "number"
              }
            ],
            "minItems": 2,
            "maxItems": 2
          }
        },
        "required": [
          "grid",
          "arg1",
          "arg2"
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
      "name": "inputShapeLevel",
      "path": [
        "layout",
        "inputShapeLevel"
      ],
      "description": "This function gives the level of a measure or a rule on a shape kind for one input. It is `shapeLevel` with the `limit` of the rule. When the limit names the input, the level `exact` becomes `safe`. Each other level does not change.",
      "params": [
        "use",
        "kind",
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "use": {
            "type": "object",
            "properties": {
              "safe": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/ShapeKind"
                },
                "description": "The kinds with a safe count: the rule can count a break that is not real, but it does not miss a real break. Thus a safe count of 0 tells that the rule has no break. A kind is in `shapes` or in `safe`, not in the two lists."
              },
              "bound": {
                "$ref": "#/$defs/ShapeBound",
                "description": "The kinds where the value of a measure is a bound of the true value, not the exact value. `ShapeBound` tells the side. A kind is in one list only: `shapes`, `safe` or `bound.shapes`. `docs/SHAPES.md` tells what a bound value proves."
              },
              "shapes": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/ShapeKind"
                },
                "description": "The kinds with an exact count or value."
              },
              "limit": {
                "$ref": "#/$defs/ShapeLimit",
                "description": "The inputs where the exact count of this rule is only safe, with the reason and the date of the fix. `inputShapeLevel` reads it."
              }
            }
          },
          "kind": {
            "$ref": "#/$defs/ShapeKind"
          },
          "input": {
            "$ref": "#/$defs/ShapeInput"
          }
        },
        "required": [
          "use",
          "kind",
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ShapeLevel"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "inverseRotation3",
      "path": [
        "layout",
        "inverseRotation3"
      ],
      "description": "This function gives the rotation that moves each point back. It is the conjugate of a unit quaternion.",
      "params": [
        "rotation"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rotation": {
            "$ref": "#/$defs/Rotation3"
          }
        },
        "required": [
          "rotation"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Rotation3"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "inverseSymmetry",
      "path": [
        "layout",
        "inverseSymmetry"
      ],
      "description": "This function gives the symmetry that undoes `symmetry`. Each symmetry undoes itself, but `rise` and `fall` undo each other.",
      "params": [
        "symmetry"
      ],
      "input": {
        "type": "object",
        "properties": {
          "symmetry": {
            "$ref": "#/$defs/CurveSymmetry"
          }
        },
        "required": [
          "symmetry"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/CurveSymmetry"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "inverseTransform3",
      "path": [
        "layout",
        "inverseTransform3"
      ],
      "description": "This function gives the transform that moves each point back.",
      "params": [
        "transform"
      ],
      "input": {
        "type": "object",
        "properties": {
          "transform": {
            "$ref": "#/$defs/Transform3"
          }
        },
        "required": [
          "transform"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Transform3"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "isShapeKind",
      "path": [
        "layout",
        "isShapeKind"
      ],
      "description": "This function tells if a value is a declared shape kind.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {}
        },
        "required": [
          "value"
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
      "name": "itemShapeOf",
      "path": [
        "layout",
        "itemShapeOf"
      ],
      "description": "This function gives the value of the cell dimension `itemShape` of an input: its one kind, `mixed` for more kinds, or `rect` without boxes.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "type": "object",
            "properties": {
              "boxes": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/LayoutBox"
                }
              }
            },
            "required": [
              "boxes"
            ]
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "enum": [
          "circle",
          "free",
          "mixed",
          "polygon",
          "rect"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "joinConfigs",
      "path": [
        "layout",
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
      "name": "leaveOneSeedOut",
      "path": [
        "layout",
        "leaveOneSeedOut"
      ],
      "description": "This function gives the folds that hold out one seed each, in the order of the seeds. Each fold trains on the other seeds.",
      "params": [
        "seeds"
      ],
      "input": {
        "type": "object",
        "properties": {
          "seeds": {
            "type": "array",
            "items": {
              "type": "number"
            }
          }
        },
        "required": [
          "seeds"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/SplitFold"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "length3",
      "path": [
        "layout",
        "length3"
      ],
      "description": "This function gives the length of a vector.",
      "params": [
        "vector"
      ],
      "input": {
        "type": "object",
        "properties": {
          "vector": {
            "$ref": "#/$defs/Point3"
          }
        },
        "required": [
          "vector"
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
      "name": "levelsOf",
      "path": [
        "layout",
        "levelsOf"
      ],
      "description": "This function gives the values of a sweep of a dimension. `levels` of the dimension come first. Then an `enum` gives its values, and a `bool` gives `false` and `true`. With `steps`, a numeric dimension gives `steps` points from `min` to `max` on its scale. Else it gives its default. With `supported`, an `enum` and a `bool` give only the supported values, and the points of a numeric dimension stay in the supported range.",
      "params": [
        "dim",
        "steps"
      ],
      "input": {
        "type": "object",
        "properties": {
          "dim": {
            "$ref": "#/$defs/CorpusDimension"
          },
          "steps": {
            "type": "number"
          }
        },
        "required": [
          "dim"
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
      "name": "lineJson",
      "path": [
        "layout",
        "lineJson"
      ],
      "description": "This function gives a JSON value on one line, in the style `style`. The keys of an object keep their order.",
      "params": [
        "value",
        "style"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {},
          "style": {
            "enum": [
              "compact",
              "spaced"
            ]
          }
        },
        "required": [
          "value"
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
      "name": "locateOnPolyline",
      "path": [
        "layout",
        "locateOnPolyline"
      ],
      "description": "This function gives the place on a polyline nearest to `p`: the point, its length along the polyline, the distance and the side. When two segments are at the same distance, the first segment wins. An empty polyline gives `undefined`. A street address uses it: the length along the street line of each known number, and its side of the street.",
      "params": [
        "p",
        "points"
      ],
      "input": {
        "type": "object",
        "properties": {
          "p": {
            "$ref": "#/$defs/Point"
          },
          "points": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Point"
            }
          }
        },
        "required": [
          "p",
          "points"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/PolylinePlace"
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
      "name": "manifestText",
      "path": [
        "layout",
        "manifestText"
      ],
      "description": "This function gives the text of a manifest: `{`, one line for each field in the order of `fields`, `}` and a newline.",
      "params": [
        "fields",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "fields": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ManifestField"
            }
          },
          "options": {
            "$ref": "#/$defs/ManifestTextOptions"
          }
        },
        "required": [
          "fields"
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
      "name": "marginSides",
      "path": [
        "layout",
        "marginSides"
      ],
      "description": "This function gives the value of each side of a margin. No margin gives 0 on each side.",
      "params": [
        "margin"
      ],
      "input": {
        "type": "object",
        "properties": {
          "margin": {
            "anyOf": [
              {
                "type": "number"
              },
              {
                "$ref": "#/$defs/Sides"
              }
            ]
          }
        },
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Sides"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "measureEntry",
      "path": [
        "layout",
        "measureEntry"
      ],
      "description": "This function makes a registry entry from a spec and the added facts. The noise is `exact` by default.",
      "params": [
        "spec",
        "facts"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "$ref": "#/$defs/MeasureSpec_Id"
          },
          "facts": {
            "$ref": "#/$defs/EntryFacts"
          }
        },
        "required": [
          "spec",
          "facts"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/MeasureEntry_Id"
      },
      "generics": [
        "Id"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "minEffectOf",
      "path": [
        "layout",
        "minEffectOf"
      ],
      "description": "This function gives the smallest change of a measure that counts between the values `a` and `b`. The value is `max(RECORD_EPS, minEffect)`, or `max(RECORD_EPS, rel * max(|a|, |b|))` for a relative `minEffect`. The larger value makes the threshold the same after a swap of `a` and `b`.",
      "params": [
        "spec",
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "type": "object",
            "properties": {
              "minEffect": {
                "anyOf": [
                  {
                    "type": "number"
                  },
                  {
                    "type": "object",
                    "properties": {
                      "rel": {
                        "type": "number"
                      }
                    },
                    "required": [
                      "rel"
                    ]
                  }
                ],
                "description": "The smallest change that counts as better or worse. A number is an absolute change. `{ rel }` is a share of the larger of the two values. `docs/JOINT-MEASURES.md` gives the reason of each joint value."
              }
            }
          },
          "a": {
            "type": "number"
          },
          "b": {
            "type": "number"
          }
        },
        "required": [
          "spec"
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
      "name": "mooreCell",
      "path": [
        "layout",
        "mooreCell"
      ],
      "description": "This function gives the cell at the place `index` along the Moore curve on a grid of side `side`.",
      "params": [
        "index",
        "side"
      ],
      "input": {
        "type": "object",
        "properties": {
          "index": {
            "type": "number"
          },
          "side": {
            "type": "number"
          }
        },
        "required": [
          "index",
          "side"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "prefixItems": [
          {
            "type": "number"
          },
          {
            "type": "number"
          }
        ],
        "minItems": 2,
        "maxItems": 2
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "mooreIndex",
      "path": [
        "layout",
        "mooreIndex"
      ],
      "description": "This function gives the place along the Moore curve of the cell `(x, y)` of a grid of side `side`.",
      "params": [
        "x",
        "y",
        "side"
      ],
      "input": {
        "type": "object",
        "properties": {
          "x": {
            "type": "number"
          },
          "y": {
            "type": "number"
          },
          "side": {
            "type": "number"
          }
        },
        "required": [
          "x",
          "y",
          "side"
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
      "name": "mortonCell",
      "path": [
        "layout",
        "mortonCell"
      ],
      "description": "This function gives the cell at the place `index` along the Morton curve on a grid of side `side`.",
      "params": [
        "index",
        "side"
      ],
      "input": {
        "type": "object",
        "properties": {
          "index": {
            "type": "number"
          },
          "side": {
            "type": "number"
          }
        },
        "required": [
          "index",
          "side"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "prefixItems": [
          {
            "type": "number"
          },
          {
            "type": "number"
          }
        ],
        "minItems": 2,
        "maxItems": 2
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "mortonIndex",
      "path": [
        "layout",
        "mortonIndex"
      ],
      "description": "This function gives the place along the Morton curve of the cell `(x, y)` of a grid of side `side`.",
      "params": [
        "x",
        "y",
        "side"
      ],
      "input": {
        "type": "object",
        "properties": {
          "x": {
            "type": "number"
          },
          "y": {
            "type": "number"
          },
          "side": {
            "type": "number"
          }
        },
        "required": [
          "x",
          "y",
          "side"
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
      "name": "mulberry32",
      "path": [
        "layout",
        "mulberry32"
      ],
      "description": "This function gives a generator of random numbers in [0, 1). It is `mulberry32`, as in `docs/FORMAT.md` of `packing`. Its home is `@mark1russell7/rigor-generators`. This function keeps the name and the signature of the API. The procedure calls the function that it gives one time, and gives the result.",
      "params": [
        "seed"
      ],
      "secondCall": [],
      "input": {
        "type": "object",
        "properties": {
          "seed": {
            "type": "number"
          }
        },
        "required": [
          "seed"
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
      "name": "nameAfterStage",
      "path": [
        "layout",
        "nameAfterStage"
      ],
      "description": "This function gives the name of an id after its stage: the id without its first part. An id without a dot is its own name.",
      "params": [
        "id"
      ],
      "input": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string"
          }
        },
        "required": [
          "id"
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
      "name": "nearestGaps",
      "path": [
        "layout",
        "nearestGaps"
      ],
      "description": "This function gives the gap of each box to its nearest other box, in the order of `boxes`. Each box scans the boxes sorted by `x` in the two directions. A scan stops when the distance on `x` alone is above the best gap of the box. To the left, the distance on `x` is at least `a.x - b.x - maxW`, with `maxW` the largest width. With fewer than 2 boxes, a gap is `Infinity`.",
      "params": [
        "boxes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "boxes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Rect"
            }
          }
        },
        "required": [
          "boxes"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "number"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "nearestOnSegment",
      "path": [
        "layout",
        "nearestOnSegment"
      ],
      "description": "This function gives the point of the segment `ab` nearest to `p`. A segment of length 0 gives the point `a`. The point is `a + t * (b - a)`, with `t` from 0 to 1. The point at the end `b` is `a + (b - a)`, and it can differ from `b` by a rounding error. The `Math.hypot` distance from `p` to the point is the same float as `pointSegmentDistance(p, a, b)`, for finite coordinates.",
      "params": [
        "p",
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "p": {
            "$ref": "#/$defs/Point"
          },
          "a": {
            "$ref": "#/$defs/Point"
          },
          "b": {
            "$ref": "#/$defs/Point"
          }
        },
        "required": [
          "p",
          "a",
          "b"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Point"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "normalizeMeasure",
      "path": [
        "layout",
        "normalizeMeasure"
      ],
      "description": "This function gives the loss of the value `value` of a measure: a number from 0 to 1, where 0 is the best value. A value outside the range of the spec gives a `RangeError`. A value `NaN` also gives a `RangeError`. The rule `none` gives `undefined`: the measure has no agreed scale. A planned measure gives an `Error`: no code computes it, so it has no value.",
      "params": [
        "value",
        "entry"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {
            "type": "number"
          },
          "entry": {
            "type": "object",
            "properties": {
              "min": {
                "type": "number",
                "description": "The lowest value."
              },
              "max": {
                "type": "number",
                "description": "The highest value. The value `Infinity` tells that the measure has no upper limit."
              },
              "id": {
                "type": "string"
              },
              "direction": {
                "$ref": "#/$defs/Direction"
              },
              "normalize": {
                "$ref": "#/$defs/MeasureNormalize"
              },
              "planned": {
                "type": "string",
                "description": "The reason that no code computes the measure yet. A planned measure has a spec and no value. An objective refuses a planned measure, and `normalizeMeasure` throws an error for it."
              }
            },
            "required": [
              "min",
              "max",
              "id",
              "direction",
              "normalize"
            ]
          }
        },
        "required": [
          "value",
          "entry"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "number"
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
      "name": "normalizeRotation3",
      "path": [
        "layout",
        "normalizeRotation3"
      ],
      "description": "This function gives the rotation with the length 1. Many products of rotations collect small float errors, and this function removes them. A quaternion of length 0, or a number that is not finite, gives a `RangeError`.",
      "params": [
        "rotation"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rotation": {
            "$ref": "#/$defs/Rotation3"
          }
        },
        "required": [
          "rotation"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Rotation3"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "optionDefaults",
      "path": [
        "layout",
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
            "$ref": "#/$defs/DeclaredStrategy_O_S_2"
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
        "layout",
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
      "name": "outputGridClass",
      "path": [
        "layout",
        "outputGridClass"
      ],
      "description": "This function gives the class of a grid property from its counts. One fractional input gives `fractional` at any count. With no fraction, fewer than `OUTPUT_CLASS_MIN_INPUTS` inputs give `untested`. Each other read gives `near-whole` or `whole`.",
      "params": [
        "counts"
      ],
      "input": {
        "type": "object",
        "properties": {
          "counts": {
            "$ref": "#/$defs/OutputGridCounts"
          }
        },
        "required": [
          "counts"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/OutputGridClass"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "outputGroups",
      "path": [
        "layout",
        "outputGroups"
      ],
      "description": "This function gives the output groups of the candidates. The key of `hashes` is the id of a candidate. Its value is the list of the output hashes of the candidate, in the order of the decision inputs. Candidates with equal lists make one group. The groups are in the order of their ids. The function throws a `RangeError` when two lists have different lengths.",
      "params": [
        "hashes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "hashes": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          }
        },
        "required": [
          "hashes"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/OutputGroup"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "outputHash",
      "path": [
        "layout",
        "outputHash"
      ],
      "description": "This function gives the hash of an output: the first 16 hex characters of the SHA-256 of its canonical form. Before the canonical form, each number goes to the nearest point of the grid, and `-0` becomes `0`. With the default grid, the rounding is `round3` of `packing`: `Math.round(x * 1000) / 1000`. The function throws a `RangeError` for `NaN` and for an infinite number. The fields of `options.skip` are out of the form.",
      "params": [
        "value",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {},
          "options": {
            "$ref": "#/$defs/HashOptions"
          }
        },
        "required": [
          "value"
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
      "name": "outputOf",
      "path": [
        "layout",
        "outputOf"
      ],
      "description": "This function gives the placements of a frame: the boxes with the state `stay` or `enter`, in the order of the frame. An engine starts a layout from them.",
      "params": [
        "frame"
      ],
      "input": {
        "type": "object",
        "properties": {
          "frame": {
            "$ref": "#/$defs/LayoutFrame"
          }
        },
        "required": [
          "frame"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Placement"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "overlapOf",
      "path": [
        "layout",
        "overlapOf"
      ],
      "description": "This function gives the overlap of the insides of two rectangles on each axis. A value of 0 or less on an axis is no overlap. Two rectangles with a common edge have an overlap of 0.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/Rect"
          },
          "b": {
            "$ref": "#/$defs/Rect"
          }
        },
        "required": [
          "a",
          "b"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "x": {
            "type": "number"
          },
          "y": {
            "type": "number"
          }
        },
        "required": [
          "x",
          "y"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "overlapOf3",
      "path": [
        "layout",
        "overlapOf3"
      ],
      "description": "This function gives the overlap of the insides of two boxes on each axis. A value of 0 or less on an axis is no overlap. Two boxes with a common face have an overlap of 0 on one axis.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/Box3"
          },
          "b": {
            "$ref": "#/$defs/Box3"
          }
        },
        "required": [
          "a",
          "b"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Point3"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "ownerDimension",
      "path": [
        "layout",
        "ownerDimension"
      ],
      "description": "This function gives a dimension that only its owner declares, for example `cut` of a family of `packing`. It throws a `RangeError` for a name of `CORPUS_DIMENSIONS`, the reserved name `kind`, or a bad default, level, `supported`, `invalidates` or `precision`. The registry examines the `when` of the dimension, because it needs the earlier dimensions.",
      "params": [
        "name",
        "spec"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "spec": {
            "$ref": "#/$defs/OwnerDimensionSpec"
          }
        },
        "required": [
          "name",
          "spec"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/CorpusDimension"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "packHard",
      "path": [
        "layout",
        "packHard"
      ],
      "description": "This function gives the count of each hard rule of the output of a packer. It applies the output with `applyPack`. Only the placed boxes and the locked boxes count for the overlaps and the container. `no-overlap` counts the pairs of boxes and the pairs of a box and an obstacle. A pair of `pairGaps` uses its gap in place of the margins. `HARD_RULE_VERSION` tells the version of these counts.",
      "params": [
        "input",
        "output",
        "tolerance",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/LayoutInput"
          },
          "output": {
            "$ref": "#/$defs/PackOutput"
          },
          "tolerance": {
            "type": "number"
          },
          "options": {
            "$ref": "#/$defs/ContainerTest"
          }
        },
        "required": [
          "input",
          "output"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PackHard"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "packLinks",
      "path": [
        "layout",
        "packLinks"
      ],
      "description": "This function gives the links of the edges of a file, with indexes into `input.boxes`. - Each link has `a` below `b`. The list is sorted by `a` and then by `b`. - The edges of one pair of boxes make one link. Its weight is the count of the edges, and a link of one edge has no weight. - The function does not use an edge to a box that is not in `input.boxes`, or an edge from a box to the same box.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/LayoutInput"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/PackLink"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "packOutputForm",
      "path": [
        "layout",
        "packOutputForm"
      ],
      "description": "This function gives the normal form of the output of a packer, for a fingerprint. The form has the placements, the overflow, the size and the moved obstacles. It does not have the trace. The placements, the moved obstacles and the overflow are in the order of their ids. A placement without `turn` gets `turn: 0`. Thus two packers with the same result in a different order have the same form. The function throws a `RangeError` when `placements`, `overflow` or `moved` has an id two times.",
      "params": [
        "output"
      ],
      "input": {
        "type": "object",
        "properties": {
          "output": {
            "$ref": "#/$defs/PackOutput"
          }
        },
        "required": [
          "output"
        ],
        "additionalProperties": false
      },
      "output": {},
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "paramActive",
      "path": [
        "layout",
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
        "layout",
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
        "layout",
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
        "layout",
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
        "layout",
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
        "layout",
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
      "name": "parseLayoutRecord",
      "path": [
        "layout",
        "parseLayoutRecord"
      ],
      "description": "This function reads one `layout-record/1` value, for example one parsed line of a JSON Lines file. It throws a `TypeError` with the problems of `checkLayoutRecord`. An old skipped record has a boolean `deterministic`. The result has `null` in its place, because no run made that claim.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {}
        },
        "required": [
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LayoutRecord"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parsePicture",
      "path": [
        "layout",
        "parsePicture"
      ],
      "description": "This function reads one `layout-picture/1` value, for example a parsed JSON document. It throws a `TypeError` with the problems of `checkPicture`.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {}
        },
        "required": [
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LayoutPicture"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "pathBounds",
      "path": [
        "layout",
        "pathBounds"
      ],
      "description": "This function gives the exact bounding box of a path. The box of a cubic curve has the points where the curve turns back on an axis. The box of an arc has the points of its circle at each quarter turn that the arc goes through. A path with no segment gives a `RangeError`.",
      "params": [
        "segments"
      ],
      "input": {
        "type": "object",
        "properties": {
          "segments": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PathSegment"
            }
          }
        },
        "required": [
          "segments"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Rect"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "pathEnd",
      "path": [
        "layout",
        "pathEnd"
      ],
      "description": "This function gives the last point of a path and the direction in which the path comes to it. An arrow head at the end points along it. The direction comes from the last segment that has a length. A path with no segment gives a `RangeError`.",
      "params": [
        "segments"
      ],
      "input": {
        "type": "object",
        "properties": {
          "segments": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PathSegment"
            }
          }
        },
        "required": [
          "segments"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PathTangent"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "pathOf",
      "path": [
        "layout",
        "pathOf"
      ],
      "description": "This function gives the path of a polyline: a `move` to the first point, then a line to each next point. A list with no point gives an empty path.",
      "params": [
        "points"
      ],
      "input": {
        "type": "object",
        "properties": {
          "points": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Point"
            }
          }
        },
        "required": [
          "points"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/PathSegment"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "pathStart",
      "path": [
        "layout",
        "pathStart"
      ],
      "description": "This function gives the first point of a path and the direction in which the path leaves it. The direction comes from the first segment that has a length. A path with no segment gives a `RangeError`.",
      "params": [
        "segments"
      ],
      "input": {
        "type": "object",
        "properties": {
          "segments": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PathSegment"
            }
          }
        },
        "required": [
          "segments"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PathTangent"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "perChange",
      "path": [
        "layout",
        "perChange"
      ],
      "description": "This function gives the value of `stability.procrustes`: the move of `procrustesOf` divided by the change share. The change share is `changed / count`, and it is at least `1 / count`. Thus a change of one box divides by the smallest share.",
      "params": [
        "move",
        "changed",
        "count"
      ],
      "input": {
        "type": "object",
        "properties": {
          "move": {
            "type": "number"
          },
          "changed": {
            "type": "number"
          },
          "count": {
            "type": "number"
          }
        },
        "required": [
          "move",
          "changed",
          "count"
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
      "name": "pickMoves",
      "path": [
        "layout",
        "pickMoves"
      ],
      "description": "This function gives the move `pick` of a pick: 1 when `picked` is true, else 0. A record keeps it as the trace measure `move.pick`.",
      "params": [
        "trace"
      ],
      "input": {
        "type": "object",
        "properties": {
          "trace": {
            "type": "object",
            "properties": {
              "picked": {
                "type": "boolean",
                "description": "The value `true` tells that the winner is not member 0 and has a different output hash."
              }
            },
            "required": [
              "picked"
            ]
          }
        },
        "required": [
          "trace"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "pick": {
            "type": "number"
          }
        },
        "required": [
          "pick"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "pictureBounds",
      "path": [
        "layout",
        "pictureBounds"
      ],
      "description": "This function gives the bounding box of a picture: its boxes, the exact bounds of its paths and its labels. A picture with no record gives `undefined`. The picture must be good (`checkPicture`).",
      "params": [
        "picture"
      ],
      "input": {
        "type": "object",
        "properties": {
          "picture": {
            "$ref": "#/$defs/LayoutPicture"
          }
        },
        "required": [
          "picture"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Rect"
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
      "name": "pictureOf",
      "path": [
        "layout",
        "pictureOf"
      ],
      "description": "This function makes the picture of a placed input. Each box with `x` and `y` is in the picture, and a box with no place is not. The coordinates of each box are those of the input. The order is the order of the input, but each box comes immediately before its children.",
      "params": [
        "input",
        "parts"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "type": "object",
            "properties": {
              "id": {
                "type": "string"
              },
              "boxes": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/LayoutBox"
                }
              },
              "edges": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/LayoutEdge"
                }
              }
            },
            "required": [
              "id",
              "boxes"
            ]
          },
          "parts": {
            "$ref": "#/$defs/PictureParts"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LayoutPicture"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "placedCircle",
      "path": [
        "layout",
        "placedCircle"
      ],
      "description": "This function gives the circle of a placed box. A box without a position, or with another shape, gives `undefined`.",
      "params": [
        "box"
      ],
      "input": {
        "type": "object",
        "properties": {
          "box": {
            "$ref": "#/$defs/LayoutBox"
          }
        },
        "required": [
          "box"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/PlacedCircle"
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
      "name": "placedConvex",
      "path": [
        "layout",
        "placedConvex"
      ],
      "description": "This function gives the corners of a placed box on the board, when its outline is convex and it has no margin. Each other box gives `undefined`. A box without a shape is its rectangle. A box with a shape gives `convexCorners` of the shape at the position of the box.",
      "params": [
        "box"
      ],
      "input": {
        "type": "object",
        "properties": {
          "box": {
            "$ref": "#/$defs/LayoutBox"
          }
        },
        "required": [
          "box"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            }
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
      "name": "placedRect",
      "path": [
        "layout",
        "placedRect"
      ],
      "description": "This function gives the area of a placed box: its shape or its rectangle, at its position. A box without a position gives `undefined`.",
      "params": [
        "box"
      ],
      "input": {
        "type": "object",
        "properties": {
          "box": {
            "$ref": "#/$defs/LayoutBox"
          }
        },
        "required": [
          "box"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Rect"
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
      "name": "pointAlongPolyline",
      "path": [
        "layout",
        "pointAlongPolyline"
      ],
      "description": "This function gives the point at the length `along` of a polyline, moved by `offset` at a right angle to its segment. A positive `offset` moves the point to the side 1 of `locateOnPolyline`, and a negative `offset` to the side -1.",
      "params": [
        "points",
        "along",
        "offset"
      ],
      "input": {
        "type": "object",
        "properties": {
          "points": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Point"
            }
          },
          "along": {
            "type": "number"
          },
          "offset": {
            "type": "number"
          }
        },
        "required": [
          "points",
          "along"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Point"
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
      "name": "pointInRing",
      "path": [
        "layout",
        "pointInRing"
      ],
      "description": "This function tells if the point (`x`, `y`) is inside a ring, by the even-odd rule. A ring can be concave. The answer for a point on the border can be each value.",
      "params": [
        "x",
        "y",
        "ring"
      ],
      "input": {
        "type": "object",
        "properties": {
          "x": {
            "type": "number"
          },
          "y": {
            "type": "number"
          },
          "ring": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            }
          }
        },
        "required": [
          "x",
          "y",
          "ring"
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
      "name": "pointInRings",
      "path": [
        "layout",
        "pointInRings"
      ],
      "description": "This function tells if the point (`x`, `y`) is inside a set of rings, by the even-odd rule over all their sides. Thus a point inside the outer ring and inside a hole is out. The answer for a point on a border can be each value.",
      "params": [
        "x",
        "y",
        "rings"
      ],
      "input": {
        "type": "object",
        "properties": {
          "x": {
            "type": "number"
          },
          "y": {
            "type": "number"
          },
          "rings": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {
                "type": "array",
                "prefixItems": [
                  {
                    "type": "number"
                  },
                  {
                    "type": "number"
                  }
                ],
                "minItems": 2,
                "maxItems": 2
              }
            }
          }
        },
        "required": [
          "x",
          "y",
          "rings"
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
      "name": "pointPolylineDistance",
      "path": [
        "layout",
        "pointPolylineDistance"
      ],
      "description": "This function gives the shortest distance from `p` to a polyline. A polyline of one point is that point, and an empty polyline gives `Infinity`. The hit test of a route uses it with the polyline of `samplePath`.",
      "params": [
        "p",
        "points"
      ],
      "input": {
        "type": "object",
        "properties": {
          "p": {
            "$ref": "#/$defs/Point"
          },
          "points": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Point"
            }
          }
        },
        "required": [
          "p",
          "points"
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
      "name": "pointRegionDistance",
      "path": [
        "layout",
        "pointRegionDistance"
      ],
      "description": "This function gives the distance from `p` to a region. A point in the region gives 0, so a hit test compares the value with its slack. A hole of a polygon is not in the region. A polygon with no corner gives `Infinity`. The distance to an ellipse is along the line to its center. Thus the value is the shortest distance or more, and the two are equal on the axes.",
      "params": [
        "p",
        "region"
      ],
      "input": {
        "type": "object",
        "properties": {
          "p": {
            "$ref": "#/$defs/Point"
          },
          "region": {
            "$ref": "#/$defs/Region"
          }
        },
        "required": [
          "p",
          "region"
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
      "name": "pointSegmentDistance",
      "path": [
        "layout",
        "pointSegmentDistance"
      ],
      "description": "This function gives the shortest distance from `p` to the segment `ab`. A segment of length 0 is the point `a`.",
      "params": [
        "p",
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "p": {
            "$ref": "#/$defs/Point"
          },
          "a": {
            "$ref": "#/$defs/Point"
          },
          "b": {
            "$ref": "#/$defs/Point"
          }
        },
        "required": [
          "p",
          "a",
          "b"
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
      "name": "polygonGrid",
      "path": [
        "layout",
        "polygonGrid"
      ],
      "description": "This function makes the grid of the cells inside a polygon.",
      "params": [
        "ring",
        "cell",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "ring": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            "description": "The outer ring of the polygon"
          },
          "cell": {
            "type": "number",
            "description": "The side of a cell, in the unit of the polygon. It is a finite number above 0."
          },
          "options": {
            "$ref": "#/$defs/PolygonGridOptions",
            "description": "The holes of the polygon, and the greatest count of cells"
          }
        },
        "required": [
          "ring",
          "cell"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/CellGrid"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "polylineLength",
      "path": [
        "layout",
        "polylineLength"
      ],
      "description": "This function gives the length of a line through a list of points.",
      "params": [
        "points"
      ],
      "input": {
        "type": "object",
        "properties": {
          "points": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            }
          }
        },
        "required": [
          "points"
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
      "name": "portPoint",
      "path": [
        "layout",
        "portPoint"
      ],
      "description": "This function gives the point of a port on the border of its box, relative to the top-left corner of the box. A port with `x` and `y` gives that point. A port with `side` and `along` gives the point at that fraction of the side. Another port gives `undefined`, because the router picks its point.",
      "params": [
        "box",
        "port"
      ],
      "input": {
        "type": "object",
        "properties": {
          "box": {
            "type": "object",
            "properties": {
              "w": {
                "type": "number"
              },
              "h": {
                "type": "number"
              }
            },
            "required": [
              "w",
              "h"
            ]
          },
          "port": {
            "$ref": "#/$defs/Port"
          }
        },
        "required": [
          "box",
          "port"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Point"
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
      "name": "probeHash",
      "path": [
        "layout",
        "probeHash"
      ],
      "description": "This function gives the hash of one probe of a strategy. It calls `run` and gives `outputHash` of its result, with exact numbers by default. When `run` throws an error that `refused` accepts, the function gives `REFUSED_PROBE`. It throws each other error again. The option `grid` of `options` puts the numbers on a grid. Its default here is `0`, so a change in a number changes the hash.",
      "params": [
        "run",
        "refused",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "run": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function () => unknown.",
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
              "params": [],
              "inputs": [],
              "output": {}
            }
          },
          "refused": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (error: unknown) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: error.",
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
                "error"
              ],
              "inputs": [
                {}
              ],
              "output": {
                "type": "boolean"
              }
            }
          },
          "options": {
            "$ref": "#/$defs/HashOptions"
          }
        },
        "required": [
          "run",
          "refused"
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
      "name": "procrustesOf",
      "path": [
        "layout",
        "procrustesOf"
      ],
      "description": "This function gives the root mean square move of the box centers from `base` to `next`, after the best alignment, in units of `unit`. The alignment is the orthogonal Procrustes fit: one move and, by default, one rotation. Only the ids in the two lists count. Fewer than 2 shared ids give 0, because the alignment then removes each move.",
      "params": [
        "base",
        "next",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "base": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PlacedBox"
            }
          },
          "next": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PlacedBox"
            }
          },
          "options": {
            "$ref": "#/$defs/ProcrustesOptions"
          }
        },
        "required": [
          "base",
          "next",
          "options"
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
      "name": "productSpace",
      "path": [
        "layout",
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
      "name": "randomInt",
      "path": [
        "layout",
        "randomInt"
      ],
      "description": "This function gives a whole number from `lo` to `hi`, both included.",
      "params": [
        "r",
        "lo",
        "hi"
      ],
      "input": {
        "type": "object",
        "properties": {
          "r": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function () => number.",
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
              "params": [],
              "inputs": [],
              "output": {
                "type": "number"
              }
            }
          },
          "lo": {
            "type": "number"
          },
          "hi": {
            "type": "number"
          }
        },
        "required": [
          "r",
          "lo",
          "hi"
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
      "name": "rectCenter",
      "path": [
        "layout",
        "rectCenter"
      ],
      "description": "This function gives the middle of a rectangle.",
      "params": [
        "rect"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rect": {
            "$ref": "#/$defs/Rect"
          }
        },
        "required": [
          "rect"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Point"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "rectInRegion",
      "path": [
        "layout",
        "rectInRegion"
      ],
      "description": "This function tells if all of `rect` is inside `region`. A point on the border counts as inside. No part of `rect` can overlap a hole. The test of a circle, an ellipse or a polygon accepts an error of `EPS` on the border. A polygon can be concave.",
      "params": [
        "region",
        "rect"
      ],
      "input": {
        "type": "object",
        "properties": {
          "region": {
            "$ref": "#/$defs/Region"
          },
          "rect": {
            "$ref": "#/$defs/Rect"
          }
        },
        "required": [
          "region",
          "rect"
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
      "name": "regionArea",
      "path": [
        "layout",
        "regionArea"
      ],
      "description": "This function gives the exact area of a region. A `rect` gives `w` by `h`, a circle gives `PI * r * r`, and an ellipse gives `PI * rx * ry`. A polygon gives the absolute value of the shoelace formula, less the area of each hole. A ring with fewer than 3 points has the area 0.",
      "params": [
        "region"
      ],
      "input": {
        "type": "object",
        "properties": {
          "region": {
            "$ref": "#/$defs/Region"
          }
        },
        "required": [
          "region"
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
      "name": "regionHitsRect",
      "path": [
        "layout",
        "regionHitsRect"
      ],
      "description": "This function tells if the inside of `region` and the inside of `rect` have a common point.",
      "params": [
        "region",
        "rect"
      ],
      "input": {
        "type": "object",
        "properties": {
          "region": {
            "$ref": "#/$defs/Region"
          },
          "rect": {
            "$ref": "#/$defs/Rect"
          }
        },
        "required": [
          "region",
          "rect"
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
      "name": "regionPerimeter",
      "path": [
        "layout",
        "regionPerimeter"
      ],
      "description": "This function gives the perimeter of a region. A `rect` gives `2 * (w + h)`, and a circle gives `2 * PI * r`. A polygon gives the length of its outer ring plus the length of each hole. A ring with fewer than 2 points has the length 0.",
      "params": [
        "region"
      ],
      "input": {
        "type": "object",
        "properties": {
          "region": {
            "$ref": "#/$defs/Region"
          }
        },
        "required": [
          "region"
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
      "name": "resizeBox",
      "path": [
        "layout",
        "resizeBox"
      ],
      "description": "This function gives a box at the size `w` by `h`. The position, the margin and the other fields stay. A port with `x` or `y` moves with the scale of its axis. A port with `along` keeps its place on its side. The function does not test the bounds: `sizeFits` does. A box with a shape is a bad input for a resize (`resizeProblems`).",
      "params": [
        "box",
        "w",
        "h"
      ],
      "input": {
        "type": "object",
        "properties": {
          "box": {
            "$ref": "#/$defs/LayoutBox"
          },
          "w": {
            "type": "number"
          },
          "h": {
            "type": "number"
          }
        },
        "required": [
          "box",
          "w",
          "h"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LayoutBox"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "resizeProblems",
      "path": [
        "layout",
        "resizeProblems"
      ],
      "description": "This function gives the problems of the `resize` of a box. A box without `resize` has no problem. Only a `rect` box without a shape can have a resize. Each bound is a positive finite number. The size of the box is in its bounds, `aspect` is `keep` or `free`, and `reshape` is `true` or `false`.",
      "params": [
        "box"
      ],
      "input": {
        "type": "object",
        "properties": {
          "box": {
            "$ref": "#/$defs/LayoutBox"
          }
        },
        "required": [
          "box"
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
      "name": "resolveDimensions",
      "path": [
        "layout",
        "resolveDimensions"
      ],
      "description": "This function gives the full dimension values of an input. A missing dimension gets its default. An inactive dimension of `when` also gets its default. Thus a default that the caller gives, a missing value and an inactive value give the same values. A real number gets its stable form.",
      "params": [
        "dimensions",
        "dims",
        "where",
        "by"
      ],
      "input": {
        "type": "object",
        "properties": {
          "dimensions": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/CorpusDimension"
            }
          },
          "dims": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/ParamValue"
            }
          },
          "where": {
            "type": "string"
          },
          "by": {
            "type": "string"
          }
        },
        "required": [
          "dimensions"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "$ref": "#/$defs/ParamValue"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "ringCentroid",
      "path": [
        "layout",
        "ringCentroid"
      ],
      "description": "This function gives the centroid of the area of a ring, by the shoelace formula. The order of the corners can be clockwise or counterclockwise. A ring with the area 0 gives the mean of its corners. An empty ring is a `RangeError`. The sums use the corners relative to the first corner. Thus a small ring far from the origin keeps its digits.",
      "params": [
        "ring"
      ],
      "input": {
        "type": "object",
        "properties": {
          "ring": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            }
          }
        },
        "required": [
          "ring"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Point"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "rotatePoint3",
      "path": [
        "layout",
        "rotatePoint3"
      ],
      "description": "This function gives the point after the rotation. The rotation is a unit quaternion.",
      "params": [
        "rotation",
        "point"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rotation": {
            "$ref": "#/$defs/Rotation3"
          },
          "point": {
            "$ref": "#/$defs/Point3"
          }
        },
        "required": [
          "rotation",
          "point"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Point3"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "rotationAbout",
      "path": [
        "layout",
        "rotationAbout"
      ],
      "description": "This function gives the rotation by `angle` radians about the line through the origin along `axis`. The rotation follows the right-hand rule: a positive angle about z turns the x axis to the y axis. An axis of length 0, or a number that is not finite, gives a `RangeError`.",
      "params": [
        "axis",
        "angle"
      ],
      "input": {
        "type": "object",
        "properties": {
          "axis": {
            "$ref": "#/$defs/Point3"
          },
          "angle": {
            "type": "number"
          }
        },
        "required": [
          "axis",
          "angle"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Rotation3"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "ruleLevel",
      "path": [
        "layout",
        "ruleLevel"
      ],
      "description": "This function gives the level of a rule on a shape kind. A kind of `shapesOf` is `exact`, a kind of `safe` is `safe`, and another kind is `none`. It does not read `bound`.",
      "params": [
        "rule",
        "kind"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rule": {
            "type": "object",
            "properties": {
              "safe": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/ShapeKind"
                },
                "description": "The kinds with a safe count: the rule can count a break that is not real, but it does not miss a real break. Thus a safe count of 0 tells that the rule has no break. A kind is in `shapes` or in `safe`, not in the two lists."
              },
              "shapes": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/ShapeKind"
                },
                "description": "The kinds with an exact count or value."
              }
            }
          },
          "kind": {
            "$ref": "#/$defs/ShapeKind"
          }
        },
        "required": [
          "rule",
          "kind"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RuleLevel"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "samplePath",
      "path": [
        "layout",
        "samplePath"
      ],
      "description": "This function gives a polyline that follows the path. The distance from each part of the path to the polyline is `tolerance` or less. The polyline starts at the point of the `move` and goes through the end of each segment. Hit tests, measures and renderers that draw only lines use this polyline.",
      "params": [
        "segments",
        "tolerance"
      ],
      "input": {
        "type": "object",
        "properties": {
          "segments": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PathSegment"
            }
          },
          "tolerance": {
            "type": "number"
          }
        },
        "required": [
          "segments"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Point"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "scalePoint3",
      "path": [
        "layout",
        "scalePoint3"
      ],
      "description": "This function gives a vector with each coordinate times `factor`.",
      "params": [
        "point",
        "factor"
      ],
      "input": {
        "type": "object",
        "properties": {
          "point": {
            "$ref": "#/$defs/Point3"
          },
          "factor": {
            "type": "number"
          }
        },
        "required": [
          "point",
          "factor"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Point3"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "scaleRect",
      "path": [
        "layout",
        "scaleRect"
      ],
      "description": "This function gives a rectangle with each coordinate and each size times `factor`. It changes the unit of a rectangle, for example from the CSS pixels of a zoomed page to the pixels of its window. It does not round: `snapRect` comes after it. A factor that is negative or not finite gives a `RangeError`.",
      "params": [
        "rect",
        "factor"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rect": {
            "$ref": "#/$defs/Rect"
          },
          "factor": {
            "type": "number"
          }
        },
        "required": [
          "rect",
          "factor"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Rect"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "searchGrid",
      "path": [
        "layout",
        "searchGrid"
      ],
      "description": "This function finds the shortest walk from one cell to each cell of a grid, in steps to the 8 next cells. A diagonal step goes only between two cells inside the polygon, so a walk does not cut a corner of the edge. Such a walk is at most 8.3% longer than the shortest walk in any direction.",
      "params": [
        "grid",
        "start",
        "targets"
      ],
      "input": {
        "type": "object",
        "properties": {
          "grid": {
            "$ref": "#/$defs/CellGrid",
            "description": "The grid of the polygon"
          },
          "start": {
            "type": "number",
            "description": "The index of the start cell"
          },
          "targets": {
            "type": "array",
            "items": {
              "type": "number"
            },
            "description": "The cells that end the search when the search reaches each of them. No value searches each cell."
          }
        },
        "required": [
          "grid",
          "start"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/GridSearch"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "segmentThroughShape",
      "path": [
        "layout",
        "segmentThroughShape"
      ],
      "description": "This function tells if the segment `ab` goes through a placed box, by the rule of `Tolerance.through`. A part of the segment longer than `tolerance` is inside the shape made `tolerance` smaller.",
      "params": [
        "a",
        "b",
        "box",
        "tolerance"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/Point"
          },
          "b": {
            "$ref": "#/$defs/Point"
          },
          "box": {
            "$ref": "#/$defs/LayoutBox"
          },
          "tolerance": {
            "type": "number"
          }
        },
        "required": [
          "a",
          "b",
          "box"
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
      "name": "segmentsCross",
      "path": [
        "layout",
        "segmentsCross"
      ],
      "description": "This function tells if the segments `ab` and `cd` cross at one point inside both of them. Segments that only touch at an end, or that are collinear, do not cross. The test has no tolerance. The signs are exact, so an input that is almost collinear gets the correct answer. A coordinate that is not finite gives `false`.",
      "params": [
        "a",
        "b",
        "c",
        "d"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/Point"
          },
          "b": {
            "$ref": "#/$defs/Point"
          },
          "c": {
            "$ref": "#/$defs/Point"
          },
          "d": {
            "$ref": "#/$defs/Point"
          }
        },
        "required": [
          "a",
          "b",
          "c",
          "d"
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
      "name": "selectBest",
      "path": [
        "layout",
        "selectBest"
      ],
      "description": "This function picks the best candidate. For each level, it finds the best value of the candidates that stay in. It keeps each candidate that is not worse than that best value by `compareMeasure`. The winner is the first candidate, in the given order, that stays in after the last level. Without levels, the winner is the first candidate and `kept` is empty.",
      "params": [
        "candidates",
        "levels"
      ],
      "input": {
        "type": "object",
        "properties": {
          "candidates": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/SelectCandidate"
            }
          },
          "levels": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/SelectLevel"
            }
          }
        },
        "required": [
          "candidates",
          "levels"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Selection"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "sha256Hex",
      "path": [
        "layout",
        "sha256Hex"
      ],
      "description": "This function gives the SHA-256 digest of the bytes of a string, as 64 lowercase hex characters. A lone surrogate gives the 3 bytes of its code. Its home is `sha256Hex` of `@mark1russell7/rigor-generators`, with the option `input: \"wtf8\"`. This function keeps the name and the signature of the API.",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          }
        },
        "required": [
          "text"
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
      "name": "shapeFits",
      "path": [
        "layout",
        "shapeFits"
      ],
      "description": "This function tells if a placement can give a box the shape `shape` at the size `w` by `h`. The box needs `resize.reshape`, and the bounding box of the shape stays inside the rectangle from 0, 0 to `w`, `h`, with the tolerance `RECORD_EPS`.",
      "params": [
        "box",
        "shape",
        "w",
        "h"
      ],
      "input": {
        "type": "object",
        "properties": {
          "box": {
            "$ref": "#/$defs/LayoutBox"
          },
          "shape": {
            "$ref": "#/$defs/Region"
          },
          "w": {
            "type": "number"
          },
          "h": {
            "type": "number"
          }
        },
        "required": [
          "box",
          "shape",
          "w",
          "h"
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
      "name": "shapeKindOf",
      "path": [
        "layout",
        "shapeKindOf"
      ],
      "description": "This function gives the shape kind of a box. A box with `shapeKind` has that kind. Without it, the kind comes from `shape`: no shape is a `rect`, and an ellipse is `free`.",
      "params": [
        "box"
      ],
      "input": {
        "type": "object",
        "properties": {
          "box": {
            "$ref": "#/$defs/LayoutBox"
          }
        },
        "required": [
          "box"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ShapeKind"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "shapeKindProblem",
      "path": [
        "layout",
        "shapeKindProblem"
      ],
      "description": "This function gives the problem of the shape kind of a box, or `undefined` when `shapeKind` and `shape` agree.",
      "params": [
        "box"
      ],
      "input": {
        "type": "object",
        "properties": {
          "box": {
            "$ref": "#/$defs/LayoutBox"
          }
        },
        "required": [
          "box"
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
      "name": "shapeKindsOf",
      "path": [
        "layout",
        "shapeKindsOf"
      ],
      "description": "This function gives the shape kinds of the boxes of an input, in the order of `SHAPE_KINDS`. An input without boxes gives an empty list.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "type": "object",
            "properties": {
              "boxes": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/LayoutBox"
                }
              }
            },
            "required": [
              "boxes"
            ]
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/ShapeKind"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "shapeLevel",
      "path": [
        "layout",
        "shapeLevel"
      ],
      "description": "This function gives the level of a measure or a rule on a shape kind. It joins the lists `shapes`, `safe` and `bound.shapes`. A kind of `shapesOf` is `exact`, a kind of `safe` is `safe`, a kind of `bound.shapes` is `bound`, and another kind is `none`.",
      "params": [
        "use",
        "kind"
      ],
      "input": {
        "type": "object",
        "properties": {
          "use": {
            "type": "object",
            "properties": {
              "safe": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/ShapeKind"
                },
                "description": "The kinds with a safe count: the rule can count a break that is not real, but it does not miss a real break. Thus a safe count of 0 tells that the rule has no break. A kind is in `shapes` or in `safe`, not in the two lists."
              },
              "bound": {
                "$ref": "#/$defs/ShapeBound",
                "description": "The kinds where the value of a measure is a bound of the true value, not the exact value. `ShapeBound` tells the side. A kind is in one list only: `shapes`, `safe` or `bound.shapes`. `docs/SHAPES.md` tells what a bound value proves."
              },
              "shapes": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/ShapeKind"
                },
                "description": "The kinds with an exact count or value."
              }
            }
          },
          "kind": {
            "$ref": "#/$defs/ShapeKind"
          }
        },
        "required": [
          "use",
          "kind"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ShapeLevel"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "shapeSupportProblems",
      "path": [
        "layout",
        "shapeSupportProblems"
      ],
      "description": "This function gives the problems of a list of measures and rules. An empty list tells that the list is good. It refuses an unknown kind, a kind two times in one list, and a kind in more than one of `shapesOf`, `safe` and `bound.shapes`. It also refuses a `bound` without a list of kinds, and a `side` that is not `upper` or `lower`. It also refuses a `limit` with a bad `reads` or a bad `until`.",
      "params": [
        "uses"
      ],
      "input": {
        "type": "object",
        "properties": {
          "uses": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ShapeSupport_string"
            }
          }
        },
        "required": [
          "uses"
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
      "name": "shapesOf",
      "path": [
        "layout",
        "shapesOf"
      ],
      "description": "This function gives the shape kinds that a measure or a rule supports.",
      "params": [
        "use"
      ],
      "input": {
        "type": "object",
        "properties": {
          "use": {
            "type": "object",
            "properties": {
              "shapes": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/ShapeKind"
                },
                "description": "The kinds with an exact count or value."
              }
            }
          }
        },
        "required": [
          "use"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/ShapeKind"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "shapesOverlap",
      "path": [
        "layout",
        "shapesOverlap"
      ],
      "description": "This function tells if two placed boxes break `no-overlap`. It is the rule for one pair of `countOverlaps`.",
      "params": [
        "a",
        "b",
        "tolerance",
        "gap"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/LayoutBox"
          },
          "b": {
            "$ref": "#/$defs/LayoutBox"
          },
          "tolerance": {
            "type": "number"
          },
          "gap": {
            "type": "number"
          }
        },
        "required": [
          "a",
          "b"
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
      "name": "sharedDimension",
      "path": [
        "layout",
        "sharedDimension"
      ],
      "description": "This function gives a dimension of `CORPUS_DIMENSIONS`, with the fields of `patch` over it. It throws a `RangeError` for an unknown name. With `supported`, `invalidates` or `precision` in the patch, it also throws a `RangeError` for a bad dimension, as `ownerDimension` does.",
      "params": [
        "name",
        "patch"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "patch": {
            "type": "object",
            "properties": {
              "meaning": {
                "type": "string",
                "description": "The meaning of the dimension, in one sentence."
              },
              "engines": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "description": "The engines that read the dimension, for example `packing`, `highways` and `joint`."
              },
              "levels": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/ParamValue"
                },
                "description": "The values of a sweep. Without them, a sweep uses the values of an `enum`, `false` and `true` of a `bool`, or the default."
              },
              "supported": {
                "anyOf": [
                  {
                    "$ref": "#/$defs/SupportedRange"
                  },
                  {
                    "type": "array",
                    "items": {
                      "$ref": "#/$defs/ParamValue"
                    }
                  }
                ],
                "description": "The values that the family accepts. Without it, the family accepts each value of the dimension. A list is for an `enum` or a `bool`. A sub-range is for an `int` or a `real`. The default and each level are supported values. `resolve` and `generate` refuse a value that is not supported."
              },
              "invalidates": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "description": "The output fields that a value other than the default makes wrong, for example `known`. Then `generate` of a registry removes these fields from the output, and lists them in `invalidated`."
              },
              "precision": {
                "type": "number",
                "description": "The count of decimal places that the family uses for a value of a numeric dimension: a whole number of 0 or more. Only the `invalidates` compare reads it. The registry rounds the value and the default to it before the compare. The cells, the cell keys, `rngOf` and the value that `generate` gets do not change."
              },
              "name": {
                "type": "string"
              },
              "kind": {
                "enum": [
                  "bool",
                  "enum",
                  "int",
                  "real"
                ]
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
                ],
                "description": "The value that a config gets when it does not set the param."
              },
              "when": {
                "$ref": "#/$defs/ParamWhen",
                "description": "Without `when`, the param is active each time its option is chosen."
              }
            }
          }
        },
        "required": [
          "name"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/CorpusDimension"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "siblingEdges",
      "path": [
        "layout",
        "siblingEdges"
      ],
      "description": "This function gives the edges of an input between boxes with the same parent. A layout of the children of one box reads them, for example as springs.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "type": "object",
            "properties": {
              "boxes": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/LayoutBox"
                }
              },
              "edges": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/LayoutEdge"
                }
              }
            },
            "required": [
              "boxes"
            ]
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/LayoutEdge"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "sizeBoundsOf",
      "path": [
        "layout",
        "sizeBoundsOf"
      ],
      "description": "This function gives the bounds of the size of a box. A bound that `resize` does not set is the size of the box. A box without `resize` gives the bounds of its own size, so it keeps its size.",
      "params": [
        "box"
      ],
      "input": {
        "type": "object",
        "properties": {
          "box": {
            "$ref": "#/$defs/LayoutBox"
          }
        },
        "required": [
          "box"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/SizeBounds"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "sizeFits",
      "path": [
        "layout",
        "sizeFits"
      ],
      "description": "This function tells if a size is in the bounds of a box, with the tolerance `RECORD_EPS` of the records. With the aspect `keep`, the ratio of `w` to `h` also stays the ratio of the box, in the same tolerance. A size that is not positive and finite is not in the bounds.",
      "params": [
        "box",
        "w",
        "h"
      ],
      "input": {
        "type": "object",
        "properties": {
          "box": {
            "$ref": "#/$defs/LayoutBox"
          },
          "w": {
            "type": "number"
          },
          "h": {
            "type": "number"
          }
        },
        "required": [
          "box",
          "w",
          "h"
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
      "name": "snapRect",
      "path": [
        "layout",
        "snapRect"
      ],
      "description": "This function gives a rectangle on whole pixels. It rounds each edge with `Math.round`, not the size. Thus two rectangles that touch still touch after the rounding, and no gap or overlap of one pixel comes between them.",
      "params": [
        "rect"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rect": {
            "$ref": "#/$defs/Rect"
          }
        },
        "required": [
          "rect"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Rect"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "spaceShapeKinds",
      "path": [
        "layout",
        "spaceShapeKinds"
      ],
      "description": "This function gives the shape kinds that a space accepts, with `spaceShapeKinds` of `@mark1russell7/strategy-space`. Without `kinds`, it examines the kinds of `SHAPE_KIND_IDS`, in their order.",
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
        "layout",
        "spaceSize"
      ],
      "description": "This function counts the grid points of a space with `spaceSize` of `@mark1russell7/strategy-space`. Without `kinds`, a shape kind that is not in `SHAPE_KIND_IDS` causes an error.",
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
        "layout",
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
      "name": "splitFileName",
      "path": [
        "layout",
        "splitFileName"
      ],
      "description": "This function gives the name of the split file of a corpus.",
      "params": [
        "corpus",
        "hash"
      ],
      "input": {
        "type": "object",
        "properties": {
          "corpus": {
            "type": "string"
          },
          "hash": {
            "type": "string"
          }
        },
        "required": [
          "corpus",
          "hash"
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
      "name": "splitFolds",
      "path": [
        "layout",
        "splitFolds"
      ],
      "description": "This function gives a copy of the folds of the split `name` of a split file. `where` names the file in the text of an error. It throws an `Error` for each problem of `checkSplit`, and then for an unknown split name.",
      "params": [
        "split",
        "corpus",
        "name",
        "where"
      ],
      "input": {
        "type": "object",
        "properties": {
          "split": {},
          "corpus": {
            "$ref": "#/$defs/SplitCorpus"
          },
          "name": {
            "type": "string"
          },
          "where": {
            "type": "string"
          }
        },
        "required": [
          "split",
          "corpus",
          "name"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/SplitFold"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "stepRandom",
      "path": [
        "layout",
        "stepRandom"
      ],
      "description": "This function gives the generator of one step of a seeded generator: `mulberry32(fnv1a32(\"<seed>:<step>\"))`. The procedure calls the function that it gives one time, and gives the result.",
      "params": [
        "seed",
        "step"
      ],
      "secondCall": [],
      "input": {
        "type": "object",
        "properties": {
          "seed": {
            "type": "number"
          },
          "step": {
            "type": "string"
          }
        },
        "required": [
          "seed",
          "step"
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
      "name": "straightenWalk",
      "path": [
        "layout",
        "straightenWalk"
      ],
      "description": "This function makes a walk shorter: from each corner, it goes straight to the farthest next point in sight. The first point and the last point stay. Each straight run stays in the cells inside the polygon.",
      "params": [
        "grid",
        "points"
      ],
      "input": {
        "type": "object",
        "properties": {
          "grid": {
            "$ref": "#/$defs/CellGrid"
          },
          "points": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            }
          }
        },
        "required": [
          "grid",
          "points"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "prefixItems": [
            {
              "type": "number"
            },
            {
              "type": "number"
            }
          ],
          "minItems": 2,
          "maxItems": 2
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "subtractPoints3",
      "path": [
        "layout",
        "subtractPoints3"
      ],
      "description": "This function gives the vector from `b` to `a`: `a` minus `b`.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/Point3"
          },
          "b": {
            "$ref": "#/$defs/Point3"
          }
        },
        "required": [
          "a",
          "b"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Point3"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "surveyFindings",
      "path": [
        "layout",
        "surveyFindings"
      ],
      "description": "This function gives the findings of a good survey. `checkSurvey` examines the survey first.",
      "params": [
        "survey"
      ],
      "input": {
        "type": "object",
        "properties": {
          "survey": {
            "$ref": "#/$defs/MeasureSurvey"
          }
        },
        "required": [
          "survey"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/SurveyFindings"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "sweepGrid",
      "path": [
        "layout",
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
            "$ref": "#/$defs/DeclaredStrategy_O_S_2"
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
        "layout",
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
            "$ref": "#/$defs/DeclaredStrategy_O_S_2"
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
        "layout",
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
      "name": "toLayoutRecord",
      "path": [
        "layout",
        "toLayoutRecord"
      ],
      "description": "This function gives the record of a run. The input gives its id, its hash, its set and the counts of the nodes and the edges. The input also gives `shapes`. An input with only `rect` boxes gets no `shapes`, so its record does not change.",
      "params": [
        "input",
        "run"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/LayoutInput"
          },
          "run": {
            "$ref": "#/$defs/RunFacts"
          }
        },
        "required": [
          "input",
          "run"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LayoutRecord"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "toPackInput",
      "path": [
        "layout",
        "toPackInput"
      ],
      "description": "This function gives the packer input of a file. An input without a container gets `{ fixed: \"none\" }`, so the packer picks the size. The edges are not in the packer input. With the option `links`, their links are in it.",
      "params": [
        "input",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/LayoutInput"
          },
          "options": {
            "$ref": "#/$defs/PackInputOptions"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PackInput"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "toRect",
      "path": [
        "layout",
        "toRect"
      ],
      "description": "This function gives the `Rect` of a `SizedRect`. It copies each number, and it does not round.",
      "params": [
        "rect"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rect": {
            "$ref": "#/$defs/SizedRect"
          }
        },
        "required": [
          "rect"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Rect"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "toSizedRect",
      "path": [
        "layout",
        "toSizedRect"
      ],
      "description": "This function gives the `SizedRect` of a `Rect`. It copies each number, and it does not round.",
      "params": [
        "rect"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rect": {
            "$ref": "#/$defs/Rect"
          }
        },
        "required": [
          "rect"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/SizedRect"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "toSvgPath",
      "path": [
        "layout",
        "toSvgPath"
      ],
      "description": "This function writes the segments as the data of an SVG path: the commands `M`, `L`, `C` and `A`. Each number has at most `digits` digits after the point.",
      "params": [
        "segments",
        "digits"
      ],
      "input": {
        "type": "object",
        "properties": {
          "segments": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PathSegment"
            }
          },
          "digits": {
            "type": "number"
          }
        },
        "required": [
          "segments"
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
      "name": "topBoxes",
      "path": [
        "layout",
        "topBoxes"
      ],
      "description": "This function gives the top box of each box of an input, by the id of the box. The top box of a box is the box with no `parent` that contains it. A box with no parent is its own top box.",
      "params": [
        "boxes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "boxes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/LayoutBox"
            }
          }
        },
        "required": [
          "boxes"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "prefixItems": [
            {
              "type": "string"
            },
            {
              "type": "string"
            }
          ],
          "minItems": 2,
          "maxItems": 2
        },
        "x-procedures-codec": "map"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "transformMatrix4",
      "path": [
        "layout",
        "transformMatrix4"
      ],
      "description": "This function gives the 4 by 4 matrix of a transform as 16 numbers, column by column. WebGL, the glTF format and three.js read a matrix in this order.",
      "params": [
        "transform"
      ],
      "input": {
        "type": "object",
        "properties": {
          "transform": {
            "$ref": "#/$defs/Transform3"
          }
        },
        "required": [
          "transform"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "number"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "transformPoint3",
      "path": [
        "layout",
        "transformPoint3"
      ],
      "description": "This function gives the point after the transform: the rotation, then the move.",
      "params": [
        "transform",
        "point"
      ],
      "input": {
        "type": "object",
        "properties": {
          "transform": {
            "$ref": "#/$defs/Transform3"
          },
          "point": {
            "$ref": "#/$defs/Point3"
          }
        },
        "required": [
          "transform",
          "point"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Point3"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "transformedBounds3",
      "path": [
        "layout",
        "transformedBounds3"
      ],
      "description": "This function gives the smallest box along the axes that holds a box after a transform. A box that turns by an angle that is not a quarter turn gets a larger box.",
      "params": [
        "box",
        "transform"
      ],
      "input": {
        "type": "object",
        "properties": {
          "box": {
            "$ref": "#/$defs/Box3"
          },
          "transform": {
            "$ref": "#/$defs/Transform3"
          }
        },
        "required": [
          "box",
          "transform"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Box3"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "translate",
      "path": [
        "layout",
        "translate"
      ],
      "description": "This function gives the region moved by `dx` and `dy`.",
      "params": [
        "region",
        "dx",
        "dy"
      ],
      "input": {
        "type": "object",
        "properties": {
          "region": {
            "$ref": "#/$defs/Region"
          },
          "dx": {
            "type": "number"
          },
          "dy": {
            "type": "number"
          }
        },
        "required": [
          "region",
          "dx",
          "dy"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Region"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "turnBox",
      "path": [
        "layout",
        "turnBox"
      ],
      "description": "This function gives a box after the turn: the size, the ports, the margin, the shape and the bounds of a resize turn. The position stays.",
      "params": [
        "box"
      ],
      "input": {
        "type": "object",
        "properties": {
          "box": {
            "$ref": "#/$defs/LayoutBox"
          }
        },
        "required": [
          "box"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LayoutBox"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "turnMargin",
      "path": [
        "layout",
        "turnMargin"
      ],
      "description": "This function gives a margin after the turn: the value of each side moves one side clockwise.",
      "params": [
        "margin"
      ],
      "input": {
        "type": "object",
        "properties": {
          "margin": {
            "$ref": "#/$defs/Margin"
          }
        },
        "required": [
          "margin"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Margin"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "turnPoint",
      "path": [
        "layout",
        "turnPoint"
      ],
      "description": "This function gives a point of a box of height `h` after the turn.",
      "params": [
        "x",
        "y",
        "h"
      ],
      "input": {
        "type": "object",
        "properties": {
          "x": {
            "type": "number"
          },
          "y": {
            "type": "number"
          },
          "h": {
            "type": "number"
          }
        },
        "required": [
          "x",
          "y",
          "h"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "prefixItems": [
          {
            "type": "number"
          },
          {
            "type": "number"
          }
        ],
        "minItems": 2,
        "maxItems": 2
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "turnPort",
      "path": [
        "layout",
        "turnPort"
      ],
      "description": "This function gives a port of a box of height `h` after the turn. Each value of the port turns, also a port with only `x` or only `y`. The start of a side is its top end or its left end. Thus `left` goes to `top` and `right` goes to `bottom` with `along` changed to `1 - along`. `top` goes to `right` and `bottom` goes to `left` with the same `along`.",
      "params": [
        "port",
        "h"
      ],
      "input": {
        "type": "object",
        "properties": {
          "port": {
            "$ref": "#/$defs/Port"
          },
          "h": {
            "type": "number"
          }
        },
        "required": [
          "port",
          "h"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Port"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "turnRegion",
      "path": [
        "layout",
        "turnRegion"
      ],
      "description": "This function gives a region relative to the origin of a box of height `h` after the turn.",
      "params": [
        "region",
        "h"
      ],
      "input": {
        "type": "object",
        "properties": {
          "region": {
            "$ref": "#/$defs/Region"
          },
          "h": {
            "type": "number"
          }
        },
        "required": [
          "region",
          "h"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Region"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "turnResize",
      "path": [
        "layout",
        "turnResize"
      ],
      "description": "This function gives the bounds of a resize after the turn: the bounds of the width and of the height change places.",
      "params": [
        "resize"
      ],
      "input": {
        "type": "object",
        "properties": {
          "resize": {
            "$ref": "#/$defs/Resize"
          }
        },
        "required": [
          "resize"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Resize"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "turnSide",
      "path": [
        "layout",
        "turnSide"
      ],
      "description": "This function gives the side after a turn of 90 degrees clockwise.",
      "params": [
        "side"
      ],
      "input": {
        "type": "object",
        "properties": {
          "side": {
            "$ref": "#/$defs/Side"
          }
        },
        "required": [
          "side"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Side"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "unitFault",
      "path": [
        "layout",
        "unitFault"
      ],
      "description": "This function gives the fault of a unit text, or `undefined` for a good unit.",
      "params": [
        "spec"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "type": "object",
            "properties": {
              "min": {
                "type": "number",
                "description": "The lowest value."
              },
              "max": {
                "type": "number",
                "description": "The highest value. The value `Infinity` tells that the measure has no upper limit."
              },
              "unit": {
                "type": "string"
              }
            },
            "required": [
              "min",
              "max",
              "unit"
            ]
          }
        },
        "required": [
          "spec"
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
      "name": "verdict",
      "path": [
        "layout",
        "verdict"
      ],
      "description": "This function gives the verdict of the candidate `b` against the baseline `a` on one measure, with the family as the unit (`docs/VERDICT.md`).",
      "params": [
        "records",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "records": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/VerdictRecord"
            },
            "x-procedures-codec": "iterable"
          },
          "options": {
            "$ref": "#/$defs/VerdictOptions_R"
          }
        },
        "required": [
          "records",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/VerdictResult"
      },
      "generics": [
        "R"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "walkCells",
      "path": [
        "layout",
        "walkCells"
      ],
      "description": "This function gives the cells of the walk from the start of a search to a cell, in their sequence. A cell with no walk gives an empty list.",
      "params": [
        "search",
        "end"
      ],
      "input": {
        "type": "object",
        "properties": {
          "search": {
            "$ref": "#/$defs/GridSearch"
          },
          "end": {
            "type": "number"
          }
        },
        "required": [
          "search",
          "end"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "number"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "catalogChoices",
      "reason": "input-not-json",
      "detail": "strategies.options.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.values: a type deeper than 64 levels"
    },
    {
      "name": "catalogDefaults",
      "reason": "input-not-json",
      "detail": "entry.options.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.special: a type deeper than 64 levels"
    },
    {
      "name": "catalogOptions",
      "reason": "input-not-json",
      "detail": "schema.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.values: a type deeper than 64 levels"
    },
    {
      "name": "checkCatalog",
      "reason": "input-not-json",
      "detail": "source.strategies.options.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.special: a type deeper than 64 levels"
    },
    {
      "name": "composeFamily",
      "reason": "overlay",
      "detail": "It takes the seeded steps of a family, and each step is a function."
    },
    {
      "name": "createFamilyRegistry",
      "reason": "overlay",
      "detail": "It gives a registry, an object with methods that keeps the families of its host."
    },
    {
      "name": "listOptions",
      "reason": "output-not-json",
      "detail": "declaration.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.special: a type deeper than 64 levels"
    },
    {
      "name": "parseStrategyCatalog",
      "reason": "output-not-json",
      "detail": "catalog.strategies.options.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.special: a type deeper than 64 levels"
    },
    {
      "name": "portfolio",
      "reason": "overlay",
      "detail": "It takes the members of a portfolio, and each member is a function of the engine."
    },
    {
      "name": "writeStrategyCatalog",
      "reason": "input-not-json",
      "detail": "source.strategies.options.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.of.special: a type deeper than 64 levels"
    }
  ],
  "others": {
    "classes": [],
    "values": 67,
    "types": 219
  }
};
