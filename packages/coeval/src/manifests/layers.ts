// The manifest of @mark1russell7/coeval 0.43.1, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/coeval",
  "version": "0.43.1",
  "entry": "./layers",
  "namespace": [
    "coeval",
    "layers"
  ],
  "$defs": {
    "LayerPiece_Layer": {
      "type": "object",
      "properties": {
        "from": {
          "type": "string",
          "description": "The name of the fragment of the layer."
        },
        "layer": {
          "description": "The layer that `parse` gave."
        }
      },
      "required": [
        "from"
      ]
    },
    "RecordTwice": {
      "type": "object",
      "properties": {
        "key": {
          "type": "string",
          "description": "The key of the records."
        },
        "from": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names of the fragments with a record of the key, in the order of the fragments."
        },
        "message": {
          "type": "string",
          "description": "The fault in plain words, with the key and the fragments. With the options `equal` and `text` of `joinRecords`, it also gives the records."
        }
      },
      "required": [
        "key",
        "from",
        "message"
      ]
    },
    "RecordsJoinOptions_Item": {
      "type": "object",
      "properties": {
        "equal": {
          "type": "object",
          "description": "This function tells if two records of one key are equal. With it, equal records of two or more fragments are one record. One call of a pure procedure, as data, for the function (first: Item, other: Item) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: first, other.",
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
              "first",
              "other"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {
              "type": "boolean"
            }
          }
        },
        "text": {
          "type": "object",
          "description": "This function gives the text of a record for a message, for example its canonical JSON. One call of a pure procedure, as data, for the function (item: Item) => string. It reads each parameter as {\"$ref\": \"<name>\"}: item.",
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
              "item"
            ],
            "inputs": [
              {}
            ],
            "output": {
              "type": "string"
            }
          }
        }
      }
    },
    "RecordsJoin_Item": {
      "type": "object",
      "properties": {
        "items": {
          "type": "array",
          "items": {},
          "description": "The records of each piece, in the order of the pieces. Each piece keeps the order of its records."
        },
        "twice": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RecordTwice"
          },
          "description": "Each key that two or more fragments have, in the order of the first record of each key."
        },
        "errors": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The message of each item of `twice`. Each one is a fault for the result of `join`."
        }
      },
      "required": [
        "items",
        "twice",
        "errors"
      ]
    },
    "SettingJoin_Value": {
      "type": "object",
      "properties": {
        "value": {
          "anyOf": [
            {
              "type": "boolean"
            },
            {
              "type": "string"
            },
            {
              "type": "number"
            }
          ],
          "description": "The value of the first piece that gives the setting. No such piece gives `undefined`."
        },
        "errors": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "One message for each piece that gives a different value. Each one is a fault for the result of `join`."
        }
      },
      "required": [
        "errors"
      ]
    }
  },
  "procedures": [
    {
      "name": "isLayerName",
      "path": [
        "coeval",
        "layers",
        "isLayerName"
      ],
      "description": "This function tells if a text is the name of a layer: a word, a slash and a version, for example `spend/1`. The word starts with a lowercase letter, and it has lowercase letters, digits and hyphens. The version has digits only. Thus a name has no colon and no space, and a host can join it with the `id` of a record.",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string",
            "description": "The text to examine."
          }
        },
        "required": [
          "text"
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
      "name": "joinRecords",
      "path": [
        "coeval",
        "layers",
        "joinRecords"
      ],
      "description": "This function joins one list of records of the pieces. Its rule is that each record has one fragment.",
      "params": [
        "pieces",
        "list",
        "key",
        "noun",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "pieces": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/LayerPiece_Layer"
            },
            "description": "The pieces, as `join` of an add-on gets them."
          },
          "list": {
            "type": "object",
            "description": "This function gives the records of a layer. `undefined` tells that the layer has none. One call of a pure procedure, as data, for the function (layer: Layer) => readonly Item[] | undefined. It reads each parameter as {\"$ref\": \"<name>\"}: layer.",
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
                "layer"
              ],
              "inputs": [
                {}
              ],
              "output": {
                "type": "array",
                "items": {}
              },
              "undefinedForNull": true
            }
          },
          "key": {
            "type": "object",
            "description": "This function gives the key of a record, for example its `id`. One call of a pure procedure, as data, for the function (item: Item) => string. It reads each parameter as {\"$ref\": \"<name>\"}: item.",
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
                "item"
              ],
              "inputs": [
                {}
              ],
              "output": {
                "type": "string"
              }
            }
          },
          "noun": {
            "type": "string",
            "description": "The name of a record with a key for a message, for example `record of the part`."
          },
          "options": {
            "$ref": "#/$defs/RecordsJoinOptions_Item",
            "description": "The rule for equal records, and the text of a record for a message. With no option, each key that two or more fragments have is a fault."
          }
        },
        "required": [
          "pieces",
          "list",
          "key",
          "noun"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RecordsJoin_Item"
      },
      "generics": [
        "Layer",
        "Item"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "joinSetting",
      "path": [
        "coeval",
        "layers",
        "joinSetting"
      ],
      "description": "This function joins one setting of a whole layer, for example its currency. Its rule is that a layer has one value.",
      "params": [
        "pieces",
        "setting",
        "noun"
      ],
      "input": {
        "type": "object",
        "properties": {
          "pieces": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/LayerPiece_Layer"
            },
            "description": "The pieces, as `join` of an add-on gets them."
          },
          "setting": {
            "type": "object",
            "description": "This function gives the setting of a layer. One call of a pure procedure, as data, for the function (layer: Layer) => Value | undefined. It reads each parameter as {\"$ref\": \"<name>\"}: layer.",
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
                "layer"
              ],
              "inputs": [
                {}
              ],
              "output": {
                "anyOf": [
                  {
                    "type": "boolean"
                  },
                  {
                    "type": "string"
                  },
                  {
                    "type": "number"
                  }
                ]
              },
              "undefinedForNull": true
            }
          },
          "noun": {
            "type": "string",
            "description": "The name of the setting for a message, for example `currency`."
          }
        },
        "required": [
          "pieces",
          "setting",
          "noun"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/SettingJoin_Value"
      },
      "generics": [
        "Layer",
        "Value"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "checkLayers",
      "reason": "input-not-json",
      "detail": "addOns: an object with the method parse"
    },
    {
      "name": "joinLayers",
      "reason": "input-not-json",
      "detail": "joiners: an object with the method parse"
    },
    {
      "name": "readLayer",
      "reason": "input-not-json",
      "detail": "addOn: an object with the method parse"
    }
  ],
  "others": {
    "classes": [],
    "values": 3,
    "types": 17
  }
};
