// The manifest of @mark1russell7/collections 0.12.6, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/collections",
  "version": "0.12.6",
  "entry": "./testing",
  "namespace": [
    "collections",
    "testing"
  ],
  "$defs": {},
  "procedures": [
    {
      "name": "deepEqual",
      "path": [
        "collections",
        "testing",
        "deepEqual"
      ],
      "description": "This function compares two values deeply: JSON values, arrays, plain objects and maps. Two maps are equal when they have the same keys with equal values, in any order.",
      "params": [
        "actual",
        "expected"
      ],
      "input": {
        "type": "object",
        "properties": {
          "actual": {},
          "expected": {}
        },
        "required": [
          "actual",
          "expected"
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
      "name": "holds",
      "path": [
        "collections",
        "testing",
        "holds"
      ],
      "description": "This function throws `ContractViolation` when the condition is false.",
      "params": [
        "condition",
        "what"
      ],
      "input": {
        "type": "object",
        "properties": {
          "condition": {
            "type": "boolean"
          },
          "what": {
            "type": "string"
          }
        },
        "required": [
          "condition",
          "what"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "null"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "same",
      "path": [
        "collections",
        "testing",
        "same"
      ],
      "description": "This function throws `ContractViolation` when the two values are not deeply equal.",
      "params": [
        "actual",
        "expected",
        "what"
      ],
      "input": {
        "type": "object",
        "properties": {
          "actual": {},
          "expected": {},
          "what": {
            "type": "string"
          }
        },
        "required": [
          "actual",
          "expected",
          "what"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "null"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "show",
      "path": [
        "collections",
        "testing",
        "show"
      ],
      "description": "This function gives the text of a value for a message: JSON, with a `Map` as its entries.",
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
        "type": "string"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "rejects",
      "reason": "function-parameter",
      "detail": "start: () => Promise<unknown>"
    }
  ],
  "others": {
    "classes": [
      "ContractViolation"
    ],
    "values": 0,
    "types": 0
  }
};
