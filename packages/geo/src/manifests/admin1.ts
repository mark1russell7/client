// The manifest of @mark1russell7/geo 0.5.29, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/geo",
  "version": "0.5.29",
  "entry": "./admin1",
  "namespace": [
    "geo",
    "admin1"
  ],
  "$defs": {
    "Admin1": {
      "type": "object",
      "properties": {
        "geonameId": {
          "type": "string",
          "description": "The GeoNames id, digits only, for example `\"4273857\"` for Kansas."
        },
        "country": {
          "type": "string",
          "description": "The ISO 3166-1 alpha-2 code of the country, for example `\"US\"`."
        },
        "code": {
          "type": "string",
          "description": "The admin1 code of GeoNames, in the country, for example `\"KS\"`."
        },
        "iso3166": {
          "type": "string",
          "description": "The ISO 3166-2 code, for example `\"US-KS\"`, or `undefined` when the code is not clear."
        },
        "name": {
          "type": "string",
          "description": "The name, as GeoNames gives it."
        }
      },
      "required": [
        "geonameId",
        "country",
        "code",
        "name"
      ]
    }
  },
  "procedures": [
    {
      "name": "admin1OfGeonameId",
      "path": [
        "geo",
        "admin1",
        "admin1OfGeonameId"
      ],
      "description": "This function gives the division of a GeoNames id, or `undefined` when the id is not a first-level division.",
      "params": [
        "geonameId"
      ],
      "input": {
        "type": "object",
        "properties": {
          "geonameId": {
            "type": "string"
          }
        },
        "required": [
          "geonameId"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Admin1"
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
      "name": "admin1OfIso3166",
      "path": [
        "geo",
        "admin1",
        "admin1OfIso3166"
      ],
      "description": "This function gives the divisions of an ISO 3166-2 code. The case is not significant. Usually the result has one division. A code can name two divisions of GeoNames, for example a town and its district. A code with no division gives no division.",
      "params": [
        "code"
      ],
      "input": {
        "type": "object",
        "properties": {
          "code": {
            "type": "string"
          }
        },
        "required": [
          "code"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Admin1"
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
    "classes": [],
    "values": 2,
    "types": 2
  }
};
