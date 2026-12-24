// The manifest of @mark1russell7/optional 1.10.1, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/optional",
  "version": "1.10.1",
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
    "Err_SchemaRefusal": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "err",
          "description": "The mark of a result with an error."
        },
        "error": {
          "$ref": "#/$defs/SchemaRefusal",
          "description": "The error."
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
          "const": "err",
          "description": "The mark of a result with an error."
        },
        "error": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SchemaError"
          },
          "description": "The error."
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
    "Result_unknown_SchemaRefusal": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_SchemaRefusal"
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
    "SchemaOptions": {
      "type": "object",
      "properties": {
        "schemas": {
          "type": "object",
          "properties": {},
          "additionalProperties": {},
          "description": "More schema documents, each at its address. A `$ref` of the schema can refer to them. The checker does not fetch a document. An address is the base URI of its document, and an `$id` of the document adds a second address."
        }
      }
    },
    "SchemaProblem": {
      "type": "object",
      "properties": {
        "document": {
          "type": "string",
          "description": "The address of the document of the problem: a key of the option `schemas`, or an empty text for the schema of the call."
        },
        "pointer": {
          "type": "string",
          "description": "The JSON Pointer of the keyword in its document."
        },
        "keyword": {
          "type": "string",
          "description": "The keyword of the problem. A value that is not a schema gives an empty text."
        },
        "problem": {
          "type": "string",
          "description": "The problem, in words."
        }
      },
      "required": [
        "document",
        "pointer",
        "keyword",
        "problem"
      ]
    },
    "SchemaRefusal": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "tag": {
              "const": "schema"
            },
            "problems": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/SchemaProblem"
              }
            }
          },
          "required": [
            "tag",
            "problems"
          ]
        },
        {
          "type": "object",
          "properties": {
            "tag": {
              "const": "value"
            },
            "errors": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/SchemaError"
              }
            }
          },
          "required": [
            "tag",
            "errors"
          ]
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
      "name": "checkSchema",
      "path": [
        "optional",
        "schema",
        "checkSchema"
      ],
      "description": "This function checks one value against a schema of draft 2020-12, in one call. Its parameters and its result are data, so a remote caller can use it. It reads the schema at each call: for many values, make one checker with `schemaChecker`.",
      "params": [
        "schema",
        "value",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "schema": {
            "description": "The schema: a record of keywords or a boolean, as for `schemaChecker`."
          },
          "value": {
            "description": "The value to check. The result holds the same value, with no copy."
          },
          "options": {
            "$ref": "#/$defs/SchemaOptions",
            "description": "The documents that a `$ref` refers to."
          }
        },
        "required": [
          "schema",
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_unknown_SchemaRefusal"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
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
    "types": 6
  }
};
