// The manifest of @mark1russell7/vex-domains 0.20.5, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/vex-domains",
  "version": "0.20.5",
  "entry": ".",
  "namespace": [
    "vex",
    "domains"
  ],
  "$defs": {
    "JsonFieldSchema": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string"
        },
        "kinds": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "count": {
          "type": "number"
        }
      },
      "required": [
        "path",
        "kinds",
        "count"
      ]
    }
  },
  "procedures": [
    {
      "name": "schemaOf",
      "path": [
        "vex",
        "domains",
        "schemaOf"
      ],
      "description": "This function evaluates `SCHEMA_PROGRAM` for the documents `docs`, and it gives the records of the schema. It throws an `Error` with the code and the message when the program gives an error, for example when `docs` is not an array.",
      "params": [
        "docs"
      ],
      "input": {
        "type": "object",
        "properties": {
          "docs": {
            "type": "array",
            "items": {}
          }
        },
        "required": [
          "docs"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/JsonFieldSchema"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [],
  "others": {
    "classes": [
      "Angle",
      "Color",
      "Fn",
      "LocalDate",
      "Maybe",
      "NDVector",
      "Vec2"
    ],
    "values": 18,
    "types": 23
  }
};
