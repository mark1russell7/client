// The manifest of @mark1russell7/service 0.15.2, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/service",
  "version": "0.15.2",
  "entry": "./rollout",
  "namespace": [
    "service",
    "rollout"
  ],
  "$defs": {
    "ArmTrials": {
      "type": "object",
      "properties": {
        "passed": {
          "type": "number"
        },
        "failed": {
          "type": "number"
        },
        "indeterminate": {
          "type": "number"
        },
        "low": {
          "type": "number"
        },
        "high": {
          "type": "number"
        }
      },
      "required": [
        "passed",
        "failed",
        "indeterminate",
        "low",
        "high"
      ]
    },
    "CanaryOutcome": {
      "enum": [
        "failed",
        "indeterminate",
        "ok"
      ]
    },
    "CanaryReason": {
      "enum": [
        "baseline-differs",
        "deadline",
        "holds-limit",
        "over-limit",
        "stopped",
        "under-limit"
      ]
    },
    "CanaryVerdict": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "outcome": {
          "$ref": "#/$defs/CanaryOutcome"
        },
        "reason": {
          "$ref": "#/$defs/CanaryReason"
        },
        "canary": {
          "$ref": "#/$defs/ArmTrials"
        },
        "baseline": {
          "$ref": "#/$defs/ArmTrials"
        },
        "took": {
          "type": "number",
          "description": "This time is how long the canary took, in milliseconds."
        }
      },
      "required": [
        "name",
        "outcome",
        "reason",
        "canary",
        "baseline",
        "took"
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
    },
    "RolloutEnd": {
      "enum": [
        "done",
        "refused",
        "stuck"
      ]
    },
    "RolloutEvent": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ev": {
              "const": "deploy"
            },
            "cell": {
              "type": "string"
            },
            "version": {
              "type": "string"
            },
            "outcome": {
              "enum": [
                "failed",
                "ok"
              ]
            },
            "error": {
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
            "ev",
            "cell",
            "version",
            "outcome",
            "error"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ev": {
              "const": "gate"
            },
            "cell": {
              "type": "string"
            },
            "verdict": {
              "$ref": "#/$defs/CanaryVerdict"
            }
          },
          "required": [
            "ev",
            "cell",
            "verdict"
          ]
        }
      ]
    },
    "RolloutGate": {
      "type": "object",
      "properties": {
        "every": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the interval between the starts of two trials of an arm."
        },
        "timeout": {
          "$ref": "#/$defs/Quantity",
          "description": "This time bounds one trial."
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
        "every",
        "timeout",
        "trials",
        "limit",
        "deadline",
        "baseline"
      ]
    },
    "RolloutPlan": {
      "type": "object",
      "properties": {
        "format": {
          "const": "mark1russell7.rollout/1"
        },
        "name": {
          "type": "string"
        },
        "from": {
          "type": "string",
          "description": "This version is the one that each cell has before the rollout."
        },
        "to": {
          "type": "string"
        },
        "cells": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The cells, in their sequence. A cell is a group that fails alone, for example one host."
        },
        "deploy": {
          "$ref": "#/$defs/Quantity",
          "description": "This time bounds one deploy."
        },
        "gate": {
          "$ref": "#/$defs/RolloutGate",
          "description": "The gate of each cell. Its baseline is the next cell, which has the old version. The last cell has no cell beside it with the old version, thus its canary decides alone."
        },
        "undo": {
          "$ref": "#/$defs/RolloutUndo"
        }
      },
      "required": [
        "format",
        "name",
        "from",
        "to",
        "cells",
        "deploy",
        "gate",
        "undo"
      ]
    },
    "RolloutState": {
      "type": "object",
      "properties": {
        "versions": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "anyOf": [
              {
                "type": "null"
              },
              {
                "type": "string"
              }
            ]
          },
          "description": "The version of each cell, or null for a cell whose deploy failed: nobody knows its version."
        },
        "next": {
          "$ref": "#/$defs/RolloutStep"
        }
      },
      "required": [
        "versions",
        "next"
      ]
    },
    "RolloutStep": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "do": {
              "const": "deploy"
            },
            "cell": {
              "type": "string"
            },
            "version": {
              "type": "string"
            }
          },
          "required": [
            "do",
            "cell",
            "version"
          ]
        },
        {
          "type": "object",
          "properties": {
            "do": {
              "const": "end"
            },
            "outcome": {
              "$ref": "#/$defs/RolloutEnd"
            },
            "cell": {
              "anyOf": [
                {
                  "type": "null"
                },
                {
                  "type": "string"
                }
              ]
            },
            "reason": {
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
            "do",
            "outcome",
            "cell",
            "reason"
          ]
        },
        {
          "type": "object",
          "properties": {
            "do": {
              "const": "gate"
            },
            "cell": {
              "type": "string"
            },
            "baseline": {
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
            "do",
            "cell",
            "baseline"
          ]
        }
      ]
    },
    "RolloutUndo": {
      "enum": [
        "all",
        "cell",
        "none"
      ]
    }
  },
  "procedures": [
    {
      "name": "rolloutProblems",
      "path": [
        "service",
        "rollout",
        "rolloutProblems"
      ],
      "description": "This function gives the problems of a plan.",
      "params": [
        "plan"
      ],
      "input": {
        "type": "object",
        "properties": {
          "plan": {
            "$ref": "#/$defs/RolloutPlan"
          }
        },
        "required": [
          "plan"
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
      "name": "rolloutState",
      "path": [
        "service",
        "rollout",
        "rolloutState"
      ],
      "description": "This function gives the state of a rollout from its plan and its events. It does no input or output. It throws a `RangeError` for a plan with problems, and for an event that is not the step that the plan gives at that place.",
      "params": [
        "plan",
        "events"
      ],
      "input": {
        "type": "object",
        "properties": {
          "plan": {
            "$ref": "#/$defs/RolloutPlan"
          },
          "events": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/RolloutEvent"
            }
          }
        },
        "required": [
          "plan",
          "events"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RolloutState"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "runRollout",
      "reason": "function-parameter",
      "detail": "options.deploy: (cell: string, version: string, signal: AbortSignal) => Promise<void>"
    }
  ],
  "others": {
    "classes": [],
    "values": 2,
    "types": 10
  }
};
