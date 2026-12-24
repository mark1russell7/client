// The manifest of @mark1russell7/text 0.0.49, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/text",
  "version": "0.0.49",
  "entry": "./base64",
  "namespace": [
    "text",
    "base64"
  ],
  "$defs": {},
  "procedures": [
    {
      "name": "base64Size",
      "path": [
        "text",
        "base64",
        "base64Size"
      ],
      "description": "This function gives the number of bytes of a canonical base64 text, with no decode. It does not examine the text: use `decodeBase64` for a text that you do not trust.",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string",
            "description": "The canonical base64 text, for example a result of `encodeBase64`."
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
      "name": "decodeBase64",
      "path": [
        "text",
        "base64",
        "decodeBase64"
      ],
      "description": "This function gives the bytes of a canonical base64 text. It gives `undefined` for each other text:",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string",
            "description": "The text to decode."
          }
        },
        "required": [
          "text"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "array",
            "items": {
              "type": "integer",
              "minimum": 0,
              "maximum": 255
            },
            "x-procedures-codec": "typed-array",
            "x-procedures-typed-array": "Uint8Array"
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
      "name": "decodeBase64Url",
      "path": [
        "text",
        "base64",
        "decodeBase64Url"
      ],
      "description": "This function gives the bytes of a canonical base64url text with no padding. It gives `undefined` for each other text, also for a text with `+`, `/` or `=`.",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string",
            "description": "The text to decode."
          }
        },
        "required": [
          "text"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "array",
            "items": {
              "type": "integer",
              "minimum": 0,
              "maximum": 255
            },
            "x-procedures-codec": "typed-array",
            "x-procedures-typed-array": "Uint8Array"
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
      "name": "encodeBase64",
      "path": [
        "text",
        "base64",
        "encodeBase64"
      ],
      "description": "This function gives the base64 text of the bytes: the standard alphabet, with padding.",
      "params": [
        "bytes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "bytes": {
            "type": "array",
            "items": {
              "type": "integer",
              "minimum": 0,
              "maximum": 255
            },
            "x-procedures-codec": "typed-array",
            "x-procedures-typed-array": "Uint8Array",
            "description": "The bytes. A `Buffer` of Node.js is also a `Uint8Array`."
          }
        },
        "required": [
          "bytes"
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
      "name": "encodeBase64Url",
      "path": [
        "text",
        "base64",
        "encodeBase64Url"
      ],
      "description": "This function gives the base64url text of the bytes: `-` and `_` for `+` and `/`, with no padding. The text needs no escape in a URL or a file name.",
      "params": [
        "bytes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "bytes": {
            "type": "array",
            "items": {
              "type": "integer",
              "minimum": 0,
              "maximum": 255
            },
            "x-procedures-codec": "typed-array",
            "x-procedures-typed-array": "Uint8Array",
            "description": "The bytes."
          }
        },
        "required": [
          "bytes"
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
    "values": 0,
    "types": 0
  }
};
