// The manifest of @mark1russell7/geo 0.5.33, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/geo",
  "version": "0.5.33",
  "entry": ".",
  "namespace": [
    "geo"
  ],
  "$defs": {
    "BBox": {
      "type": "object",
      "properties": {
        "west": {
          "type": "number",
          "description": "The west edge: a longitude in degrees, from -180 to 180. It can be more than `east`."
        },
        "south": {
          "type": "number",
          "description": "The south edge: a latitude in degrees, from -90 to 90."
        },
        "east": {
          "type": "number",
          "description": "The east edge: a longitude in degrees, from -180 to 180."
        },
        "north": {
          "type": "number",
          "description": "The north edge: a latitude in degrees, from -90 to 90."
        }
      },
      "required": [
        "west",
        "south",
        "east",
        "north"
      ]
    },
    "BufferOptions": {
      "type": "object",
      "properties": {
        "tolerance": {
          "type": "number",
          "description": "The tolerance of the boundary, in the unit of the distance. It is more than 0 and less than the distance. The default is the distance over 100. A small tolerance gives a boundary nearer to the true boundary, with more cells."
        },
        "maxCells": {
          "type": "number",
          "description": "The limit of the count of the cells near the boundary, a value of 1 or more. The default is `DEFAULT_MAX_BUFFER_CELLS`. A buffer that needs more cells gives the error `too-many-cells`."
        }
      }
    },
    "CircleOptions": {
      "type": "object",
      "properties": {
        "vertices": {
          "type": "number",
          "description": "The number of the vertices on the circle, an integer from 3 to `MAX_CIRCLE_VERTICES`. The default is `DEFAULT_CIRCLE_VERTICES`. More vertices give a polygon nearer to the circle."
        }
      }
    },
    "CompassPoint": {
      "enum": [
        "E",
        "N",
        "NE",
        "NW",
        "S",
        "SE",
        "SW",
        "W"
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
    "FeatureCollection_Feature_Geometry_null_GeoJsonProperties": {
      "type": "object",
      "properties": {
        "type": {
          "const": "FeatureCollection"
        },
        "features": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Feature_Geometry_null_GeoJsonProperties"
          }
        },
        "bbox": {
          "anyOf": [
            {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 4,
              "maxItems": 4
            },
            {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 6,
              "maxItems": 6
            }
          ],
          "description": "The bounding box of the object (RFC 7946, section 5)."
        }
      },
      "required": [
        "type",
        "features"
      ]
    },
    "Feature_Geometry_null_GeoJsonProperties": {
      "type": "object",
      "properties": {
        "type": {
          "const": "Feature"
        },
        "geometry": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/Geometry"
            }
          ]
        },
        "properties": {
          "$ref": "#/$defs/GeoJsonProperties"
        },
        "id": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "number"
            }
          ]
        },
        "bbox": {
          "anyOf": [
            {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 4,
              "maxItems": 4
            },
            {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 6,
              "maxItems": 6
            }
          ],
          "description": "The bounding box of the object (RFC 7946, section 5)."
        }
      },
      "required": [
        "type",
        "geometry",
        "properties"
      ]
    },
    "GeoJson": {
      "anyOf": [
        {
          "$ref": "#/$defs/Feature_Geometry_null_GeoJsonProperties"
        },
        {
          "$ref": "#/$defs/FeatureCollection_Feature_Geometry_null_GeoJsonProperties"
        },
        {
          "$ref": "#/$defs/GeometryCollection"
        },
        {
          "$ref": "#/$defs/LineString"
        },
        {
          "$ref": "#/$defs/MultiLineString"
        },
        {
          "$ref": "#/$defs/MultiPoint"
        },
        {
          "$ref": "#/$defs/MultiPolygon"
        },
        {
          "$ref": "#/$defs/Point"
        },
        {
          "$ref": "#/$defs/Polygon"
        }
      ]
    },
    "GeoJsonBBox": {
      "anyOf": [
        {
          "type": "array",
          "prefixItems": [
            {
              "type": "number"
            },
            {
              "type": "number"
            },
            {
              "type": "number"
            },
            {
              "type": "number"
            }
          ],
          "minItems": 4,
          "maxItems": 4
        },
        {
          "type": "array",
          "prefixItems": [
            {
              "type": "number"
            },
            {
              "type": "number"
            },
            {
              "type": "number"
            },
            {
              "type": "number"
            },
            {
              "type": "number"
            },
            {
              "type": "number"
            }
          ],
          "minItems": 6,
          "maxItems": 6
        }
      ]
    },
    "GeoJsonProperties": {
      "anyOf": [
        {
          "type": "null"
        },
        {
          "type": "object",
          "properties": {},
          "additionalProperties": {}
        }
      ]
    },
    "GeodesicDirect": {
      "type": "object",
      "properties": {
        "point": {
          "$ref": "#/$defs/LatLon",
          "description": "The end point. Its longitude is normalized."
        },
        "finalBearing": {
          "type": "number",
          "description": "The bearing of the geodesic at the end point, in degrees clockwise from north, from 0 to less than 360."
        }
      },
      "required": [
        "point",
        "finalBearing"
      ]
    },
    "GeodesicInverse": {
      "type": "object",
      "properties": {
        "meters": {
          "type": "number",
          "description": "The length of the geodesic in metres."
        },
        "initialBearing": {
          "type": "number",
          "description": "The bearing of the geodesic at the first point, in degrees clockwise from north, from 0 to less than 360."
        },
        "finalBearing": {
          "type": "number",
          "description": "The bearing of the geodesic at the second point, away from the first point, from 0 to less than 360."
        }
      },
      "required": [
        "meters",
        "initialBearing",
        "finalBearing"
      ]
    },
    "GeohashCell": {
      "type": "object",
      "properties": {
        "south": {
          "type": "number",
          "description": "The south edge: a latitude in degrees, from -90 to 90."
        },
        "west": {
          "type": "number",
          "description": "The west edge: a longitude in degrees, from -180 to 180."
        },
        "north": {
          "type": "number",
          "description": "The north edge: a latitude in degrees, from -90 to 90."
        },
        "east": {
          "type": "number",
          "description": "The east edge: a longitude in degrees, from -180 to 180."
        },
        "center": {
          "$ref": "#/$defs/LatLon",
          "description": "The middle of the cell."
        }
      },
      "required": [
        "south",
        "west",
        "north",
        "east",
        "center"
      ]
    },
    "GeohashDirection": {
      "enum": [
        "e",
        "n",
        "ne",
        "nw",
        "s",
        "se",
        "sw",
        "w"
      ]
    },
    "GeohashNeighbors": {
      "type": "object",
      "properties": {
        "n": {
          "type": "string",
          "description": "The neighbor to the north. Past the north pole, it is `undefined`."
        },
        "ne": {
          "type": "string",
          "description": "The neighbor to the north-east. Past the north pole, it is `undefined`."
        },
        "e": {
          "type": "string",
          "description": "The neighbor to the east."
        },
        "se": {
          "type": "string",
          "description": "The neighbor to the south-east. Past the south pole, it is `undefined`."
        },
        "s": {
          "type": "string",
          "description": "The neighbor to the south. Past the south pole, it is `undefined`."
        },
        "sw": {
          "type": "string",
          "description": "The neighbor to the south-west. Past the south pole, it is `undefined`."
        },
        "w": {
          "type": "string",
          "description": "The neighbor to the west."
        },
        "nw": {
          "type": "string",
          "description": "The neighbor to the north-west. Past the north pole, it is `undefined`."
        }
      }
    },
    "Geometry": {
      "anyOf": [
        {
          "$ref": "#/$defs/GeometryCollection"
        },
        {
          "$ref": "#/$defs/LineString"
        },
        {
          "$ref": "#/$defs/MultiLineString"
        },
        {
          "$ref": "#/$defs/MultiPoint"
        },
        {
          "$ref": "#/$defs/MultiPolygon"
        },
        {
          "$ref": "#/$defs/Point"
        },
        {
          "$ref": "#/$defs/Polygon"
        }
      ]
    },
    "GeometryCollection": {
      "type": "object",
      "properties": {
        "type": {
          "const": "GeometryCollection"
        },
        "geometries": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Geometry"
          }
        },
        "bbox": {
          "anyOf": [
            {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 4,
              "maxItems": 4
            },
            {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 6,
              "maxItems": 6
            }
          ],
          "description": "The bounding box of the object (RFC 7946, section 5)."
        }
      },
      "required": [
        "type",
        "geometries"
      ]
    },
    "GridAxis": {
      "type": "object",
      "properties": {
        "start": {
          "type": "number"
        },
        "stop": {
          "type": "number"
        },
        "num": {
          "type": "number",
          "description": "The count of the values, an integer of 2 or more."
        }
      },
      "required": [
        "start",
        "stop",
        "num"
      ]
    },
    "GridRegionOptions": {
      "type": "object",
      "properties": {
        "toleranceKm": {
          "type": "number",
          "description": "The tolerance of the simplification, in kilometres, 0 or more. The default is 0: the rings keep each position. The simplification keeps each position on the edge of the grid."
        },
        "radiusKm": {
          "type": "number",
          "description": "The radius of the sphere for the simplification, more than 0. The default is `EARTH_MEAN_RADIUS_KM`."
        }
      }
    },
    "HeightPoint": {
      "type": "object",
      "properties": {
        "x": {
          "type": "number"
        },
        "y": {
          "type": "number"
        },
        "z": {
          "type": "number"
        }
      },
      "required": [
        "x",
        "y",
        "z"
      ]
    },
    "HorizonShadeOptions": {
      "type": "object",
      "properties": {
        "base": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "A second horizon, for example the horizon of the ground only. A step at or below it does not count, so the share has only the shade of the first horizon above it. The default is no second horizon."
        }
      }
    },
    "ImpliedOneway": {
      "type": "object",
      "properties": {
        "tag": {
          "type": "string"
        },
        "values": {
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      },
      "required": [
        "tag",
        "values"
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
    "LengthNearLines": {
      "type": "object",
      "properties": {
        "meters": {
          "type": "number",
          "description": "The sum of the lengths of `parts`."
        },
        "lengthMeters": {
          "type": "number",
          "description": "The length of the line."
        },
        "parts": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/LinePart"
          },
          "description": "The parts of the line within the distance of a line, in the order along the line. Two parts do not touch."
        }
      },
      "required": [
        "meters",
        "lengthMeters",
        "parts"
      ]
    },
    "LineOptions": {
      "type": "object",
      "properties": {
        "projection": {
          "$ref": "#/$defs/Projection",
          "description": "The plane of the measures. The default is `azimuthalEquidistant` with the center at the first position of the line. Each length is in the metres of this plane."
        }
      }
    },
    "LinePart": {
      "type": "object",
      "properties": {
        "fromMeters": {
          "type": "number"
        },
        "toMeters": {
          "type": "number"
        }
      },
      "required": [
        "fromMeters",
        "toMeters"
      ]
    },
    "LineSide": {
      "enum": [
        -1,
        0,
        1
      ]
    },
    "LineString": {
      "type": "object",
      "properties": {
        "type": {
          "const": "LineString"
        },
        "coordinates": {
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "number"
              },
              {
                "type": "number"
              }
            ],
            "items": {
              "type": "number"
            },
            "minItems": 2
          }
        },
        "bbox": {
          "anyOf": [
            {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 4,
              "maxItems": 4
            },
            {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 6,
              "maxItems": 6
            }
          ],
          "description": "The bounding box of the object (RFC 7946, section 5)."
        }
      },
      "required": [
        "type",
        "coordinates"
      ]
    },
    "MultiLineString": {
      "type": "object",
      "properties": {
        "type": {
          "const": "MultiLineString"
        },
        "coordinates": {
          "type": "array",
          "items": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "items": {
                "type": "number"
              },
              "minItems": 2
            }
          }
        },
        "bbox": {
          "anyOf": [
            {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 4,
              "maxItems": 4
            },
            {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 6,
              "maxItems": 6
            }
          ],
          "description": "The bounding box of the object (RFC 7946, section 5)."
        }
      },
      "required": [
        "type",
        "coordinates"
      ]
    },
    "MultiPoint": {
      "type": "object",
      "properties": {
        "type": {
          "const": "MultiPoint"
        },
        "coordinates": {
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "number"
              },
              {
                "type": "number"
              }
            ],
            "items": {
              "type": "number"
            },
            "minItems": 2
          }
        },
        "bbox": {
          "anyOf": [
            {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 4,
              "maxItems": 4
            },
            {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 6,
              "maxItems": 6
            }
          ],
          "description": "The bounding box of the object (RFC 7946, section 5)."
        }
      },
      "required": [
        "type",
        "coordinates"
      ]
    },
    "MultiPolygon": {
      "type": "object",
      "properties": {
        "type": {
          "const": "MultiPolygon"
        },
        "coordinates": {
          "type": "array",
          "items": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {
                "type": "array",
                "prefixItems": [
                  {
                    "type": "number"
                  },
                  {
                    "type": "number"
                  }
                ],
                "items": {
                  "type": "number"
                },
                "minItems": 2
              }
            }
          }
        },
        "bbox": {
          "anyOf": [
            {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 4,
              "maxItems": 4
            },
            {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 6,
              "maxItems": 6
            }
          ],
          "description": "The bounding box of the object (RFC 7946, section 5)."
        }
      },
      "required": [
        "type",
        "coordinates"
      ]
    },
    "NearestNode": {
      "type": "object",
      "properties": {
        "node": {
          "$ref": "#/$defs/RoadNode"
        },
        "meters": {
          "type": "number",
          "description": "The distance from the point to the node, from `distanceMeters`."
        }
      },
      "required": [
        "node",
        "meters"
      ]
    },
    "NearestOnLine": {
      "type": "object",
      "properties": {
        "point": {
          "$ref": "#/$defs/LatLon",
          "description": "The nearest point of the line."
        },
        "meters": {
          "type": "number",
          "description": "The distance from the point to the line."
        },
        "alongMeters": {
          "type": "number",
          "description": "The distance along the line from its first position to the nearest point."
        },
        "side": {
          "$ref": "#/$defs/LineSide",
          "description": "The side of the point against the segment of the nearest point. The sign is exact on the plane, from `orient2dSign` of `@mark1russell7/predicates`."
        }
      },
      "required": [
        "point",
        "meters",
        "alongMeters",
        "side"
      ]
    },
    "PlaneFit": {
      "type": "object",
      "properties": {
        "rmsMeters": {
          "type": "number",
          "description": "The root mean square of the residuals of the heights, in metres."
        },
        "east": {
          "type": "number",
          "description": "The rise to the east, in metres for each metre."
        },
        "north": {
          "type": "number",
          "description": "The rise to the north, in metres for each metre."
        }
      },
      "required": [
        "rmsMeters",
        "east",
        "north"
      ]
    },
    "PlaneGradient": {
      "type": "object",
      "properties": {
        "east": {
          "type": "number",
          "description": "The rise to the east, in metres for each metre."
        },
        "north": {
          "type": "number",
          "description": "The rise to the north, in metres for each metre."
        }
      },
      "required": [
        "east",
        "north"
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
    "Point": {
      "type": "object",
      "properties": {
        "type": {
          "const": "Point"
        },
        "coordinates": {
          "type": "array",
          "prefixItems": [
            {
              "type": "number"
            },
            {
              "type": "number"
            }
          ],
          "items": {
            "type": "number"
          },
          "minItems": 2
        },
        "bbox": {
          "anyOf": [
            {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 4,
              "maxItems": 4
            },
            {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 6,
              "maxItems": 6
            }
          ],
          "description": "The bounding box of the object (RFC 7946, section 5)."
        }
      },
      "required": [
        "type",
        "coordinates"
      ]
    },
    "PointLocation": {
      "enum": [
        "boundary",
        "inside",
        "outside"
      ]
    },
    "Polygon": {
      "type": "object",
      "properties": {
        "type": {
          "const": "Polygon"
        },
        "coordinates": {
          "type": "array",
          "items": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "items": {
                "type": "number"
              },
              "minItems": 2
            }
          }
        },
        "bbox": {
          "anyOf": [
            {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 4,
              "maxItems": 4
            },
            {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 6,
              "maxItems": 6
            }
          ],
          "description": "The bounding box of the object (RFC 7946, section 5)."
        }
      },
      "required": [
        "type",
        "coordinates"
      ]
    },
    "Projection": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The name of the projection, for the legend of a map."
        },
        "toPlane": {
          "type": "object",
          "description": "This function gives the point on the plane for a point on the Earth. One call of a pure procedure, as data, for the function (point: LatLon) => PlanePoint. It reads each parameter as {\"$ref\": \"<name>\"}: point.",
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
              "point"
            ],
            "inputs": [
              {
                "$ref": "#/$defs/LatLon"
              }
            ],
            "output": {
              "$ref": "#/$defs/PlanePoint"
            }
          }
        },
        "fromPlane": {
          "type": "object",
          "description": "This function gives the point on the Earth for a point on the plane. The longitude of the result is normalized. One call of a pure procedure, as data, for the function (point: PlanePoint) => LatLon. It reads each parameter as {\"$ref\": \"<name>\"}: point.",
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
              "point"
            ],
            "inputs": [
              {
                "$ref": "#/$defs/PlanePoint"
              }
            ],
            "output": {
              "$ref": "#/$defs/LatLon"
            }
          }
        },
        "scale": {
          "type": "object",
          "description": "This function gives the scale factors of the projection at a point on the Earth. One call of a pure procedure, as data, for the function (point: LatLon) => ProjectionScale. It reads each parameter as {\"$ref\": \"<name>\"}: point.",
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
              "point"
            ],
            "inputs": [
              {
                "$ref": "#/$defs/LatLon"
              }
            ],
            "output": {
              "$ref": "#/$defs/ProjectionScale"
            }
          }
        }
      },
      "required": [
        "name",
        "toPlane",
        "fromPlane",
        "scale"
      ]
    },
    "ProjectionScale": {
      "type": "object",
      "properties": {
        "max": {
          "type": "number",
          "description": "The largest scale factor at the point, for all the directions of a line."
        },
        "min": {
          "type": "number",
          "description": "The smallest scale factor at the point. For a conformal projection, `min` is equal to `max`."
        }
      },
      "required": [
        "max",
        "min"
      ]
    },
    "RaySample": {
      "type": "object",
      "properties": {
        "distanceMeters": {
          "type": "number",
          "description": "The horizontal distance from the eye, in metres. It is more than 0."
        },
        "heightMeters": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The height of the point, in metres above the datum of the eye."
        }
      },
      "required": [
        "distanceMeters",
        "heightMeters"
      ]
    },
    "Region": {
      "anyOf": [
        {
          "$ref": "#/$defs/MultiPolygon"
        },
        {
          "$ref": "#/$defs/Polygon"
        }
      ]
    },
    "RingWinding": {
      "enum": [
        "clockwise",
        "counterclockwise",
        "degenerate"
      ]
    },
    "RoadEdge": {
      "type": "object",
      "properties": {
        "from": {
          "type": "string"
        },
        "to": {
          "type": "string"
        },
        "weight": {
          "type": "number"
        },
        "meters": {
          "type": "number",
          "description": "The length of `line` on the sphere, from `distanceMeters`."
        },
        "line": {
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "number"
              },
              {
                "type": "number"
              }
            ],
            "items": {
              "type": "number"
            },
            "minItems": 2
          },
          "description": "The positions from the node `from` to the node `to`."
        },
        "feature": {
          "type": "number",
          "description": "The index of the feature of the way in the input."
        },
        "segment": {
          "type": "number",
          "description": "The number of the part of the way. The two directions of one part have the same number."
        }
      },
      "required": [
        "from",
        "to",
        "weight",
        "meters",
        "line",
        "feature",
        "segment"
      ]
    },
    "RoadGraph": {
      "type": "object",
      "properties": {
        "mode": {
          "type": "string",
          "description": "The name of the travel mode."
        },
        "nodes": {
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "string"
              },
              {
                "$ref": "#/$defs/RoadNode"
              }
            ],
            "minItems": 2,
            "maxItems": 2
          },
          "x-procedures-codec": "map",
          "description": "The nodes, each at its key."
        },
        "edges": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RoadEdge"
          },
          "description": "The directed edges. A route names an edge by its index in this list."
        }
      },
      "required": [
        "mode",
        "nodes",
        "edges"
      ]
    },
    "RoadGraphOptions": {
      "type": "object",
      "properties": {
        "mode": {
          "anyOf": [
            {
              "const": "drive"
            },
            {
              "const": "walk"
            },
            {
              "$ref": "#/$defs/TravelMode"
            }
          ],
          "description": "The travel mode: a name of `TRAVEL_MODES`, or a table."
        },
        "tags": {
          "type": "object",
          "description": "This function gives the tags of a feature. The default is the object `properties.tags` when the feature has it, else `properties`. One call of a pure procedure, as data, for the function (feature: Feature<Geometry | null, GeoJsonProperties>) => Readonly<Record<string, unknown>> | null | undefined. It reads each parameter as {\"$ref\": \"<name>\"}: feature.",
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
              "feature"
            ],
            "inputs": [
              {
                "$ref": "#/$defs/Feature_Geometry_null_GeoJsonProperties"
              }
            ],
            "output": {
              "anyOf": [
                {
                  "type": "null"
                },
                {
                  "type": "object",
                  "properties": {},
                  "additionalProperties": {}
                }
              ]
            }
          }
        },
        "vertexKey": {
          "type": "object",
          "description": "This function gives the key of a position. Two positions with the same key are one node. The default key is the latitude and the normalized longitude, with no rounding. Give the identifier of the OpenStreetMap node when the input has it. One call of a pure procedure, as data, for the function (position: Position, feature: Feature<Geometry | null, GeoJsonProperties>, index: number, part: number) => string. It reads each parameter as {\"$ref\": \"<name>\"}: position, feature, index, part.",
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
              "position",
              "feature",
              "index",
              "part"
            ],
            "inputs": [
              {
                "type": "array",
                "prefixItems": [
                  {
                    "type": "number"
                  },
                  {
                    "type": "number"
                  }
                ],
                "items": {
                  "type": "number"
                },
                "minItems": 2
              },
              {
                "$ref": "#/$defs/Feature_Geometry_null_GeoJsonProperties"
              },
              {
                "type": "number"
              },
              {
                "type": "number"
              }
            ],
            "output": {
              "type": "string"
            }
          }
        }
      },
      "required": [
        "mode"
      ]
    },
    "RoadNode": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "point": {
          "$ref": "#/$defs/LatLon"
        }
      },
      "required": [
        "id",
        "point"
      ]
    },
    "RoadSnap": {
      "type": "object",
      "properties": {
        "graph": {
          "$ref": "#/$defs/RoadGraph",
          "description": "The graph with the new node and its edges. It is the input graph when the point goes to a node."
        },
        "node": {
          "$ref": "#/$defs/RoadNode",
          "description": "The node of the point: a node of the input graph, or a new node on an edge."
        },
        "meters": {
          "type": "number",
          "description": "The distance from the point to the node in metres."
        },
        "split": {
          "type": "boolean",
          "description": "True when the function cut an edge to add the node."
        }
      },
      "required": [
        "graph",
        "node",
        "meters",
        "split"
      ]
    },
    "RouteLine": {
      "type": "object",
      "properties": {
        "line": {
          "$ref": "#/$defs/LineString",
          "description": "The line through the edges of the route, as GeoJSON."
        },
        "meters": {
          "type": "number",
          "description": "The sum of the `meters` of the edges."
        }
      },
      "required": [
        "line",
        "meters"
      ]
    },
    "RouteStep": {
      "type": "object",
      "properties": {
        "turn": {
          "$ref": "#/$defs/RouteTurn",
          "description": "The turn at the start of the step."
        },
        "bearingChange": {
          "type": "number",
          "description": "The change of the bearing at the start of the step, in degrees from -180 to less than 180. A negative value is a turn to the left. It is 0 for `depart`, for `arrive` and for a leg with no direction."
        },
        "name": {
          "type": "string",
          "description": "The name of the road. An empty name is an unnamed road."
        },
        "ref": {
          "type": "string",
          "description": "The value of the tag `ref` of the first edge of the leg, when it has one."
        },
        "meters": {
          "type": "number",
          "description": "The sum of the `meters` of the edges of the leg. It is 0 for `arrive`."
        },
        "startIndex": {
          "type": "number",
          "description": "The index of the first edge of the leg in the edge list. For `arrive`, it is the index of the last edge."
        },
        "endIndex": {
          "type": "number",
          "description": "The index of the last edge of the leg in the edge list. For `arrive`, it is the index of the last edge."
        }
      },
      "required": [
        "turn",
        "bearingChange",
        "name",
        "meters",
        "startIndex",
        "endIndex"
      ]
    },
    "RouteStepsOptions": {
      "type": "object",
      "properties": {
        "features": {
          "anyOf": [
            {
              "$ref": "#/$defs/FeatureCollection_Feature_Geometry_null_GeoJsonProperties"
            },
            {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Feature_Geometry_null_GeoJsonProperties"
              }
            }
          ],
          "description": "The features that made the graph, as the input of `roadGraph`. The field `feature` of each edge is an index into this list. With no features, each road has an empty name."
        },
        "tags": {
          "type": "object",
          "description": "This function gives the tags of a feature. The default is the default of `roadGraph`. One call of a pure procedure, as data, for the function (feature: Feature<Geometry | null, GeoJsonProperties>) => Readonly<Record<string, unknown>> | null | undefined. It reads each parameter as {\"$ref\": \"<name>\"}: feature.",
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
              "feature"
            ],
            "inputs": [
              {
                "$ref": "#/$defs/Feature_Geometry_null_GeoJsonProperties"
              }
            ],
            "output": {
              "anyOf": [
                {
                  "type": "null"
                },
                {
                  "type": "object",
                  "properties": {},
                  "additionalProperties": {}
                }
              ]
            }
          }
        },
        "nameOf": {
          "type": "object",
          "description": "This function gives the name of the road of a feature. The default is the tag `name`, then the tag `ref`, then an empty name. One call of a pure procedure, as data, for the function (feature: Feature<Geometry | null, GeoJsonProperties>, index: number) => string. It reads each parameter as {\"$ref\": \"<name>\"}: feature, index.",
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
              "feature",
              "index"
            ],
            "inputs": [
              {
                "$ref": "#/$defs/Feature_Geometry_null_GeoJsonProperties"
              },
              {
                "type": "number"
              }
            ],
            "output": {
              "type": "string"
            }
          }
        },
        "minLegMeters": {
          "type": "number",
          "description": "A leg shorter than this length joins the legs on its two sides when those two legs have the same name. The default is 0, so no leg joins."
        }
      }
    },
    "RouteTurn": {
      "enum": [
        "arrive",
        "depart",
        "left",
        "right",
        "sharp-left",
        "sharp-right",
        "slight-left",
        "slight-right",
        "straight",
        "u-turn"
      ]
    },
    "Sight": {
      "enum": [
        "hidden",
        "unknown",
        "visible"
      ]
    },
    "SightOptions": {
      "type": "object",
      "properties": {
        "eyeHeightMeters": {
          "type": "number",
          "description": "The height of the eye above the ground, in metres. The default is 0."
        },
        "targetHeightMeters": {
          "type": "number",
          "description": "The height of the target above the ground, in metres. The default is 0."
        },
        "curvature": {
          "type": "boolean",
          "description": "When `true`, the curve of the Earth lifts the ground between the eye and the target. The default is `true`."
        },
        "refraction": {
          "type": "number",
          "description": "The coefficient of refraction of the air, a finite number. The default is `DEFAULT_REFRACTION`. 0 is no refraction."
        },
        "noData": {
          "type": "number",
          "description": "A value of the grid that is no value, in addition to `NaN` and `null`. The default is no such value."
        },
        "radiusMeters": {
          "type": "number",
          "description": "The radius of the sphere in metres, more than 0. The default is `EARTH_MEAN_RADIUS_METERS`."
        },
        "cover": {
          "$ref": "#/$defs/ValueGrid",
          "description": "The height of a cover above the ground in metres, on the axes of the grid, for example trees or buildings. The cover adds to the ground between the eye and the target. The eye and the target stay at their heights above the ground. The value `noData` is no value in this grid too. The default is no cover."
        }
      }
    },
    "SlopeAspect": {
      "type": "object",
      "properties": {
        "slopePercent": {
          "type": "number",
          "description": "The slope, as the rise for each 100 m of horizontal distance."
        },
        "slopeDegrees": {
          "type": "number",
          "description": "The slope, in degrees from 0 to less than 90."
        },
        "aspectDegrees": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The azimuth down the slope, in degrees from 0 to less than 360 from the north. It is `null` for a flat plane."
        }
      },
      "required": [
        "slopePercent",
        "slopeDegrees",
        "aspectDegrees"
      ]
    },
    "SlopeAspectOptions": {
      "type": "object",
      "properties": {
        "flatPercent": {
          "type": "number",
          "description": "A slope of less than this percent is flat and has no aspect. The default is 0: only a slope of 0 is flat."
        }
      }
    },
    "SnapOptions": {
      "type": "object",
      "properties": {
        "toleranceMeters": {
          "type": "number",
          "description": "The distance from an end of an edge in metres, within which the point goes to that end and not to a new node. The default is 0.5."
        },
        "id": {
          "type": "string",
          "description": "The identifier of a new node. The default is the key of its position, as the default key of `roadGraph`."
        }
      }
    },
    "SunDay": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "polar-day"
            },
            "noon": {
              "type": "number"
            },
            "daylightHours": {
              "const": 24
            }
          },
          "required": [
            "kind",
            "noon",
            "daylightHours"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "polar-night"
            },
            "noon": {
              "type": "number"
            },
            "daylightHours": {
              "const": 0
            }
          },
          "required": [
            "kind",
            "noon",
            "daylightHours"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "rise-set"
            },
            "rise": {
              "type": "number"
            },
            "noon": {
              "type": "number"
            },
            "set": {
              "type": "number"
            },
            "daylightHours": {
              "type": "number"
            }
          },
          "required": [
            "kind",
            "rise",
            "noon",
            "set",
            "daylightHours"
          ]
        }
      ]
    },
    "SunDayOptions": {
      "type": "object",
      "properties": {
        "altitudeDeg": {
          "type": "number",
          "description": "The altitude of the center of the sun at sunrise and at sunset, in degrees from -90 to 90. The default is `SUNRISE_ALTITUDE_DEG`. For example, -6 gives the start and the end of civil twilight."
        }
      }
    },
    "SunPathOptions": {
      "type": "object",
      "properties": {
        "stepMinutes": {
          "type": "number",
          "description": "The step between two times, in minutes from `MIN_SUN_STEP_MINUTES` to 720. The default is `DEFAULT_SUN_STEP_MINUTES`."
        }
      }
    },
    "SunPosition": {
      "type": "object",
      "properties": {
        "declinationDeg": {
          "type": "number",
          "description": "The declination, in degrees. It is from approximately -23.44 to 23.44."
        },
        "rightAscensionDeg": {
          "type": "number",
          "description": "The right ascension, in degrees from 0 to less than 360."
        },
        "equationOfTimeMin": {
          "type": "number",
          "description": "The equation of time: the apparent solar time minus the mean solar time, in minutes."
        }
      },
      "required": [
        "declinationDeg",
        "rightAscensionDeg",
        "equationOfTimeMin"
      ]
    },
    "SunStep": {
      "type": "object",
      "properties": {
        "minutes": {
          "type": "number",
          "description": "The solar time of the step, in minutes from the solar noon. A step before the noon has a value less than 0."
        },
        "altitudeDeg": {
          "type": "number",
          "description": "The altitude of the center of the sun above the horizon, in degrees, with no refraction. It is more than 0."
        },
        "azimuthDeg": {
          "type": "number",
          "description": "The azimuth of the sun, in degrees from 0 to less than 360, from the north in the clockwise direction."
        }
      },
      "required": [
        "minutes",
        "altitudeDeg",
        "azimuthDeg"
      ]
    },
    "TravelMode": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "highways": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "access": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "denied": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "oneway": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "impliedOneway": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ImpliedOneway"
          }
        }
      },
      "required": [
        "name",
        "highways",
        "access",
        "denied",
        "oneway",
        "impliedOneway"
      ]
    },
    "UnitVector": {
      "type": "object",
      "properties": {
        "x": {
          "type": "number",
          "description": "The part toward the point with latitude 0 and longitude 0."
        },
        "y": {
          "type": "number",
          "description": "The part toward the point with latitude 0 and longitude 90."
        },
        "z": {
          "type": "number",
          "description": "The part toward the north pole."
        }
      },
      "required": [
        "x",
        "y",
        "z"
      ]
    },
    "UsState": {
      "type": "object",
      "properties": {
        "fips": {
          "type": "string",
          "description": "The FIPS code of the Census Bureau, two digits, for example `\"06\"`."
        },
        "usps": {
          "type": "string",
          "description": "The code of the Postal Service, two capital letters, for example `\"CA\"`."
        },
        "name": {
          "type": "string",
          "description": "The name, for example `\"California\"`."
        },
        "kind": {
          "$ref": "#/$defs/UsStateKind"
        }
      },
      "required": [
        "fips",
        "usps",
        "name",
        "kind"
      ]
    },
    "UsStateKind": {
      "enum": [
        "district",
        "state",
        "territory"
      ]
    },
    "ValueGrid": {
      "type": "object",
      "properties": {
        "x": {
          "$ref": "#/$defs/GridAxis",
          "description": "The longitudes of the columns, from -180 to 180. The start can be more than the stop."
        },
        "y": {
          "$ref": "#/$defs/GridAxis",
          "description": "The latitudes of the rows, from -90 to 90. The start can be more than the stop."
        },
        "values": {
          "type": "array",
          "items": {
            "anyOf": [
              {
                "type": "null"
              },
              {
                "type": "number"
              }
            ]
          },
          "description": "The values, row by row: the value of the column `i` and the row `j` is `values[j * x.num + i]`. This is the order of the axis names `[\"y\", \"x\"]` of CoverageJSON. `NaN` or `null` is no value."
        }
      },
      "required": [
        "x",
        "y",
        "values"
      ]
    },
    "Viewshed": {
      "type": "object",
      "properties": {
        "sights": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Sight"
          },
          "description": "The sight of each target, in the order of the targets. A target is `visible` when one or more eyes see it."
        },
        "visible": {
          "type": "number",
          "description": "The count of the targets that one or more eyes see."
        },
        "hidden": {
          "type": "number",
          "description": "The count of the targets that no eye sees, with a known height at each sample."
        },
        "unknown": {
          "type": "number",
          "description": "The count of the targets that no eye sees, with a missing height for one or more eyes."
        },
        "share": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The visible count divided by the count of the targets. It is `null` when there is no target."
        }
      },
      "required": [
        "sights",
        "visible",
        "hidden",
        "unknown",
        "share"
      ]
    },
    "WayAccess": {
      "enum": [
        "backward",
        "both",
        "closed",
        "forward"
      ]
    }
  },
  "procedures": [
    {
      "name": "areaSquareMeters",
      "path": [
        "geo",
        "areaSquareMeters"
      ],
      "description": "This function gives the area of a Polygon or a MultiPolygon on an ellipsoid, in square metres. An edge is a straight line in longitude and latitude, as RFC 7946 tells. The direction of a ring does not change the result.",
      "params": [
        "polygon",
        "ellipsoid"
      ],
      "input": {
        "type": "object",
        "properties": {
          "polygon": {
            "anyOf": [
              {
                "$ref": "#/$defs/MultiPolygon"
              },
              {
                "$ref": "#/$defs/Polygon"
              }
            ],
            "description": "The polygon. The holes of a polygon must be inside its exterior, and the polygons of a MultiPolygon\nmust not overlap."
          },
          "ellipsoid": {
            "$ref": "#/$defs/Ellipsoid",
            "description": "The ellipsoid. The default is `WGS84`."
          }
        },
        "required": [
          "polygon"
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
      "name": "bboxCenter",
      "path": [
        "geo",
        "bboxCenter"
      ],
      "description": "This function gives the middle of a box. Its latitude is the middle of the latitudes of the box. Its longitude is the middle of the arc of longitudes from the west to the east. For a box that crosses the antimeridian, the middle is on the arc across the antimeridian.",
      "params": [
        "box"
      ],
      "input": {
        "type": "object",
        "properties": {
          "box": {
            "$ref": "#/$defs/BBox",
            "description": "The box, in degrees."
          }
        },
        "required": [
          "box"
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
      "name": "bboxContains",
      "path": [
        "geo",
        "bboxContains"
      ],
      "description": "This function gives `true` when the closed box has the point. A box that reaches a pole has the pole for each longitude.",
      "params": [
        "box",
        "point"
      ],
      "input": {
        "type": "object",
        "properties": {
          "box": {
            "$ref": "#/$defs/BBox",
            "description": "The box, in degrees."
          },
          "point": {
            "$ref": "#/$defs/LatLon",
            "description": "The point to look for in the box."
          }
        },
        "required": [
          "box",
          "point"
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
      "name": "bboxGrowKm",
      "path": [
        "geo",
        "bboxGrowKm"
      ],
      "description": "This function gives the smallest box that has each point within a great-circle distance of the box. The distance is in kilometres. `bboxGrowMeters` gives the rules.",
      "params": [
        "box",
        "distance",
        "radiusKm"
      ],
      "input": {
        "type": "object",
        "properties": {
          "box": {
            "$ref": "#/$defs/BBox",
            "description": "The box, in degrees."
          },
          "distance": {
            "type": "number",
            "description": "The distance in kilometres, 0 or more."
          },
          "radiusKm": {
            "type": "number",
            "description": "The radius of the sphere, more than 0. The default is `EARTH_MEAN_RADIUS_KM`."
          }
        },
        "required": [
          "box",
          "distance"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/BBox"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "bboxGrowMeters",
      "path": [
        "geo",
        "bboxGrowMeters"
      ],
      "description": "This function gives the smallest box that has each point within a great-circle distance of the box. The distance is in metres.",
      "params": [
        "box",
        "distance",
        "radiusMeters"
      ],
      "input": {
        "type": "object",
        "properties": {
          "box": {
            "$ref": "#/$defs/BBox",
            "description": "The box, in degrees."
          },
          "distance": {
            "type": "number",
            "description": "The distance in metres, 0 or more."
          },
          "radiusMeters": {
            "type": "number",
            "description": "The radius of the sphere, more than 0. The default is `EARTH_MEAN_RADIUS_METERS`."
          }
        },
        "required": [
          "box",
          "distance"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/BBox"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "bboxIntersects",
      "path": [
        "geo",
        "bboxIntersects"
      ],
      "description": "This function gives `true` when the two closed boxes have a common point. Two boxes that touch on an edge have a common point. Two boxes that reach the same pole have the pole.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/BBox",
            "description": "The first box, in degrees."
          },
          "b": {
            "$ref": "#/$defs/BBox",
            "description": "The second box, in degrees."
          }
        },
        "required": [
          "a",
          "b"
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
      "name": "bboxOfGeoJson",
      "path": [
        "geo",
        "bboxOfGeoJson"
      ],
      "description": "This function gives the smallest bounding box of a GeoJSON object. It reads the coordinates, not the member `bbox`.",
      "params": [
        "geojson"
      ],
      "input": {
        "type": "object",
        "properties": {
          "geojson": {
            "$ref": "#/$defs/GeoJson",
            "description": "The geometry, the feature or the feature collection."
          }
        },
        "required": [
          "geojson"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/BBox"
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
      "name": "bboxOfPoints",
      "path": [
        "geo",
        "bboxOfPoints"
      ],
      "description": "This function gives the smallest bounding box of the points. A box crosses the antimeridian when that makes it narrower. For an empty array, the result is `undefined`.",
      "params": [
        "points"
      ],
      "input": {
        "type": "object",
        "properties": {
          "points": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/LatLon"
            },
            "description": "The points. The order has no effect."
          }
        },
        "required": [
          "points"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/BBox"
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
      "name": "beamRatio",
      "path": [
        "geo",
        "beamRatio"
      ],
      "description": "This function gives the beam ratio of a plane for the steps of a day. The ratio is the direct sun on the plane divided by the direct sun on a horizontal plane.",
      "params": [
        "plane",
        "steps"
      ],
      "input": {
        "type": "object",
        "properties": {
          "plane": {
            "$ref": "#/$defs/PlaneGradient",
            "description": "The gradient of the plane"
          },
          "steps": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/SunStep"
            },
            "description": "The places of the sun, for example from `sunPath`"
          }
        },
        "required": [
          "plane",
          "steps"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "type": "number"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "bufferKm",
      "path": [
        "geo",
        "bufferKm"
      ],
      "description": "This function gives the buffer of a GeoJSON geometry: the area within a distance in kilometres of the geometry, as a polygon for a map. The module documentation gives the rules and the guarantee of the tolerance.",
      "params": [
        "geometry",
        "distance",
        "options",
        "radiusKm"
      ],
      "input": {
        "type": "object",
        "properties": {
          "geometry": {
            "$ref": "#/$defs/Geometry",
            "description": "The geometry in the middle of the buffer."
          },
          "distance": {
            "type": "number",
            "description": "The distance in kilometres, more than 0."
          },
          "options": {
            "$ref": "#/$defs/BufferOptions",
            "description": "The tolerance in kilometres and the limit of the cells."
          },
          "radiusKm": {
            "type": "number",
            "description": "The radius of the sphere, more than 0. The default is `EARTH_MEAN_RADIUS_KM`."
          }
        },
        "required": [
          "geometry",
          "distance"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/MultiPolygon"
          },
          {
            "$ref": "#/$defs/Polygon"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "bufferMeters",
      "path": [
        "geo",
        "bufferMeters"
      ],
      "description": "This function gives the buffer of a GeoJSON geometry: the area within a distance in metres of the geometry, as a polygon for a map. It uses the rules of `bufferKm`.",
      "params": [
        "geometry",
        "distance",
        "options",
        "radiusMeters"
      ],
      "input": {
        "type": "object",
        "properties": {
          "geometry": {
            "$ref": "#/$defs/Geometry",
            "description": "The geometry in the middle of the buffer."
          },
          "distance": {
            "type": "number",
            "description": "The distance in metres, more than 0."
          },
          "options": {
            "$ref": "#/$defs/BufferOptions",
            "description": "The tolerance in metres and the limit of the cells."
          },
          "radiusMeters": {
            "type": "number",
            "description": "The radius of the sphere, more than 0. The default is `EARTH_MEAN_RADIUS_METERS`."
          }
        },
        "required": [
          "geometry",
          "distance"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/MultiPolygon"
          },
          {
            "$ref": "#/$defs/Polygon"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "centralAngleRadians",
      "path": [
        "geo",
        "centralAngleRadians"
      ],
      "description": "This function gives the angle between two points at the center of the sphere, in radians from 0 to pi. It uses the haversine formula. The result is the same when the two points change places.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/LatLon",
            "description": "The first point."
          },
          "b": {
            "$ref": "#/$defs/LatLon",
            "description": "The second point."
          }
        },
        "required": [
          "a",
          "b"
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
      "name": "circleKm",
      "path": [
        "geo",
        "circleKm"
      ],
      "description": "This function gives a circle on the Earth as a polygon. The radius is a great-circle distance in kilometres. The module documentation gives the rules for the antimeridian and the poles.",
      "params": [
        "center",
        "distance",
        "options",
        "radiusKm"
      ],
      "input": {
        "type": "object",
        "properties": {
          "center": {
            "$ref": "#/$defs/LatLon",
            "description": "The center of the circle."
          },
          "distance": {
            "type": "number",
            "description": "The radius of the circle in kilometres, more than 0."
          },
          "options": {
            "$ref": "#/$defs/CircleOptions",
            "description": "The number of the vertices of the circle."
          },
          "radiusKm": {
            "type": "number",
            "description": "The radius of the sphere, more than 0. The default is `EARTH_MEAN_RADIUS_KM`."
          }
        },
        "required": [
          "center",
          "distance"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/MultiPolygon"
          },
          {
            "$ref": "#/$defs/Polygon"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "circleMeters",
      "path": [
        "geo",
        "circleMeters"
      ],
      "description": "This function gives a circle on the Earth as a polygon. The radius is a great-circle distance in metres. The module documentation gives the rules for the antimeridian and the poles.",
      "params": [
        "center",
        "distance",
        "options",
        "radiusMeters"
      ],
      "input": {
        "type": "object",
        "properties": {
          "center": {
            "$ref": "#/$defs/LatLon",
            "description": "The center of the circle."
          },
          "distance": {
            "type": "number",
            "description": "The radius of the circle in metres, more than 0."
          },
          "options": {
            "$ref": "#/$defs/CircleOptions",
            "description": "The number of the vertices of the circle."
          },
          "radiusMeters": {
            "type": "number",
            "description": "The radius of the sphere, more than 0. The default is `EARTH_MEAN_RADIUS_METERS`."
          }
        },
        "required": [
          "center",
          "distance"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/MultiPolygon"
          },
          {
            "$ref": "#/$defs/Polygon"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "commonAreaSquareMeters",
      "path": [
        "geo",
        "commonAreaSquareMeters"
      ],
      "description": "This function gives the area of the part that all the Polygons and MultiPolygons have in common, on an ellipsoid, in square metres. An edge is a straight line in longitude and latitude, as RFC 7946 tells. The polygons can cross the antimeridian: a polygon moved by 360 degrees is the same area of the Earth. For one polygon, the result is its area.",
      "params": [
        "polygons",
        "ellipsoid"
      ],
      "input": {
        "type": "object",
        "properties": {
          "polygons": {
            "type": "array",
            "items": {
              "anyOf": [
                {
                  "$ref": "#/$defs/MultiPolygon"
                },
                {
                  "$ref": "#/$defs/Polygon"
                }
              ]
            },
            "description": "The polygons. The holes of a polygon must be inside its exterior, and the polygons of a\nMultiPolygon must not overlap."
          },
          "ellipsoid": {
            "$ref": "#/$defs/Ellipsoid",
            "description": "The ellipsoid. The default is `WGS84`."
          }
        },
        "required": [
          "polygons"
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
      "name": "compassPoint",
      "path": [
        "geo",
        "compassPoint"
      ],
      "description": "This function gives the nearest point of the compass to an azimuth. A value at the middle between two points goes to the next point in the clockwise direction.",
      "params": [
        "azimuthDeg"
      ],
      "input": {
        "type": "object",
        "properties": {
          "azimuthDeg": {
            "type": "number",
            "description": "The azimuth, in degrees from the north in the clockwise direction. Each finite value is correct."
          }
        },
        "required": [
          "azimuthDeg"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/CompassPoint"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "decodeGeohash",
      "path": [
        "geo",
        "decodeGeohash"
      ],
      "description": "This function gives the cell of a geohash: its edges and its center. Upper case letters are correct. Each character must be an ASCII digit or an ASCII letter.",
      "params": [
        "hash"
      ],
      "input": {
        "type": "object",
        "properties": {
          "hash": {
            "type": "string",
            "description": "The geohash, of 1 to 12 characters."
          }
        },
        "required": [
          "hash"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/GeohashCell"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "densify",
      "path": [
        "geo",
        "densify"
      ],
      "description": "This function gives a copy of a geometry with more positions on its edges. It divides each edge into equal parts, so that no part is longer than `maxStep` degrees of longitude or of latitude. Use it before a drawing on a globe.",
      "params": [
        "geometry",
        "maxStep"
      ],
      "input": {
        "type": "object",
        "properties": {
          "geometry": {
            "$ref": "#/$defs/Geometry",
            "description": "The geometry to copy."
          },
          "maxStep": {
            "type": "number",
            "description": "The largest step in degrees, more than 0."
          }
        },
        "required": [
          "geometry",
          "maxStep"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Geometry"
      },
      "generics": [
        "G"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "destinationKm",
      "path": [
        "geo",
        "destinationKm"
      ],
      "description": "This function gives the point at a distance from a start point, along the great circle with an initial bearing. The longitude of the result is normalized. A negative distance goes in the opposite direction.",
      "params": [
        "from",
        "bearingDegrees",
        "distance",
        "radiusKm"
      ],
      "input": {
        "type": "object",
        "properties": {
          "from": {
            "$ref": "#/$defs/LatLon",
            "description": "The start point."
          },
          "bearingDegrees": {
            "type": "number",
            "description": "The initial bearing in degrees clockwise from north."
          },
          "distance": {
            "type": "number",
            "description": "The distance in kilometres."
          },
          "radiusKm": {
            "type": "number",
            "description": "The radius of the sphere, more than 0. The default is `EARTH_MEAN_RADIUS_KM`."
          }
        },
        "required": [
          "from",
          "bearingDegrees",
          "distance"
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
      "name": "destinationMeters",
      "path": [
        "geo",
        "destinationMeters"
      ],
      "description": "This function gives the point at a distance in metres from a start point, along the great circle with an initial bearing. The longitude of the result is normalized.",
      "params": [
        "from",
        "bearingDegrees",
        "distance",
        "radiusMeters"
      ],
      "input": {
        "type": "object",
        "properties": {
          "from": {
            "$ref": "#/$defs/LatLon",
            "description": "The start point."
          },
          "bearingDegrees": {
            "type": "number",
            "description": "The initial bearing in degrees clockwise from north."
          },
          "distance": {
            "type": "number",
            "description": "The distance in metres."
          },
          "radiusMeters": {
            "type": "number",
            "description": "The radius of the sphere, more than 0. The default is `EARTH_MEAN_RADIUS_METERS`."
          }
        },
        "required": [
          "from",
          "bearingDegrees",
          "distance"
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
      "name": "distanceBetweenGeometriesKm",
      "path": [
        "geo",
        "distanceBetweenGeometriesKm"
      ],
      "description": "This function gives the great-circle distance in kilometres between the nearest points of two GeoJSON geometries. The rules are in the description of this module. The model is a sphere.",
      "params": [
        "a",
        "b",
        "radiusKm"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/Geometry",
            "description": "The first geometry."
          },
          "b": {
            "$ref": "#/$defs/Geometry",
            "description": "The second geometry."
          },
          "radiusKm": {
            "type": "number",
            "description": "The radius of the sphere, more than 0. The default is `EARTH_MEAN_RADIUS_KM`."
          }
        },
        "required": [
          "a",
          "b"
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
      "name": "distanceBetweenGeometriesMeters",
      "path": [
        "geo",
        "distanceBetweenGeometriesMeters"
      ],
      "description": "This function gives the great-circle distance in metres between the nearest points of two GeoJSON geometries. It uses the rules of `distanceBetweenGeometriesKm`.",
      "params": [
        "a",
        "b",
        "radiusMeters"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/Geometry",
            "description": "The first geometry."
          },
          "b": {
            "$ref": "#/$defs/Geometry",
            "description": "The second geometry."
          },
          "radiusMeters": {
            "type": "number",
            "description": "The radius of the sphere, more than 0. The default is `EARTH_MEAN_RADIUS_METERS`."
          }
        },
        "required": [
          "a",
          "b"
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
      "name": "distanceKm",
      "path": [
        "geo",
        "distanceKm"
      ],
      "description": "This function gives the great-circle distance between two points in kilometres. The model is a sphere. On the ellipsoid of WGS84, the true distance can be different by up to approximately 0.6 %.",
      "params": [
        "a",
        "b",
        "radiusKm"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/LatLon",
            "description": "The first point."
          },
          "b": {
            "$ref": "#/$defs/LatLon",
            "description": "The second point."
          },
          "radiusKm": {
            "type": "number",
            "description": "The radius of the sphere, more than 0. The default is `EARTH_MEAN_RADIUS_KM`."
          }
        },
        "required": [
          "a",
          "b"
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
      "name": "distanceMeters",
      "path": [
        "geo",
        "distanceMeters"
      ],
      "description": "This function gives the great-circle distance between two points in metres. The model is a sphere.",
      "params": [
        "a",
        "b",
        "radiusMeters"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/LatLon",
            "description": "The first point."
          },
          "b": {
            "$ref": "#/$defs/LatLon",
            "description": "The second point."
          },
          "radiusMeters": {
            "type": "number",
            "description": "The radius of the sphere, more than 0. The default is `EARTH_MEAN_RADIUS_METERS`."
          }
        },
        "required": [
          "a",
          "b"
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
      "name": "distanceToGeometryKm",
      "path": [
        "geo",
        "distanceToGeometryKm"
      ],
      "description": "This function gives the great-circle distance in kilometres from a point to the nearest point of a GeoJSON geometry. The rules are in the description of this module. The model is a sphere.",
      "params": [
        "point",
        "geometry",
        "radiusKm"
      ],
      "input": {
        "type": "object",
        "properties": {
          "point": {
            "$ref": "#/$defs/LatLon",
            "description": "The point."
          },
          "geometry": {
            "$ref": "#/$defs/Geometry",
            "description": "The GeoJSON geometry."
          },
          "radiusKm": {
            "type": "number",
            "description": "The radius of the sphere, more than 0. The default is `EARTH_MEAN_RADIUS_KM`."
          }
        },
        "required": [
          "point",
          "geometry"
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
      "name": "distanceToGeometryMeters",
      "path": [
        "geo",
        "distanceToGeometryMeters"
      ],
      "description": "This function gives the great-circle distance in metres from a point to the nearest point of a GeoJSON geometry. It uses the rules of `distanceToGeometryKm`.",
      "params": [
        "point",
        "geometry",
        "radiusMeters"
      ],
      "input": {
        "type": "object",
        "properties": {
          "point": {
            "$ref": "#/$defs/LatLon",
            "description": "The point."
          },
          "geometry": {
            "$ref": "#/$defs/Geometry",
            "description": "The GeoJSON geometry."
          },
          "radiusMeters": {
            "type": "number",
            "description": "The radius of the sphere, more than 0. The default is `EARTH_MEAN_RADIUS_METERS`."
          }
        },
        "required": [
          "point",
          "geometry"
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
      "name": "followsRightHandRule",
      "path": [
        "geo",
        "followsRightHandRule"
      ],
      "description": "This function gives `true` when the polygon follows the right-hand rule of RFC 7946 (section 3.1.6): each exterior ring is counterclockwise, and each hole is clockwise. A degenerate ring does not follow the rule.",
      "params": [
        "polygon"
      ],
      "input": {
        "type": "object",
        "properties": {
          "polygon": {
            "anyOf": [
              {
                "$ref": "#/$defs/MultiPolygon"
              },
              {
                "$ref": "#/$defs/Polygon"
              }
            ],
            "description": "The Polygon or the MultiPolygon."
          }
        },
        "required": [
          "polygon"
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
      "name": "fromGeoJsonBBox",
      "path": [
        "geo",
        "fromGeoJsonBBox"
      ],
      "description": "This function reads a GeoJSON bounding box of 4 or 6 numbers, with the rules of `parseGeoJson`. It examines the altitudes, and then it ignores them. It gives a box with longitudes from -180 to 180, with no rounding:",
      "params": [
        "bbox"
      ],
      "input": {
        "type": "object",
        "properties": {
          "bbox": {
            "type": "array",
            "items": {
              "type": "number"
            },
            "description": "The numbers of the box, for example `[west, south, east, north]`."
          }
        },
        "required": [
          "bbox"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/BBox"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "fromPosition",
      "path": [
        "geo",
        "fromPosition"
      ],
      "description": "This function gives the point of a GeoJSON position. It ignores the altitude. The longitude of the result is normalized.",
      "params": [
        "position"
      ],
      "input": {
        "type": "object",
        "properties": {
          "position": {
            "type": "array",
            "items": {
              "type": "number"
            },
            "description": "The position `[lon, lat]`, or `[lon, lat, altitude]`."
          }
        },
        "required": [
          "position"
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
      "name": "fromUnitVector",
      "path": [
        "geo",
        "fromUnitVector"
      ],
      "description": "This function gives the point in the direction of a vector from the center of a sphere. The vector can have each length other than 0. The longitude of the result is normalized.",
      "params": [
        "vector"
      ],
      "input": {
        "type": "object",
        "properties": {
          "vector": {
            "$ref": "#/$defs/UnitVector",
            "description": "The vector from the center of the sphere."
          }
        },
        "required": [
          "vector"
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
      "name": "geodesicDirect",
      "path": [
        "geo",
        "geodesicDirect"
      ],
      "description": "This function gives the point at a distance along the geodesic from a start point with an initial bearing. It also gives the bearing of the geodesic at that point.",
      "params": [
        "from",
        "bearingDegrees",
        "meters",
        "ellipsoid"
      ],
      "input": {
        "type": "object",
        "properties": {
          "from": {
            "$ref": "#/$defs/LatLon",
            "description": "The start point."
          },
          "bearingDegrees": {
            "type": "number",
            "description": "The initial bearing in degrees clockwise from north. Each finite value is correct."
          },
          "meters": {
            "type": "number",
            "description": "The distance along the geodesic in metres. Each finite value is correct."
          },
          "ellipsoid": {
            "$ref": "#/$defs/Ellipsoid",
            "description": "The ellipsoid. The default is `WGS84`."
          }
        },
        "required": [
          "from",
          "bearingDegrees",
          "meters"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/GeodesicDirect"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "geodesicInverse",
      "path": [
        "geo",
        "geodesicInverse"
      ],
      "description": "This function gives the geodesic between two points on an ellipsoid: its length and its bearings at the two ends. The geodesic is the shortest path between the two points on the ellipsoid.",
      "params": [
        "from",
        "to",
        "ellipsoid"
      ],
      "input": {
        "type": "object",
        "properties": {
          "from": {
            "$ref": "#/$defs/LatLon",
            "description": "The first point."
          },
          "to": {
            "$ref": "#/$defs/LatLon",
            "description": "The second point."
          },
          "ellipsoid": {
            "$ref": "#/$defs/Ellipsoid",
            "description": "The ellipsoid. The default is `WGS84`."
          }
        },
        "required": [
          "from",
          "to"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/GeodesicInverse"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "geohashNeighbor",
      "path": [
        "geo",
        "geohashNeighbor"
      ],
      "description": "This function gives the neighbor of a cell in a direction, with the same precision. The longitude wraps at the antimeridian. Past a pole, the result is `undefined`.",
      "params": [
        "hash",
        "direction"
      ],
      "input": {
        "type": "object",
        "properties": {
          "hash": {
            "type": "string",
            "description": "The geohash of the cell."
          },
          "direction": {
            "$ref": "#/$defs/GeohashDirection",
            "description": "The compass direction from the cell to the neighbor."
          }
        },
        "required": [
          "hash",
          "direction"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "string"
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
      "name": "geohashNeighbors",
      "path": [
        "geo",
        "geohashNeighbors"
      ],
      "description": "This function gives the eight neighbors of a cell. A neighbor past a pole is `undefined`.",
      "params": [
        "hash"
      ],
      "input": {
        "type": "object",
        "properties": {
          "hash": {
            "type": "string",
            "description": "The geohash of the cell."
          }
        },
        "required": [
          "hash"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/GeohashNeighbors"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "geohashesInBBox",
      "path": [
        "geo",
        "geohashesInBBox"
      ],
      "description": "This function gives the geohashes of the cells that cover a closed box, with one precision. The list has each cell that has a point of the box one time, with the rule of `geohash` for a point on an edge. So a cell that touches the box only on the south edge or the west edge of the box is not in the list. A cell that touches the box only on the north edge or the east edge of the box is in the list. The order is from south to north, then from west to east. A box that crosses the antimeridian is correct.",
      "params": [
        "box",
        "precision",
        "maxCells"
      ],
      "input": {
        "type": "object",
        "properties": {
          "box": {
            "$ref": "#/$defs/BBox",
            "description": "The box, in degrees."
          },
          "precision": {
            "type": "number",
            "description": "The number of characters, from 1 to 12."
          },
          "maxCells": {
            "type": "number",
            "description": "The limit of the number of cells. It must not be `NaN` or less than 0. The default is\n`DEFAULT_MAX_GEOHASH_CELLS`."
          }
        },
        "required": [
          "box",
          "precision"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "string"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "gridRegion",
      "path": [
        "geo",
        "gridRegion"
      ],
      "description": "This function gives the region of a grid where each value is at `level` or more. The module documentation gives the rules. A region with no point gives an empty `MultiPolygon`.",
      "params": [
        "grid",
        "level",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "grid": {
            "$ref": "#/$defs/ValueGrid",
            "description": "The grid of values."
          },
          "level": {
            "type": "number",
            "description": "The level, a finite number."
          },
          "options": {
            "$ref": "#/$defs/GridRegionOptions",
            "description": "The tolerance of the simplification."
          }
        },
        "required": [
          "grid",
          "level"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/MultiPolygon"
          },
          {
            "$ref": "#/$defs/Polygon"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "groupsWithinKm",
      "path": [
        "geo",
        "groupsWithinKm"
      ],
      "description": "This function puts the points in groups by a great-circle distance on a sphere. Two points are in one group when a chain of points joins them with a distance of `km` or less at each step.",
      "params": [
        "points",
        "km",
        "radiusKm"
      ],
      "input": {
        "type": "object",
        "properties": {
          "points": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/LatLon"
            },
            "description": "The points."
          },
          "km": {
            "type": "number",
            "description": "The longest step of a chain in kilometres, 0 or more."
          },
          "radiusKm": {
            "type": "number",
            "description": "The radius of the sphere, more than 0. The default is `EARTH_MEAN_RADIUS_KM`."
          }
        },
        "required": [
          "points",
          "km"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "items": {
            "type": "number"
          }
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "horizonAngle",
      "path": [
        "geo",
        "horizonAngle"
      ],
      "description": "This function gives the horizon of one ray: the highest angle from the eye to a point of the ray, in degrees.",
      "params": [
        "eyeHeightMeters",
        "samples"
      ],
      "input": {
        "type": "object",
        "properties": {
          "eyeHeightMeters": {
            "type": "number",
            "description": "The height of the eye, in metres above the datum of the points"
          },
          "samples": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/RaySample"
            },
            "description": "The points of the ray"
          }
        },
        "required": [
          "eyeHeightMeters",
          "samples"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "type": "number"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "horizonAt",
      "path": [
        "geo",
        "horizonAt"
      ],
      "description": "This function gives the angle of a horizon at an azimuth, with a linear step between the two nearest rays.",
      "params": [
        "angles",
        "azimuthDeg"
      ],
      "input": {
        "type": "object",
        "properties": {
          "angles": {
            "type": "array",
            "items": {
              "type": "number"
            },
            "description": "The angle of each ray, in degrees"
          },
          "azimuthDeg": {
            "type": "number",
            "description": "The azimuth, in degrees from the north. Each finite value is correct."
          }
        },
        "required": [
          "angles",
          "azimuthDeg"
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
      "name": "horizonShade",
      "path": [
        "geo",
        "horizonShade"
      ],
      "description": "This function gives the share of the direct sun of the steps that a horizon blocks, from 0 to 1.",
      "params": [
        "steps",
        "horizon",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "steps": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/SunStep"
            },
            "description": "The places of the sun, for example from `sunPath`"
          },
          "horizon": {
            "type": "array",
            "items": {
              "type": "number"
            },
            "description": "The angle of each ray, as `horizonAt` reads them"
          },
          "options": {
            "$ref": "#/$defs/HorizonShadeOptions",
            "description": "A second horizon below which a step does not count"
          }
        },
        "required": [
          "steps",
          "horizon"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "type": "number"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "initialBearing",
      "path": [
        "geo",
        "initialBearing"
      ],
      "description": "This function gives the initial bearing of the great circle from `from` to `to`, in degrees clockwise from north. The result is from 0 to less than 360.",
      "params": [
        "from",
        "to"
      ],
      "input": {
        "type": "object",
        "properties": {
          "from": {
            "$ref": "#/$defs/LatLon",
            "description": "The start point."
          },
          "to": {
            "$ref": "#/$defs/LatLon",
            "description": "The end point."
          }
        },
        "required": [
          "from",
          "to"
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
      "name": "intermediatePoint",
      "path": [
        "geo",
        "intermediatePoint"
      ],
      "description": "This function gives the point at a part of the way along the great circle from `from` to `to`. A part of 0 gives the start, 0.5 gives the middle, and 1 gives the end. The longitude of the result is normalized.",
      "params": [
        "from",
        "to",
        "part"
      ],
      "input": {
        "type": "object",
        "properties": {
          "from": {
            "$ref": "#/$defs/LatLon",
            "description": "The start point."
          },
          "to": {
            "$ref": "#/$defs/LatLon",
            "description": "The end point."
          },
          "part": {
            "type": "number",
            "description": "The part of the way, as a number. Each finite value is correct."
          }
        },
        "required": [
          "from",
          "to",
          "part"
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
      "name": "joinLines",
      "path": [
        "geo",
        "joinLines"
      ],
      "description": "This function joins lines with a common end into longer lines, for example the ways of one street. Each input line goes into one result line, forward or reversed.",
      "params": [
        "lines"
      ],
      "input": {
        "type": "object",
        "properties": {
          "lines": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {
                "type": "array",
                "prefixItems": [
                  {
                    "type": "number"
                  },
                  {
                    "type": "number"
                  }
                ],
                "items": {
                  "type": "number"
                },
                "minItems": 2
              }
            },
            "description": "The lines. Each line has two or more positions."
          }
        },
        "required": [
          "lines"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "number"
              },
              {
                "type": "number"
              }
            ],
            "items": {
              "type": "number"
            },
            "minItems": 2
          }
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "latLon",
      "path": [
        "geo",
        "latLon"
      ],
      "description": "This function gives a point with a normalized longitude.",
      "params": [
        "lat",
        "lon"
      ],
      "input": {
        "type": "object",
        "properties": {
          "lat": {
            "type": "number",
            "description": "The latitude in degrees, from -90 to 90."
          },
          "lon": {
            "type": "number",
            "description": "The longitude in degrees. Each finite value is correct."
          }
        },
        "required": [
          "lat",
          "lon"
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
      "name": "lengthNearLines",
      "path": [
        "geo",
        "lengthNearLines"
      ],
      "description": "This function gives the length of the parts of a line that are within a distance of other lines. For example, the length of the edge of a parcel along a road (its frontage), or the length of a path along a river.",
      "params": [
        "line",
        "others",
        "withinMeters",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "line": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "items": {
                "type": "number"
              },
              "minItems": 2
            },
            "description": "The positions of the line, two or more."
          },
          "others": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {
                "type": "array",
                "prefixItems": [
                  {
                    "type": "number"
                  },
                  {
                    "type": "number"
                  }
                ],
                "items": {
                  "type": "number"
                },
                "minItems": 2
              }
            },
            "description": "The other lines. Each line has two or more positions. An empty list gives 0."
          },
          "withinMeters": {
            "type": "number",
            "description": "The distance, 0 or more."
          },
          "options": {
            "$ref": "#/$defs/LineOptions",
            "description": "The plane of the measures."
          }
        },
        "required": [
          "line",
          "others",
          "withinMeters"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LengthNearLines"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "lineOfSight",
      "path": [
        "geo",
        "lineOfSight"
      ],
      "description": "This function gives the line of sight from an eye to a target over a grid of heights. The module documentation gives the rules.",
      "params": [
        "grid",
        "eye",
        "target",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "grid": {
            "$ref": "#/$defs/ValueGrid",
            "description": "The heights in metres, on a regular grid in longitude and latitude."
          },
          "eye": {
            "$ref": "#/$defs/LatLon",
            "description": "The point of the eye."
          },
          "target": {
            "$ref": "#/$defs/LatLon",
            "description": "The point of the target."
          },
          "options": {
            "$ref": "#/$defs/SightOptions",
            "description": "The heights above the ground, the curve of the Earth and the value of no data."
          }
        },
        "required": [
          "grid",
          "eye",
          "target"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Sight"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "locatePoint",
      "path": [
        "geo",
        "locatePoint"
      ],
      "description": "This function gives the location of a point against a Polygon or a MultiPolygon: `inside`, `boundary` or `outside`. The rules are in the description of this module. A point on the boundary of one part and inside another part is `inside`. A closed polygon contains the point when the result is not `outside`.",
      "params": [
        "point",
        "polygon"
      ],
      "input": {
        "type": "object",
        "properties": {
          "point": {
            "$ref": "#/$defs/LatLon",
            "description": "The point."
          },
          "polygon": {
            "anyOf": [
              {
                "$ref": "#/$defs/MultiPolygon"
              },
              {
                "$ref": "#/$defs/Polygon"
              }
            ],
            "description": "The Polygon or the MultiPolygon."
          }
        },
        "required": [
          "point",
          "polygon"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PointLocation"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "nearestNode",
      "path": [
        "geo",
        "nearestNode"
      ],
      "description": "This function gives the node of a road graph that is nearest to a point, with the distance from `distanceMeters`. Two nodes at the same distance give the first in the order of `graph.nodes`.",
      "params": [
        "graph",
        "point"
      ],
      "input": {
        "type": "object",
        "properties": {
          "graph": {
            "$ref": "#/$defs/RoadGraph",
            "description": "The road graph."
          },
          "point": {
            "$ref": "#/$defs/LatLon",
            "description": "The point."
          }
        },
        "required": [
          "graph",
          "point"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/NearestNode"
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
      "name": "nearestOnLine",
      "path": [
        "geo",
        "nearestOnLine"
      ],
      "description": "This function gives the nearest point of a line to a point: the distance, the distance along the line, and the side. For many points on one line, use `lineReference`. Its rules apply.",
      "params": [
        "line",
        "point",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "line": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "items": {
                "type": "number"
              },
              "minItems": 2
            },
            "description": "The positions of the line, two or more."
          },
          "point": {
            "$ref": "#/$defs/LatLon",
            "description": "The point."
          },
          "options": {
            "$ref": "#/$defs/LineOptions",
            "description": "The plane of the measures."
          }
        },
        "required": [
          "line",
          "point"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/NearestOnLine"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "normalizeLon",
      "path": [
        "geo",
        "normalizeLon"
      ],
      "description": "This function gives the longitude in the range from -180 to less than 180. A longitude of 180 becomes -180, and -0 becomes 0. The result has no rounding: it is the longitude plus a multiple of 360. So the function does not change a longitude that is already in the range, other than -0.",
      "params": [
        "lon"
      ],
      "input": {
        "type": "object",
        "properties": {
          "lon": {
            "type": "number",
            "description": "The longitude in degrees. Each finite value is correct."
          }
        },
        "required": [
          "lon"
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
      "name": "overlapAreaSquareMeters",
      "path": [
        "geo",
        "overlapAreaSquareMeters"
      ],
      "description": "This function gives the area of the overlap of two Polygons or MultiPolygons on an ellipsoid, in square metres. It is `commonAreaSquareMeters([a, b], ellipsoid)`.",
      "params": [
        "a",
        "b",
        "ellipsoid"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "anyOf": [
              {
                "$ref": "#/$defs/MultiPolygon"
              },
              {
                "$ref": "#/$defs/Polygon"
              }
            ],
            "description": "The first polygon. The holes of a polygon must be inside its exterior, and the polygons of a\nMultiPolygon must not overlap."
          },
          "b": {
            "anyOf": [
              {
                "$ref": "#/$defs/MultiPolygon"
              },
              {
                "$ref": "#/$defs/Polygon"
              }
            ],
            "description": "The second polygon, with the same rules."
          },
          "ellipsoid": {
            "$ref": "#/$defs/Ellipsoid",
            "description": "The ellipsoid. The default is `WGS84`."
          }
        },
        "required": [
          "a",
          "b"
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
      "name": "planeFit",
      "path": [
        "geo",
        "planeFit"
      ],
      "description": "This function gives the plane of least squares `z = a + east * x + north * y` through points, or `null`.",
      "params": [
        "points"
      ],
      "input": {
        "type": "object",
        "properties": {
          "points": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/HeightPoint"
            },
            "description": "The points, with `x` to the east and `y` to the north, in metres"
          }
        },
        "required": [
          "points"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "$ref": "#/$defs/PlaneFit"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "pointAlongLine",
      "path": [
        "geo",
        "pointAlongLine"
      ],
      "description": "This function gives the point at a distance along a line, moved by an offset to the left or to the right. For many points on one line, use `lineReference`. Its rules apply.",
      "params": [
        "line",
        "alongMeters",
        "offsetMeters",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "line": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "items": {
                "type": "number"
              },
              "minItems": 2
            },
            "description": "The positions of the line, two or more."
          },
          "alongMeters": {
            "type": "number",
            "description": "The distance from the first position. A value out of the range from 0 to the length gives an end."
          },
          "offsetMeters": {
            "type": "number",
            "description": "The offset to the left. A negative value goes to the right. The default is 0."
          },
          "options": {
            "$ref": "#/$defs/LineOptions",
            "description": "The plane of the measures."
          }
        },
        "required": [
          "line",
          "alongMeters"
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
      "name": "pointLocator",
      "path": [
        "geo",
        "pointLocator"
      ],
      "description": "This function examines a Polygon or a MultiPolygon one time, and gives a function that locates a point against it. The result for each point is the same as the result of `locatePoint`. The rules are in the description of the module of `locatePoint`. The procedure calls the function that it gives with the inputs point, and gives the result.",
      "params": [
        "polygon"
      ],
      "secondCall": [
        "point"
      ],
      "input": {
        "type": "object",
        "properties": {
          "polygon": {
            "anyOf": [
              {
                "$ref": "#/$defs/MultiPolygon"
              },
              {
                "$ref": "#/$defs/Polygon"
              }
            ],
            "description": "The Polygon or the MultiPolygon."
          },
          "point": {
            "$ref": "#/$defs/LatLon"
          }
        },
        "required": [
          "polygon",
          "point"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PointLocation"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "polygonIntersectsBBox",
      "path": [
        "geo",
        "polygonIntersectsBBox"
      ],
      "description": "This function gives `true` when a closed polygon and a closed box have a common point. A box that crosses the antimeridian is two rectangles, one on each side.",
      "params": [
        "polygon",
        "box"
      ],
      "input": {
        "type": "object",
        "properties": {
          "polygon": {
            "anyOf": [
              {
                "$ref": "#/$defs/MultiPolygon"
              },
              {
                "$ref": "#/$defs/Polygon"
              }
            ],
            "description": "The Polygon or the MultiPolygon."
          },
          "box": {
            "$ref": "#/$defs/BBox",
            "description": "The box, in degrees."
          }
        },
        "required": [
          "polygon",
          "box"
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
      "name": "polygonsIntersect",
      "path": [
        "geo",
        "polygonsIntersect"
      ],
      "description": "This function gives `true` when two closed polygons have a common point. Polygons that touch at one point intersect. A polygon in a hole of the other polygon does not intersect it, unless they touch. The rules are in the description of this module. The result is the same when `a` and `b` change places.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "anyOf": [
              {
                "$ref": "#/$defs/MultiPolygon"
              },
              {
                "$ref": "#/$defs/Polygon"
              }
            ],
            "description": "The first Polygon or MultiPolygon."
          },
          "b": {
            "anyOf": [
              {
                "$ref": "#/$defs/MultiPolygon"
              },
              {
                "$ref": "#/$defs/Polygon"
              }
            ],
            "description": "The second Polygon or MultiPolygon."
          }
        },
        "required": [
          "a",
          "b"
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
      "name": "regionSimplifier",
      "path": [
        "geo",
        "regionSimplifier"
      ],
      "description": "This function prepares the simplification of regions that share borders. It gives a function that simplifies the regions for one tolerance. Thus a map makes the shared arcs one time and simplifies them for each zoom level. The procedure calls the function that it gives with the inputs toleranceKm, and gives the result.",
      "params": [
        "regions",
        "radiusKm"
      ],
      "secondCall": [
        "toleranceKm"
      ],
      "input": {
        "type": "object",
        "properties": {
          "regions": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Region"
            },
            "description": "The Polygons and MultiPolygons. Regions that share a border must have equal positions on it."
          },
          "radiusKm": {
            "type": "number",
            "description": "The radius of the sphere, more than 0. The default is `EARTH_MEAN_RADIUS_KM`."
          },
          "toleranceKm": {
            "type": "number"
          }
        },
        "required": [
          "regions",
          "toleranceKm"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Region"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "rewind",
      "path": [
        "geo",
        "rewind"
      ],
      "description": "This function gives a copy of the polygon that follows the right-hand rule of RFC 7946. It reverses each clockwise exterior ring and each counterclockwise hole. It does not change a degenerate ring. The copy keeps the other members of the object.",
      "params": [
        "polygon"
      ],
      "input": {
        "type": "object",
        "properties": {
          "polygon": {
            "anyOf": [
              {
                "$ref": "#/$defs/MultiPolygon"
              },
              {
                "$ref": "#/$defs/Polygon"
              }
            ],
            "description": "The Polygon or the MultiPolygon."
          }
        },
        "required": [
          "polygon"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/MultiPolygon"
          },
          {
            "$ref": "#/$defs/Polygon"
          }
        ]
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "ringWinding",
      "path": [
        "geo",
        "ringWinding"
      ],
      "description": "This function gives the winding of a ring in the plane of longitude and latitude: the sign of its exact signed area. The sum uses exact dyadic numbers, so a rounding error cannot change the result. For a ring that crosses itself, the result is the sign of the sum of the signed areas of its loops.",
      "params": [
        "ring"
      ],
      "input": {
        "type": "object",
        "properties": {
          "ring": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "items": {
                "type": "number"
              },
              "minItems": 2
            },
            "description": "The positions of the ring. The first position and the last position are equal."
          }
        },
        "required": [
          "ring"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RingWinding"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "roadGraph",
      "path": [
        "geo",
        "roadGraph"
      ],
      "description": "This function makes the road graph of a travel mode from GeoJSON lines, for example the ways of OpenStreetMap.",
      "params": [
        "features",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "features": {
            "anyOf": [
              {
                "$ref": "#/$defs/FeatureCollection_Feature_Geometry_null_GeoJsonProperties"
              },
              {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/Feature_Geometry_null_GeoJsonProperties"
                }
              }
            ],
            "description": "The features, or a feature collection."
          },
          "options": {
            "$ref": "#/$defs/RoadGraphOptions",
            "description": "The travel mode, and the functions that read the tags and the keys."
          }
        },
        "required": [
          "features",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RoadGraph"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "routeLine",
      "path": [
        "geo",
        "routeLine"
      ],
      "description": "This function gives the GeoJSON line of a route, from the lines of its edges, and its length.",
      "params": [
        "graph",
        "edges"
      ],
      "input": {
        "type": "object",
        "properties": {
          "graph": {
            "$ref": "#/$defs/RoadGraph",
            "description": "The road graph of the route."
          },
          "edges": {
            "type": "array",
            "items": {
              "type": "number"
            },
            "description": "The indices of the edges in `graph.edges`, in the order of the route."
          }
        },
        "required": [
          "graph",
          "edges"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RouteLine"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "routeSteps",
      "path": [
        "geo",
        "routeSteps"
      ],
      "description": "This function gives the steps of a route for a route on paper: a leg for each road, with its turn, and the arrival.",
      "params": [
        "graph",
        "edges",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "graph": {
            "$ref": "#/$defs/RoadGraph",
            "description": "The road graph of the route."
          },
          "edges": {
            "type": "array",
            "items": {
              "type": "number"
            },
            "description": "The indices of the edges of the route in `graph.edges`."
          },
          "options": {
            "$ref": "#/$defs/RouteStepsOptions",
            "description": "The features of the graph, the tag reader, the name of a road and the shortest leg."
          }
        },
        "required": [
          "graph",
          "edges"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/RouteStep"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "simplifyLines",
      "path": [
        "geo",
        "simplifyLines"
      ],
      "description": "This function simplifies lines, for example the roads of a map at a small scale, with the method of Douglas and Peucker. It gives one line for each line of the input, in the same direction. Each position of the result is a position of the input.",
      "params": [
        "lines",
        "toleranceKm",
        "radiusKm"
      ],
      "input": {
        "type": "object",
        "properties": {
          "lines": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {
                "type": "array",
                "prefixItems": [
                  {
                    "type": "number"
                  },
                  {
                    "type": "number"
                  }
                ],
                "items": {
                  "type": "number"
                },
                "minItems": 2
              }
            },
            "description": "The lines: each one is a list of two or more positions."
          },
          "toleranceKm": {
            "type": "number",
            "description": "The largest distance in kilometres from a removed position to the result, 0 or more."
          },
          "radiusKm": {
            "type": "number",
            "description": "The radius of the sphere, more than 0. The default is `EARTH_MEAN_RADIUS_KM`."
          }
        },
        "required": [
          "lines",
          "toleranceKm"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "number"
              },
              {
                "type": "number"
              }
            ],
            "items": {
              "type": "number"
            },
            "minItems": 2
          }
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "simplifyRegions",
      "path": [
        "geo",
        "simplifyRegions"
      ],
      "description": "This function simplifies regions that share borders, for example the counties of a state, with the method of Douglas and Peucker. It gives one region for each region of the input, with the same type.",
      "params": [
        "regions",
        "toleranceKm",
        "radiusKm"
      ],
      "input": {
        "type": "object",
        "properties": {
          "regions": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Region"
            },
            "description": "The Polygons and MultiPolygons. Regions that share a border must have equal positions on it."
          },
          "toleranceKm": {
            "type": "number",
            "description": "The largest distance in kilometres from a removed position to the result, 0 or more."
          },
          "radiusKm": {
            "type": "number",
            "description": "The radius of the sphere, more than 0. The default is `EARTH_MEAN_RADIUS_KM`."
          }
        },
        "required": [
          "regions",
          "toleranceKm"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Region"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "slopeAspect",
      "path": [
        "geo",
        "slopeAspect"
      ],
      "description": "This function gives the slope and the aspect of a plane. The aspect is the azimuth of the direction down the slope. For example, a plane that rises to the north has the aspect 180: it faces south.",
      "params": [
        "plane",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "plane": {
            "$ref": "#/$defs/PlaneGradient",
            "description": "The gradient of the plane"
          },
          "options": {
            "$ref": "#/$defs/SlopeAspectOptions",
            "description": "The slope of a flat plane"
          }
        },
        "required": [
          "plane"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/SlopeAspect"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "snapToRoad",
      "path": [
        "geo",
        "snapToRoad"
      ],
      "description": "This function connects a point to a road graph. It gives the nearest node, or a new node at the nearest point of an edge.",
      "params": [
        "graph",
        "point",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "graph": {
            "$ref": "#/$defs/RoadGraph",
            "description": "The road graph."
          },
          "point": {
            "$ref": "#/$defs/LatLon",
            "description": "The point to connect."
          },
          "options": {
            "$ref": "#/$defs/SnapOptions",
            "description": "The tolerance at the ends of an edge."
          }
        },
        "required": [
          "graph",
          "point"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/RoadSnap"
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
      "name": "sunDay",
      "path": [
        "geo",
        "sunDay"
      ],
      "description": "This function gives the sunrise, the solar noon and the sunset at a point on a date, or a polar day or night.",
      "params": [
        "point",
        "date",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "point": {
            "$ref": "#/$defs/LatLon",
            "description": "The point, with a latitude from -90 to 90"
          },
          "date": {
            "type": "string",
            "description": "The date, `YYYY-MM-DD`"
          },
          "options": {
            "$ref": "#/$defs/SunDayOptions",
            "description": "The altitude of the sun at sunrise and sunset"
          }
        },
        "required": [
          "point",
          "date"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/SunDay"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "sunPath",
      "path": [
        "geo",
        "sunPath"
      ],
      "description": "This function gives the place of the sun at each step of the solar time on a day, when the sun is above the horizon.",
      "params": [
        "latitudeDeg",
        "declinationDeg",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "latitudeDeg": {
            "type": "number",
            "description": "The latitude of the point, from -90 to 90"
          },
          "declinationDeg": {
            "type": "number",
            "description": "The declination of the sun, from -90 to 90"
          },
          "options": {
            "$ref": "#/$defs/SunPathOptions",
            "description": "The step between two times"
          }
        },
        "required": [
          "latitudeDeg",
          "declinationDeg"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/SunStep"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "sunPosition",
      "path": [
        "geo",
        "sunPosition"
      ],
      "description": "This function gives the place of the sun at an instant, with the low-precision formulas of The Astronomical Almanac.",
      "params": [
        "at"
      ],
      "input": {
        "type": "object",
        "properties": {
          "at": {
            "type": "number",
            "description": "The instant, in milliseconds from the Unix epoch"
          }
        },
        "required": [
          "at"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/SunPosition"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "toGeoJsonBBox",
      "path": [
        "geo",
        "toGeoJsonBBox"
      ],
      "description": "This function gives the GeoJSON form `[west, south, east, north]` of a box.",
      "params": [
        "box"
      ],
      "input": {
        "type": "object",
        "properties": {
          "box": {
            "$ref": "#/$defs/BBox",
            "description": "The box, in degrees."
          }
        },
        "required": [
          "box"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/GeoJsonBBox"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "toPosition",
      "path": [
        "geo",
        "toPosition"
      ],
      "description": "This function gives the GeoJSON position `[lon, lat]` of a point.",
      "params": [
        "point"
      ],
      "input": {
        "type": "object",
        "properties": {
          "point": {
            "$ref": "#/$defs/LatLon",
            "description": "The point."
          }
        },
        "required": [
          "point"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "prefixItems": [
          {
            "type": "number"
          },
          {
            "type": "number"
          }
        ],
        "items": {
          "type": "number"
        },
        "minItems": 2
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "toUnitVector",
      "path": [
        "geo",
        "toUnitVector"
      ],
      "description": "This function gives the unit vector of a point, from the center of a sphere to the point. A drawing in 3D multiplies the vector by its radius.",
      "params": [
        "point"
      ],
      "input": {
        "type": "object",
        "properties": {
          "point": {
            "$ref": "#/$defs/LatLon",
            "description": "The point."
          }
        },
        "required": [
          "point"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/UnitVector"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "usState",
      "path": [
        "geo",
        "usState"
      ],
      "description": "This function finds a state, the district or a territory by its FIPS code (`\"06\"`) or its postal code (`\"CA\"` or `\"ca\"`).",
      "params": [
        "code"
      ],
      "input": {
        "type": "object",
        "properties": {
          "code": {
            "type": "string",
            "description": "The FIPS code or the postal code."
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
            "$ref": "#/$defs/UsState"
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
      "name": "usStateBox",
      "path": [
        "geo",
        "usStateBox"
      ],
      "description": "This function gives the box of a state, the district or a territory, by its FIPS code or its postal code. The box holds the extreme points of the state and a margin of `US_STATE_BOX_MARGIN_KM`. The box of Alaska crosses the antimeridian, thus its west is more than its east.",
      "params": [
        "code"
      ],
      "input": {
        "type": "object",
        "properties": {
          "code": {
            "type": "string",
            "description": "The FIPS code or the postal code."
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
            "$ref": "#/$defs/BBox"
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
      "name": "usStatesNear",
      "path": [
        "geo",
        "usStatesNear"
      ],
      "description": "This function gives the states, the district and the territories whose box is at `km` or less from a point. The order is the order of the FIPS codes. A state that contains the point is always in the result. The result can also have a state that is farther than `km`, because a box is larger than its state.",
      "params": [
        "point",
        "km"
      ],
      "input": {
        "type": "object",
        "properties": {
          "point": {
            "$ref": "#/$defs/LatLon",
            "description": "The point."
          },
          "km": {
            "type": "number",
            "description": "The distance in kilometres, 0 or more."
          }
        },
        "required": [
          "point",
          "km"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/UsState"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "viewshed",
      "path": [
        "geo",
        "viewshed"
      ],
      "description": "This function gives the sight of each target from a set of eyes over a grid of heights. A target is `visible` when one or more eyes see it. With no eye, each target is `hidden`. The module documentation gives the rules.",
      "params": [
        "grid",
        "eyes",
        "targets",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "grid": {
            "$ref": "#/$defs/ValueGrid",
            "description": "The heights in metres, on a regular grid in longitude and latitude."
          },
          "eyes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/LatLon"
            },
            "description": "The points of the eyes."
          },
          "targets": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/LatLon"
            },
            "description": "The points of the targets, for example the centers of the cells of an area."
          },
          "options": {
            "$ref": "#/$defs/SightOptions",
            "description": "The heights above the ground, the curve of the Earth and the value of no data."
          }
        },
        "required": [
          "grid",
          "eyes",
          "targets"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Viewshed"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "wayAccess",
      "path": [
        "geo",
        "wayAccess"
      ],
      "description": "This function gives the directions of a way for a travel mode, from the tags of the way.",
      "params": [
        "tags",
        "mode"
      ],
      "input": {
        "type": "object",
        "properties": {
          "tags": {
            "anyOf": [
              {
                "type": "null"
              },
              {
                "type": "object",
                "properties": {},
                "additionalProperties": {}
              }
            ],
            "description": "The tags of the way. A way with no tags can be `null` or `undefined`."
          },
          "mode": {
            "anyOf": [
              {
                "const": "drive"
              },
              {
                "const": "walk"
              },
              {
                "$ref": "#/$defs/TravelMode"
              }
            ],
            "description": "The name of the travel mode, or its table."
          }
        },
        "required": [
          "tags",
          "mode"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/WayAccess"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "geohash",
      "reason": "overlay",
      "detail": "The hand-written procedure geo.geohash of this package has this name. It also gives the cell of the hash and checks the longitude."
    },
    {
      "name": "lineReference",
      "reason": "overlay",
      "detail": "The hand-written procedure geo.lineReference of this package has this name. It takes the queries of one line, and gives their answers."
    },
    {
      "name": "parseGeoJson",
      "reason": "overlay",
      "detail": "The hand-written procedure geo.parseGeoJson of this package has this name. It gives the GeoError of a refusal as a record."
    },
    {
      "name": "parseGeometry",
      "reason": "overlay",
      "detail": "The hand-written procedure geo.parseGeometry of this package has this name. It gives the GeoError of a refusal as a record."
    },
    {
      "name": "parseLatLon",
      "reason": "overlay",
      "detail": "The hand-written procedure geo.parseLatLon of this package has this name. It gives the GeoError of a refusal as a record."
    },
    {
      "name": "simplifyRegionsSteps",
      "reason": "output-not-json",
      "detail": "Generator with the value Region[] at its end"
    }
  ],
  "others": {
    "classes": [
      "GeoError"
    ],
    "values": 27,
    "types": 74
  }
};
