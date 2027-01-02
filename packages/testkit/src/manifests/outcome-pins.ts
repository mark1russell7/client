// The manifest of @mark1russell7/rigor-testkit 0.3.10, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/rigor-testkit",
  "version": "0.3.10",
  "entry": "./outcome-pins",
  "namespace": [
    "testkit",
    "outcomePins"
  ],
  "$defs": {
    "OutcomePin": {
      "type": "object",
      "properties": {
        "report": {
          "type": "string",
          "description": "The name of the report."
        },
        "line": {
          "type": "string",
          "description": "The line of the failed cell, from the reader."
        },
        "rule": {
          "$ref": "#/$defs/PinRule"
        },
        "outcomes": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The texts of the outcome. A pin with the rule `exact` or `measured` has one text."
        },
        "reason": {
          "type": "string",
          "description": "The reason for the rule `one-of` or `measured`."
        }
      },
      "required": [
        "report",
        "line",
        "rule",
        "outcomes"
      ]
    },
    "OutcomePins": {
      "type": "object",
      "properties": {
        "sources": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PinSource"
          }
        },
        "skip": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PinSkip"
          }
        },
        "pins": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/OutcomePin"
          }
        }
      },
      "required": [
        "sources",
        "skip",
        "pins"
      ]
    },
    "PinBuild_R": {
      "type": "object",
      "properties": {
        "runs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RunReports_R"
          },
          "description": "The reports of one or more runs, the earliest run first."
        },
        "reader": {
          "$ref": "#/$defs/PinReader_R"
        },
        "before": {
          "$ref": "#/$defs/OutcomePins",
          "description": "The pins of the earlier file. The default is no pin and no skip rule."
        },
        "skip": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PinSkip"
          },
          "description": "The skip rules of the new file. The default is the rules of `before`."
        }
      },
      "required": [
        "runs",
        "reader"
      ]
    },
    "PinProblem": {
      "type": "object",
      "properties": {
        "kind": {
          "$ref": "#/$defs/PinProblemKind"
        },
        "report": {
          "type": "string"
        },
        "line": {
          "type": "string"
        },
        "pin": {
          "$ref": "#/$defs/OutcomePin",
          "description": "The pin of the line, when the line has a pin."
        },
        "observed": {
          "type": "string",
          "description": "The outcome of the fail, when the report has a fail on the line."
        }
      },
      "required": [
        "kind",
        "report",
        "line"
      ]
    },
    "PinProblemKind": {
      "enum": [
        "changed",
        "gone",
        "unpinned"
      ]
    },
    "PinReader_R": {
      "type": "object",
      "properties": {
        "failed": {
          "type": "object",
          "description": "This function tells if the result is a fail. The pins hold only the fails. One call of a pure procedure, as data, for the function (result: R) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: result.",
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
              "result"
            ],
            "inputs": [
              {}
            ],
            "output": {
              "type": "boolean"
            }
          }
        },
        "line": {
          "type": "object",
          "description": "This function gives the line of the cell of the result. Each cell of a report has a different line. One call of a pure procedure, as data, for the function (result: R) => string. It reads each parameter as {\"$ref\": \"<name>\"}: result.",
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
              "result"
            ],
            "inputs": [
              {}
            ],
            "output": {
              "type": "string"
            }
          }
        },
        "observation": {
          "type": "object",
          "description": "This function gives the text of the outcome of the result. One call of a pure procedure, as data, for the function (result: R) => string. It reads each parameter as {\"$ref\": \"<name>\"}: result.",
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
              "result"
            ],
            "inputs": [
              {}
            ],
            "output": {
              "type": "string"
            }
          }
        }
      },
      "required": [
        "failed",
        "line",
        "observation"
      ]
    },
    "PinRecord": {
      "type": "object",
      "properties": {
        "line": {
          "type": "string"
        },
        "outcome": {
          "type": "string"
        },
        "oneOf": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "measured": {
          "type": "string"
        },
        "reason": {
          "type": "string"
        }
      },
      "required": [
        "line"
      ]
    },
    "PinRule": {
      "enum": [
        "exact",
        "measured",
        "one-of"
      ]
    },
    "PinSkip": {
      "type": "object",
      "properties": {
        "prefix": {
          "type": "string"
        },
        "reason": {
          "type": "string"
        }
      },
      "required": [
        "prefix",
        "reason"
      ]
    },
    "PinSource": {
      "type": "object",
      "properties": {
        "run": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "number"
            }
          ]
        },
        "date": {
          "type": "string"
        }
      },
      "required": [
        "run",
        "date"
      ]
    },
    "PinsFile": {
      "type": "object",
      "properties": {
        "sources": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PinSource"
          }
        },
        "skip": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PinSkip"
          }
        },
        "reports": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PinRecord"
            }
          }
        }
      },
      "required": [
        "sources",
        "skip",
        "reports"
      ]
    },
    "RunReports_R": {
      "type": "object",
      "properties": {
        "source": {
          "$ref": "#/$defs/PinSource"
        },
        "reports": {
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "string"
              },
              {
                "type": "array",
                "items": {}
              }
            ],
            "minItems": 2,
            "maxItems": 2
          },
          "x-procedures-codec": "map"
        }
      },
      "required": [
        "source",
        "reports"
      ]
    }
  },
  "procedures": [
    {
      "name": "holdOutcomePins",
      "path": [
        "testkit",
        "outcomePins",
        "holdOutcomePins"
      ],
      "description": "This function starts the gate of the pins on one report.",
      "params": [
        "report",
        "results",
        "pins",
        "reader"
      ],
      "input": {
        "type": "object",
        "properties": {
          "report": {
            "type": "string"
          },
          "results": {
            "type": "array",
            "items": {},
            "x-procedures-codec": "iterable"
          },
          "pins": {
            "$ref": "#/$defs/OutcomePins"
          },
          "reader": {
            "$ref": "#/$defs/PinReader_R"
          }
        },
        "required": [
          "report",
          "results",
          "pins",
          "reader"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "null"
      },
      "generics": [
        "R"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "measuredHolds",
      "path": [
        "testkit",
        "outcomePins",
        "measuredHolds"
      ],
      "description": "This function tells if `observed` is the template `template`, with a whole number at each mark `{ms}`. The number takes each digit at its mark, thus a template with a digit after a mark agrees with no text.",
      "params": [
        "template",
        "observed"
      ],
      "input": {
        "type": "object",
        "properties": {
          "template": {
            "type": "string"
          },
          "observed": {
            "type": "string"
          }
        },
        "required": [
          "template",
          "observed"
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
      "name": "pinHolds",
      "path": [
        "testkit",
        "outcomePins",
        "pinHolds"
      ],
      "description": "This function tells if the outcome `observed` agrees with the pin `pin`.",
      "params": [
        "pin",
        "observed"
      ],
      "input": {
        "type": "object",
        "properties": {
          "pin": {
            "$ref": "#/$defs/OutcomePin"
          },
          "observed": {
            "type": "string"
          }
        },
        "required": [
          "pin",
          "observed"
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
      "name": "pinProblemText",
      "path": [
        "testkit",
        "outcomePins",
        "pinProblemText"
      ],
      "description": "This function gives one line of text for a problem: its kind, its line, the pin and the outcome of the run.",
      "params": [
        "problem"
      ],
      "input": {
        "type": "object",
        "properties": {
          "problem": {
            "$ref": "#/$defs/PinProblem"
          }
        },
        "required": [
          "problem"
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
      "name": "pinProblems",
      "path": [
        "testkit",
        "outcomePins",
        "pinProblems"
      ],
      "description": "This function gives each problem of the report `report` with the results `results`. A problem is a fail whose outcome does not agree with its pin, a fail with no pin, or a pin with no fail. A report with the prefix of a skip rule has no problem.",
      "params": [
        "report",
        "results",
        "pins",
        "reader"
      ],
      "input": {
        "type": "object",
        "properties": {
          "report": {
            "type": "string"
          },
          "results": {
            "type": "array",
            "items": {},
            "x-procedures-codec": "iterable"
          },
          "pins": {
            "$ref": "#/$defs/OutcomePins"
          },
          "reader": {
            "$ref": "#/$defs/PinReader_R"
          }
        },
        "required": [
          "report",
          "results",
          "pins",
          "reader"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/PinProblem"
        }
      },
      "generics": [
        "R"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "pinSetProblems",
      "path": [
        "testkit",
        "outcomePins",
        "pinSetProblems"
      ],
      "description": "This function gives each problem of the pins themselves. These are problems:",
      "params": [
        "pins"
      ],
      "input": {
        "type": "object",
        "properties": {
          "pins": {
            "$ref": "#/$defs/OutcomePins"
          }
        },
        "required": [
          "pins"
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
      "name": "pinsFromRuns",
      "path": [
        "testkit",
        "outcomePins",
        "pinsFromRuns"
      ],
      "description": "This function gives the file of the pins of the fails of `runs`. A line with one outcome in each run gets the rule `exact`. A line whose outcomes differ only in measured times gets the rule `measured`. Another line with more than one outcome gets the rule `one-of`. A pin of `before` with the rule `measured` or `one-of` keeps its rule and its reason, when it agrees with each new outcome. The lines keep the order of the cells of the earliest report.",
      "params": [
        "build"
      ],
      "input": {
        "type": "object",
        "properties": {
          "build": {
            "$ref": "#/$defs/PinBuild_R"
          }
        },
        "required": [
          "build"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PinsFile"
      },
      "generics": [
        "R"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "pinsOf",
      "path": [
        "testkit",
        "outcomePins",
        "pinsOf"
      ],
      "description": "This function gives the pins of the file `file`, as records with their report.",
      "params": [
        "file"
      ],
      "input": {
        "type": "object",
        "properties": {
          "file": {
            "$ref": "#/$defs/PinsFile"
          }
        },
        "required": [
          "file"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/OutcomePins"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [],
  "others": {
    "classes": [
      "OutcomePinError"
    ],
    "values": 1,
    "types": 12
  }
};
