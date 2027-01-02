// The manifest of @mark1russell7/optional 1.12.0, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/optional",
  "version": "1.12.0",
  "entry": "./read",
  "namespace": [
    "optional",
    "read"
  ],
  "$defs": {
    "DecodeError": {
      "type": "object",
      "properties": {
        "path": {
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
          "description": "The path of the bad field. An empty path is the root value."
        },
        "expected": {
          "type": "string",
          "description": "The expected value, for example `text` or `record`."
        },
        "found": {
          "$ref": "#/$defs/ValueKind",
          "description": "The kind of the found value."
        }
      },
      "required": [
        "path",
        "expected",
        "found"
      ]
    },
    "DecodedFields_S": {
      "type": "object",
      "properties": {},
      "additionalProperties": {}
    },
    "Err_DecodeError": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "err",
          "description": "The mark of a result with an error."
        },
        "error": {
          "$ref": "#/$defs/DecodeError",
          "description": "The error."
        }
      },
      "required": [
        "tag",
        "error"
      ]
    },
    "Err_readonly_DecodeError": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "err",
          "description": "The mark of a result with an error."
        },
        "error": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/DecodeError"
          },
          "description": "The error."
        }
      },
      "required": [
        "tag",
        "error"
      ]
    },
    "FieldsOptions": {
      "type": "object",
      "properties": {
        "unknown": {
          "enum": [
            "ignore",
            "refuse"
          ],
          "description": "The action for an own field that `shape` does not name. With `\"ignore\"`, the default, the decoder drops the field. With `\"refuse\"`, the field gives an error, so a misspelled key of a file does not go unseen."
        }
      }
    },
    "IntegerRange": {
      "type": "object",
      "properties": {
        "least": {
          "type": "number",
          "description": "The smallest number of the range."
        },
        "most": {
          "type": "number",
          "description": "The largest number of the range."
        }
      }
    },
    "JsonOptions": {
      "type": "object",
      "properties": {
        "maxDepth": {
          "type": "number",
          "description": "The most levels of lists and records. The default is `DEFAULT_JSON_DEPTH`. A deeper value gives an error at the first list or record below the limit. The limit also stops a value with a cycle."
        }
      }
    },
    "JsonValue": {
      "anyOf": [
        {
          "type": "boolean"
        },
        {
          "type": "null"
        },
        {
          "type": "string"
        },
        {
          "type": "number"
        },
        {
          "type": "array",
          "items": {
            "$ref": "#/$defs/JsonValue"
          }
        },
        {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/JsonValue"
          }
        }
      ]
    },
    "NumberRange": {
      "type": "object",
      "properties": {
        "above": {
          "type": "number",
          "description": "The limit below the range: each number of the range is more than `above`."
        },
        "below": {
          "type": "number",
          "description": "The limit above the range: each number of the range is less than `below`."
        },
        "least": {
          "type": "number",
          "description": "The smallest number of the range."
        },
        "most": {
          "type": "number",
          "description": "The largest number of the range."
        }
      }
    },
    "Ok_DecodedFields_S": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok",
          "description": "The mark of a result with a value."
        },
        "value": {
          "$ref": "#/$defs/DecodedFields_S",
          "description": "The value."
        }
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "Ok_JsonValue": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok",
          "description": "The mark of a result with a value."
        },
        "value": {
          "$ref": "#/$defs/JsonValue",
          "description": "The value."
        }
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "Ok_Present_DecodedFields_S": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok",
          "description": "The mark of a result with a value."
        },
        "value": {
          "$ref": "#/$defs/Present_DecodedFields_S",
          "description": "The value."
        }
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "Ok_Readonly_Record_string_unknown": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok",
          "description": "The mark of a result with a value."
        },
        "value": {
          "type": "object",
          "properties": {},
          "additionalProperties": {},
          "description": "The value."
        }
      },
      "required": [
        "tag",
        "value"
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
    "Ok_T_4": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok",
          "description": "The mark of a result with a value."
        },
        "value": {
          "type": "string",
          "description": "The value."
        }
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "Ok_T_null": {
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
        "tag",
        "value"
      ]
    },
    "Ok_boolean": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok",
          "description": "The mark of a result with a value."
        },
        "value": {
          "type": "boolean",
          "description": "The value."
        }
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "Ok_number": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok",
          "description": "The mark of a result with a value."
        },
        "value": {
          "type": "number",
          "description": "The value."
        }
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "Ok_readonly_T": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok",
          "description": "The mark of a result with a value."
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
    "Present_DecodedFields_S": {
      "type": "object",
      "properties": {}
    },
    "Result_DecodedFields_S_DecodeError": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_DecodeError"
        },
        {
          "$ref": "#/$defs/Ok_DecodedFields_S"
        }
      ]
    },
    "Result_DecodedFields_S_readonly_DecodeError": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_readonly_DecodeError"
        },
        {
          "$ref": "#/$defs/Ok_DecodedFields_S"
        }
      ]
    },
    "Result_JsonValue_DecodeError": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_DecodeError"
        },
        {
          "$ref": "#/$defs/Ok_JsonValue"
        }
      ]
    },
    "Result_Present_DecodedFields_S_DecodeError": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_DecodeError"
        },
        {
          "$ref": "#/$defs/Ok_Present_DecodedFields_S"
        }
      ]
    },
    "Result_Readonly_Record_string_unknown_DecodeError": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_DecodeError"
        },
        {
          "$ref": "#/$defs/Ok_Readonly_Record_string_unknown"
        }
      ]
    },
    "Result_T_DecodeError": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_DecodeError"
        },
        {
          "$ref": "#/$defs/Ok_T"
        }
      ]
    },
    "Result_T_DecodeError_4": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_DecodeError"
        },
        {
          "$ref": "#/$defs/Ok_T_4"
        }
      ]
    },
    "Result_T_null_DecodeError": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_DecodeError"
        },
        {
          "$ref": "#/$defs/Ok_T_null"
        }
      ]
    },
    "Result_boolean_DecodeError": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_DecodeError"
        },
        {
          "$ref": "#/$defs/Ok_boolean"
        }
      ]
    },
    "Result_number_DecodeError": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_DecodeError"
        },
        {
          "$ref": "#/$defs/Ok_number"
        }
      ]
    },
    "Result_readonly_T_DecodeError": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_DecodeError"
        },
        {
          "$ref": "#/$defs/Ok_readonly_T"
        }
      ]
    },
    "ValueKind": {
      "enum": [
        "array",
        "bigint",
        "boolean",
        "function",
        "null",
        "number",
        "object",
        "string",
        "symbol",
        "undefined"
      ]
    }
  },
  "procedures": [
    {
      "name": "arrayOf",
      "path": [
        "optional",
        "read",
        "arrayOf"
      ],
      "description": "This function gives the items of the array of an own field of a record (`readArray`), or `undefined`.",
      "params": [
        "value",
        "key",
        "item"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {},
          "key": {
            "type": "string"
          },
          "item": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function Reader<T>. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
              "output": {},
              "undefinedForNull": true
            }
          }
        },
        "required": [
          "value",
          "key",
          "item"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "array",
            "items": {}
          },
          {
            "type": "null"
          }
        ]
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
      "name": "booleanOf",
      "path": [
        "optional",
        "read",
        "booleanOf"
      ],
      "description": "This function gives the boolean of an own field of a record (`readBoolean`), or `undefined`.",
      "params": [
        "value",
        "key"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {},
          "key": {
            "type": "string"
          }
        },
        "required": [
          "value",
          "key"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "boolean"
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
      "name": "checkFields",
      "path": [
        "optional",
        "read",
        "checkFields"
      ],
      "description": "This function makes a check of a record that gives one error for each bad field. Use it for a form or for a file that a person corrects. The errors are in the order of the keys of `shape`. With the option `unknown: \"refuse\"`, each other own field gives an error after them. A field with more than one fault gives the first error of its decoder. The procedure calls the function that it gives with the inputs value, and gives the result.",
      "params": [
        "shape",
        "options"
      ],
      "secondCall": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "shape": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "object",
              "description": "One call of a pure procedure, as data, for the function Decoder<unknown>. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
                "output": {
                  "$ref": "#/$defs/Result_T_DecodeError"
                }
              }
            }
          },
          "options": {
            "$ref": "#/$defs/FieldsOptions"
          },
          "value": {}
        },
        "required": [
          "shape",
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_DecodedFields_S_readonly_DecodeError"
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
      "name": "decodeAbsentOr",
      "path": [
        "optional",
        "read",
        "decodeAbsentOr"
      ],
      "description": "This function makes a decoder of a field that can be absent. Only `undefined` is absent and gives `undefined`. The value `null` goes to `decoder`, which can refuse it. Thus an absent field has one form. `decodeOptional` also reads `null` as absent. The procedure calls the function that it gives with the inputs value, and gives the result.",
      "params": [
        "decoder"
      ],
      "secondCall": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "decoder": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function Decoder<T>. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
              "output": {
                "$ref": "#/$defs/Result_T_DecodeError"
              }
            }
          },
          "value": {}
        },
        "required": [
          "decoder",
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_T_DecodeError"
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
      "name": "decodeArray",
      "path": [
        "optional",
        "read",
        "decodeArray"
      ],
      "description": "This function makes a decoder of an array. Each item goes to `item`. The first bad item gives the error, with its index in the path. The procedure calls the function that it gives with the inputs value, and gives the result.",
      "params": [
        "item"
      ],
      "secondCall": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "item": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function Decoder<T>. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
              "output": {
                "$ref": "#/$defs/Result_T_DecodeError"
              }
            }
          },
          "value": {}
        },
        "required": [
          "item",
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_readonly_T_DecodeError"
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
      "name": "decodeBoolean",
      "path": [
        "optional",
        "read",
        "decodeBoolean"
      ],
      "description": "This decoder gives a boolean (`readBoolean`).",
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
        "$ref": "#/$defs/Result_boolean_DecodeError"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "decodeError",
      "path": [
        "optional",
        "read",
        "decodeError"
      ],
      "description": "This function makes the error of a bad field: its path, the expected value and the kind of the found value. The error does not hold the value. A decoder that examines a rule between fields gives its error with this function.",
      "params": [
        "path",
        "expected",
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "path": {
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
            }
          },
          "expected": {
            "type": "string"
          },
          "value": {}
        },
        "required": [
          "path",
          "expected",
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/DecodeError"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "decodeFields",
      "path": [
        "optional",
        "read",
        "decodeFields"
      ],
      "description": "This function makes a decoder of a record. Each key of `shape` reads its own field with its decoder, in the order of the keys of `shape`. The first bad field gives the error, with its key in the path. The decoder ignores the other fields. With the option `unknown: \"refuse\"`, the first other own field gives an error after the fields of `shape`. The expected value of that error names the keys of `shape`. The procedure calls the function that it gives with the inputs value, and gives the result.",
      "params": [
        "shape",
        "options"
      ],
      "secondCall": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "shape": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "object",
              "description": "One call of a pure procedure, as data, for the function Decoder<unknown>. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
                "output": {
                  "$ref": "#/$defs/Result_T_DecodeError"
                }
              }
            }
          },
          "options": {
            "$ref": "#/$defs/FieldsOptions"
          },
          "value": {}
        },
        "required": [
          "shape",
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_DecodedFields_S_DecodeError"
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
      "name": "decodeHttpTime",
      "path": [
        "optional",
        "read",
        "decodeHttpTime"
      ],
      "description": "This decoder gives the time of a date of HTTP or of mail (`readHttpTime`).",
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
        "$ref": "#/$defs/Result_number_DecodeError"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "decodeInteger",
      "path": [
        "optional",
        "read",
        "decodeInteger"
      ],
      "description": "This function makes a decoder of an integer in a range, for example `decodeInteger({ least: 0 })` for a count. An integer outside the range of `Number.isSafeInteger` gives an error, because such a number is not exact. The expected name gives the range, for example `an integer from 1 to 9`. A range with no integer, and a limit that is not a safe integer, throw a `RangeError` when the decoder is made. The limits `above` and `below` of `NumberRange` do too. The procedure calls the function that it gives with the inputs value, and gives the result.",
      "params": [
        "range"
      ],
      "secondCall": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "range": {
            "$ref": "#/$defs/IntegerRange"
          },
          "value": {}
        },
        "required": [
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_number_DecodeError"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "decodeJson",
      "path": [
        "optional",
        "read",
        "decodeJson"
      ],
      "description": "This decoder gives a JSON value of `DEFAULT_JSON_DEPTH` levels or less (`jsonDecoder`).",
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
        "$ref": "#/$defs/Result_JsonValue_DecodeError"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "decodeNullable",
      "path": [
        "optional",
        "read",
        "decodeNullable"
      ],
      "description": "This function makes a decoder that also gives `null` for `null`. Each other value goes to `decoder`, also `undefined`. The procedure calls the function that it gives with the inputs value, and gives the result.",
      "params": [
        "decoder"
      ],
      "secondCall": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "decoder": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function Decoder<T>. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
              "output": {
                "$ref": "#/$defs/Result_T_DecodeError"
              }
            }
          },
          "value": {}
        },
        "required": [
          "decoder",
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_T_null_DecodeError"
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
      "name": "decodeNumber",
      "path": [
        "optional",
        "read",
        "decodeNumber"
      ],
      "description": "This decoder gives a finite number (`readNumber`).",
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
        "$ref": "#/$defs/Result_number_DecodeError"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "decodeNumberIn",
      "path": [
        "optional",
        "read",
        "decodeNumberIn"
      ],
      "description": "This function makes a decoder of a finite number in a range, for example `decodeNumberIn({ above: 0 })` for a price. The expected name gives the range, for example `a number of 0 or more and less than 1`. A range with no number throws a `RangeError` when the decoder is made. A limit that is not a finite number does too, and so do two limits for one side. The procedure calls the function that it gives with the inputs value, and gives the result.",
      "params": [
        "range"
      ],
      "secondCall": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "range": {
            "$ref": "#/$defs/NumberRange"
          },
          "value": {}
        },
        "required": [
          "range",
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_number_DecodeError"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "decodeOneOf",
      "path": [
        "optional",
        "read",
        "decodeOneOf"
      ],
      "description": "This function makes a decoder of a text that is one of `values`, for example the ids of a table. The comparison is exact: it does not trim the text and it does not change the case. Another value gives an error with the name `expected`. The procedure calls the function that it gives with the inputs value, and gives the result.",
      "params": [
        "values",
        "expected"
      ],
      "secondCall": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "values": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "expected": {
            "type": "string"
          },
          "value": {}
        },
        "required": [
          "values",
          "expected",
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_T_DecodeError_4"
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
      "name": "decodeOptional",
      "path": [
        "optional",
        "read",
        "decodeOptional"
      ],
      "description": "This function makes a decoder that gives `undefined` for an absent value: `undefined` or `null`. Other values go to `decoder`. The procedure calls the function that it gives with the inputs value, and gives the result.",
      "params": [
        "decoder"
      ],
      "secondCall": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "decoder": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function Decoder<T>. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
              "output": {
                "$ref": "#/$defs/Result_T_DecodeError"
              }
            }
          },
          "value": {}
        },
        "required": [
          "decoder",
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_T_DecodeError"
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
      "name": "decodePattern",
      "path": [
        "optional",
        "read",
        "decodePattern"
      ],
      "description": "This function makes a decoder of a text that agrees with `pattern`. The pattern has the form of the keyword `pattern` of JSON Schema: a regular expression of ECMA-262 with the flag `u`. As in JSON Schema, the pattern is not anchored: use `^` and `$` to examine the full text. The decoder does not change the text. A bad pattern throws a `SyntaxError` when the decoder is made, not when it decodes. The procedure calls the function that it gives with the inputs value, and gives the result.",
      "params": [
        "pattern",
        "expected"
      ],
      "secondCall": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "pattern": {
            "type": "string"
          },
          "expected": {
            "type": "string"
          },
          "value": {}
        },
        "required": [
          "pattern",
          "expected",
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_T_DecodeError_4"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "decodePresentFields",
      "path": [
        "optional",
        "read",
        "decodePresentFields"
      ],
      "description": "This function makes a decoder of a record, as `decodeFields` does, and leaves out each field that its decoder gives as `undefined`. With `decodeAbsentOr` or `decodeOptional`, an absent field thus has no key in the record, and an optional key in the type. The record of a JSON value is then a JSON value too. The procedure calls the function that it gives with the inputs value, and gives the result.",
      "params": [
        "shape",
        "options"
      ],
      "secondCall": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "shape": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "object",
              "description": "One call of a pure procedure, as data, for the function Decoder<unknown>. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
                "output": {
                  "$ref": "#/$defs/Result_T_DecodeError"
                }
              }
            }
          },
          "options": {
            "$ref": "#/$defs/FieldsOptions"
          },
          "value": {}
        },
        "required": [
          "shape",
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_Present_DecodedFields_S_DecodeError"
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
      "name": "decodeRecord",
      "path": [
        "optional",
        "read",
        "decodeRecord"
      ],
      "description": "This decoder gives a record (`readRecord`). It does not examine the fields.",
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
        "$ref": "#/$defs/Result_Readonly_Record_string_unknown_DecodeError"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "decodeString",
      "path": [
        "optional",
        "read",
        "decodeString"
      ],
      "description": "This decoder gives a string with no change (`readString`), also an empty string and the spaces at its two ends.",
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
        "$ref": "#/$defs/Result_T_DecodeError_4"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "decodeText",
      "path": [
        "optional",
        "read",
        "decodeText"
      ],
      "description": "This decoder gives a text with no space at its two ends (`readText`). It refuses a blank text.",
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
        "$ref": "#/$defs/Result_T_DecodeError_4"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "decodeTime",
      "path": [
        "optional",
        "read",
        "decodeTime"
      ],
      "description": "This decoder gives the time of an ISO 8601 text (`readTime`).",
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
        "$ref": "#/$defs/Result_number_DecodeError"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "decodeUniqueList",
      "path": [
        "optional",
        "read",
        "decodeUniqueList"
      ],
      "description": "This function makes a decoder of a list with one item or more, and no two items with the same key. Each item goes to `item`, and `keyOf` gives the key of a decoded item. An empty list gives an error with the name `expected`. The second item with a key gives an error with its index in the path. The procedure calls the function that it gives with the inputs value, and gives the result.",
      "params": [
        "item",
        "expected",
        "keyOf"
      ],
      "secondCall": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "item": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function Decoder<T>. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
              "output": {
                "$ref": "#/$defs/Result_T_DecodeError"
              }
            }
          },
          "expected": {
            "type": "string"
          },
          "keyOf": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (item: T) => string | number. It reads each parameter as {\"$ref\": \"<name>\"}: item.",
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
                "item"
              ],
              "inputs": [
                {}
              ],
              "output": {
                "anyOf": [
                  {
                    "type": "string"
                  },
                  {
                    "type": "number"
                  }
                ]
              }
            }
          },
          "value": {}
        },
        "required": [
          "item",
          "expected",
          "keyOf",
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_readonly_T_DecodeError"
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
      "name": "decoderOf",
      "path": [
        "optional",
        "read",
        "decoderOf"
      ],
      "description": "This function makes a decoder from a reader. A value that the reader does not read gives an error with the name `expected`. The procedure calls the function that it gives with the inputs value, and gives the result.",
      "params": [
        "reader",
        "expected"
      ],
      "secondCall": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "reader": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function Reader<T>. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
              "output": {},
              "undefinedForNull": true
            }
          },
          "expected": {
            "type": "string"
          },
          "value": {}
        },
        "required": [
          "reader",
          "expected",
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_T_DecodeError"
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
      "name": "fieldOf",
      "path": [
        "optional",
        "read",
        "fieldOf"
      ],
      "description": "This function gives the value of an own field of a record. A value that is not a record gives `undefined`. A field of the prototype, for example `constructor` or `__proto__`, also gives `undefined`.",
      "params": [
        "value",
        "key"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {},
          "key": {
            "type": "string"
          }
        },
        "required": [
          "value",
          "key"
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
      "name": "formatPointer",
      "path": [
        "optional",
        "read",
        "formatPointer"
      ],
      "description": "This function gives the JSON Pointer of a path (RFC 6901). It escapes `~` as `~0` and `/` as `~1` in each key, and it writes an index as its digits. An empty path gives the empty pointer. `parsePointer` reads the text back to the keys.",
      "params": [
        "path"
      ],
      "input": {
        "type": "object",
        "properties": {
          "path": {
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
            }
          }
        },
        "required": [
          "path"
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
      "name": "httpTimeOf",
      "path": [
        "optional",
        "read",
        "httpTimeOf"
      ],
      "description": "This function gives the time of the HTTP or mail date of an own field of a record (`readHttpTime`), or `undefined`.",
      "params": [
        "value",
        "key"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {},
          "key": {
            "type": "string"
          }
        },
        "required": [
          "value",
          "key"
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
      "name": "isPlainObject",
      "path": [
        "optional",
        "read",
        "isPlainObject"
      ],
      "description": "This function tells if a value is a plain object: a record whose prototype is `Object.prototype` or `null`. An object literal, a value of `JSON.parse` and `Object.create(null)` are plain objects. An array, a class instance, a `Date` and a `Map` are not. An object of a different realm, for example of `node:vm`, has a different `Object.prototype`. Thus it is not a plain object.",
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
      "name": "isRecord",
      "path": [
        "optional",
        "read",
        "isRecord"
      ],
      "description": "This function tells if a value is a record: an object that is not an array and not `null`.",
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
      "name": "isUnsafeKey",
      "path": [
        "optional",
        "read",
        "isUnsafeKey"
      ],
      "description": "This function tells if a value is one of `UNSAFE_KEYS`. A value that is not a text gives `false`.",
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
      "name": "jsonDecoder",
      "path": [
        "optional",
        "read",
        "jsonDecoder"
      ],
      "description": "This function makes a decoder of a JSON value. The decoder gives the value as it is, or the path of its first node that `JSON.stringify` does not write back as the same value: The procedure calls the function that it gives with the inputs value, and gives the result.",
      "params": [
        "options"
      ],
      "secondCall": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "$ref": "#/$defs/JsonOptions"
          },
          "value": {}
        },
        "required": [
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_JsonValue_DecodeError"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "kindOf",
      "path": [
        "optional",
        "read",
        "kindOf"
      ],
      "description": "This function gives the kind of a value.",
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
        "$ref": "#/$defs/ValueKind"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "numberOf",
      "path": [
        "optional",
        "read",
        "numberOf"
      ],
      "description": "This function gives the finite number of an own field of a record (`readNumber`), or `undefined`.",
      "params": [
        "value",
        "key"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {},
          "key": {
            "type": "string"
          }
        },
        "required": [
          "value",
          "key"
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
      "name": "parsePointer",
      "path": [
        "optional",
        "read",
        "parsePointer"
      ],
      "description": "This function gives the steps of a JSON Pointer (RFC 6901): the reference tokens with the escapes undone. The escape `~1` is a `/` and the escape `~0` is a `~`. The empty pointer gives no step: it names the whole document.",
      "params": [
        "pointer"
      ],
      "input": {
        "type": "object",
        "properties": {
          "pointer": {}
        },
        "required": [
          "pointer"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "array",
            "items": {
              "type": "string"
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
      "name": "pathText",
      "path": [
        "optional",
        "read",
        "pathText"
      ],
      "description": "This function gives the text of a path for a message, for example `$.items[0].id`. A key that is not a name goes in brackets.",
      "params": [
        "path"
      ],
      "input": {
        "type": "object",
        "properties": {
          "path": {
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
            }
          }
        },
        "required": [
          "path"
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
      "name": "present",
      "path": [
        "optional",
        "read",
        "present"
      ],
      "description": "This function gives a copy of a record with no field that has the value `undefined`. Each other field stays, also a field with the value `null`. It reads the own fields with a text as their key.",
      "params": [
        "fields"
      ],
      "input": {
        "type": "object",
        "properties": {
          "fields": {
            "type": "object"
          }
        },
        "required": [
          "fields"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Present_DecodedFields_S"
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
      "name": "readArray",
      "path": [
        "optional",
        "read",
        "readArray"
      ],
      "description": "This function gives the items of an array that the reader `item` reads. The reader drops each item of a different type. A value that is not an array gives `undefined`. `decodeArray` refuses an array with a bad item.",
      "params": [
        "value",
        "item"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {},
          "item": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function Reader<T>. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
              "output": {},
              "undefinedForNull": true
            }
          }
        },
        "required": [
          "value",
          "item"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "array",
            "items": {}
          },
          {
            "type": "null"
          }
        ]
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
      "name": "readBoolean",
      "path": [
        "optional",
        "read",
        "readBoolean"
      ],
      "description": "This function gives a boolean. A value that is not a boolean gives `undefined`, also the text `\"true\"`.",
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
        "anyOf": [
          {
            "type": "boolean"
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
      "name": "readHttpTime",
      "path": [
        "optional",
        "read",
        "readHttpTime"
      ],
      "description": "This function gives the time of a date of HTTP or of mail, in milliseconds since 1970-01-01T00:00:00Z. It reads the three forms of RFC 9110 and the date and time of RFC 5322, the date of RSS. Some examples:",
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
      "name": "readNumber",
      "path": [
        "optional",
        "read",
        "readNumber"
      ],
      "description": "This function gives a finite number. `NaN`, an infinity and a value that is not a number give `undefined`.",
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
      "name": "readPointer",
      "path": [
        "optional",
        "read",
        "readPointer"
      ],
      "description": "This function reads the value that a JSON Pointer (RFC 6901) names in a document, for example a parsed JSON text. The empty pointer gives the document. A missing value gives `undefined`, and so does a text that is not a pointer (`parsePointer`). A value of `null` in the document gives `null`. This function does not throw, and it does not read a field of the prototype, for example `/__proto__` or `/constructor`.",
      "params": [
        "document",
        "pointer"
      ],
      "input": {
        "type": "object",
        "properties": {
          "document": {},
          "pointer": {}
        },
        "required": [
          "document",
          "pointer"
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
      "name": "readRecord",
      "path": [
        "optional",
        "read",
        "readRecord"
      ],
      "description": "This function gives a record. An array, `null` and a value that is not an object give `undefined`.",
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
        "anyOf": [
          {
            "type": "object",
            "properties": {},
            "additionalProperties": {}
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
      "name": "readStep",
      "path": [
        "optional",
        "read",
        "readStep"
      ],
      "description": "This function reads one step of a JSON Pointer from a value. A record gives its own field with that key. An array gives the item at an index of decimal digits with no leading zero, for example `0` or `12`. The step `-` names the end of an array, so it gives `undefined`. A missing key or index, a field of the prototype and a value that is not a record or an array also give `undefined`.",
      "params": [
        "value",
        "step"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {},
          "step": {
            "type": "string"
          }
        },
        "required": [
          "value",
          "step"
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
      "name": "readString",
      "path": [
        "optional",
        "read",
        "readString"
      ],
      "description": "This function gives a string with no change, also an empty string. A value that is not a string gives `undefined`.",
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
      "name": "readText",
      "path": [
        "optional",
        "read",
        "readText"
      ],
      "description": "This function gives a text with no space at its two ends. A value that is not a string gives `undefined`. A string of only spaces also gives `undefined`, because an empty text is an absent text in most records. `readString` gives a text with no change, for example a password or an edited text.",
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
      "name": "readTime",
      "path": [
        "optional",
        "read",
        "readTime"
      ],
      "description": "This function gives the time of an ISO 8601 text, in milliseconds since 1970-01-01T00:00:00Z. The text is a date, for example `2026-11-18`, or a date and a time with a zone, for example `2026-11-18T10:30:00.5+01:00`.",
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
      "name": "recordOf",
      "path": [
        "optional",
        "read",
        "recordOf"
      ],
      "description": "This function gives the record of an own field of a record (`readRecord`), or `undefined`.",
      "params": [
        "value",
        "key"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {},
          "key": {
            "type": "string"
          }
        },
        "required": [
          "value",
          "key"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "object",
            "properties": {},
            "additionalProperties": {}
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
      "name": "stringOf",
      "path": [
        "optional",
        "read",
        "stringOf"
      ],
      "description": "This function gives the string of an own field of a record with no change (`readString`), or `undefined`.",
      "params": [
        "value",
        "key"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {},
          "key": {
            "type": "string"
          }
        },
        "required": [
          "value",
          "key"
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
      "name": "textOf",
      "path": [
        "optional",
        "read",
        "textOf"
      ],
      "description": "This function gives the text of an own field of a record (`readText`), or `undefined`.",
      "params": [
        "value",
        "key"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {},
          "key": {
            "type": "string"
          }
        },
        "required": [
          "value",
          "key"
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
      "name": "timeOf",
      "path": [
        "optional",
        "read",
        "timeOf"
      ],
      "description": "This function gives the time of the ISO 8601 text of an own field of a record (`readTime`), or `undefined`.",
      "params": [
        "value",
        "key"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {},
          "key": {
            "type": "string"
          }
        },
        "required": [
          "value",
          "key"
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
    }
  ],
  "exempt": [],
  "others": {
    "classes": [],
    "values": 2,
    "types": 15
  }
};
