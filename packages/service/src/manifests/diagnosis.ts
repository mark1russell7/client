// The manifest of @mark1russell7/service 0.15.2, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/service",
  "version": "0.15.2",
  "entry": "./diagnosis",
  "namespace": [
    "service",
    "diagnosis"
  ],
  "$defs": {
    "PortOptions": {
      "type": "object",
      "properties": {
        "floors": {
          "type": "object",
          "properties": {
            "retry": {
              "type": "number"
            },
            "back-off": {
              "type": "number"
            },
            "change-path": {
              "type": "number"
            },
            "change-copy": {
              "type": "number"
            },
            "wait-network": {
              "type": "number"
            },
            "stop": {
              "type": "number"
            }
          },
          "required": [
            "retry",
            "back-off",
            "change-path",
            "change-copy",
            "wait-network",
            "stop"
          ],
          "description": "These numbers from 0 to 1 are the least confidence that takes each action."
        },
        "park": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the longest time that one verdict holds, the longest delay that it adds, and the longest park."
        },
        "probe": {
          "type": "object",
          "properties": {
            "every": {
              "$ref": "#/$defs/Quantity"
            },
            "spread": {
              "$ref": "#/$defs/Quantity"
            }
          },
          "required": [
            "every",
            "spread"
          ],
          "description": "These times are the probe of a wait on the network. `every` is the time between two probes of one key. After the network is back, each parked loop starts again after a random delay below `spread`."
        },
        "budget": {
          "type": "object",
          "properties": {
            "time": {
              "$ref": "#/$defs/Quantity"
            },
            "probes": {
              "type": "number"
            },
            "bytes": {
              "type": "number"
            }
          },
          "required": [
            "time",
            "probes",
            "bytes"
          ],
          "description": "These bounds are the budget of one diagnosis."
        }
      },
      "required": [
        "floors",
        "park",
        "probe",
        "budget"
      ]
    },
    "Quantity": {
      "type": "object",
      "properties": {
        "value": {
          "type": "number",
          "description": "This number is the amount, in the unit."
        },
        "unit": {
          "type": "string",
          "description": "This text is the canonical symbol of the unit."
        }
      },
      "required": [
        "value",
        "unit"
      ]
    }
  },
  "procedures": [
    {
      "name": "portProblems",
      "path": [
        "service",
        "diagnosis",
        "portProblems"
      ],
      "description": "This function gives the problems of the options. A runner with options that have problems throws when it is made.",
      "params": [
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "$ref": "#/$defs/PortOptions"
          }
        },
        "required": [
          "options"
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
      "name": "verdictProblem",
      "path": [
        "service",
        "diagnosis",
        "verdictProblem"
      ],
      "description": "This function gives the problem of a verdict, or `null` for a verdict that the runner can use.",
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
        "anyOf": [
          {
            "type": "null"
          },
          {
            "type": "string"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "diagnosed",
      "reason": "input-not-json",
      "detail": "runner: an object with the method recover"
    },
    {
      "name": "diagnosis",
      "reason": "input-not-json",
      "detail": "port: an object with the method key"
    },
    {
      "name": "portCases",
      "reason": "function-parameter",
      "detail": "make: () => DiagnosisPort"
    }
  ],
  "others": {
    "classes": [],
    "values": 1,
    "types": 17
  }
};
