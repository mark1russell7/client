// The manifest of @mark1russell7/optional 1.12.0, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/optional",
  "version": "1.12.0",
  "entry": ".",
  "namespace": [
    "optional"
  ],
  "$defs": {
    "Err_E": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "err",
          "description": "The mark of a result with an error."
        },
        "error": {
          "description": "The error."
        }
      },
      "required": [
        "tag"
      ]
    },
    "Err_E_F": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "err",
          "description": "The mark of a result with an error."
        },
        "error": {
          "description": "The error."
        }
      },
      "required": [
        "tag",
        "error"
      ]
    },
    "Err_readonly_E_E": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "err",
          "description": "The mark of a result with an error."
        },
        "error": {
          "type": "array",
          "prefixItems": [
            {},
            {}
          ],
          "minItems": 1,
          "description": "The error."
        }
      },
      "required": [
        "tag",
        "error"
      ]
    },
    "Invalid_E": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "invalid",
          "description": "The mark of a validation with errors."
        },
        "errors": {
          "type": "array",
          "prefixItems": [
            {},
            {}
          ],
          "minItems": 1,
          "description": "The errors, in the order of the checks."
        }
      },
      "required": [
        "tag",
        "errors"
      ]
    },
    "None": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "none"
        }
      },
      "required": [
        "tag"
      ]
    },
    "Ok_T": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok",
          "description": "The mark of a result with a value."
        },
        "value": {
          "description": "The value."
        }
      },
      "required": [
        "tag"
      ]
    },
    "Optional_NonNullable_T": {
      "anyOf": [
        {
          "$ref": "#/$defs/None"
        },
        {
          "$ref": "#/$defs/Some_NonNullable_T"
        }
      ]
    },
    "Optional_T": {
      "anyOf": [
        {
          "$ref": "#/$defs/None"
        },
        {
          "$ref": "#/$defs/Some_T"
        }
      ]
    },
    "Result_T_E": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_E"
        },
        {
          "$ref": "#/$defs/Ok_T"
        }
      ]
    },
    "Result_T_readonly_E_E": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_readonly_E_E"
        },
        {
          "$ref": "#/$defs/Ok_T"
        }
      ]
    },
    "Result_U_E_F": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_E_F"
        },
        {
          "$ref": "#/$defs/Ok_T"
        }
      ]
    },
    "Some_NonNullable_T": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "some",
          "description": "The mark of a value that is present."
        },
        "value": {
          "type": [
            "boolean",
            "number",
            "string",
            "array",
            "object"
          ],
          "description": "The value."
        }
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "Some_T": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "some",
          "description": "The mark of a value that is present."
        },
        "value": {
          "description": "The value."
        }
      },
      "required": [
        "tag"
      ]
    },
    "Valid_A": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "valid",
          "description": "The mark of a validation with a value."
        },
        "value": {
          "description": "The value."
        }
      },
      "required": [
        "tag"
      ]
    },
    "Valid_readonly_T": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "valid",
          "description": "The mark of a validation with a value."
        },
        "value": {
          "type": "array",
          "items": {},
          "description": "The value."
        }
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "Validation_A_E": {
      "anyOf": [
        {
          "$ref": "#/$defs/Invalid_E"
        },
        {
          "$ref": "#/$defs/Valid_A"
        }
      ]
    },
    "Validation_readonly_T_E": {
      "anyOf": [
        {
          "$ref": "#/$defs/Invalid_E"
        },
        {
          "$ref": "#/$defs/Valid_readonly_T"
        }
      ]
    }
  },
  "procedures": [
    {
      "name": "collectResults",
      "path": [
        "optional",
        "collectResults"
      ],
      "description": "This function gives the values of a list of results. When one result or more is an error, it gives all errors in the order of the list.",
      "params": [
        "results"
      ],
      "input": {
        "type": "object",
        "properties": {
          "results": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Result_T_E"
            },
            "x-procedures-codec": "iterable"
          }
        },
        "required": [
          "results"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Validation_readonly_T_E"
      },
      "generics": [
        "T",
        "E"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "err",
      "path": [
        "optional",
        "err"
      ],
      "description": "This function wraps the error of a step that failed.",
      "params": [
        "error"
      ],
      "input": {
        "type": "object",
        "properties": {
          "error": {}
        },
        "required": [
          "error"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Err_E"
      },
      "generics": [
        "E"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "filter",
      "path": [
        "optional",
        "filter"
      ],
      "description": "This function keeps a present value when `p` gives `true` for it. Otherwise, the result is absent. A type guard `p` narrows the type of the value.",
      "params": [
        "o",
        "p"
      ],
      "input": {
        "type": "object",
        "properties": {
          "o": {
            "$ref": "#/$defs/Optional_T"
          },
          "p": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (v: T) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: v.",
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
                "v"
              ],
              "inputs": [
                {}
              ],
              "output": {
                "type": "boolean"
              }
            }
          }
        },
        "required": [
          "o",
          "p"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Optional_T"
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
      "name": "flatMap",
      "path": [
        "optional",
        "flatMap"
      ],
      "description": "This function applies `f`, which gives an optional, to a present value. An absent value stays absent.",
      "params": [
        "o",
        "f"
      ],
      "input": {
        "type": "object",
        "properties": {
          "o": {
            "$ref": "#/$defs/Optional_T"
          },
          "f": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (v: T) => Optional<U>. It reads each parameter as {\"$ref\": \"<name>\"}: v.",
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
                "v"
              ],
              "inputs": [
                {}
              ],
              "output": {
                "$ref": "#/$defs/Optional_T"
              }
            }
          }
        },
        "required": [
          "o",
          "f"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Optional_T"
      },
      "generics": [
        "T",
        "U"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "flatMapResult",
      "path": [
        "optional",
        "flatMapResult"
      ],
      "description": "This function applies `f`, which gives a result, to a value. An error stays the same.",
      "params": [
        "r",
        "f"
      ],
      "input": {
        "type": "object",
        "properties": {
          "r": {
            "$ref": "#/$defs/Result_T_E"
          },
          "f": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (v: T) => Result<U, F>. It reads each parameter as {\"$ref\": \"<name>\"}: v.",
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
                "v"
              ],
              "inputs": [
                {}
              ],
              "output": {
                "$ref": "#/$defs/Result_T_E"
              }
            }
          }
        },
        "required": [
          "r",
          "f"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_U_E_F"
      },
      "generics": [
        "T",
        "U",
        "E",
        "F"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "fromNullable",
      "path": [
        "optional",
        "fromNullable"
      ],
      "description": "This function wraps a value, and gives `none` for `null` and `undefined`.",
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
        "$ref": "#/$defs/Optional_NonNullable_T"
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
      "name": "fromOptional",
      "path": [
        "optional",
        "fromOptional"
      ],
      "description": "This function changes an optional into a result: a present value becomes `ok`, and `none` becomes `err(error)`.",
      "params": [
        "o",
        "error"
      ],
      "input": {
        "type": "object",
        "properties": {
          "o": {
            "$ref": "#/$defs/Optional_T"
          },
          "error": {}
        },
        "required": [
          "o",
          "error"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_T_E"
      },
      "generics": [
        "T",
        "E"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "fromResult",
      "path": [
        "optional",
        "fromResult"
      ],
      "description": "This function changes a result into a validation: a value becomes `valid`, and an error becomes `invalid`.",
      "params": [
        "r"
      ],
      "input": {
        "type": "object",
        "properties": {
          "r": {
            "$ref": "#/$defs/Result_T_E"
          }
        },
        "required": [
          "r"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Validation_A_E"
      },
      "generics": [
        "T",
        "E"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "fromSentinel",
      "path": [
        "optional",
        "fromSentinel"
      ],
      "description": "This function changes a value of the sentinel form into an optional. In the sentinel form, the value `sentinel` means \"absent\", for example a symbol `NotFound`.",
      "params": [
        "value",
        "sentinel"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {},
          "sentinel": {}
        },
        "required": [
          "value",
          "sentinel"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Optional_T"
      },
      "generics": [
        "T",
        "S"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "getOkOr",
      "path": [
        "optional",
        "getOkOr"
      ],
      "description": "This function gives the value, or `fallback` for an error.",
      "params": [
        "r",
        "fallback"
      ],
      "input": {
        "type": "object",
        "properties": {
          "r": {
            "$ref": "#/$defs/Result_T_E"
          },
          "fallback": {}
        },
        "required": [
          "r",
          "fallback"
        ],
        "additionalProperties": false
      },
      "output": {},
      "generics": [
        "T",
        "U",
        "E"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "getOr",
      "path": [
        "optional",
        "getOr"
      ],
      "description": "This function gives the present value, or `fallback`.",
      "params": [
        "o",
        "fallback"
      ],
      "input": {
        "type": "object",
        "properties": {
          "o": {
            "$ref": "#/$defs/Optional_T"
          },
          "fallback": {}
        },
        "required": [
          "o",
          "fallback"
        ],
        "additionalProperties": false
      },
      "output": {},
      "generics": [
        "T",
        "U"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "invalid",
      "path": [
        "optional",
        "invalid"
      ],
      "description": "This function wraps the errors of a check. There is one error or more.",
      "params": [],
      "rest": "errors",
      "input": {
        "type": "object",
        "properties": {
          "errors": {
            "type": "array",
            "prefixItems": [
              {},
              {}
            ],
            "minItems": 1
          }
        },
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Invalid_E"
      },
      "generics": [
        "E"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "isErr",
      "path": [
        "optional",
        "isErr"
      ],
      "description": "This function tells if a result is an error.",
      "params": [
        "r"
      ],
      "input": {
        "type": "object",
        "properties": {
          "r": {
            "$ref": "#/$defs/Result_T_E"
          }
        },
        "required": [
          "r"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "boolean"
      },
      "generics": [
        "T",
        "E"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "isNone",
      "path": [
        "optional",
        "isNone"
      ],
      "description": "This function tells if an optional is absent.",
      "params": [
        "o"
      ],
      "input": {
        "type": "object",
        "properties": {
          "o": {
            "$ref": "#/$defs/Optional_T"
          }
        },
        "required": [
          "o"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "boolean"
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
      "name": "isOk",
      "path": [
        "optional",
        "isOk"
      ],
      "description": "This function tells if a result is a value.",
      "params": [
        "r"
      ],
      "input": {
        "type": "object",
        "properties": {
          "r": {
            "$ref": "#/$defs/Result_T_E"
          }
        },
        "required": [
          "r"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "boolean"
      },
      "generics": [
        "T",
        "E"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "isSome",
      "path": [
        "optional",
        "isSome"
      ],
      "description": "This function tells if an optional is present.",
      "params": [
        "o"
      ],
      "input": {
        "type": "object",
        "properties": {
          "o": {
            "$ref": "#/$defs/Optional_T"
          }
        },
        "required": [
          "o"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "boolean"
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
      "name": "isValid",
      "path": [
        "optional",
        "isValid"
      ],
      "description": "This function tells if a validation is a value.",
      "params": [
        "v"
      ],
      "input": {
        "type": "object",
        "properties": {
          "v": {
            "$ref": "#/$defs/Validation_A_E"
          }
        },
        "required": [
          "v"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "boolean"
      },
      "generics": [
        "T",
        "E"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "joinOptionals",
      "path": [
        "optional",
        "joinOptionals"
      ],
      "description": "This function joins two optionals. Two present values become the present value of `join`. With one present value, the result is that optional. With no present value, the result is `none`.",
      "params": [
        "a",
        "b",
        "join"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/Optional_T"
          },
          "b": {
            "$ref": "#/$defs/Optional_T"
          },
          "join": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (x: T, y: T) => T. It reads each parameter as {\"$ref\": \"<name>\"}: x, y.",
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
                "x",
                "y"
              ],
              "inputs": [
                {},
                {}
              ],
              "output": {}
            }
          }
        },
        "required": [
          "a",
          "b",
          "join"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Optional_T"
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
      "name": "joinValidations",
      "path": [
        "optional",
        "joinValidations"
      ],
      "description": "This function joins two validations. Two values become the value of `join`. Otherwise, the result has the errors of `a` and then the errors of `b`.",
      "params": [
        "a",
        "b",
        "join"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/Validation_A_E"
          },
          "b": {
            "$ref": "#/$defs/Validation_A_E"
          },
          "join": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (x: A, y: B) => C. It reads each parameter as {\"$ref\": \"<name>\"}: x, y.",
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
                "x",
                "y"
              ],
              "inputs": [
                {},
                {}
              ],
              "output": {}
            }
          }
        },
        "required": [
          "a",
          "b",
          "join"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Validation_A_E"
      },
      "generics": [
        "A",
        "B",
        "C",
        "E",
        "F"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "map",
      "path": [
        "optional",
        "map"
      ],
      "description": "This function applies `f` to a present value. An absent value stays absent.",
      "params": [
        "o",
        "f"
      ],
      "input": {
        "type": "object",
        "properties": {
          "o": {
            "$ref": "#/$defs/Optional_T"
          },
          "f": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (v: T) => U. It reads each parameter as {\"$ref\": \"<name>\"}: v.",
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
                "v"
              ],
              "inputs": [
                {}
              ],
              "output": {}
            }
          }
        },
        "required": [
          "o",
          "f"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Optional_T"
      },
      "generics": [
        "T",
        "U"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "mapErr",
      "path": [
        "optional",
        "mapErr"
      ],
      "description": "This function applies `f` to an error. A value stays the same.",
      "params": [
        "r",
        "f"
      ],
      "input": {
        "type": "object",
        "properties": {
          "r": {
            "$ref": "#/$defs/Result_T_E"
          },
          "f": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (e: E) => F. It reads each parameter as {\"$ref\": \"<name>\"}: e.",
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
                "e"
              ],
              "inputs": [
                {}
              ],
              "output": {}
            }
          }
        },
        "required": [
          "r",
          "f"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_T_E"
      },
      "generics": [
        "T",
        "E",
        "F"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "mapResult",
      "path": [
        "optional",
        "mapResult"
      ],
      "description": "This function applies `f` to a value. An error stays the same.",
      "params": [
        "r",
        "f"
      ],
      "input": {
        "type": "object",
        "properties": {
          "r": {
            "$ref": "#/$defs/Result_T_E"
          },
          "f": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (v: T) => U. It reads each parameter as {\"$ref\": \"<name>\"}: v.",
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
                "v"
              ],
              "inputs": [
                {}
              ],
              "output": {}
            }
          }
        },
        "required": [
          "r",
          "f"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_T_E"
      },
      "generics": [
        "T",
        "U",
        "E"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "mapValidation",
      "path": [
        "optional",
        "mapValidation"
      ],
      "description": "This function applies `f` to a value. The errors stay the same.",
      "params": [
        "v",
        "f"
      ],
      "input": {
        "type": "object",
        "properties": {
          "v": {
            "$ref": "#/$defs/Validation_A_E"
          },
          "f": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (value: T) => U. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
                "value"
              ],
              "inputs": [
                {}
              ],
              "output": {}
            }
          }
        },
        "required": [
          "v",
          "f"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Validation_A_E"
      },
      "generics": [
        "T",
        "U",
        "E"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "ok",
      "path": [
        "optional",
        "ok"
      ],
      "description": "This function wraps a value of a step that succeeded.",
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
        "$ref": "#/$defs/Ok_T"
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
      "name": "some",
      "path": [
        "optional",
        "some"
      ],
      "description": "This function wraps a present value.",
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
        "$ref": "#/$defs/Some_T"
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
      "name": "toOptional",
      "path": [
        "optional",
        "toOptional"
      ],
      "description": "This function changes a result into an optional: a value becomes `some`, and an error becomes `none`.",
      "params": [
        "r"
      ],
      "input": {
        "type": "object",
        "properties": {
          "r": {
            "$ref": "#/$defs/Result_T_E"
          }
        },
        "required": [
          "r"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Optional_T"
      },
      "generics": [
        "T",
        "E"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "toResult",
      "path": [
        "optional",
        "toResult"
      ],
      "description": "This function changes a validation into a result, and keeps all errors.",
      "params": [
        "v"
      ],
      "input": {
        "type": "object",
        "properties": {
          "v": {
            "$ref": "#/$defs/Validation_A_E"
          }
        },
        "required": [
          "v"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_T_readonly_E_E"
      },
      "generics": [
        "T",
        "E"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "toSentinel",
      "path": [
        "optional",
        "toSentinel"
      ],
      "description": "This function changes an optional into the sentinel form: an absent value becomes `sentinel`.",
      "params": [
        "o",
        "sentinel"
      ],
      "input": {
        "type": "object",
        "properties": {
          "o": {
            "$ref": "#/$defs/Optional_T"
          },
          "sentinel": {}
        },
        "required": [
          "o",
          "sentinel"
        ],
        "additionalProperties": false
      },
      "output": {},
      "generics": [
        "T",
        "S"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "tryCatch",
      "path": [
        "optional",
        "tryCatch"
      ],
      "description": "This function starts `f`, and gives its value as `ok`. When `f` throws, the result is `err` of the thrown value, or of `onError` of the thrown value.",
      "params": [
        "f"
      ],
      "input": {
        "type": "object",
        "properties": {
          "f": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function () => T.",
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
          }
        },
        "required": [
          "f"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_T_E"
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
      "name": "unwrap",
      "path": [
        "optional",
        "unwrap"
      ],
      "description": "This function gives the present value, or `undefined`.",
      "params": [
        "o"
      ],
      "input": {
        "type": "object",
        "properties": {
          "o": {
            "$ref": "#/$defs/Optional_T"
          }
        },
        "required": [
          "o"
        ],
        "additionalProperties": false
      },
      "output": {},
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "valid",
      "path": [
        "optional",
        "valid"
      ],
      "description": "This function wraps the value of a check that found no error.",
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
        "$ref": "#/$defs/Valid_A"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "tryCatchAsync",
      "reason": "overload",
      "detail": "2 signatures"
    }
  ],
  "others": {
    "classes": [],
    "values": 1,
    "types": 9
  }
};
