// The manifest of @mark1russell7/rigor-bench 0.3.38, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/rigor-bench",
  "version": "0.3.38",
  "entry": "./compute",
  "namespace": [
    "bench",
    "compute"
  ],
  "$defs": {
    "ComputeLevel": {
      "type": "object",
      "properties": {
        "threads": {
          "type": "number"
        },
        "opsPerSecond": {
          "type": "number",
          "description": "The median of the rates of the rounds, in multiply-adds per second, for all the lanes together."
        },
        "low": {
          "type": "number",
          "description": "The bootstrap interval of the median."
        },
        "high": {
          "type": "number"
        },
        "level": {
          "type": "number"
        },
        "rounds": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The rate of each round, in multiply-adds per second, in the order of the rounds."
        }
      },
      "required": [
        "threads",
        "opsPerSecond",
        "low",
        "high",
        "level",
        "rounds"
      ]
    }
  },
  "procedures": [
    {
      "name": "computeLevel",
      "path": [
        "bench",
        "compute",
        "computeLevel"
      ],
      "description": "This function gives the level of one count of threads from the times of its rounds. Each item of `times` is one round: the time of each lane, in milliseconds. The slowest lane gives the time of the round.",
      "params": [
        "threads",
        "length",
        "passes",
        "times",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "threads": {
            "type": "number"
          },
          "length": {
            "type": "number"
          },
          "passes": {
            "type": "number"
          },
          "times": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {
                "type": "number"
              }
            }
          },
          "options": {
            "type": "object",
            "properties": {
              "level": {
                "type": "number",
                "description": "The level of the interval. The default is 0.95."
              },
              "seed": {
                "anyOf": [
                  {
                    "type": "string"
                  },
                  {
                    "type": "number"
                  }
                ],
                "description": "The seed of the bootstrap. The default is 1."
              }
            }
          }
        },
        "required": [
          "threads",
          "length",
          "passes",
          "times"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ComputeLevel"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "measureCompute",
      "reason": "function-parameter",
      "detail": "makeLane: LaneFactory"
    }
  ],
  "others": {
    "classes": [],
    "values": 4,
    "types": 3
  }
};
