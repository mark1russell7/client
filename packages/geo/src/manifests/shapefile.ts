// The manifest of @mark1russell7/geo 0.5.33, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/geo",
  "version": "0.5.33",
  "entry": "./shapefile",
  "namespace": [
    "geo",
    "shapefile"
  ],
  "$defs": {
    "DbfField": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The name of the field."
        },
        "type": {
          "type": "string",
          "description": "The type letter of the field, for example `C` (text), `N` (number), `F` (float), `L` (logical) or `D` (date)."
        },
        "length": {
          "type": "number",
          "description": "The length of the field in each record, in bytes."
        },
        "decimals": {
          "type": "number",
          "description": "The count of the decimal places of a number."
        },
        "offset": {
          "type": "number",
          "description": "The position of the field in each record, in bytes. The first byte of a record is the deletion flag."
        }
      },
      "required": [
        "name",
        "type",
        "length",
        "decimals",
        "offset"
      ]
    },
    "DbfHeader": {
      "type": "object",
      "properties": {
        "records": {
          "type": "number",
          "description": "The count of the records."
        },
        "headerBytes": {
          "type": "number",
          "description": "The length of the header, in bytes. The first record starts at this position."
        },
        "recordBytes": {
          "type": "number",
          "description": "The length of each record, in bytes."
        },
        "fields": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/DbfField"
          }
        }
      },
      "required": [
        "records",
        "headerBytes",
        "recordBytes",
        "fields"
      ]
    },
    "DbfValue": {
      "anyOf": [
        {
          "type": "boolean"
        },
        {
          "type": "null"
        },
        {
          "type": "string"
        },
        {
          "type": "number"
        }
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
    "ShapeKind": {
      "enum": [
        "multipoint",
        "null",
        "point",
        "polygon",
        "polyline"
      ]
    },
    "ShpHeader": {
      "type": "object",
      "properties": {
        "shapeType": {
          "type": "number",
          "description": "The shape type of the file. Each record has this type or the type 0 (null)."
        },
        "fileBytes": {
          "type": "number",
          "description": "The length of the file, in bytes, as the header gives it."
        },
        "bbox": {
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
          "maxItems": 4,
          "description": "The box of all the shapes of the file."
        }
      },
      "required": [
        "shapeType",
        "fileBytes",
        "bbox"
      ]
    },
    "ShpRecord": {
      "type": "object",
      "properties": {
        "number": {
          "type": "number",
          "description": "The record number. The first record has the number 1. Record `n` has the attributes of `.dbf` record `n - 1`."
        },
        "shapeType": {
          "type": "number",
          "description": "The shape type of the record."
        },
        "bbox": {
          "anyOf": [
            {
              "type": "null"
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
                }
              ],
              "minItems": 4,
              "maxItems": 4
            }
          ],
          "description": "The box of the shape, or `null` for a null shape. A point has a box of zero size."
        },
        "parts": {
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
          "description": "The parts of the shape, as positions `[x, y]`. A point has one part with one position. A multipoint has one part with each point. A polyline has a part for each line, and a polygon has a part for each ring."
        }
      },
      "required": [
        "number",
        "shapeType",
        "bbox",
        "parts"
      ]
    }
  },
  "procedures": [
    {
      "name": "dbfRecordOffset",
      "path": [
        "geo",
        "shapefile",
        "dbfRecordOffset"
      ],
      "description": "This function gives the position of the `.dbf` record `index` in the file, in bytes. The first record has the index 0.",
      "params": [
        "header",
        "index"
      ],
      "input": {
        "type": "object",
        "properties": {
          "header": {
            "$ref": "#/$defs/DbfHeader"
          },
          "index": {
            "type": "number"
          }
        },
        "required": [
          "header",
          "index"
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
      "name": "readDbfHeader",
      "path": [
        "geo",
        "shapefile",
        "readDbfHeader"
      ],
      "description": "This function reads the header of a `.dbf` file. The bytes must hold the whole header: 32 bytes, then 32 bytes for each field, then the byte 0x0D. It throws a `GeoError` with the code `shapefile` for a short or incorrect header.",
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
            "x-procedures-typed-array": "Uint8Array"
          }
        },
        "required": [
          "bytes"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/DbfHeader"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readDbfRecord",
      "path": [
        "geo",
        "shapefile",
        "readDbfRecord"
      ],
      "description": "This function reads the `.dbf` record that starts at `offset` of `bytes`. It gives `null` for a deleted record. Text is read as Latin-1, with the spaces at its end removed. A blank number, logical value or date is `null`.",
      "params": [
        "bytes",
        "header",
        "offset"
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
          "header": {
            "$ref": "#/$defs/DbfHeader"
          },
          "offset": {
            "type": "number"
          }
        },
        "required": [
          "bytes",
          "header",
          "offset"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/DbfValue"
            }
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readShpHeader",
      "path": [
        "geo",
        "shapefile",
        "readShpHeader"
      ],
      "description": "This function reads the header of a `.shp` file or of a `.shx` file from its first 100 bytes. It throws a `GeoError` with the code `shapefile` when the bytes are too short or the file code is not 9994.",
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
            "x-procedures-typed-array": "Uint8Array"
          }
        },
        "required": [
          "bytes"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ShpHeader"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readShpRecord",
      "path": [
        "geo",
        "shapefile",
        "readShpRecord"
      ],
      "description": "This function reads the `.shp` record at `offset`. It throws a `GeoError` with the code `shapefile` in two cases. The record is not all in `bytes`, or its counts do not agree with its length.",
      "params": [
        "bytes",
        "offset"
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
          "offset": {
            "type": "number"
          }
        },
        "required": [
          "bytes",
          "offset"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ShpRecord"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "shapeGeometry",
      "path": [
        "geo",
        "shapefile",
        "shapeGeometry"
      ],
      "description": "This function gives the GeoJSON geometry of a record, or `null` for a null shape or a shape with no part.",
      "params": [
        "record"
      ],
      "input": {
        "type": "object",
        "properties": {
          "record": {
            "$ref": "#/$defs/ShpRecord"
          }
        },
        "required": [
          "record"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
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
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "shapeKind",
      "path": [
        "geo",
        "shapefile",
        "shapeKind"
      ],
      "description": "This function gives the kind of a shape type. It throws a `GeoError` with the code `shapefile` for an unknown type.",
      "params": [
        "shapeType"
      ],
      "input": {
        "type": "object",
        "properties": {
          "shapeType": {
            "type": "number"
          }
        },
        "required": [
          "shapeType"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ShapeKind"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "shpRecordBytes",
      "path": [
        "geo",
        "shapefile",
        "shpRecordBytes"
      ],
      "description": "This function gives the length of the `.shp` record at `offset`, with its 8-byte header, in bytes. It gives `null` when the 8 bytes of the record header are not all in `bytes`. A caller that reads in chunks reads this many bytes from `offset` before it uses `readShpRecord`.",
      "params": [
        "bytes",
        "offset"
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
          "offset": {
            "type": "number"
          }
        },
        "required": [
          "bytes",
          "offset"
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
    }
  ],
  "exempt": [],
  "others": {
    "classes": [],
    "values": 3,
    "types": 7
  }
};
