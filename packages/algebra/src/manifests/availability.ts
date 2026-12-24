// The manifest of @mark1russell7/algebra 0.9.23, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/algebra",
  "version": "0.9.23",
  "entry": "./availability",
  "namespace": [
    "algebra",
    "availability"
  ],
  "$defs": {
    "Cause": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The name of the cause."
        },
        "down": {
          "$ref": "#/$defs/Chance",
          "description": "The chance that the cause fails on its own in the window of the query."
        },
        "within": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The causes that contain this cause. Each one comes before this cause in the list."
        }
      },
      "required": [
        "id",
        "down"
      ]
    },
    "Chance": {
      "anyOf": [
        {
          "type": "number"
        },
        {
          "$ref": "#/$defs/ChanceInterval"
        }
      ]
    },
    "ChanceInterval": {
      "type": "object",
      "properties": {
        "lo": {
          "type": "number"
        },
        "hi": {
          "type": "number"
        }
      },
      "required": [
        "lo",
        "hi"
      ]
    },
    "Copy": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The name of the copy."
        },
        "needs": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The causes that the copy needs. The copy fails when one of them fails."
        },
        "down": {
          "$ref": "#/$defs/Chance",
          "description": "The chance that the copy fails on its own: its host or its process."
        },
        "wait": {
          "type": "number",
          "description": "The wait of the rank of the copy before it sends, in seconds. The default is 0."
        },
        "delay": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/DelayPoint"
          },
          "description": "The distribution of the delay from the event to the send. The default is a delay of 0."
        }
      },
      "required": [
        "id",
        "needs",
        "down"
      ]
    },
    "DelayPoint": {
      "type": "object",
      "properties": {
        "within": {
          "type": "number"
        },
        "chance": {
          "$ref": "#/$defs/Chance"
        }
      },
      "required": [
        "within",
        "chance"
      ]
    },
    "NeverDown": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The name of the cause or the copy."
        },
        "of": {
          "enum": [
            "cause",
            "copy"
          ],
          "description": "The kind of the item."
        },
        "chance": {
          "$ref": "#/$defs/ChanceInterval",
          "description": "The chance of the query when this item does not fail on its own."
        }
      },
      "required": [
        "id",
        "of",
        "chance"
      ]
    },
    "Placement": {
      "type": "object",
      "properties": {
        "causes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Cause"
          }
        },
        "copies": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Copy"
          }
        }
      },
      "required": [
        "causes",
        "copies"
      ]
    },
    "SendQuery": {
      "type": "object",
      "properties": {
        "atLeast": {
          "type": "number"
        },
        "within": {
          "type": "number"
        }
      }
    }
  },
  "procedures": [
    {
      "name": "neverDownChances",
      "path": [
        "algebra",
        "availability",
        "neverDownChances"
      ],
      "description": "This function gives the chance of the query when one item does not fail on its own, for each cause and each copy. The gap to `sendChance` is the gain of a perfect item. A shared cause with a large gain limits the gain of more copies.",
      "params": [
        "placement",
        "query"
      ],
      "input": {
        "type": "object",
        "properties": {
          "placement": {
            "$ref": "#/$defs/Placement",
            "description": "The copies and their causes."
          },
          "query": {
            "$ref": "#/$defs/SendQuery",
            "description": "The count of copies and the limit of time."
          }
        },
        "required": [
          "placement"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/NeverDown"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "placementProblems",
      "path": [
        "algebra",
        "availability",
        "placementProblems"
      ],
      "description": "This function gives each problem of a placement. A placement with no problem has unique names, causes in a topological order, known causes, chances from 0 to 1, and delay points in order.",
      "params": [
        "placement"
      ],
      "input": {
        "type": "object",
        "properties": {
          "placement": {
            "$ref": "#/$defs/Placement",
            "description": "The copies and their causes."
          }
        },
        "required": [
          "placement"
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
      "name": "sendChance",
      "path": [
        "algebra",
        "availability",
        "sendChance"
      ],
      "description": "This function gives the chance that at least `atLeast` copies send within `within` seconds. A copy sends in time when it and each cause that it needs do not fail. Its wait plus its delay must also be the time or less.",
      "params": [
        "placement",
        "query"
      ],
      "input": {
        "type": "object",
        "properties": {
          "placement": {
            "$ref": "#/$defs/Placement",
            "description": "The copies and their causes."
          },
          "query": {
            "$ref": "#/$defs/SendQuery",
            "description": "The count of copies and the limit of time."
          }
        },
        "required": [
          "placement"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ChanceInterval"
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
    "types": 8
  }
};
