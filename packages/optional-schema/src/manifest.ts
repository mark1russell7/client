// The manifest of @mark1russell7/optional 1.7.0, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/optional",
  "version": "1.7.0",
  "entry": "./schema",
  "namespace": [
    "optional",
    "schema"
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
    "Err_readonly_SchemaError": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "err"
        },
        "error": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SchemaError"
          }
        }
      },
      "required": [
        "tag",
        "error"
      ]
    },
    "Ok_T_2": {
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
    "Result_T_DecodeError": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_DecodeError"
        },
        {
          "$ref": "#/$defs/Ok_T_2"
        }
      ]
    },
    "Result_T_readonly_SchemaError_2": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_readonly_SchemaError"
        },
        {
          "$ref": "#/$defs/Ok_T_2"
        }
      ]
    },
    "SchemaError": {
      "type": "object",
      "properties": {
        "pointer": {
          "type": "string",
          "description": "The JSON Pointer (RFC 6901) of the bad field in the value. An empty text is the root value."
        },
        "keyword": {
          "type": "string",
          "description": "The keyword that refuses the field, for example `type` or `required`. A schema `false` at the root gives `false`."
        },
        "schemaPointer": {
          "type": "string",
          "description": "The JSON Pointer of the keyword in the schema. It goes through each `$ref` on the way, for example `/properties/a/$ref/type`."
        },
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
        "pointer",
        "keyword",
        "schemaPointer",
        "path",
        "expected",
        "found"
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
      "name": "pointerText",
      "path": [
        "optional",
        "schema",
        "pointerText"
      ],
      "description": "This function gives the JSON Pointer (RFC 6901) of a path, for example `/items/0/id`. The root path gives an empty text. A `~` of a key becomes `~0`, and a `/` becomes `~1`.",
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
      "name": "schemaDecoder",
      "path": [
        "optional",
        "schema",
        "schemaDecoder"
      ],
      "description": "This function makes a decoder of the entry `/read` from a checker. The decoder gives the first error of the checker as a `DecodeError`. Thus the checker goes where a decoder goes, for example in the shape of `decodeFields`. The procedure calls the function that it gives with the inputs value, and gives the result.",
      "params": [
        "checker"
      ],
      "secondCall": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "checker": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function SchemaChecker<T>. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
                "$ref": "#/$defs/Result_T_readonly_SchemaError_2"
              }
            }
          },
          "value": {}
        },
        "required": [
          "checker",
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
    }
  ],
  "exempt": [
    {
      "name": "schemaChecker",
      "reason": "output-not-json",
      "detail": "value: a function"
    }
  ],
  "others": {
    "classes": [],
    "values": 3,
    "types": 5
  }
};
