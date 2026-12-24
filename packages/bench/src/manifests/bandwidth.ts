// The manifest of @mark1russell7/rigor-bench 0.3.38, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/rigor-bench",
  "version": "0.3.38",
  "entry": "./bandwidth",
  "namespace": [
    "bench",
    "bandwidth"
  ],
  "$defs": {
    "BandwidthLevel": {
      "type": "object",
      "properties": {
        "threads": {
          "type": "number"
        },
        "bytesPerSecond": {
          "type": "number",
          "description": "The median of the bandwidths of the rounds, in bytes per second."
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
          "description": "The bandwidth of each round, in bytes per second, in the order of the rounds."
        }
      },
      "required": [
        "threads",
        "bytesPerSecond",
        "low",
        "high",
        "level",
        "rounds"
      ]
    }
  },
  "procedures": [
    {
      "name": "bandwidthLevel",
      "path": [
        "bench",
        "bandwidth",
        "bandwidthLevel"
      ],
      "description": "This function gives the level of one count of threads from the times of its rounds. Each item of `times` is one round: the time of each lane, in milliseconds. The slowest lane gives the time of the round.",
      "params": [
        "threads",
        "bytes",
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
          "bytes": {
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
          "bytes",
          "passes",
          "times"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/BandwidthLevel"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "roundRates",
      "path": [
        "bench",
        "bandwidth",
        "roundRates"
      ],
      "description": "This function gives the rate of each round, in units per second. The rate is the work of all the lanes divided by the time of the slowest lane. The probes of this package use it. The work is the bytes of a round for `./bandwidth`, and the multiply-adds for `./compute`.",
      "params": [
        "probe",
        "work",
        "threads",
        "times"
      ],
      "input": {
        "type": "object",
        "properties": {
          "probe": {
            "type": "string",
            "description": "The name of the probe in the text of an error."
          },
          "work": {
            "type": "number"
          },
          "threads": {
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
          }
        },
        "required": [
          "probe",
          "work",
          "threads",
          "times"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "number"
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
      "name": "browserLanes",
      "reason": "output-not-json",
      "detail": "the result of the function that it gives: round: () => Promise<number>"
    },
    {
      "name": "laneOver",
      "reason": "function-parameter",
      "detail": "channel.send: (message: unknown) => void"
    },
    {
      "name": "laneRounds",
      "reason": "function-parameter",
      "detail": "makeLane: LaneFactory"
    },
    {
      "name": "measureBandwidth",
      "reason": "function-parameter",
      "detail": "makeLane: LaneFactory"
    },
    {
      "name": "messageQueue",
      "reason": "output-not-json",
      "detail": "push: (message: unknown) => void"
    }
  ],
  "others": {
    "classes": [],
    "values": 2,
    "types": 8
  }
};
