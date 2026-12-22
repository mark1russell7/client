// The manifest of @mark1russell7/text 0.0.36, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/text",
  "version": "0.0.36",
  "entry": "./redact",
  "namespace": [
    "text",
    "redact"
  ],
  "$defs": {
    "RedactOptions": {
      "type": "object",
      "properties": {
        "mark": {
          "type": "string",
          "description": "The text in place of each secret. The default is `[secret]`."
        }
      }
    },
    "Secret": {
      "anyOf": [
        {
          "type": "string"
        },
        {
          "type": "object",
          "properties": {
            "user": {
              "type": "string"
            },
            "password": {
              "type": "string"
            }
          },
          "required": [
            "user",
            "password"
          ]
        }
      ]
    },
    "SecretShapeMatch": {
      "type": "object",
      "properties": {
        "shape": {
          "type": "string",
          "description": "The `id` of the shape."
        },
        "start": {
          "type": "number",
          "description": "The index of the first code unit of the match."
        },
        "end": {
          "type": "number",
          "description": "The index after the last code unit of the match."
        }
      },
      "required": [
        "shape",
        "start",
        "end"
      ]
    },
    "ValueShapeMatch": {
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
          "description": "The keys and the indexes from the value to the string. For a match in a key, the last part is that key."
        },
        "inKey": {
          "type": "boolean",
          "description": "The value is `true` for a match in a key of an object, and `false` for a match in a string."
        },
        "shape": {
          "type": "string",
          "description": "The `id` of the shape."
        },
        "start": {
          "type": "number",
          "description": "The index of the first code unit of the match."
        },
        "end": {
          "type": "number",
          "description": "The index after the last code unit of the match."
        }
      },
      "required": [
        "path",
        "inKey",
        "shape",
        "start",
        "end"
      ]
    }
  },
  "procedures": [
    {
      "name": "findSecretShapes",
      "path": [
        "text",
        "redact",
        "findSecretShapes"
      ],
      "description": "This function finds each match of each shape in a text. Use it to refuse a text that holds a token before you write or send the text. The matches are in the order of their start. At one start, the longer match comes first.",
      "params": [
        "text",
        "shapes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string",
            "description": "The text, for example the answer to a form."
          }
        },
        "required": [
          "text"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/SecretShapeMatch"
        }
      },
      "omitted": [
        "shapes"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "findSecretShapesInValue",
      "path": [
        "text",
        "redact",
        "findSecretShapesInValue"
      ],
      "description": "This function finds each match of each shape in each string of a value. The strings are the value itself, the items of arrays, and the keys and the values of objects. Use it on a JSON document. A scan of the JSON text misses a token after an escape, for example a token at the start of a line. The function examines each object one time, in the order of the document.",
      "params": [
        "value",
        "shapes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {
            "description": "The value, for example the body of a JSON document."
          }
        },
        "required": [
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/ValueShapeMatch"
        }
      },
      "omitted": [
        "shapes"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "isSecretName",
      "path": [
        "text",
        "redact",
        "isSecretName"
      ],
      "description": "This function tells if a name is the name of a secret, by the rule of `CONTEXT_SHAPES`. Use it on the key of a field of a document or on the name of a variable. Then you can redact the value of each field with such a name.",
      "params": [
        "name"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string",
            "description": "The name, for example `GITHUB_TOKEN` or `client_secret`."
          }
        },
        "required": [
          "name"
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
      "name": "redactSecretShapes",
      "path": [
        "text",
        "redact",
        "redactSecretShapes"
      ],
      "description": "This function puts a mark in place of each match of each shape. Matches that overlap give one mark. Use it on a log line or a message that can hold a token that you do not know.",
      "params": [
        "text",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string",
            "description": "The text, for example the output of a command."
          },
          "options": {
            "type": "object",
            "properties": {
              "mark": {
                "type": "string",
                "description": "The text in place of each secret. The default is `[secret]`."
              }
            },
            "additionalProperties": false,
            "description": "The mark in place of each match, and the shapes to remove. The procedure does not take options.shapes: it is not JSON."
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
      "omitted": [
        "options.shapes"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "redactSecrets",
      "path": [
        "text",
        "redact",
        "redactSecrets"
      ],
      "description": "This function removes each secret from a text, and puts a mark in its place. It removes these forms of each secret:",
      "params": [
        "text",
        "secrets",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string",
            "description": "The text, for example an error message."
          },
          "secrets": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Secret"
            },
            "description": "The secrets to remove."
          },
          "options": {
            "$ref": "#/$defs/RedactOptions",
            "description": "The mark in place of each secret."
          }
        },
        "required": [
          "text",
          "secrets"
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
    }
  ],
  "exempt": [],
  "others": {
    "classes": [],
    "values": 2,
    "types": 6
  }
};
