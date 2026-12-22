// The manifest of @mark1russell7/text 0.0.36, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/text",
  "version": "0.0.36",
  "entry": "./lines",
  "namespace": [
    "text",
    "lines"
  ],
  "$defs": {
    "LineOptions": {
      "type": "object",
      "properties": {
        "maxLineLength": {
          "type": "number",
          "description": "The longest line, in UTF-16 code units. A longer line stops the read with a `RangeError`. The default is `DEFAULT_MAX_LINE_LENGTH`."
        },
        "fatal": {
          "type": "boolean",
          "description": "True stops the read with a `TypeError` at bytes that are not UTF-8. The default `false` puts U+FFFD in place of them."
        }
      }
    }
  },
  "procedures": [
    {
      "name": "textLines",
      "path": [
        "text",
        "lines",
        "textLines"
      ],
      "description": "This function gives the lines of a stream of UTF-8 bytes, in their order. A chunk can end inside a character or inside a line. The function joins the parts.",
      "params": [
        "chunks",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "chunks": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {
                "type": "integer",
                "minimum": 0,
                "maximum": 255
              },
              "x-procedures-codec": "typed-array",
              "x-procedures-typed-array": "Uint8Array"
            },
            "x-procedures-codec": "iterable",
            "description": "The bytes, in chunks of any size. The procedure does not take the members of the type that are not JSON: AsyncIterable."
          },
          "options": {
            "$ref": "#/$defs/LineOptions",
            "description": "The limit of a line and the rule for bytes that are not UTF-8."
          }
        },
        "required": [
          "chunks"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "maxItems": 100000,
        "x-procedures-codec": "iterated"
      },
      "async": true,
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
    "types": 1
  }
};
