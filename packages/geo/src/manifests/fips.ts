// The manifest of @mark1russell7/geo 0.5.29, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/geo",
  "version": "0.5.29",
  "entry": "./fips",
  "namespace": [
    "geo",
    "fips"
  ],
  "$defs": {
    "FipsCountry": {
      "type": "object",
      "properties": {
        "fips": {
          "type": "string",
          "description": "The FIPS 10-4 code, for example `\"AU\"`."
        },
        "iso3166": {
          "type": "string",
          "description": "The ISO 3166-1 alpha-2 code of the country, for example `\"AT\"`."
        },
        "subdivision": {
          "type": "string",
          "description": "The ISO 3166-2 code of the territory, for the rule `subdivision` only, for example `\"UM-81\"`."
        },
        "rule": {
          "$ref": "#/$defs/FipsRule",
          "description": "The rule that gave the country."
        },
        "name": {
          "type": "string",
          "description": "The name, from GeoNames or the English label of Wikidata."
        }
      },
      "required": [
        "fips",
        "iso3166",
        "rule",
        "name"
      ]
    },
    "FipsRule": {
      "enum": [
        "country",
        "geonames",
        "subdivision"
      ]
    }
  },
  "procedures": [
    {
      "name": "countryOfFips",
      "path": [
        "geo",
        "fips",
        "countryOfFips"
      ],
      "description": "This function gives the country of a FIPS 10-4 code, or `undefined`. The case is not significant.",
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
        "anyOf": [
          {
            "$ref": "#/$defs/FipsCountry"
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
      "name": "fipsOfCountry",
      "path": [
        "geo",
        "fips",
        "fipsOfCountry"
      ],
      "description": "This function gives the FIPS 10-4 codes of an ISO 3166-1 code, in the order of the FIPS code. The case is not significant. A country can have more than one, for example its territories. A code with no FIPS code gives none.",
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
          "$ref": "#/$defs/FipsCountry"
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
    "types": 3
  }
};
