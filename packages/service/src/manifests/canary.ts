// The manifest of @mark1russell7/service 0.15.2, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/service",
  "version": "0.15.2",
  "entry": "./canary",
  "namespace": [
    "service",
    "canary"
  ],
  "$defs": {
    "CanarySpec": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "trials": {
          "type": "number",
          "description": "This whole number from 1 is the count of trials of each arm that decide. An `indeterminate` trial does not count."
        },
        "limit": {
          "type": "number",
          "description": "This fraction from 0 to 1 is the largest failure rate that is good."
        },
        "deadline": {
          "$ref": "#/$defs/Quantity",
          "description": "This time bounds the canary. At it, a canary with no answer is `indeterminate`."
        },
        "baseline": {
          "enum": [
            "none",
            "required"
          ],
          "description": "`required`: a canary fails only when the baseline passes in the same time. Thus a fault that hits the two versions does not blame the new one. `none`: the trials of the canary alone decide."
        },
        "z": {
          "type": "number",
          "description": "This z is the width of the interval. The default is the z of 95 %."
        }
      },
      "required": [
        "name",
        "trials",
        "limit",
        "deadline",
        "baseline"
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
      "name": "canaryProblems",
      "path": [
        "service",
        "canary",
        "canaryProblems"
      ],
      "description": "This function gives the problems of a declaration. A canary with problems throws when it is made.",
      "params": [
        "spec"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "$ref": "#/$defs/CanarySpec"
          }
        },
        "required": [
          "spec"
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
    }
  ],
  "exempt": [
    {
      "name": "canary",
      "reason": "output-not-json",
      "detail": "an object with the method record"
    },
    {
      "name": "runCanary",
      "reason": "function-parameter",
      "detail": "options.canary: Trial"
    }
  ],
  "others": {
    "classes": [],
    "values": 1,
    "types": 10
  }
};
