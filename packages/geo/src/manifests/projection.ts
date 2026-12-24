// The manifest of @mark1russell7/geo 0.5.29, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/geo",
  "version": "0.5.29",
  "entry": "./projection",
  "namespace": [
    "geo",
    "projection"
  ],
  "$defs": {
    "ConformalDefinition": {
      "anyOf": [
        {
          "$ref": "#/$defs/TransverseMercatorDefinition"
        },
        {
          "$ref": "#/$defs/LambertConformalConicDefinition"
        }
      ]
    },
    "Ellipsoid": {
      "type": "object",
      "properties": {
        "equatorialRadiusMeters": {
          "type": "number",
          "description": "The equatorial radius `a` in metres. It is a finite number more than 0."
        },
        "flattening": {
          "type": "number",
          "description": "The flattening `f`, equal to `(a - b) / a` for the polar radius `b`. It is a finite number less than 1. A negative flattening gives a prolate ellipsoid. The results are accurate for an absolute flattening of 1/50 or less."
        }
      },
      "required": [
        "equatorialRadiusMeters",
        "flattening"
      ]
    },
    "LambertConformalConicDefinition": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "lambert-conformal-conic"
        },
        "standardParallel1": {
          "type": "number"
        },
        "standardParallel2": {
          "type": "number"
        },
        "latitudeOfOrigin": {
          "type": "number",
          "description": "The latitude of the false origin. Its point on the central meridian goes to the false northing."
        },
        "centralMeridian": {
          "type": "number",
          "description": "The longitude of the false origin: the central meridian."
        },
        "falseEasting": {
          "type": "number"
        },
        "falseNorthing": {
          "type": "number"
        },
        "ellipsoid": {
          "$ref": "#/$defs/Ellipsoid",
          "description": "The ellipsoid. The default is `GRS80`."
        }
      },
      "required": [
        "kind",
        "standardParallel1",
        "standardParallel2",
        "latitudeOfOrigin",
        "centralMeridian",
        "falseEasting",
        "falseNorthing"
      ]
    },
    "LatLon": {
      "type": "object",
      "properties": {
        "lat": {
          "type": "number",
          "description": "The latitude in degrees, from -90 to 90."
        },
        "lon": {
          "type": "number",
          "description": "The longitude in degrees. A normalized longitude is from -180 to less than 180."
        }
      },
      "required": [
        "lat",
        "lon"
      ]
    },
    "PlanePoint": {
      "type": "object",
      "properties": {
        "x": {
          "type": "number",
          "description": "The distance to the east, in metres."
        },
        "y": {
          "type": "number",
          "description": "The distance to the north, in metres."
        }
      },
      "required": [
        "x",
        "y"
      ]
    },
    "StatePlaneZone": {
      "type": "object",
      "properties": {
        "fips": {
          "type": "string",
          "description": "The four digits of the zone in the SPCS 83 list (the FIPS zone code), for example `\"3102\"`."
        },
        "name": {
          "type": "string",
          "description": "The name of the zone, for example `\"New York Central\"`."
        },
        "state": {
          "type": "string",
          "description": "The two letters of the state, for example `\"NY\"`."
        },
        "epsg": {
          "type": "number",
          "description": "The EPSG code of the zone on NAD83 in metres."
        },
        "epsgUsFeet": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The EPSG code of the zone on NAD83 in US survey feet, or `null` when this list gives no such code."
        },
        "definition": {
          "$ref": "#/$defs/ConformalDefinition",
          "description": "The definition of the projection, with the false values in metres."
        }
      },
      "required": [
        "fips",
        "name",
        "state",
        "epsg",
        "epsgUsFeet",
        "definition"
      ]
    },
    "TransverseMercatorDefinition": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "transverse-mercator"
        },
        "latitudeOfOrigin": {
          "type": "number",
          "description": "The latitude of the natural origin. Its point on the central meridian goes to the false northing."
        },
        "centralMeridian": {
          "type": "number",
          "description": "The longitude of the central meridian."
        },
        "scaleFactor": {
          "type": "number",
          "description": "The scale factor on the central meridian, a finite number more than 0."
        },
        "falseEasting": {
          "type": "number"
        },
        "falseNorthing": {
          "type": "number"
        },
        "ellipsoid": {
          "$ref": "#/$defs/Ellipsoid",
          "description": "The ellipsoid. The default is `GRS80`."
        }
      },
      "required": [
        "kind",
        "latitudeOfOrigin",
        "centralMeridian",
        "scaleFactor",
        "falseEasting",
        "falseNorthing"
      ]
    }
  },
  "procedures": [
    {
      "name": "fromStatePlane",
      "path": [
        "geo",
        "projection",
        "fromStatePlane"
      ],
      "description": "This function gives the point on the Earth (NAD83) of a point of a zone, in the unit of the zone plane.",
      "params": [
        "zone",
        "point",
        "unit"
      ],
      "input": {
        "type": "object",
        "properties": {
          "zone": {
            "$ref": "#/$defs/StatePlaneZone"
          },
          "point": {
            "$ref": "#/$defs/PlanePoint"
          },
          "unit": {
            "enum": [
              "international-foot",
              "meter",
              "us-survey-foot"
            ],
            "description": "The unit of `point`. The default is `meter`."
          }
        },
        "required": [
          "zone",
          "point"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LatLon"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "statePlaneZone",
      "path": [
        "geo",
        "projection",
        "statePlaneZone"
      ],
      "description": "This function gives the zone of a FIPS zone code, for example `\"3102\"`, or `undefined` for a code that the list does not have.",
      "params": [
        "fips"
      ],
      "input": {
        "type": "object",
        "properties": {
          "fips": {
            "type": "string"
          }
        },
        "required": [
          "fips"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/StatePlaneZone"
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
      "name": "toStatePlane",
      "path": [
        "geo",
        "projection",
        "toStatePlane"
      ],
      "description": "This function gives the point of a zone plane for a point on the Earth (NAD83), in a unit.",
      "params": [
        "zone",
        "point",
        "unit"
      ],
      "input": {
        "type": "object",
        "properties": {
          "zone": {
            "$ref": "#/$defs/StatePlaneZone"
          },
          "point": {
            "$ref": "#/$defs/LatLon"
          },
          "unit": {
            "enum": [
              "international-foot",
              "meter",
              "us-survey-foot"
            ],
            "description": "The unit of the result. The default is `meter`."
          }
        },
        "required": [
          "zone",
          "point"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PlanePoint"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "azimuthalEquidistant",
      "reason": "output-not-json",
      "detail": "toPlane: a function"
    },
    {
      "name": "conformalProjection",
      "reason": "output-not-json",
      "detail": "toPlane: a function"
    },
    {
      "name": "lambertConformalConic",
      "reason": "output-not-json",
      "detail": "toPlane: a function"
    },
    {
      "name": "statePlaneProjection",
      "reason": "output-not-json",
      "detail": "toPlane: a function"
    },
    {
      "name": "transverseMercator",
      "reason": "output-not-json",
      "detail": "toPlane: a function"
    }
  ],
  "others": {
    "classes": [],
    "values": 6,
    "types": 8
  }
};
