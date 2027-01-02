// The manifest of @mark1russell7/site-pages 0.9.9, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/site-pages",
  "version": "0.9.9",
  "entry": "./explorer",
  "namespace": [
    "sitePages",
    "explorer"
  ],
  "$defs": {
    "AxisSlot": {
      "enum": [
        "x",
        "y"
      ]
    },
    "AxisSpec": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "label": {
          "type": "string"
        },
        "kind": {
          "enum": [
            "levels",
            "number"
          ]
        },
        "log": {
          "type": "boolean"
        },
        "range": {
          "type": "array",
          "prefixItems": [
            {
              "type": "number"
            },
            {
              "type": "number"
            }
          ],
          "minItems": 2,
          "maxItems": 2,
          "description": "The two ends of a number axis."
        },
        "levels": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseValue"
          },
          "description": "The levels of a level axis."
        }
      },
      "required": [
        "id",
        "label",
        "kind",
        "log",
        "range",
        "levels"
      ]
    },
    "CategoricalDimension": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "categorical"
        },
        "levels": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "id": {
          "type": "string",
          "description": "The key of the dimension in the values of a point."
        },
        "label": {
          "type": "string",
          "description": "The name that a view shows."
        },
        "unit": {
          "type": "string",
          "description": "The unit. An empty string means that the dimension has no unit."
        },
        "when": {
          "$ref": "#/$defs/ResponseWhen",
          "description": "With this field, a point has a value only at the stated levels of the parent. Each other point has `null`."
        }
      },
      "required": [
        "kind",
        "levels",
        "id",
        "label",
        "unit"
      ]
    },
    "ContinuousDimension": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "continuous"
        },
        "range": {
          "type": "array",
          "prefixItems": [
            {
              "type": "number"
            },
            {
              "type": "number"
            }
          ],
          "minItems": 2,
          "maxItems": 2,
          "description": "The smallest and the largest value. The first is less than the second."
        },
        "log": {
          "type": "boolean",
          "description": "When true, a model and an axis use the base-10 logarithm of the value. All of the range is above 0."
        },
        "id": {
          "type": "string",
          "description": "The key of the dimension in the values of a point."
        },
        "label": {
          "type": "string",
          "description": "The name that a view shows."
        },
        "unit": {
          "type": "string",
          "description": "The unit. An empty string means that the dimension has no unit."
        },
        "when": {
          "$ref": "#/$defs/ResponseWhen",
          "description": "With this field, a point has a value only at the stated levels of the parent. Each other point has `null`."
        }
      },
      "required": [
        "kind",
        "range",
        "id",
        "label",
        "unit"
      ]
    },
    "CurvePanel": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "curve"
        },
        "slice": {
          "$ref": "#/$defs/ResponseSlice"
        },
        "title": {
          "type": "string",
          "description": "The name of the panel in a view with panels. The only panel of a view has an empty string."
        },
        "level": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            },
            {
              "type": "number"
            }
          ],
          "description": "The value of the facet dimension in this panel."
        }
      },
      "required": [
        "kind",
        "slice",
        "title",
        "level"
      ]
    },
    "DimensionChoice": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "label": {
          "type": "string"
        },
        "disabled": {
          "type": "boolean"
        },
        "reason": {
          "type": "string",
          "description": "The reason of a disabled choice. A good choice has an empty string."
        }
      },
      "required": [
        "id",
        "label",
        "disabled",
        "reason"
      ]
    },
    "ExplorerPanel": {
      "anyOf": [
        {
          "$ref": "#/$defs/CurvePanel"
        },
        {
          "$ref": "#/$defs/PointsPanel"
        },
        {
          "$ref": "#/$defs/SurfacePanel"
        }
      ]
    },
    "ExplorerState": {
      "type": "object",
      "properties": {
        "measure": {
          "type": "string",
          "description": "The id of the measure."
        },
        "x": {
          "type": "string",
          "description": "The id of the dimension of the horizontal axis."
        },
        "y": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "The id of the dimension of the vertical axis of a surface. The value `null` gives a curve."
        },
        "facet": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "The id of the dimension with one panel for each of its values. The value `null` gives one panel."
        },
        "hold": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/ResponseValue"
          },
          "description": "The held value of each dimension. A dimension on an axis keeps its value for a later view."
        }
      },
      "required": [
        "measure",
        "x",
        "y",
        "facet",
        "hold"
      ]
    },
    "ExplorerView": {
      "type": "object",
      "properties": {
        "measure": {
          "$ref": "#/$defs/ResponseMeasure"
        },
        "x": {
          "$ref": "#/$defs/AxisSpec"
        },
        "y": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/AxisSpec"
            }
          ]
        },
        "panels": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ExplorerPanel"
          }
        },
        "log": {
          "type": "boolean",
          "description": "The value `true` gives a log value axis."
        },
        "error": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/ResponseHeldOutError"
            }
          ],
          "description": "The held-out error. A measure with no model has none."
        },
        "errorText": {
          "type": "string",
          "description": "The held-out error in plain words."
        },
        "modelText": {
          "type": "string",
          "description": "The kind of the model in plain words."
        },
        "gridText": {
          "type": "string",
          "description": "The size of the grid of a surface in plain words. A curve has an empty string."
        },
        "rangeText": {
          "type": "string",
          "description": "The places that the range of the measure moved, in plain words. With no such place, this is an empty string."
        },
        "problem": {
          "type": "string",
          "description": "The text of a request that the record refused. A good view has an empty string."
        },
        "steps": {
          "type": "number",
          "description": "The number of values on a continuous axis of this view."
        },
        "elapsedMs": {
          "type": "number",
          "description": "The time of this view in milliseconds."
        },
        "nextCap": {
          "type": "number",
          "description": "The largest number of steps of the next view."
        }
      },
      "required": [
        "measure",
        "x",
        "y",
        "panels",
        "log",
        "error",
        "errorText",
        "modelText",
        "gridText",
        "rangeText",
        "problem",
        "steps",
        "elapsedMs",
        "nextCap"
      ]
    },
    "HoldControl": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "label": {
          "type": "string"
        },
        "kind": {
          "enum": [
            "levels",
            "stops"
          ],
          "description": "The value `levels` gives one button for each level. The value `stops` gives a slider over the measured values."
        },
        "applies": {
          "type": "boolean",
          "description": "The value `false` means that the dimension has no value at the held level of its parent."
        },
        "note": {
          "type": "string",
          "description": "The condition of the dimension, as text. A dimension with no condition has an empty string."
        },
        "options": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/HoldOption"
          }
        },
        "value": {
          "$ref": "#/$defs/ResponseValue"
        }
      },
      "required": [
        "id",
        "label",
        "kind",
        "applies",
        "note",
        "options",
        "value"
      ]
    },
    "HoldOption": {
      "type": "object",
      "properties": {
        "value": {
          "$ref": "#/$defs/ResponseValue"
        },
        "text": {
          "type": "string"
        },
        "disabled": {
          "type": "boolean"
        },
        "reason": {
          "type": "string"
        }
      },
      "required": [
        "value",
        "text",
        "disabled",
        "reason"
      ]
    },
    "NumberTable": {
      "type": "object",
      "properties": {
        "columns": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "rows": {
          "type": "array",
          "items": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        }
      },
      "required": [
        "columns",
        "rows"
      ]
    },
    "OrdinalDimension": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "ordinal"
        },
        "levels": {
          "anyOf": [
            {
              "type": "array",
              "items": {
                "type": "number"
              }
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          ]
        },
        "log": {
          "type": "boolean",
          "description": "When true, a model uses the base-10 logarithm of the level. The levels are numbers above 0."
        },
        "id": {
          "type": "string",
          "description": "The key of the dimension in the values of a point."
        },
        "label": {
          "type": "string",
          "description": "The name that a view shows."
        },
        "unit": {
          "type": "string",
          "description": "The unit. An empty string means that the dimension has no unit."
        },
        "when": {
          "$ref": "#/$defs/ResponseWhen",
          "description": "With this field, a point has a value only at the stated levels of the parent. Each other point has `null`."
        }
      },
      "required": [
        "kind",
        "levels",
        "id",
        "label",
        "unit"
      ]
    },
    "ParsedResponseRecord": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": false
            },
            "faults": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/ResponseFault"
              }
            }
          },
          "required": [
            "ok",
            "faults"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            },
            "record": {
              "$ref": "#/$defs/ResponseRecord"
            }
          },
          "required": [
            "ok",
            "record"
          ]
        }
      ]
    },
    "PlainPoint": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "at": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseValue"
          },
          "description": "The value of each varied dimension."
        },
        "value": {
          "type": "number"
        }
      },
      "required": [
        "id",
        "at",
        "value"
      ]
    },
    "PointsPanel": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "points"
        },
        "points": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PlainPoint"
          }
        },
        "title": {
          "type": "string",
          "description": "The name of the panel in a view with panels. The only panel of a view has an empty string."
        },
        "level": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            },
            {
              "type": "number"
            }
          ],
          "description": "The value of the facet dimension in this panel."
        }
      },
      "required": [
        "kind",
        "points",
        "title",
        "level"
      ]
    },
    "ResponseAbsentPoint": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The id of the point."
        },
        "at": {
          "$ref": "#/$defs/ResponseValue",
          "description": "The value of the varied dimension."
        },
        "reason": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "The id of the declared reason. The value `null` means that the point states no reason."
        },
        "group": {
          "type": "string"
        }
      },
      "required": [
        "id",
        "at",
        "reason"
      ]
    },
    "ResponseBand": {
      "type": "object",
      "properties": {
        "value": {
          "type": "number",
          "description": "The fitted value."
        },
        "low": {
          "type": "number",
          "description": "The low end of the band."
        },
        "high": {
          "type": "number",
          "description": "The high end of the band."
        },
        "nearest": {
          "type": "number",
          "description": "The distance from this place to the nearest measured point with a value of the measure, from 0 to 1. The value 0 means that a point was measured here. A number or rank dimension counts as its share of the axis. A different categorical level counts 1, and an absent value against a present value counts 1. The distance is the largest count over the dimensions."
        },
        "clipped": {
          "const": true,
          "description": "This field is true when the measure has a `range` and the view moved `value`, `low` or `high` into it."
        }
      },
      "required": [
        "value",
        "low",
        "high",
        "nearest"
      ]
    },
    "ResponseCurvePoint": {
      "type": "object",
      "properties": {
        "at": {
          "$ref": "#/$defs/ResponseValue",
          "description": "The value of the varied dimension."
        },
        "value": {
          "type": "number",
          "description": "The fitted value."
        },
        "low": {
          "type": "number",
          "description": "The low end of the band."
        },
        "high": {
          "type": "number",
          "description": "The high end of the band."
        },
        "nearest": {
          "type": "number",
          "description": "The distance from this place to the nearest measured point with a value of the measure, from 0 to 1. The value 0 means that a point was measured here. A number or rank dimension counts as its share of the axis. A different categorical level counts 1, and an absent value against a present value counts 1. The distance is the largest count over the dimensions."
        },
        "clipped": {
          "const": true,
          "description": "This field is true when the measure has a `range` and the view moved `value`, `low` or `high` into it."
        }
      },
      "required": [
        "at",
        "value",
        "low",
        "high",
        "nearest"
      ]
    },
    "ResponseDimension": {
      "anyOf": [
        {
          "$ref": "#/$defs/CategoricalDimension"
        },
        {
          "$ref": "#/$defs/ContinuousDimension"
        },
        {
          "$ref": "#/$defs/OrdinalDimension"
        }
      ]
    },
    "ResponseFactor": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "dimension": {
              "type": "string"
            },
            "level": {
              "$ref": "#/$defs/ResponseValue"
            }
          },
          "required": [
            "dimension",
            "level"
          ]
        },
        {
          "type": "object",
          "properties": {
            "dimension": {
              "type": "string"
            },
            "power": {
              "type": "number"
            }
          },
          "required": [
            "dimension",
            "power"
          ]
        }
      ]
    },
    "ResponseFault": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string",
          "description": "The place of the fault, for example `points[3].values.size`. An empty string is the record itself."
        },
        "message": {
          "type": "string",
          "description": "What is wrong, and what the format needs."
        }
      },
      "required": [
        "path",
        "message"
      ]
    },
    "ResponseFold": {
      "type": "object",
      "properties": {
        "heldOut": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The ids of the held-out points."
        },
        "errors": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/ResponseFoldError"
          },
          "description": "The error of each measure. A measure with no held-out point or no training point has no entry."
        },
        "predictions": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "number"
            }
          },
          "description": "The prediction of each held-out point with a value, on the scale of the model. The keys are the id of the measure, then the id of the point. The model of this fold gave them. Only the option `outOfFold` of `fitResponse` writes this field."
        }
      },
      "required": [
        "heldOut",
        "errors"
      ]
    },
    "ResponseFoldError": {
      "type": "object",
      "properties": {
        "n": {
          "type": "number",
          "description": "The number of held-out points with a value of the measure."
        },
        "mae": {
          "type": "number",
          "description": "The mean absolute error."
        },
        "rmse": {
          "type": "number",
          "description": "The root mean square error."
        },
        "baselineMae": {
          "type": "number",
          "description": "The mean absolute error of the mean of the training points, used as the prediction."
        }
      },
      "required": [
        "n",
        "mae",
        "rmse",
        "baselineMae"
      ]
    },
    "ResponseHeldOutError": {
      "type": "object",
      "properties": {
        "n": {
          "type": "number",
          "description": "The number of held-out points."
        },
        "folds": {
          "type": "number",
          "description": "The number of folds with this measure."
        },
        "mae": {
          "type": "number",
          "description": "The mean absolute error of all the held-out points."
        },
        "rmse": {
          "type": "number",
          "description": "The root mean square error of all the held-out points."
        },
        "baselineMae": {
          "type": "number",
          "description": "The mean absolute error of the baseline."
        },
        "skill": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The value `1 - mae / baselineMae`. The value 0 is no better than the mean. A baseline of 0 gives `null`."
        }
      },
      "required": [
        "n",
        "folds",
        "mae",
        "rmse",
        "baselineMae",
        "skill"
      ]
    },
    "ResponseInputValue": {
      "anyOf": [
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
    "ResponseMeasure": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The key of the measure in the measures of a point."
        },
        "label": {
          "type": "string"
        },
        "unit": {
          "type": "string",
          "description": "The unit. An empty string means that the measure has no unit."
        },
        "direction": {
          "enum": [
            "higher",
            "lower",
            "none"
          ],
          "description": "The better direction of the value. The value `none` means that no direction is better."
        },
        "range": {
          "type": "array",
          "prefixItems": [
            {
              "type": "number"
            },
            {
              "type": "number"
            }
          ],
          "minItems": 2,
          "maxItems": 2,
          "description": "The low and the high end of the possible values, for example `[0, 1]` for a share. Each measured value is in this range. A view clips its fitted values to it, and a fit does not use it."
        }
      },
      "required": [
        "id",
        "label",
        "unit",
        "direction"
      ]
    },
    "ResponseModel": {
      "anyOf": [
        {
          "$ref": "#/$defs/RidgeResponseModel"
        },
        {
          "$ref": "#/$defs/TableResponseModel"
        }
      ]
    },
    "ResponsePoint": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "values": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/ResponseInputValue"
          },
          "description": "The value of each dimension."
        },
        "measures": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "anyOf": [
              {
                "type": "null"
              },
              {
                "type": "number"
              }
            ]
          },
          "description": "The value of each measure. The value `null` means that the run did not give the measure at this point."
        },
        "group": {
          "type": "string",
          "description": "The points of one group stay on one side of each split, for example the repeats of one seed."
        },
        "absent": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The reason of a measure with `null`: a map from the id of the measure to the id of a declared reason."
        }
      },
      "required": [
        "id",
        "values",
        "measures"
      ]
    },
    "ResponseReason": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The key of the reason in the field `absent` of a point."
        },
        "label": {
          "type": "string",
          "description": "The name that a view shows."
        }
      },
      "required": [
        "id",
        "label"
      ]
    },
    "ResponseRecord": {
      "type": "object",
      "properties": {
        "models": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseModel"
          },
          "description": "The fitted models, one for each measure."
        },
        "folds": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseFold"
          },
          "description": "The folds of the cross-validation, each with its held-out points and its errors."
        },
        "schema": {
          "const": "response-records/1",
          "description": "The name and the version of the format."
        },
        "name": {
          "type": "string",
          "description": "The name of the record."
        },
        "dimensions": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseDimension"
          },
          "description": "The dimensions that the points vary."
        },
        "measures": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseMeasure"
          },
          "description": "The measures that the points have."
        },
        "reasons": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseReason"
          },
          "description": "The reasons that a measure of a point can be absent. Each id in the field `absent` of a point is in this list."
        },
        "points": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponsePoint"
          },
          "description": "The measured points."
        }
      },
      "required": [
        "models",
        "folds",
        "schema",
        "name",
        "dimensions",
        "measures",
        "points"
      ]
    },
    "ResponseSlice": {
      "type": "object",
      "properties": {
        "measure": {
          "type": "string",
          "description": "The id of the measure."
        },
        "vary": {
          "type": "string",
          "description": "The id of the dimension that changes."
        },
        "held": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/ResponseInputValue"
          },
          "description": "The value of each other dimension."
        },
        "curve": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseCurvePoint"
          },
          "description": "The fitted places of the curve, in the order of the dimension."
        },
        "points": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseSlicePoint"
          },
          "description": "The measured points that match the held values."
        },
        "absent": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseAbsentPoint"
          },
          "description": "The points that match the held values and have no value of the measure, each with its reason."
        },
        "error": {
          "$ref": "#/$defs/ResponseHeldOutError",
          "description": "The held-out error of the model of the measure."
        },
        "clipped": {
          "type": "number",
          "description": "The number of places of `curve` with the field `clipped`."
        }
      },
      "required": [
        "measure",
        "vary",
        "held",
        "curve",
        "points",
        "absent",
        "error",
        "clipped"
      ]
    },
    "ResponseSlicePoint": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The id of the point."
        },
        "at": {
          "$ref": "#/$defs/ResponseValue",
          "description": "The value of the varied dimension."
        },
        "value": {
          "type": "number",
          "description": "The measured value."
        },
        "group": {
          "type": "string"
        }
      },
      "required": [
        "id",
        "at",
        "value"
      ]
    },
    "ResponseSurface": {
      "type": "object",
      "properties": {
        "measure": {
          "type": "string",
          "description": "The id of the measure."
        },
        "vary": {
          "type": "array",
          "prefixItems": [
            {
              "type": "string"
            },
            {
              "type": "string"
            }
          ],
          "minItems": 2,
          "maxItems": 2,
          "description": "The ids of the two dimensions that change: first the dimension of `x`, then the dimension of `y`."
        },
        "held": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/ResponseInputValue"
          },
          "description": "The value of each other dimension."
        },
        "x": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseValue"
          },
          "description": "The values of the first dimension."
        },
        "y": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseValue"
          },
          "description": "The values of the second dimension."
        },
        "cells": {
          "type": "array",
          "items": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ResponseBand"
            }
          },
          "description": "One row for each value of `y`. Each row has one cell for each value of `x`."
        },
        "points": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseSurfacePoint"
          },
          "description": "The measured points that match the held values."
        },
        "absent": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseSurfaceAbsentPoint"
          },
          "description": "The points that match the held values and have no value of the measure, each with its reason."
        },
        "error": {
          "$ref": "#/$defs/ResponseHeldOutError",
          "description": "The held-out error of the model of the measure."
        },
        "clipped": {
          "type": "number",
          "description": "The number of places of `cells` with the field `clipped`."
        }
      },
      "required": [
        "measure",
        "vary",
        "held",
        "x",
        "y",
        "cells",
        "points",
        "absent",
        "error",
        "clipped"
      ]
    },
    "ResponseSurfaceAbsentPoint": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "at": {
          "type": "array",
          "prefixItems": [
            {
              "$ref": "#/$defs/ResponseValue"
            },
            {
              "$ref": "#/$defs/ResponseValue"
            }
          ],
          "minItems": 2,
          "maxItems": 2,
          "description": "The values of the two varied dimensions."
        },
        "reason": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "The id of the declared reason. The value `null` means that the point states no reason."
        },
        "group": {
          "type": "string"
        }
      },
      "required": [
        "id",
        "at",
        "reason"
      ]
    },
    "ResponseSurfacePoint": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "at": {
          "type": "array",
          "prefixItems": [
            {
              "$ref": "#/$defs/ResponseValue"
            },
            {
              "$ref": "#/$defs/ResponseValue"
            }
          ],
          "minItems": 2,
          "maxItems": 2,
          "description": "The values of the two varied dimensions."
        },
        "value": {
          "type": "number"
        },
        "group": {
          "type": "string"
        }
      },
      "required": [
        "id",
        "at",
        "value"
      ]
    },
    "ResponseTableCell": {
      "type": "object",
      "properties": {
        "at": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseInputValue"
          },
          "description": "The value of each dimension of the table, in the order of its `dimensions`. An absent dimension has `null`."
        },
        "value": {
          "type": "number",
          "description": "The mean of the measured values of the cell, on the scale of the model."
        },
        "n": {
          "type": "number",
          "description": "The number of points of the cell."
        }
      },
      "required": [
        "at",
        "value",
        "n"
      ]
    },
    "ResponseValue": {
      "anyOf": [
        {
          "type": "string"
        },
        {
          "type": "number"
        }
      ]
    },
    "ResponseWhen": {
      "type": "object",
      "properties": {
        "dimension": {
          "type": "string",
          "description": "The id of the parent: a categorical or ordinal dimension with no condition."
        },
        "levels": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseValue"
          }
        }
      },
      "required": [
        "dimension",
        "levels"
      ]
    },
    "RidgeInput": {
      "anyOf": [
        {
          "$ref": "#/$defs/RidgeLevelInput"
        },
        {
          "$ref": "#/$defs/RidgeNumberInput"
        },
        {
          "$ref": "#/$defs/RidgeRankInput"
        }
      ]
    },
    "RidgeLevelInput": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "level"
        },
        "levels": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "dimension": {
          "type": "string"
        },
        "conditional": {
          "type": "boolean",
          "description": "When true, the dimension is conditional, so `null` is a good value. Each term of an absent dimension is 0."
        }
      },
      "required": [
        "kind",
        "levels",
        "dimension"
      ]
    },
    "RidgeNumberInput": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "number"
        },
        "center": {
          "type": "number"
        },
        "spread": {
          "type": "number"
        },
        "log": {
          "type": "boolean"
        },
        "dimension": {
          "type": "string"
        },
        "conditional": {
          "type": "boolean",
          "description": "When true, the dimension is conditional, so `null` is a good value. Each term of an absent dimension is 0."
        }
      },
      "required": [
        "kind",
        "center",
        "spread",
        "dimension"
      ]
    },
    "RidgeRankInput": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "rank"
        },
        "levels": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "center": {
          "type": "number"
        },
        "spread": {
          "type": "number"
        },
        "dimension": {
          "type": "string"
        },
        "conditional": {
          "type": "boolean",
          "description": "When true, the dimension is conditional, so `null` is a good value. Each term of an absent dimension is 0."
        }
      },
      "required": [
        "kind",
        "levels",
        "center",
        "spread",
        "dimension"
      ]
    },
    "RidgeResponseModel": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "ridge"
        },
        "lambda": {
          "type": "number",
          "description": "The penalty of the fit."
        },
        "inputs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RidgeInput"
          }
        },
        "intercept": {
          "type": "number"
        },
        "terms": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RidgeTerm"
          }
        },
        "measure": {
          "type": "string",
          "description": "The id of the measure of the model."
        },
        "scale": {
          "enum": [
            "linear",
            "log"
          ],
          "description": "With `log`, the model and the held-out errors use the base-10 logarithm of the measure."
        },
        "floor": {
          "type": "number",
          "description": "With the scale `log`, the fit gave this value to each smaller measured value."
        }
      },
      "required": [
        "kind",
        "lambda",
        "inputs",
        "intercept",
        "terms",
        "measure",
        "scale"
      ]
    },
    "RidgeTerm": {
      "type": "object",
      "properties": {
        "factors": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseFactor"
          }
        },
        "weight": {
          "type": "number"
        }
      },
      "required": [
        "factors",
        "weight"
      ]
    },
    "SurfacePanel": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "surface"
        },
        "cells": {
          "type": "boolean"
        },
        "surface": {
          "$ref": "#/$defs/ResponseSurface"
        },
        "title": {
          "type": "string",
          "description": "The name of the panel in a view with panels. The only panel of a view has an empty string."
        },
        "level": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            },
            {
              "type": "number"
            }
          ],
          "description": "The value of the facet dimension in this panel."
        }
      },
      "required": [
        "kind",
        "cells",
        "surface",
        "title",
        "level"
      ]
    },
    "TableResponseModel": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "table",
          "description": "The kind of the model."
        },
        "dimensions": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The ids of the dimensions of the table."
        },
        "conditional": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The ids of the dimensions of the table with a condition. Only these dimensions take `null`."
        },
        "cells": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseTableCell"
          },
          "description": "The measured combinations, each with its mean."
        },
        "fallback": {
          "type": "number",
          "description": "The value of a combination with no cell: the mean of all the fitted points, on the scale of the model."
        },
        "measure": {
          "type": "string",
          "description": "The id of the measure of the model."
        },
        "scale": {
          "enum": [
            "linear",
            "log"
          ],
          "description": "With `log`, the model and the held-out errors use the base-10 logarithm of the measure."
        },
        "floor": {
          "type": "number",
          "description": "With the scale `log`, the fit gave this value to each smaller measured value."
        }
      },
      "required": [
        "kind",
        "dimensions",
        "cells",
        "fallback",
        "measure",
        "scale"
      ]
    },
    "ViewOptions": {
      "type": "object",
      "properties": {
        "stepsCap": {
          "type": "number",
          "description": "The largest number of steps. The value of `nextCap` of the last view goes here."
        },
        "budgetMs": {
          "type": "number",
          "description": "The time of a surface in milliseconds. The default is `SURFACE_BUDGET_MS`."
        },
        "now": {
          "type": "object",
          "description": "The clock in milliseconds. The default gives 0, so a view with no clock does not drop its grid. One call of a pure procedure, as data, for the function () => number.",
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
            "params": [],
            "inputs": [],
            "output": {
              "type": "number"
            }
          }
        }
      }
    }
  },
  "procedures": [
    {
      "name": "axisChoices",
      "path": [
        "sitePages",
        "explorer",
        "axisChoices"
      ],
      "description": "This function gives each dimension as a choice for an axis. A disabled choice tells its reason.",
      "params": [
        "record",
        "state",
        "slot"
      ],
      "input": {
        "type": "object",
        "properties": {
          "record": {
            "$ref": "#/$defs/ResponseRecord"
          },
          "state": {
            "$ref": "#/$defs/ExplorerState"
          },
          "slot": {
            "$ref": "#/$defs/AxisSlot"
          }
        },
        "required": [
          "record",
          "state",
          "slot"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/DimensionChoice"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "facetChoices",
      "path": [
        "sitePages",
        "explorer",
        "facetChoices"
      ],
      "description": "This function gives each dimension as a choice for panels. A disabled choice tells its reason.",
      "params": [
        "record",
        "state"
      ],
      "input": {
        "type": "object",
        "properties": {
          "record": {
            "$ref": "#/$defs/ResponseRecord"
          },
          "state": {
            "$ref": "#/$defs/ExplorerState"
          }
        },
        "required": [
          "record",
          "state"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/DimensionChoice"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "holdControls",
      "path": [
        "sitePages",
        "explorer",
        "holdControls"
      ],
      "description": "This function gives the control of each held dimension. A dimension on an axis or in panels has no control.",
      "params": [
        "record",
        "state"
      ],
      "input": {
        "type": "object",
        "properties": {
          "record": {
            "$ref": "#/$defs/ResponseRecord"
          },
          "state": {
            "$ref": "#/$defs/ExplorerState"
          }
        },
        "required": [
          "record",
          "state"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/HoldControl"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "nextStepsCap",
      "path": [
        "sitePages",
        "explorer",
        "nextStepsCap"
      ],
      "description": "This function gives the cap of the next view: a smaller grid when this surface took more than the budget.",
      "params": [
        "steps",
        "elapsedMs",
        "budgetMs"
      ],
      "input": {
        "type": "object",
        "properties": {
          "steps": {
            "type": "number"
          },
          "elapsedMs": {
            "type": "number"
          },
          "budgetMs": {
            "type": "number"
          }
        },
        "required": [
          "steps",
          "elapsedMs",
          "budgetMs"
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
      "name": "numberTable",
      "path": [
        "sitePages",
        "explorer",
        "numberTable"
      ],
      "description": "This function gives the numbers of a panel: each place of a curve, or the measured points of a surface.",
      "params": [
        "view",
        "panel"
      ],
      "input": {
        "type": "object",
        "properties": {
          "view": {
            "$ref": "#/$defs/ExplorerView"
          },
          "panel": {
            "$ref": "#/$defs/ExplorerPanel"
          }
        },
        "required": [
          "view",
          "panel"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/NumberTable"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "openRecord",
      "path": [
        "sitePages",
        "explorer",
        "openRecord"
      ],
      "description": "This function reads a record from JSON text or from parsed data. It does not throw: bad data gives faults with their paths.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {}
        },
        "required": [
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ParsedResponseRecord"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "planSteps",
      "path": [
        "sitePages",
        "explorer",
        "planSteps"
      ],
      "description": "This function gives the number of steps of a view, from the number of points, before the call. The field `nearest` reads each point at each place, so the number of places comes from `READ_BUDGET`.",
      "params": [
        "points",
        "panels",
        "continuous",
        "levels",
        "cap"
      ],
      "input": {
        "type": "object",
        "properties": {
          "points": {
            "type": "number",
            "description": "The number of points of the record."
          },
          "panels": {
            "type": "number",
            "description": "The number of panels of the view."
          },
          "continuous": {
            "type": "number",
            "description": "The number of continuous axes of the view."
          },
          "levels": {
            "type": "number",
            "description": "The number of levels of a level axis of a surface, or 1."
          },
          "cap": {
            "type": "number",
            "description": "The largest result."
          }
        },
        "required": [
          "points",
          "panels",
          "continuous",
          "levels"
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
      "name": "setAxis",
      "path": [
        "sitePages",
        "explorer",
        "setAxis"
      ],
      "description": "This function gives the state with a new axis. It does not take a disabled choice. The value `null` removes the y axis.",
      "params": [
        "record",
        "state",
        "slot",
        "id"
      ],
      "input": {
        "type": "object",
        "properties": {
          "record": {
            "$ref": "#/$defs/ResponseRecord"
          },
          "state": {
            "$ref": "#/$defs/ExplorerState"
          },
          "slot": {
            "$ref": "#/$defs/AxisSlot"
          },
          "id": {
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
          "record",
          "state",
          "slot",
          "id"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ExplorerState"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "setFacet",
      "path": [
        "sitePages",
        "explorer",
        "setFacet"
      ],
      "description": "This function gives the state with new panels. It does not take a disabled choice. The value `null` gives one panel.",
      "params": [
        "record",
        "state",
        "id"
      ],
      "input": {
        "type": "object",
        "properties": {
          "record": {
            "$ref": "#/$defs/ResponseRecord"
          },
          "state": {
            "$ref": "#/$defs/ExplorerState"
          },
          "id": {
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
          "record",
          "state",
          "id"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ExplorerState"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "setHold",
      "path": [
        "sitePages",
        "explorer",
        "setHold"
      ],
      "description": "This function gives the state with a new held value. It does not take a disabled value.",
      "params": [
        "record",
        "state",
        "id",
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "record": {
            "$ref": "#/$defs/ResponseRecord"
          },
          "state": {
            "$ref": "#/$defs/ExplorerState"
          },
          "id": {
            "type": "string"
          },
          "value": {
            "$ref": "#/$defs/ResponseValue"
          }
        },
        "required": [
          "record",
          "state",
          "id",
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ExplorerState"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "setMeasure",
      "path": [
        "sitePages",
        "explorer",
        "setMeasure"
      ],
      "description": "This function gives the state with a new measure.",
      "params": [
        "record",
        "state",
        "measure"
      ],
      "input": {
        "type": "object",
        "properties": {
          "record": {
            "$ref": "#/$defs/ResponseRecord"
          },
          "state": {
            "$ref": "#/$defs/ExplorerState"
          },
          "measure": {
            "type": "string"
          }
        },
        "required": [
          "record",
          "state",
          "measure"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ExplorerState"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "settle",
      "path": [
        "sitePages",
        "explorer",
        "settle"
      ],
      "description": "This function gives the nearest good state for a wanted state. Each unknown or missing field takes its usual value. A parent moves to a level that a varied conditional dimension needs. A combination that a view refuses loses its second axis or its panels.",
      "params": [
        "record",
        "wanted"
      ],
      "input": {
        "type": "object",
        "properties": {
          "record": {
            "$ref": "#/$defs/ResponseRecord"
          },
          "wanted": {
            "type": "object",
            "properties": {
              "measure": {
                "type": "string",
                "description": "The id of the measure."
              },
              "x": {
                "type": "string",
                "description": "The id of the dimension of the horizontal axis."
              },
              "y": {
                "anyOf": [
                  {
                    "type": "null"
                  },
                  {
                    "type": "string"
                  }
                ],
                "description": "The id of the dimension of the vertical axis of a surface. The value `null` gives a curve."
              },
              "facet": {
                "anyOf": [
                  {
                    "type": "null"
                  },
                  {
                    "type": "string"
                  }
                ],
                "description": "The id of the dimension with one panel for each of its values. The value `null` gives one panel."
              },
              "hold": {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "$ref": "#/$defs/ResponseValue"
                },
                "description": "The held value of each dimension. A dimension on an axis keeps its value for a later view."
              }
            }
          }
        },
        "required": [
          "record"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ExplorerState"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "viewOf",
      "path": [
        "sitePages",
        "explorer",
        "viewOf"
      ],
      "description": "This function gives the data of a view. It does not throw. A request that the record refuses gives the text in `problem`, and no panels. A measure with no model gives only the measured points, and a table model gives cells. A smooth model that is no better than a plain mean also gives only the measured points. A drawn fit claims knowledge that such a model does not have. A table model keeps its cells at any error, because each cell is the mean of measured points.",
      "params": [
        "record",
        "state",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "record": {
            "$ref": "#/$defs/ResponseRecord"
          },
          "state": {
            "$ref": "#/$defs/ExplorerState"
          },
          "options": {
            "$ref": "#/$defs/ViewOptions"
          }
        },
        "required": [
          "record",
          "state"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ExplorerView"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "mountExplorer",
      "reason": "input-not-json",
      "detail": "host.offsetParent.attributes: an object with the method getNamedItem"
    }
  ],
  "others": {
    "classes": [],
    "values": 5,
    "types": 16
  }
};
