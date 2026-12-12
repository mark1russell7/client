// The manifest of @mark1russell7/optional 1.7.0, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/optional",
  "version": "1.7.0",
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
    "Err_DecodeError": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "err"
        },
        "error": {
          "$ref": "#/$defs/DecodeError"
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
    "Ok_Readonly_Record_string_unknown": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok"
        },
        "value": {
          "type": "object",
          "properties": {},
          "additionalProperties": {}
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
          "const": "ok"
        },
        "value": {}
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "Ok_T_2": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok"
        },
        "value": {
          "type": "string"
        }
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "Ok_T_3": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok"
        },
        "value": {}
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "Ok_T_4": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok"
        },
        "value": {}
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "Ok_T_undefined": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok"
        },
        "value": {}
      },
      "required": [
        "tag"
      ]
    },
    "Ok_boolean": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok"
        },
        "value": {
          "type": "boolean"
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
          "const": "ok"
        },
        "value": {
          "type": "number"
        }
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "Ok_readonly_K_in_keyof_S_Decoded_S_K": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok"
        },
        "value": {
          "type": "object",
          "properties": {},
          "additionalProperties": {}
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
          "const": "ok"
        },
        "value": {
          "type": "array",
          "items": {}
        }
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "Ok_string": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok"
        },
        "value": {
          "type": "string"
        }
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "Ok_unknown": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok"
        },
        "value": {}
      },
      "required": [
        "tag",
        "value"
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
    "Result_T_DecodeError_2": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_DecodeError"
        },
        {
          "$ref": "#/$defs/Ok_T_2"
        }
      ]
    },
    "Result_T_DecodeError_3": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_DecodeError"
        },
        {
          "$ref": "#/$defs/Ok_T_3"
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
    "Result_T_undefined_DecodeError": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_DecodeError"
        },
        {
          "$ref": "#/$defs/Ok_T_undefined"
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
    "Result_readonly_K_in_keyof_S_Decoded_S_K_DecodeError": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_DecodeError"
        },
        {
          "$ref": "#/$defs/Ok_readonly_K_in_keyof_S_Decoded_S_K"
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
    "Result_string_DecodeError": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_DecodeError"
        },
        {
          "$ref": "#/$defs/Ok_string"
        }
      ]
    },
    "Result_unknown_DecodeError": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_DecodeError"
        },
        {
          "$ref": "#/$defs/Ok_unknown"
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
                  "$ref": "#/$defs/Result_unknown_DecodeError"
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
        "$ref": "#/$defs/Result_readonly_K_in_keyof_S_Decoded_S_K_DecodeError"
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
        "$ref": "#/$defs/Result_T_DecodeError_2"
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
                "$ref": "#/$defs/Result_T_DecodeError_3"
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
        "$ref": "#/$defs/Result_T_undefined_DecodeError"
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
      "name": "decodeText",
      "path": [
        "optional",
        "read",
        "decodeText"
      ],
      "description": "This decoder gives a text with no space at its two ends (`readText`).",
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
        "$ref": "#/$defs/Result_string_DecodeError"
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
      "name": "readText",
      "path": [
        "optional",
        "read",
        "readText"
      ],
      "description": "This function gives a text with no space at its two ends. A value that is not a string gives `undefined`. A string of only spaces also gives `undefined`, because an empty text is an absent text in most records.",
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
    "values": 0,
    "types": 9
  }
};
