// The manifest of @mark1russell7/service 0.15.8, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/service",
  "version": "0.15.8",
  "entry": "./liveness",
  "namespace": [
    "service",
    "liveness"
  ],
  "$defs": {
    "HeartbeatFacts": {
      "type": "object",
      "properties": {
        "upS": {
          "type": "number"
        },
        "rssBytes": {
          "type": "number"
        },
        "heapBytes": {
          "type": "number"
        },
        "inFlight": {
          "type": "number"
        },
        "lateMs": {
          "type": "number"
        },
        "more": {
          "type": "string",
          "description": "This text comes after the facts of the process, for example the counts of a cache."
        }
      },
      "required": [
        "upS",
        "rssBytes",
        "heapBytes",
        "inFlight",
        "lateMs"
      ]
    },
    "LivenessEnd": {
      "type": "object",
      "properties": {
        "pid": {
          "type": "number"
        },
        "at": {
          "type": "string"
        },
        "reason": {
          "$ref": "#/$defs/LivenessEndReason"
        },
        "lastAnswer": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "This text is the wall time of the last answer. It is null when the process did not answer at any time."
        },
        "freeBytes": {
          "type": "number"
        }
      },
      "required": [
        "pid",
        "at",
        "reason",
        "lastAnswer",
        "freeBytes"
      ]
    },
    "LivenessEndReason": {
      "enum": [
        "hang",
        "start-stall"
      ]
    },
    "LivenessRules": {
      "type": "object",
      "properties": {
        "intervalMs": {
          "type": "number"
        },
        "timeoutMs": {
          "type": "number"
        },
        "misses": {
          "type": "number"
        },
        "startGraceMs": {
          "type": "number",
          "description": "This time after the start of the probe is a grace: a miss counts only after a first answer. The default is 0."
        }
      },
      "required": [
        "intervalMs",
        "timeoutMs",
        "misses"
      ]
    }
  },
  "procedures": [
    {
      "name": "durationWords",
      "path": [
        "service",
        "liveness",
        "durationWords"
      ],
      "description": "This function gives a time in ms as words: `30 s` from 1 s up, else `100 ms`.",
      "params": [
        "ms"
      ],
      "input": {
        "type": "object",
        "properties": {
          "ms": {
            "type": "number"
          }
        },
        "required": [
          "ms"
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
    },
    {
      "name": "endFileOf",
      "path": [
        "service",
        "liveness",
        "endFileOf"
      ],
      "description": "This function gives the file of the end record of a log file: `<log>.liveness-end.json`.",
      "params": [
        "logFile"
      ],
      "input": {
        "type": "object",
        "properties": {
          "logFile": {
            "type": "string"
          }
        },
        "required": [
          "logFile"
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
    },
    {
      "name": "heartbeatLine",
      "path": [
        "service",
        "liveness",
        "heartbeatLine"
      ],
      "description": "This function gives the heartbeat line of the log.",
      "params": [
        "facts"
      ],
      "input": {
        "type": "object",
        "properties": {
          "facts": {
            "$ref": "#/$defs/HeartbeatFacts"
          }
        },
        "required": [
          "facts"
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
    },
    {
      "name": "livenessDetectionMs",
      "path": [
        "service",
        "liveness",
        "livenessDetectionMs"
      ],
      "description": "This function gives the most time that the probe takes to find a hang, in ms.",
      "params": [
        "rules"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rules": {
            "$ref": "#/$defs/LivenessRules"
          }
        },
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
      "name": "livenessUrl",
      "path": [
        "service",
        "liveness",
        "livenessUrl"
      ],
      "description": "This function gives the address of the liveness probe from the probe bases of a host, or null when the host has none. It takes the base with the origin of `prefer`, else the first base.",
      "params": [
        "probeBases",
        "prefer"
      ],
      "input": {
        "type": "object",
        "properties": {
          "probeBases": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "prefer": {
            "type": "string"
          }
        },
        "required": [
          "probeBases"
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
    },
    {
      "name": "readLastEnd",
      "path": [
        "service",
        "liveness",
        "readLastEnd"
      ],
      "description": "This function gives the end record in a file, or null when the file is missing or is not a record.",
      "params": [
        "file"
      ],
      "input": {
        "type": "object",
        "properties": {
          "file": {
            "type": "string"
          }
        },
        "required": [
          "file"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "$ref": "#/$defs/LivenessEnd"
          }
        ]
      },
      "effects": {
        "reads": [
          "fs"
        ],
        "writes": []
      }
    },
    {
      "name": "roundLine",
      "path": [
        "service",
        "liveness",
        "roundLine"
      ],
      "description": "This function gives the line of a round that passed its limit.",
      "params": [
        "name",
        "startedAt",
        "limitMs",
        "pid"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "startedAt": {
            "type": "string",
            "format": "date-time",
            "x-procedures-codec": "date"
          },
          "limitMs": {
            "type": "number"
          },
          "pid": {
            "type": "number"
          }
        },
        "required": [
          "name",
          "startedAt",
          "limitMs",
          "pid"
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
    },
    {
      "name": "startLine",
      "path": [
        "service",
        "liveness",
        "startLine"
      ],
      "description": "This function gives the start line of a process: its pid, its start time and the last end by the check.",
      "params": [
        "pid",
        "startedAt",
        "lastEnd",
        "owner"
      ],
      "input": {
        "type": "object",
        "properties": {
          "pid": {
            "type": "number"
          },
          "startedAt": {
            "type": "string",
            "format": "date-time",
            "x-procedures-codec": "date"
          },
          "lastEnd": {
            "anyOf": [
              {
                "type": "null"
              },
              {
                "$ref": "#/$defs/LivenessEnd"
              }
            ]
          },
          "owner": {
            "type": "string"
          }
        },
        "required": [
          "pid",
          "startedAt",
          "lastEnd"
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
    },
    {
      "name": "writeLastEnd",
      "path": [
        "service",
        "liveness",
        "writeLastEnd"
      ],
      "description": "This function writes the end record. The worker uses it before the end, so it is one small synchronous write.",
      "params": [
        "file",
        "end"
      ],
      "input": {
        "type": "object",
        "properties": {
          "file": {
            "type": "string"
          },
          "end": {
            "$ref": "#/$defs/LivenessEnd"
          }
        },
        "required": [
          "file",
          "end"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "null"
      },
      "effects": {
        "reads": [],
        "writes": [
          "fs"
        ]
      }
    }
  ],
  "exempt": [
    {
      "name": "pingLiveness",
      "reason": "input-not-json",
      "detail": "signal: AbortSignal"
    },
    {
      "name": "startLiveness",
      "reason": "function-parameter",
      "detail": "options.log: (line: string) => void"
    },
    {
      "name": "startProbe",
      "reason": "function-parameter",
      "detail": "parts.log: (line: string) => void"
    },
    {
      "name": "watchRounds",
      "reason": "output-not-json",
      "detail": "round: <T>(work: () => T | PromiseLike<T>) => Promise<T>"
    }
  ],
  "others": {
    "classes": [],
    "values": 4,
    "types": 11
  }
};
