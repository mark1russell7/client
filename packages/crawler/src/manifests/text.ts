// The manifest of polite-crawler 0.7.14, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "polite-crawler",
  "version": "0.7.14",
  "entry": "./text",
  "namespace": [
    "crawler",
    "text"
  ],
  "$defs": {},
  "procedures": [
    {
      "name": "bodyEncoding",
      "path": [
        "crawler",
        "text",
        "bodyEncoding"
      ],
      "description": "This function gives the WHATWG name of the encoding of a body, for example `utf-8` or `windows-1252`. The function `decodeBody` uses it.",
      "params": [
        "bytes",
        "contentType"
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
            "x-procedures-typed-array": "Uint8Array"
          },
          "contentType": {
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
          "bytes",
          "contentType"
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
      "name": "decodeBody",
      "path": [
        "crawler",
        "text",
        "decodeBody"
      ],
      "description": "This function decodes the body of a response. It reads the encoding from the byte order mark, the `Content-Type` header and the document, with `bodyEncoding`. It does not throw.",
      "params": [
        "bytes",
        "contentType"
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
            "x-procedures-typed-array": "Uint8Array"
          },
          "contentType": {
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
          "bytes",
          "contentType"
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
