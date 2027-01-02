// The manifest of @mark1russell7/rigor-testkit 0.3.10, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/rigor-testkit",
  "version": "0.3.10",
  "entry": "./behavior",
  "namespace": [
    "testkit",
    "behavior"
  ],
  "$defs": {
    "BehaviorCheckResult_Readonly_Record_string_number": {
      "type": "object",
      "properties": {
        "firstDifference": {
          "$ref": "#/$defs/BehaviorDifference_Readonly_Record_string_number",
          "description": "The first draw where the two functions do not agree. It is absent when they agree on each draw."
        },
        "count": {
          "type": "number",
          "description": "The count of draws."
        },
        "equal": {
          "type": "number",
          "description": "The count of draws where the two functions gave equal values."
        },
        "different": {
          "type": "number",
          "description": "The count of draws where the two functions gave values that are not equal."
        },
        "bothThrew": {
          "type": "number",
          "description": "The count of draws where the two functions threw. These draws are not differences."
        },
        "onlyAThrew": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The index of each draw where only `a` threw, in increasing order."
        },
        "onlyBThrew": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The index of each draw where only `b` threw, in increasing order."
        }
      },
      "required": [
        "count",
        "equal",
        "different",
        "bothThrew",
        "onlyAThrew",
        "onlyBThrew"
      ]
    },
    "BehaviorDifference_Readonly_Record_string_number": {
      "type": "object",
      "properties": {
        "index": {
          "type": "number",
          "description": "The index of the draw."
        },
        "input": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          },
          "description": "The input of the draw, before a function got its copy."
        },
        "a": {
          "$ref": "#/$defs/BehaviorOutcome",
          "description": "The outcome of `a`."
        },
        "b": {
          "$ref": "#/$defs/BehaviorOutcome",
          "description": "The outcome of `b`."
        }
      },
      "required": [
        "index",
        "input",
        "a",
        "b"
      ]
    },
    "BehaviorDigest": {
      "type": "object",
      "properties": {
        "format": {
          "const": "rigor-behavior-digest/1",
          "description": "The format of the digest."
        },
        "family": {
          "type": "string",
          "description": "The name of the input family."
        },
        "seed": {
          "type": "number",
          "description": "The 32-bit seed of the draws, from `seedOf`."
        },
        "design": {
          "enum": [
            "latin",
            "random"
          ],
          "description": "The design of the draws."
        },
        "count": {
          "type": "number",
          "description": "The count of draws."
        },
        "draws": {
          "type": "string",
          "description": "The SHA-256 hash of the stable form of the list of draws. Two digests of different draws have different hashes."
        },
        "outputs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/DrawDigest"
          },
          "description": "The digest of each draw, in the order of the draws."
        }
      },
      "required": [
        "format",
        "count",
        "draws",
        "outputs"
      ]
    },
    "BehaviorFamilyDraws": {
      "type": "object",
      "properties": {
        "family": {
          "$ref": "#/$defs/InputFamily",
          "description": "The input family. Each draw is a point with one value for each dimension, by name."
        },
        "seed": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "number"
            }
          ],
          "description": "The seed of the draws: a number, or a name. The same seed gives the same draws."
        },
        "count": {
          "type": "number",
          "description": "The count of draws. It is an integer from 1."
        },
        "design": {
          "enum": [
            "latin",
            "random"
          ],
          "description": "The design of the unit points. The default is `latin`, so each dimension has one draw in each of `count` strata."
        }
      },
      "required": [
        "family",
        "seed",
        "count"
      ]
    },
    "BehaviorOutcome": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "threw": {
              "const": false
            },
            "value": {}
          },
          "required": [
            "threw"
          ]
        },
        {
          "type": "object",
          "properties": {
            "threw": {
              "const": true
            },
            "error": {}
          },
          "required": [
            "threw"
          ]
        }
      ]
    },
    "DigestComparison": {
      "type": "object",
      "properties": {
        "firstDifference": {
          "$ref": "#/$defs/DigestDifference",
          "description": "The first draw where the two digests do not agree. It is absent when they agree on each draw."
        },
        "count": {
          "type": "number",
          "description": "The count of draws."
        },
        "equal": {
          "type": "number",
          "description": "The count of draws where the two functions gave equal values."
        },
        "different": {
          "type": "number",
          "description": "The count of draws where the two functions gave values that are not equal."
        },
        "bothThrew": {
          "type": "number",
          "description": "The count of draws where the two functions threw. These draws are not differences."
        },
        "onlyAThrew": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The index of each draw where only `a` threw, in increasing order."
        },
        "onlyBThrew": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The index of each draw where only `b` threw, in increasing order."
        }
      },
      "required": [
        "count",
        "equal",
        "different",
        "bothThrew",
        "onlyAThrew",
        "onlyBThrew"
      ]
    },
    "DigestDifference": {
      "type": "object",
      "properties": {
        "index": {
          "type": "number",
          "description": "The index of the draw."
        },
        "a": {
          "$ref": "#/$defs/DrawDigest",
          "description": "The digest of the draw in the first digest."
        },
        "b": {
          "$ref": "#/$defs/DrawDigest",
          "description": "The digest of the draw in the second digest."
        }
      },
      "required": [
        "index",
        "a",
        "b"
      ]
    },
    "Dimension": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The name of the dimension. It is a key of each point."
        },
        "min": {
          "type": "number",
          "description": "The smallest value."
        },
        "max": {
          "type": "number",
          "description": "The largest value. A uniform or log dimension that is not `integer` gets values below `max`."
        },
        "distribution": {
          "$ref": "#/$defs/DistributionSpec",
          "description": "The distribution of the values, cut to the range. Without it, the values are uniform in the range."
        },
        "scale": {
          "enum": [
            "linear",
            "log"
          ],
          "description": "With `log`, the logarithm of the value is uniform. `min` must be above 0. A dimension with a distribution has no scale."
        },
        "integer": {
          "type": "boolean",
          "description": "With `true`, each value is an integer. `min` and `max` must be integers."
        }
      },
      "required": [
        "name",
        "min",
        "max"
      ]
    },
    "DistributionSpec": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "family": {
              "const": "beta"
            },
            "a": {
              "$ref": "#/$defs/Param"
            },
            "b": {
              "$ref": "#/$defs/Param"
            }
          },
          "required": [
            "family",
            "a",
            "b"
          ]
        },
        {
          "type": "object",
          "properties": {
            "family": {
              "const": "lognormal"
            },
            "mu": {
              "$ref": "#/$defs/Param"
            },
            "sigma": {
              "$ref": "#/$defs/Param"
            }
          },
          "required": [
            "family",
            "mu",
            "sigma"
          ]
        },
        {
          "type": "object",
          "properties": {
            "family": {
              "const": "mixture"
            },
            "parts": {
              "type": "array",
              "items": {
                "type": "object",
                "properties": {
                  "weight": {
                    "type": "number"
                  },
                  "part": {
                    "$ref": "#/$defs/DistributionSpec"
                  }
                },
                "required": [
                  "weight",
                  "part"
                ]
              }
            }
          },
          "required": [
            "family",
            "parts"
          ]
        },
        {
          "type": "object",
          "properties": {
            "family": {
              "const": "pareto"
            },
            "scale": {
              "$ref": "#/$defs/Param"
            },
            "shape": {
              "$ref": "#/$defs/Param"
            }
          },
          "required": [
            "family",
            "scale",
            "shape"
          ]
        },
        {
          "type": "object",
          "properties": {
            "family": {
              "const": "recorded"
            },
            "values": {
              "type": "array",
              "items": {
                "type": "number"
              }
            }
          },
          "required": [
            "family",
            "values"
          ]
        },
        {
          "type": "object",
          "properties": {
            "family": {
              "const": "zipf"
            },
            "n": {
              "type": "number"
            },
            "exponent": {
              "$ref": "#/$defs/Param"
            }
          },
          "required": [
            "family",
            "n",
            "exponent"
          ]
        }
      ]
    },
    "DrawDigest": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "output": {
              "type": "string"
            }
          },
          "required": [
            "output"
          ]
        },
        {
          "type": "object",
          "properties": {
            "threw": {
              "type": "string"
            }
          },
          "required": [
            "threw"
          ]
        }
      ]
    },
    "InputFamily": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "dimensions": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Dimension"
          }
        }
      },
      "required": [
        "name",
        "dimensions"
      ]
    },
    "Param": {
      "anyOf": [
        {
          "type": "number"
        },
        {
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
      ]
    }
  },
  "procedures": [
    {
      "name": "behaviorCheck",
      "path": [
        "testkit",
        "behavior",
        "behaviorCheck"
      ],
      "description": "This function applies `a` and `b` to each draw of the same inputs, and compares their outputs. Each function gets its own copy of each input. For one seed and two deterministic functions, the result is always the same.",
      "params": [
        "a",
        "b",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (input: Readonly<Record<string, number>>) => unknown. It reads each parameter as {\"$ref\": \"<name>\"}: input.",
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
                {
                  "type": "object",
                  "properties": {},
                  "additionalProperties": {
                    "type": "number"
                  }
                }
              ],
              "output": {}
            }
          },
          "b": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (input: Readonly<Record<string, number>>) => unknown. It reads each parameter as {\"$ref\": \"<name>\"}: input.",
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
                {
                  "type": "object",
                  "properties": {},
                  "additionalProperties": {
                    "type": "number"
                  }
                }
              ],
              "output": {}
            }
          },
          "options": {
            "type": "object",
            "properties": {
              "family": {
                "$ref": "#/$defs/InputFamily",
                "description": "The input family. Each draw is a point with one value for each dimension, by name."
              },
              "seed": {
                "anyOf": [
                  {
                    "type": "string"
                  },
                  {
                    "type": "number"
                  }
                ],
                "description": "The seed of the draws: a number, or a name. The same seed gives the same draws."
              },
              "count": {
                "type": "number",
                "description": "The count of draws. It is an integer from 1."
              },
              "design": {
                "enum": [
                  "latin",
                  "random"
                ],
                "description": "The design of the unit points. The default is `latin`, so each dimension has one draw in each of `count` strata."
              },
              "equal": {
                "type": "object",
                "description": "This function tells if two outputs are equal. The default compares the text of `behaviorForm` of each output. Use it for a tolerance, or for an output that has no stable form. One call of a pure procedure, as data, for the function (a: unknown, b: unknown) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: a, b.",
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
                    "a",
                    "b"
                  ],
                  "inputs": [
                    {},
                    {}
                  ],
                  "output": {
                    "type": "boolean"
                  }
                }
              },
              "copy": {
                "type": "object",
                "description": "This function gives a copy of an input. Each function gets its own copy, so a change to an input does not go to the other function. The default is `structuredClone`. Give `(input) => input` for no copy. One call of a pure procedure, as data, for the function (input: Readonly<Record<string, number>>) => Readonly<Record<string, number>>. It reads each parameter as {\"$ref\": \"<name>\"}: input.",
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
                    {
                      "type": "object",
                      "properties": {},
                      "additionalProperties": {
                        "type": "number"
                      }
                    }
                  ],
                  "output": {
                    "type": "object",
                    "properties": {},
                    "additionalProperties": {
                      "type": "number"
                    }
                  }
                }
              }
            },
            "required": [
              "family",
              "seed",
              "count"
            ]
          }
        },
        "required": [
          "a",
          "b",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/BehaviorCheckResult_Readonly_Record_string_number"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "behaviorDigest",
      "path": [
        "testkit",
        "behavior",
        "behaviorDigest"
      ],
      "description": "This function applies `fn` to each draw, and gives the digest of each outcome. A value gives the SHA-256 hash of its `behaviorForm`. A thrown value gives its class, for example `RangeError`. The digest also keeps the seed, the family, the design, the count and the hash of the draws.",
      "params": [
        "fn",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "fn": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (input: Readonly<Record<string, number>>) => unknown. It reads each parameter as {\"$ref\": \"<name>\"}: input.",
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
                {
                  "type": "object",
                  "properties": {},
                  "additionalProperties": {
                    "type": "number"
                  }
                }
              ],
              "output": {}
            }
          },
          "options": {
            "type": "object",
            "properties": {
              "family": {
                "$ref": "#/$defs/InputFamily",
                "description": "The input family. Each draw is a point with one value for each dimension, by name."
              },
              "seed": {
                "anyOf": [
                  {
                    "type": "string"
                  },
                  {
                    "type": "number"
                  }
                ],
                "description": "The seed of the draws: a number, or a name. The same seed gives the same draws."
              },
              "count": {
                "type": "number",
                "description": "The count of draws. It is an integer from 1."
              },
              "design": {
                "enum": [
                  "latin",
                  "random"
                ],
                "description": "The design of the unit points. The default is `latin`, so each dimension has one draw in each of `count` strata."
              },
              "copy": {
                "type": "object",
                "description": "This function gives a copy of an input for the function. The default is `structuredClone`. One call of a pure procedure, as data, for the function (input: Readonly<Record<string, number>>) => Readonly<Record<string, number>>. It reads each parameter as {\"$ref\": \"<name>\"}: input.",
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
                    {
                      "type": "object",
                      "properties": {},
                      "additionalProperties": {
                        "type": "number"
                      }
                    }
                  ],
                  "output": {
                    "type": "object",
                    "properties": {},
                    "additionalProperties": {
                      "type": "number"
                    }
                  }
                }
              }
            },
            "required": [
              "family",
              "seed",
              "count"
            ]
          }
        },
        "required": [
          "fn",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/BehaviorDigest"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "behaviorDraws",
      "path": [
        "testkit",
        "behavior",
        "behaviorDraws"
      ],
      "description": "This function gives the inputs of a behavior check, in the order of the draws. A family gives its points, and a list gives a copy of the list. Use it to find the input of a draw from its index, for example after `compareDigests`.",
      "params": [
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "$ref": "#/$defs/BehaviorFamilyDraws"
          }
        },
        "required": [
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          }
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "behaviorForm",
      "path": [
        "testkit",
        "behavior",
        "behaviorForm"
      ],
      "description": "This function gives the stable form of a value: the canonical JSON (RFC 8785) of its tagged form. Two values with the same form are equal for the behavior check. RFC 8785 has no form for some values, so the tagged form uses an object with one key that starts with `$`:",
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
      "name": "compareDigests",
      "path": [
        "testkit",
        "behavior",
        "compareDigests"
      ],
      "description": "This function compares two digests of the same draws, and gives the counts of `behaviorCheck`. Two hashes of outputs are equal when the two outputs have the same `behaviorForm`. Two thrown values count in `bothThrew`, also when their classes are different.",
      "params": [
        "x",
        "y"
      ],
      "input": {
        "type": "object",
        "properties": {
          "x": {
            "$ref": "#/$defs/BehaviorDigest"
          },
          "y": {
            "$ref": "#/$defs/BehaviorDigest"
          }
        },
        "required": [
          "x",
          "y"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/DigestComparison"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [],
  "others": {
    "classes": [],
    "values": 1,
    "types": 13
  }
};
