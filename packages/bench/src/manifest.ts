// The manifest of @mark1russell7/rigor-bench 0.3.38, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/rigor-bench",
  "version": "0.3.38",
  "entry": ".",
  "namespace": [
    "bench"
  ],
  "$defs": {
    "AaLimitOptions": {
      "type": "object",
      "properties": {
        "family": {
          "type": "object",
          "description": "The family of a case. A case with no family uses the fallback limits. The default gives no family. One call of a pure procedure, as data, for the function (name: string) => string | undefined. It reads each parameter as {\"$ref\": \"<name>\"}: name.",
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
              "name"
            ],
            "inputs": [
              {
                "type": "string"
              }
            ],
            "output": {
              "type": "string"
            },
            "undefinedForNull": true
          }
        },
        "minimum": {
          "type": "number",
          "description": "The fewest jobs that give the limits of a group. The default is 5."
        },
        "digits": {
          "type": "number",
          "description": "The decimals of the limits. The default is 4."
        },
        "marginFloor": {
          "type": "number",
          "description": "The least margin, on a log scale. The default is 0."
        },
        "cut": {
          "type": "number",
          "description": "The cut of the robust z-score of the worst spread of a job. A job above it goes out. The default is 3.5. `Infinity` keeps each job."
        }
      }
    },
    "AaLimits": {
      "type": "object",
      "properties": {
        "families": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/FamilyLimits"
          }
        },
        "fallback": {
          "$ref": "#/$defs/GroupLimits"
        }
      },
      "required": [
        "families",
        "fallback"
      ]
    },
    "AaOrders": {
      "type": "object",
      "properties": {
        "case": {
          "type": "string"
        },
        "all": {
          "$ref": "#/$defs/OrderRatio"
        },
        "aFirst": {
          "$ref": "#/$defs/OrderRatio",
          "description": "The ratio of the rounds where arm `a` started first. Only a case with such a round has it."
        },
        "bFirst": {
          "$ref": "#/$defs/OrderRatio",
          "description": "The ratio of the rounds where arm `b` started first. Only a case with such a round has it."
        }
      },
      "required": [
        "case",
        "all"
      ]
    },
    "Arm": {
      "enum": [
        "a",
        "b"
      ]
    },
    "ArmModels": {
      "type": "object",
      "properties": {
        "a": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "b": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "one": {
          "type": "boolean",
          "description": "This field is true when all the reads of the two arms have one known model. Otherwise, a ratio can compare two computers."
        }
      },
      "required": [
        "a",
        "b",
        "one"
      ]
    },
    "ArmPair": {
      "type": "object",
      "properties": {
        "a": {
          "type": "string"
        },
        "b": {
          "type": "string"
        }
      }
    },
    "ArmRounds": {
      "type": "object",
      "properties": {
        "pairs": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PairedTime"
            }
          },
          "description": "The records of each pair, by the id of the pair. Arm `a` of each record is the base, and its time is the time of the base batch of that round."
        },
        "orders": {
          "type": "array",
          "items": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "description": "The ids of the arms in the order of their batches, for each round."
        },
        "spans": {
          "type": "array",
          "items": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/BatchSpan"
            }
          },
          "description": "The start and the end of each timed batch, in the layout of `orders`. The time of a batch in `pairs` is its end less its start. The clock also times the warm-up and the calibration. Thus a reader of the marks of the clock uses these spans to find the timed batches."
        },
        "count": {
          "type": "number",
          "description": "The count of calls of each arm in one batch."
        },
        "sink": {
          "type": "number",
          "description": "The sum of the numbers that the arms gave. The engine cannot remove the work of a call, because this sum uses it."
        }
      },
      "required": [
        "pairs",
        "orders",
        "spans",
        "count",
        "sink"
      ]
    },
    "ArmRoundsOptions": {
      "type": "object",
      "properties": {
        "case": {
          "type": "string",
          "description": "The name of the case."
        },
        "base": {
          "$ref": "#/$defs/ProcessArm",
          "description": "The base arm. It is arm `a` of each pair."
        },
        "candidates": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ProcessArm"
          },
          "description": "The candidate arms. Each candidate is arm `b` of its own pair, and the id of the pair is its id."
        },
        "rounds": {
          "type": "number",
          "description": "The count of the rounds."
        },
        "offset": {
          "type": "number",
          "description": "The turn of the arms before `armOrder`. Give the index of the case, so the cases start with different arms. The default is 0."
        },
        "aa": {
          "anyOf": [
            {
              "type": "boolean"
            },
            {
              "type": "object",
              "description": "One call of a pure procedure, as data, for the function () => number.",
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
                "params": [],
                "inputs": [],
                "output": {
                  "type": "number"
                }
              }
            }
          ],
          "description": "The A/A pair, with the id `${base.id}~aa`. The value `true` adds the pair (base, base). A function adds the pair (base, that function). Give a second copy of the code of the base, for example from a second load of its module. The value `false` adds no pair. The default is `true`."
        },
        "targetMs": {
          "type": "number",
          "description": "The least time in milliseconds of one batch of the base arm. The default is 10."
        },
        "warmMs": {
          "type": "number",
          "description": "The time in milliseconds of the warm-up of the arms. The default is 1000."
        },
        "warmBatches": {
          "type": "number",
          "description": "The count of untimed batches of each arm before its timed batch, in each round. The default is 0. No batch of another arm comes between them. These batches put the code and the data of the arm back in the caches after the other arms."
        },
        "now": {
          "type": "object",
          "description": "The clock in milliseconds. The default is `performance.now` of the global `performance` of Node and of each browser. One call of a pure procedure, as data, for the function () => number.",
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
            "params": [],
            "inputs": [],
            "output": {
              "type": "number"
            }
          }
        }
      },
      "required": [
        "case",
        "base",
        "candidates",
        "rounds"
      ]
    },
    "ArmTime": {
      "type": "object",
      "properties": {
        "ms": {
          "type": "number",
          "description": "The median time of one call over the counted samples, in milliseconds."
        },
        "calls": {
          "type": "number",
          "description": "The count of calls in one sample. Give it to the next process as `calls`."
        },
        "samples": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The time of one call in each counted sample, in milliseconds, in the order of the samples."
        },
        "warm": {
          "type": "number",
          "description": "The warm check: the median of the last half of the counted samples over the median of the first half. A value near 1 tells that the time did not go down in the counted samples. Only 2 samples or more give it."
        }
      },
      "required": [
        "ms",
        "calls",
        "samples"
      ]
    },
    "Balanced_T": {
      "type": "object",
      "properties": {
        "records": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PairedTime"
          }
        },
        "trimmed": {
          "type": "number",
          "description": "The count of the removed records. It is 0 when each case has a turned order."
        }
      },
      "required": [
        "records",
        "trimmed"
      ]
    },
    "Band": {
      "type": "object",
      "properties": {
        "cases": {
          "type": "number",
          "description": "The count of the A/A cases."
        },
        "kind": {
          "$ref": "#/$defs/BandKind"
        },
        "noise": {
          "type": "number",
          "description": "The half width of the band on a log scale. For the band `case`, it is the `level` quantile of `abs(log(ratio))` over the A/A cases. For the band `median`, it is the larger distance of an end of the bootstrap interval of the A/A median from 0."
        },
        "low": {
          "type": "number",
          "description": "The ends of the band: `exp(-noise)` and `exp(noise)`."
        },
        "high": {
          "type": "number"
        },
        "median": {
          "type": "number",
          "description": "The median ratio of the A/A cases. A value far from 1 shows a bias of the order or of the arm slots."
        }
      },
      "required": [
        "cases",
        "kind",
        "noise",
        "low",
        "high",
        "median"
      ]
    },
    "BandKind": {
      "enum": [
        "case",
        "median"
      ]
    },
    "BandOptions": {
      "type": "object",
      "properties": {
        "kind": {
          "enum": [
            "case",
            "median"
          ],
          "description": "The kind of the band. The default is `median`, from the power test of `verdictPower`."
        },
        "level": {
          "type": "number",
          "description": "The quantile of the band `case`, or the level of the bootstrap of the band `median`. The default is 0.95."
        },
        "minimum": {
          "type": "number",
          "description": "The fewest A/A cases that give a band. The default is 5, the 5-seed rule."
        },
        "bootstrap": {
          "$ref": "#/$defs/BootstrapOptions",
          "description": "The bootstrap of the band `median`. The level of the band replaces its level."
        }
      }
    },
    "BatchSpan": {
      "type": "object",
      "properties": {
        "start": {
          "type": "number"
        },
        "end": {
          "type": "number"
        }
      },
      "required": [
        "start",
        "end"
      ]
    },
    "BenchMachine": {
      "type": "object",
      "properties": {
        "family": {
          "type": "string",
          "description": "The CPU family, for example `\"25\"`."
        },
        "model": {
          "type": "string",
          "description": "The model number of the CPU, for example `\"17\"`. It is not the name of the model."
        },
        "stepping": {
          "type": "string",
          "description": "The stepping of the CPU, for example `\"1\"`."
        },
        "microcode": {
          "type": "string",
          "description": "The microcode version, for example `\"0xa101144\"`."
        },
        "cacheKb": {
          "type": "number",
          "description": "The cache size of the line `cache size`, in KB."
        },
        "implementer": {
          "type": "string",
          "description": "The implementer of an ARM CPU, for example `\"0x41\"`. An x86 file has no such line."
        },
        "part": {
          "type": "string",
          "description": "The part number of an ARM CPU, for example `\"0xd0c\"`."
        },
        "variant": {
          "type": "string",
          "description": "The variant of an ARM CPU, for example `\"0x3\"`."
        },
        "revision": {
          "type": "string",
          "description": "The revision of an ARM CPU, for example `\"1\"`."
        }
      }
    },
    "Better": {
      "enum": [
        "higher",
        "lower"
      ]
    },
    "BootstrapOptions": {
      "type": "object",
      "properties": {
        "runs": {
          "type": "number",
          "description": "The number of samples. The default is 10 000."
        },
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
          "description": "The seed of the draws. The default is 1."
        },
        "method": {
          "enum": [
            "higher",
            "linear",
            "nearest-rank"
          ],
          "description": "The quantile method of the two ends of the interval. The default is linear."
        },
        "ends": {
          "type": "array",
          "prefixItems": [
            {
              "type": "number"
            },
            {
              "type": "number"
            }
          ],
          "minItems": 2,
          "maxItems": 2,
          "description": "The quantiles of the two ends, in place of `level`, for example [0.025, 0.975] or an interval with one side. The default is from the level: (1 - level) / 2 and 1 - (1 - level) / 2. In floating point, (1 - 0.95) / 2 is not 0.025, so a copy that writes 0.025 needs this option to give the same numbers."
        },
        "against": {
          "type": "number",
          "description": "The value of a claim to test, for example 0 for \"no difference\". With this option, the interval also gives `pAbove` and `pBelow` from the same draws, so the ends do not change. The default is no value and no p."
        },
        "biasCorrected": {
          "type": "boolean",
          "description": "The bias correction of Efron (1981). The default is false: the percentile interval. Since 0.2.41."
        },
        "shrink": {
          "type": "number",
          "description": "The factor that moves each run toward the estimate before the interval and the p are read. The default is 1: no change. Since 0.2.46."
        }
      }
    },
    "BudgetLook": {
      "type": "object",
      "properties": {
        "rounds": {
          "type": "number"
        },
        "level": {
          "type": "number"
        }
      },
      "required": [
        "rounds",
        "level"
      ]
    },
    "BudgetLooksOptions": {
      "type": "object",
      "properties": {
        "limit": {
          "type": "number",
          "description": "The largest median that the claim permits, in the unit of the values."
        },
        "maxDifference": {
          "type": "number",
          "description": "The largest difference between the medians of the two arms of the same build."
        },
        "looks": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/BudgetLook"
          },
          "description": "The looks, with the rounds in rising order. The default is `BUDGET_LOOKS`."
        },
        "level": {
          "type": "number",
          "description": "The level over all looks of one case. The default is 0.95."
        }
      },
      "required": [
        "limit",
        "maxDifference"
      ]
    },
    "BudgetLooksVerdict": {
      "type": "object",
      "properties": {
        "spent": {
          "type": "number",
          "description": "The chance of error that the looks spend: the sum of 1 - coverage over the looks."
        },
        "more": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/BudgetMore"
          },
          "description": "The cases with no outcome that can have another look. The list is empty when the verdict is final."
        },
        "fails": {
          "type": "boolean",
          "description": "True only when the interval of a case is above the limit. A case with no outcome at the last look does not fail."
        },
        "outcome": {
          "$ref": "#/$defs/BudgetOutcome"
        },
        "reason": {
          "type": "string",
          "description": "The reason of the outcome, in one sentence."
        },
        "limit": {
          "type": "number"
        },
        "maxDifference": {
          "type": "number"
        },
        "level": {
          "type": "number"
        },
        "cases": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/CaseBudget"
          }
        }
      },
      "required": [
        "spent",
        "more",
        "fails",
        "outcome",
        "reason",
        "limit",
        "maxDifference",
        "level",
        "cases"
      ]
    },
    "BudgetMore": {
      "type": "object",
      "properties": {
        "case": {
          "type": "string"
        },
        "rounds": {
          "type": "number"
        }
      },
      "required": [
        "case",
        "rounds"
      ]
    },
    "BudgetOptions": {
      "type": "object",
      "properties": {
        "limit": {
          "type": "number",
          "description": "The largest median that the claim permits, in the unit of the values."
        },
        "maxDifference": {
          "type": "number",
          "description": "The largest difference between the medians of the two arms of the same build. A larger difference makes the run too noisy."
        },
        "caseLevel": {
          "type": "number",
          "description": "The level of the interval of each median. The default is 0.95, which needs 6 rounds or more in each arm."
        }
      },
      "required": [
        "limit",
        "maxDifference"
      ]
    },
    "BudgetOutcome": {
      "enum": [
        "beyond",
        "cannot decide",
        "within"
      ]
    },
    "BudgetResult": {
      "type": "object",
      "properties": {
        "measure": {
          "type": "string"
        },
        "outcome": {
          "$ref": "#/$defs/BudgetOutcome"
        },
        "reason": {
          "type": "string",
          "description": "The reason of the outcome, in one sentence, with the numbers."
        }
      },
      "required": [
        "measure",
        "outcome",
        "reason"
      ]
    },
    "BudgetRound": {
      "type": "object",
      "properties": {
        "case": {
          "type": "string",
          "description": "The name of the case: one input of the bench."
        },
        "round": {
          "type": "number",
          "description": "The number of the round, a whole number of 0 or more."
        },
        "value": {
          "type": "number"
        }
      },
      "required": [
        "case",
        "round",
        "value"
      ]
    },
    "BudgetVerdict": {
      "type": "object",
      "properties": {
        "outcome": {
          "$ref": "#/$defs/BudgetOutcome"
        },
        "reason": {
          "type": "string",
          "description": "The reason of the outcome, in one sentence."
        },
        "limit": {
          "type": "number"
        },
        "maxDifference": {
          "type": "number"
        },
        "level": {
          "type": "number"
        },
        "cases": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/CaseBudget"
          }
        }
      },
      "required": [
        "outcome",
        "reason",
        "limit",
        "maxDifference",
        "level",
        "cases"
      ]
    },
    "CandidateLimit": {
      "type": "object",
      "properties": {
        "case": {
          "type": "string"
        },
        "model": {
          "type": "string"
        },
        "status": {
          "$ref": "#/$defs/CandidateStatus"
        },
        "values": {
          "type": "array",
          "items": {
            "type": "number"
          }
        },
        "mean": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The mean, the standard deviation and the limit. They are null when the status is not `limit`."
        },
        "sd": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ]
        },
        "limit": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ]
        }
      },
      "required": [
        "case",
        "model",
        "status",
        "values",
        "mean",
        "sd",
        "limit"
      ]
    },
    "CandidateStatus": {
      "enum": [
        "limit",
        "no-spread",
        "too-few",
        "unknown-model"
      ]
    },
    "CaseAaStat": {
      "type": "object",
      "properties": {
        "case": {
          "type": "string"
        },
        "median": {
          "type": "number",
          "description": "The median of `log(b / a)` over the A/A rounds of the case: the bias of the job."
        },
        "spread": {
          "type": "number",
          "description": "The `level` quantile of `abs(log(b / a))` over the A/A rounds: the noise of the job. It is the `aaSpread` of the rounds."
        },
        "rounds": {
          "type": "number"
        }
      },
      "required": [
        "case",
        "median",
        "spread",
        "rounds"
      ]
    },
    "CaseBudget": {
      "type": "object",
      "properties": {
        "case": {
          "type": "string"
        },
        "rounds": {
          "type": "number",
          "description": "The number of rounds of the case."
        },
        "aaRounds": {
          "type": "number",
          "description": "The number of rounds of the case in the A/A arm."
        },
        "median": {
          "type": "number"
        },
        "aaMedian": {
          "type": "number",
          "description": "The median of the A/A arm, or undefined when the A/A arm does not have the case."
        },
        "difference": {
          "type": "number",
          "description": "The size of the difference between the two medians, or undefined when the A/A arm does not have the case."
        },
        "low": {
          "type": "number",
          "description": "The ends of the distribution-free interval of the median."
        },
        "high": {
          "type": "number"
        },
        "coverage": {
          "type": "number",
          "description": "The coverage of the interval. Below the level, the case has too few rounds."
        },
        "outcome": {
          "$ref": "#/$defs/BudgetOutcome"
        },
        "reason": {
          "type": "string",
          "description": "The reason of the outcome, in one sentence, with the limit, the medians, the difference and the rounds."
        }
      },
      "required": [
        "case",
        "rounds",
        "aaRounds",
        "median",
        "low",
        "high",
        "coverage",
        "outcome",
        "reason"
      ]
    },
    "CaseGate": {
      "type": "object",
      "properties": {
        "read": {
          "$ref": "#/$defs/NotSlowerRead"
        },
        "margin": {
          "type": "number"
        },
        "look": {
          "type": "number",
          "description": "The rounds of the look that decides the case, or undefined when the case has no outcome."
        },
        "jobs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/GateJobRead"
          },
          "description": "The reads of each job, at the look that decides the case, or else at the last look that a job reached."
        },
        "reason": {
          "type": "string",
          "description": "The reason of the outcome, in one sentence."
        },
        "case": {
          "type": "string"
        },
        "outcome": {
          "$ref": "#/$defs/BudgetOutcome"
        }
      },
      "required": [
        "read",
        "margin",
        "jobs",
        "reason",
        "case",
        "outcome"
      ]
    },
    "CaseInterval": {
      "type": "object",
      "properties": {
        "low": {
          "type": "number",
          "description": "The ends of the interval: `exp` of `medianInterval` over the values `log(b / a)` of the rounds."
        },
        "high": {
          "type": "number"
        },
        "coverage": {
          "type": "number",
          "description": "The coverage of the interval. It is at least the level."
        },
        "case": {
          "type": "string"
        },
        "ratio": {
          "type": "number",
          "description": "The value `exp(median(log(b / a)))` over the rounds. For an odd count of rounds, it is the median of the ratios."
        },
        "rounds": {
          "type": "number"
        }
      },
      "required": [
        "low",
        "high",
        "coverage",
        "case",
        "ratio",
        "rounds"
      ]
    },
    "CaseLimit": {
      "type": "object",
      "properties": {
        "bound": {
          "type": "number",
          "description": "The high end of the interval of the case, times the high end of the A/A band."
        },
        "floor": {
          "type": "number",
          "description": "The low end of the interval of the case, times the low end of the A/A band."
        },
        "noise": {
          "type": "number",
          "description": "The half width of the A/A band of the case on a log scale. It is the noise of `band` or of the A/A rounds of the case."
        },
        "outcome": {
          "$ref": "#/$defs/BudgetOutcome"
        },
        "noiseCheck": {
          "$ref": "#/$defs/NoiseCheck",
          "description": "The check of the noise cap of the case. The case has this field only with the option `noiseCap` and A/A records."
        },
        "low": {
          "type": "number",
          "description": "The ends of the interval: `exp` of `medianInterval` over the values `log(b / a)` of the rounds."
        },
        "high": {
          "type": "number"
        },
        "coverage": {
          "type": "number",
          "description": "The coverage of the interval. It is at least the level."
        },
        "case": {
          "type": "string"
        },
        "ratio": {
          "type": "number",
          "description": "The value `exp(median(log(b / a)))` over the rounds. For an odd count of rounds, it is the median of the ratios."
        },
        "rounds": {
          "type": "number"
        }
      },
      "required": [
        "bound",
        "floor",
        "noise",
        "outcome",
        "low",
        "high",
        "coverage",
        "case",
        "ratio",
        "rounds"
      ]
    },
    "CaseProcesses": {
      "type": "object",
      "properties": {
        "case": {
          "type": "string"
        },
        "outcome": {
          "$ref": "#/$defs/BudgetOutcome"
        },
        "limit": {
          "type": "number"
        },
        "slow": {
          "type": "number"
        },
        "maxSlow": {
          "type": "number"
        },
        "noiseCap": {
          "type": "number",
          "description": "The noise cap of the case, or undefined when the case has no noise cap."
        },
        "ratios": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The ratios of the first k valid processes, in the order of the processes."
        },
        "used": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The ids of the processes of `ratios`."
        },
        "median": {
          "type": "number",
          "description": "The median of `ratios`, or undefined when there are no ratios."
        },
        "slowCount": {
          "type": "number",
          "description": "The count of `ratios` above the slow line."
        },
        "invalid": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The processes with a read whose A/A band does not contain 1."
        },
        "noisy": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The processes with a noisy read: its band contains 1, but its noise is above the noise cap or not known."
        },
        "missing": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The processes with no read of the case."
        },
        "faults": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The faults of the case, each as `<process>: <fault>`."
        },
        "more": {
          "type": "number",
          "description": "The count of valid processes that the case still needs. It is 0 when the case has an outcome, or when more processes cannot give one."
        },
        "reason": {
          "type": "string",
          "description": "The reason of the outcome, in one sentence."
        }
      },
      "required": [
        "case",
        "outcome",
        "limit",
        "slow",
        "ratios",
        "used",
        "slowCount",
        "invalid",
        "noisy",
        "missing",
        "faults",
        "more",
        "reason"
      ]
    },
    "CaseRatio": {
      "type": "object",
      "properties": {
        "case": {
          "type": "string"
        },
        "ratio": {
          "type": "number",
          "description": "The value `exp(median(log(b / a)))` over the rounds. For an odd count of rounds, it is the median of the ratios."
        },
        "rounds": {
          "type": "number"
        }
      },
      "required": [
        "case",
        "ratio",
        "rounds"
      ]
    },
    "CaseRead": {
      "type": "object",
      "properties": {
        "case": {
          "type": "string"
        },
        "outcome": {
          "type": "string"
        }
      },
      "required": [
        "case",
        "outcome"
      ]
    },
    "CaseResults": {
      "type": "object",
      "properties": {
        "case": {
          "type": "string"
        },
        "base": {
          "type": "string"
        },
        "head": {
          "type": "string"
        }
      },
      "required": [
        "case",
        "base",
        "head"
      ]
    },
    "CaseTail": {
      "type": "object",
      "properties": {
        "case": {
          "type": "string"
        },
        "tail": {
          "type": "number",
          "description": "The value at the rank, or undefined when the rounds do not put the rank above the median."
        },
        "rounds": {
          "type": "number"
        }
      },
      "required": [
        "case",
        "rounds"
      ]
    },
    "CaseTailLimit": {
      "type": "object",
      "properties": {
        "ratio": {
          "type": "number",
          "description": "The median ratio of the case: the value `ratio` of `caseRatios`. The value is undefined when the case has no record."
        },
        "limit": {
          "$ref": "#/$defs/TailLimit"
        },
        "overMedian": {
          "type": "boolean",
          "description": "The median is over its limit."
        },
        "overTail": {
          "type": "boolean",
          "description": "The tail is over its limit and over the tail of the A/A arm of the run."
        },
        "outcome": {
          "$ref": "#/$defs/BudgetOutcome"
        },
        "case": {
          "type": "string"
        },
        "tail": {
          "type": "number",
          "description": "The value at the rank, or undefined when the rounds do not put the rank above the median."
        },
        "rounds": {
          "type": "number"
        }
      },
      "required": [
        "limit",
        "overMedian",
        "overTail",
        "outcome",
        "case",
        "rounds"
      ]
    },
    "CaseWarm": {
      "type": "object",
      "properties": {
        "case": {
          "type": "string"
        },
        "warm": {
          "type": "number"
        },
        "rounds": {
          "type": "number",
          "description": "The count of the rounds with a warm check."
        }
      },
      "required": [
        "case",
        "warm",
        "rounds"
      ]
    },
    "CellBudget": {
      "type": "object",
      "properties": {
        "upTo": {
          "type": "number",
          "description": "The largest size of this budget."
        },
        "ms": {
          "type": "number",
          "description": "The largest time of all the calls of one cell, in ms."
        }
      },
      "required": [
        "upTo",
        "ms"
      ]
    },
    "ChildPair": {
      "enum": [
        "aa",
        "candidate"
      ]
    },
    "ChildRecords": {
      "type": "object",
      "properties": {
        "candidate": {
          "$ref": "#/$defs/PairedTime"
        },
        "aa": {
          "$ref": "#/$defs/PairedTime"
        }
      },
      "required": [
        "candidate",
        "aa"
      ]
    },
    "ChildStep": {
      "type": "object",
      "properties": {
        "pair": {
          "$ref": "#/$defs/ChildPair"
        },
        "source": {
          "enum": [
            "base",
            "candidate",
            "copy"
          ]
        }
      },
      "required": [
        "pair",
        "source"
      ]
    },
    "Comparison": {
      "type": "object",
      "properties": {
        "n": {
          "type": "number",
          "description": "The number of inputs."
        },
        "ties": {
          "type": "number",
          "description": "The inputs whose ratio is 1, within the option `tie`."
        },
        "wins": {
          "type": "number",
          "description": "The inputs where the candidate is better, by any amount."
        },
        "losses": {
          "type": "number",
          "description": "The inputs where the candidate is worse, by any amount."
        },
        "signP": {
          "type": "number",
          "description": "The one-sided sign test of wins against losses."
        },
        "effect": {
          "$ref": "#/$defs/Effect",
          "description": "The ratios of the inputs that are not ties, or undefined when each input is a tie."
        },
        "gains": {
          "type": "number",
          "description": "The inputs that gain beyond the noise."
        },
        "drops": {
          "type": "number",
          "description": "The inputs that lose beyond the noise."
        },
        "gainShare": {
          "type": "number",
          "description": "gains / n, with its Wilson interval."
        },
        "gainInterval": {
          "$ref": "#/$defs/Proportion",
          "description": "The Wilson interval of `gainShare`."
        },
        "dropShare": {
          "type": "number",
          "description": "drops / n, with its Wilson interval."
        },
        "dropInterval": {
          "$ref": "#/$defs/Proportion",
          "description": "The Wilson interval of `dropShare`."
        }
      },
      "required": [
        "n",
        "ties",
        "wins",
        "losses",
        "signP",
        "gains",
        "drops",
        "gainShare",
        "gainInterval",
        "dropShare",
        "dropInterval"
      ]
    },
    "Comparison_2": {
      "type": "object",
      "properties": {
        "better": {
          "type": "string"
        },
        "other": {
          "type": "string"
        },
        "stratum": {
          "type": "string"
        },
        "shared": {
          "type": "number",
          "description": "The keys that both finished."
        },
        "n": {
          "type": "number",
          "description": "The shared keys with different values. The test reads only these."
        },
        "ties": {
          "type": "number"
        },
        "wins": {
          "type": "number",
          "description": "The keys where `better` has the better value."
        },
        "losses": {
          "type": "number",
          "description": "The keys where `other` has the better value."
        },
        "medianDifference": {
          "type": "number",
          "description": "The median paired difference over the shared keys, with ties. A positive value favours `better`."
        },
        "p": {
          "type": "number",
          "description": "The p of the sign test."
        },
        "adjusted": {
          "type": "number",
          "description": "The p after the Holm correction."
        },
        "family": {
          "type": "number",
          "description": "The size of the Holm family."
        },
        "needs": {
          "type": "number",
          "description": "The least count of untied keys with the power to pass in this family."
        },
        "tooFew": {
          "type": "boolean",
          "description": "This field is true when `n` is under `needs`. Such a test beats nothing."
        },
        "tied": {
          "type": "boolean",
          "description": "This field is true when the shared keys reach `needs` and ties took them under it. So the two read as equal, not as unread."
        },
        "floor": {
          "type": "number",
          "description": "The size that this comparison needs: the larger floor of its two groups, else the resolution. It is absent for a measure with neither."
        },
        "beats": {
          "type": "boolean",
          "description": "The test passes, and the median difference is over `floor` when the comparison has one."
        }
      },
      "required": [
        "better",
        "other",
        "shared",
        "n",
        "ties",
        "wins",
        "losses",
        "medianDifference",
        "p",
        "adjusted",
        "family",
        "needs",
        "tooFew",
        "tied",
        "beats"
      ]
    },
    "ControlRead": {
      "type": "object",
      "properties": {
        "measure": {
          "type": "string"
        },
        "control": {
          "type": "string"
        },
        "stratum": {
          "type": "string"
        },
        "status": {
          "enum": [
            "beaten",
            "no-rows",
            "too-few",
            "wins"
          ],
          "description": "The state of the read. `wins`: no real entry with enough pairs beats the control. `beaten`: a real entry beats it. `too-few`: no real entry has enough shared keys. `no-rows`: no real entry shares a finished key with it."
        },
        "aheadOf": {
          "type": "number",
          "description": "The real entries with fewer winning keys than the control. It is a plain count with no test."
        },
        "comparisons": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Comparison_2"
          },
          "description": "One test for each real entry: `better` is the real entry, and `other` is the control."
        },
        "beatsEntries": {
          "type": "number",
          "description": "The real entries that the control beats by test on this stratum."
        },
        "of": {
          "type": "number",
          "description": "The tests of the control against the real entries that have power on this stratum."
        },
        "against": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Comparison_2"
          },
          "description": "One test for each real entry: `better` is the control, and `other` is the real entry. This family is apart from `comparisons`."
        }
      },
      "required": [
        "measure",
        "control",
        "status",
        "aheadOf",
        "comparisons",
        "beatsEntries",
        "of",
        "against"
      ]
    },
    "CostCells": {
      "type": "object",
      "properties": {
        "job": {
          "type": "string"
        },
        "size": {
          "type": "number",
          "description": "The size of the inputs, for example the count of items. It is finite and 0 or more."
        },
        "cells": {
          "type": "number",
          "description": "The count of the cells at this size that the run measures. It is a whole number of 0 or more."
        }
      },
      "required": [
        "job",
        "size",
        "cells"
      ]
    },
    "CostProbe": {
      "type": "object",
      "properties": {
        "job": {
          "type": "string"
        },
        "size": {
          "type": "number",
          "description": "The size of the inputs of the probe. It is finite and 0 or more."
        },
        "model": {
          "type": "string",
          "description": "The CPU model of the runner of the probe."
        },
        "ms": {
          "type": "number",
          "description": "The time of one call in ms. It is finite and more than 0. More probes of one job, size and model give their mean."
        }
      },
      "required": [
        "job",
        "size",
        "model",
        "ms"
      ]
    },
    "CpuEntry_T": {
      "type": "object",
      "properties": {
        "model": {
          "type": "string",
          "description": "The key of the entry: a part of the CPU name, or `other`."
        },
        "value": {}
      },
      "required": [
        "model"
      ]
    },
    "DroppedJob": {
      "type": "object",
      "properties": {
        "job": {
          "type": "string"
        },
        "spread": {
          "type": "number"
        },
        "score": {
          "type": "number"
        }
      },
      "required": [
        "job",
        "spread",
        "score"
      ]
    },
    "Effect": {
      "type": "object",
      "properties": {
        "n": {
          "type": "number",
          "description": "The number of inputs that are not ties."
        },
        "median": {
          "type": "number",
          "description": "The median ratio."
        },
        "p10": {
          "type": "number",
          "description": "The 0.1 quantile (linear)."
        },
        "p90": {
          "type": "number",
          "description": "The 0.9 quantile (linear)."
        }
      },
      "required": [
        "n",
        "median",
        "p10",
        "p90"
      ]
    },
    "EntryCount": {
      "type": "object",
      "properties": {
        "group": {
          "type": "string"
        },
        "stratum": {
          "type": "string"
        },
        "finished": {
          "type": "number"
        },
        "censored": {
          "type": "number"
        }
      },
      "required": [
        "group",
        "finished",
        "censored"
      ]
    },
    "FamilyCase": {
      "type": "object",
      "properties": {
        "case": {
          "type": "string"
        },
        "outcome": {
          "$ref": "#/$defs/TimeOutcome",
          "description": "The outcome with no correction."
        },
        "holm": {
          "$ref": "#/$defs/TimeOutcome",
          "description": "The outcome with Holm over the cases of the family, one side at a time."
        },
        "eachJob": {
          "$ref": "#/$defs/TimeOutcome",
          "description": "The outcome when each job must give the same outcome alone. A time verdict has one job, so this read is its outcome."
        },
        "eachJobHolm": {
          "$ref": "#/$defs/TimeOutcome",
          "description": "The outcome when the Holm read and the read of each job both keep it."
        },
        "adjustedSlower": {
          "type": "number",
          "description": "The p of the side \"slower\" after the Holm correction, or undefined when the verdict has no p."
        },
        "adjustedFaster": {
          "type": "number",
          "description": "The p of the side \"faster\" after the Holm correction, or undefined when the verdict has no p."
        }
      },
      "required": [
        "case",
        "outcome",
        "holm",
        "eachJob",
        "eachJobHolm"
      ]
    },
    "FamilyCount": {
      "type": "object",
      "properties": {
        "slower": {
          "type": "number"
        },
        "faster": {
          "type": "number"
        }
      },
      "required": [
        "slower",
        "faster"
      ]
    },
    "FamilyItem": {
      "type": "object",
      "properties": {
        "case": {
          "type": "string"
        },
        "verdict": {
          "anyOf": [
            {
              "$ref": "#/$defs/PooledVerdict"
            },
            {
              "$ref": "#/$defs/TimeVerdict"
            }
          ]
        }
      },
      "required": [
        "case",
        "verdict"
      ]
    },
    "FamilyLimits": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "cases": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "jobs": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "dropped": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/DroppedJob"
              }
            },
            "source": {
              "const": "fallback"
            }
          },
          "required": [
            "cases",
            "jobs",
            "dropped",
            "source"
          ]
        },
        {
          "type": "object",
          "properties": {
            "margin": {
              "$ref": "#/$defs/RunLimit",
              "description": "The limit of the worst `abs(median)` of a case in each job."
            },
            "noiseCap": {
              "$ref": "#/$defs/RunLimit",
              "description": "The limit of the worst `spread` of a case in each job."
            },
            "cases": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "jobs": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "dropped": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/DroppedJob"
              }
            },
            "source": {
              "const": "family"
            }
          },
          "required": [
            "margin",
            "noiseCap",
            "cases",
            "jobs",
            "dropped",
            "source"
          ]
        }
      ]
    },
    "FamilyPower": {
      "type": "object",
      "properties": {
        "trials": {
          "type": "number"
        },
        "falseSlower": {
          "$ref": "#/$defs/FamilyShares",
          "description": "The share of the trials with one case of ratio 1 or more that reads slower: the false-slower rate of the family."
        },
        "firstSlower": {
          "$ref": "#/$defs/FamilyShares",
          "description": "The share of the trials in which the first case reads slower. With the ratio 1, this is a false slower too."
        }
      },
      "required": [
        "trials",
        "falseSlower",
        "firstSlower"
      ]
    },
    "FamilyPowerOptions": {
      "type": "object",
      "properties": {
        "family": {
          "type": "number",
          "description": "The count of the cases of the family."
        },
        "ratio": {
          "type": "number",
          "description": "The true ratio of the candidate time to the baseline time of the first case. The other cases have the ratio 1. The default is 1."
        },
        "rounds": {
          "type": "number",
          "description": "The count of the rounds of each case in each job. Each round is one case of the time verdict. The default is 5."
        },
        "jobs": {
          "type": "number",
          "description": "The count of the jobs. The default is 2."
        },
        "sigma": {
          "type": "number",
          "description": "The standard deviation of the log time of one arm in one round. The default is 0.1."
        },
        "jobShift": {
          "type": "number",
          "description": "The standard deviation of a shift of the log time of the candidate in one job, a new draw for each case and job. A shift models a job whose machine changes the candidate more than the baseline. The default is 0, the best case for the read of each job."
        },
        "trials": {
          "type": "number",
          "description": "The count of the seeded families. The default is 200."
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
          "description": "The seed of the draws. The default is 1."
        },
        "level": {
          "type": "number",
          "description": "The level of each side of the Holm read. The default is 0.025."
        },
        "verdict": {
          "$ref": "#/$defs/VerdictOptions",
          "description": "The options of each pooled verdict."
        }
      },
      "required": [
        "family"
      ]
    },
    "FamilyRead": {
      "type": "object",
      "properties": {
        "level": {
          "type": "number",
          "description": "The level of each side of the Holm read."
        },
        "cases": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/FamilyCase"
          }
        },
        "plain": {
          "$ref": "#/$defs/FamilyCount"
        },
        "holm": {
          "$ref": "#/$defs/FamilyCount"
        },
        "eachJob": {
          "$ref": "#/$defs/FamilyCount"
        },
        "eachJobHolm": {
          "$ref": "#/$defs/FamilyCount"
        },
        "floor": {
          "type": "number",
          "description": "The smallest p that the draws can give: 1 / (the fewest finite runs + 1). The value is undefined when no case has a p."
        },
        "firstStep": {
          "type": "number",
          "description": "The first step of Holm: `level` over the count of the cases with a p. The value is undefined when no case has a p."
        },
        "lines": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The lines of the read: one line of counts, one line of the floor, and one line for each case that a read changes."
        }
      },
      "required": [
        "level",
        "cases",
        "plain",
        "holm",
        "eachJob",
        "eachJobHolm",
        "lines"
      ]
    },
    "FamilyShares": {
      "type": "object",
      "properties": {
        "plain": {
          "type": "number"
        },
        "holm": {
          "type": "number"
        },
        "eachJob": {
          "type": "number"
        },
        "eachJobHolm": {
          "type": "number"
        }
      },
      "required": [
        "plain",
        "holm",
        "eachJob",
        "eachJobHolm"
      ]
    },
    "FirstAgainstSecond": {
      "type": "object",
      "properties": {
        "group": {
          "type": "string"
        },
        "n": {
          "type": "number",
          "description": "The count of cases."
        },
        "median": {
          "type": "number",
          "description": "The median, the smallest and the largest ratio of the time of the second run over the time of the first run."
        },
        "low": {
          "type": "number"
        },
        "high": {
          "type": "number"
        }
      },
      "required": [
        "group",
        "n",
        "median",
        "low",
        "high"
      ]
    },
    "FreezeStamp": {
      "type": "object",
      "properties": {
        "commit": {
          "type": "string"
        },
        "date": {
          "type": "string",
          "description": "The date as `YYYY-MM-DD`."
        }
      },
      "required": [
        "commit",
        "date"
      ]
    },
    "Gate": {
      "type": "object",
      "properties": {
        "outcome": {
          "$ref": "#/$defs/GateOutcome"
        },
        "reason": {
          "type": "string",
          "description": "The reason of the result, in one sentence."
        },
        "blocks": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The cases with the outcome `beyond`."
        },
        "noRead": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The cases with the outcome `cannot decide`."
        }
      },
      "required": [
        "outcome",
        "reason",
        "blocks",
        "noRead"
      ]
    },
    "GateCaseOutcome": {
      "type": "object",
      "properties": {
        "case": {
          "type": "string"
        },
        "outcome": {
          "$ref": "#/$defs/BudgetOutcome"
        }
      },
      "required": [
        "case",
        "outcome"
      ]
    },
    "GateJobRead": {
      "type": "object",
      "properties": {
        "job": {
          "type": "string"
        },
        "rounds": {
          "type": "number",
          "description": "The pairs of rounds that the look uses. Below the rounds of the look, the job has not reached the look."
        },
        "below": {
          "type": "number",
          "description": "The count of pairs with a difference below the margin."
        },
        "above": {
          "type": "number",
          "description": "The count of pairs with a difference above the margin."
        },
        "notSlower": {
          "type": "number",
          "description": "The one-sided p of the sign test of the claim \"the median difference is below the margin\"."
        },
        "slower": {
          "type": "number",
          "description": "The one-sided p of the sign test of the claim \"the median difference is above the margin\"."
        },
        "centre": {
          "type": "number",
          "description": "The median of the differences, or undefined when the job has not reached the look."
        }
      },
      "required": [
        "job",
        "rounds",
        "below",
        "above",
        "notSlower",
        "slower"
      ]
    },
    "GateLine": {
      "type": "object",
      "properties": {
        "title": {
          "type": "string"
        },
        "outcome": {
          "enum": [
            "block",
            "no read"
          ],
          "description": "The outcome of the read, as `gateOf` gives it: a block decides before a no-read."
        },
        "level": {
          "$ref": "#/$defs/GateLineLevel"
        },
        "total": {
          "type": "number",
          "description": "The count of all the cases."
        },
        "blocks": {
          "$ref": "#/$defs/GateLineCases"
        },
        "noReads": {
          "$ref": "#/$defs/GateLineCases"
        },
        "reason": {
          "type": "string",
          "description": "The reason, or undefined without `reason`."
        },
        "cpu": {
          "type": "string",
          "description": "The CPU models as text, or undefined without `models`."
        },
        "mixed": {
          "type": "boolean",
          "description": "This value is `true` when the arms are not one known model, or when the jobs have more than one entry of `JobModel`."
        },
        "text": {
          "type": "string",
          "description": "The line: the title, the blocks, the no-reads, the reason and the CPU models. Each sentence after the title starts with a capital letter. - The line names at most `GATE_LINE_NAMES` cases of each kind, and then tells the count of the other cases. The counts are exact. - The line has at most `GATE_LINE_LIMIT` characters."
        }
      },
      "required": [
        "title",
        "outcome",
        "level",
        "total",
        "blocks",
        "noReads",
        "mixed",
        "text"
      ]
    },
    "GateLineCases": {
      "type": "object",
      "properties": {
        "count": {
          "type": "number"
        },
        "cases": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The name of each case, in the order of the input. This list has each case, also when the text names only the first cases."
        }
      },
      "required": [
        "count",
        "cases"
      ]
    },
    "GateLineLevel": {
      "enum": [
        "error",
        "warning"
      ]
    },
    "GateLineOptions": {
      "type": "object",
      "properties": {
        "title": {
          "type": "string",
          "description": "The name of the read in the line, for example the name of the bench or of the gate."
        },
        "enforced": {
          "type": "boolean",
          "description": "The value is `true` when the gate decides the check. Then a block or a no-read is an error. The default is `false`: the read only reports."
        },
        "reason": {
          "type": "string",
          "description": "The reason of the outcome, for example \"a decision needs 3 jobs, not 2\". The line puts it after the counts."
        },
        "models": {
          "anyOf": [
            {
              "$ref": "#/$defs/ArmModels"
            },
            {
              "type": "array",
              "items": {
                "$ref": "#/$defs/JobModel"
              }
            }
          ],
          "description": "The CPU models of the read, in one of two forms. - An `ArmModels` of `armModels` gives the models of the two arms. The line tells a mixed pair, because a ratio can then compare two computers. - A list of `JobModel` gives the jobs on each model, when each ratio is inside one job. The line makes no claim about the ratios. - The line names the cores of a `JobModel` with `cores`. An empty list gives the sentence \"The jobs have no CPU model\"."
        }
      },
      "required": [
        "title"
      ]
    },
    "GateLineWritten": {
      "type": "object",
      "properties": {
        "annotation": {
          "type": "string",
          "description": "The workflow command of GitHub Actions: a warning or an error."
        },
        "summary": {
          "type": "string",
          "description": "The line of the step summary."
        }
      },
      "required": [
        "annotation",
        "summary"
      ]
    },
    "GateOutcome": {
      "enum": [
        "block",
        "no read",
        "pass"
      ]
    },
    "GateRecord": {
      "type": "object",
      "properties": {
        "schema": {
          "const": "gate-run/1"
        },
        "gate": {
          "type": "string",
          "description": "The id of the gate. It does not change between runs, so a reader can find the newest run of each gate."
        },
        "title": {
          "type": "string",
          "description": "The name of the gate for a person."
        },
        "outcome": {
          "$ref": "#/$defs/GateOutcome",
          "description": "The outcome of the run: a block decides before a no-read, and a run with no cases is a no-read."
        },
        "enforced": {
          "type": "boolean",
          "description": "The value is `true` when the gate decides the check of the run."
        },
        "at": {
          "type": "string",
          "description": "The time of the run, an ISO time."
        },
        "repo": {
          "type": "string",
          "description": "The repository, as `owner/name`."
        },
        "commit": {
          "type": "string",
          "description": "The commit that the run measured."
        },
        "run": {
          "type": "string",
          "description": "The address of the run."
        },
        "cases": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/GateRecordCase"
          }
        }
      },
      "required": [
        "schema",
        "gate",
        "outcome",
        "enforced",
        "at",
        "cases"
      ]
    },
    "GateRecordCase": {
      "type": "object",
      "properties": {
        "case": {
          "type": "string"
        },
        "outcome": {
          "type": "string"
        },
        "value": {
          "type": "number",
          "description": "The point value of the measure, for example the median ratio of the two arms."
        },
        "low": {
          "type": "number",
          "description": "The low end of the interval of the measure."
        },
        "high": {
          "type": "number",
          "description": "The high end of the interval of the measure. The margin uses it."
        },
        "limit": {
          "type": "number",
          "description": "The largest value that the claim permits."
        },
        "unit": {
          "type": "string",
          "description": "The unit of the value, the interval and the limit, for example `ratio` or `ms`."
        }
      },
      "required": [
        "case",
        "outcome"
      ]
    },
    "GateRecordInput": {
      "type": "object",
      "properties": {
        "gate": {
          "type": "string"
        },
        "title": {
          "type": "string"
        },
        "enforced": {
          "type": "boolean",
          "description": "The default is `false`."
        },
        "at": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "string",
              "format": "date-time",
              "x-procedures-codec": "date"
            }
          ],
          "description": "The time of the run."
        },
        "repo": {
          "type": "string"
        },
        "commit": {
          "type": "string"
        },
        "run": {
          "type": "string"
        },
        "cases": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/GateRecordCase"
          }
        }
      },
      "required": [
        "gate",
        "at",
        "cases"
      ]
    },
    "GateRunPlace": {
      "type": "object",
      "properties": {
        "repo": {
          "type": "string"
        },
        "commit": {
          "type": "string"
        },
        "run": {
          "type": "string"
        }
      }
    },
    "GroupLimits": {
      "type": "object",
      "properties": {
        "margin": {
          "$ref": "#/$defs/RunLimit",
          "description": "The limit of the worst `abs(median)` of a case in each job."
        },
        "noiseCap": {
          "$ref": "#/$defs/RunLimit",
          "description": "The limit of the worst `spread` of a case in each job."
        },
        "cases": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "jobs": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "dropped": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/DroppedJob"
          }
        }
      },
      "required": [
        "margin",
        "noiseCap",
        "cases",
        "jobs",
        "dropped"
      ]
    },
    "GrowthOptions": {
      "type": "object",
      "properties": {
        "maxGrowth": {
          "type": "number",
          "description": "The largest growth of the cost that the claim permits for each step of `per` times in size. It is more than 1."
        },
        "per": {
          "type": "number",
          "description": "The factor of size that `maxGrowth` refers to. The default is 10."
        },
        "level": {
          "type": "number",
          "description": "The level of the interval of the median growth of each step. The default is 0.95."
        }
      },
      "required": [
        "maxGrowth"
      ]
    },
    "GrowthRound": {
      "type": "object",
      "properties": {
        "job": {
          "type": "string",
          "description": "The name of the job: one runner, which gives each size."
        },
        "size": {
          "type": "number",
          "description": "The size, for example the count of subscribers. It is finite and more than 0."
        },
        "value": {
          "type": "number",
          "description": "The cost at the size, for example a time in ms. It is finite and more than 0."
        }
      },
      "required": [
        "job",
        "size",
        "value"
      ]
    },
    "GrowthStep": {
      "type": "object",
      "properties": {
        "from": {
          "type": "number"
        },
        "to": {
          "type": "number"
        },
        "growths": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The growth of each job that gives both sizes, for a step of `per` times in size, in the order of the job names."
        },
        "median": {
          "type": "number",
          "description": "The median of `growths`."
        },
        "low": {
          "type": "number"
        },
        "high": {
          "type": "number"
        },
        "coverage": {
          "type": "number",
          "description": "The coverage of the interval from `low` to `high`. It is less than the level with 5 jobs or fewer."
        },
        "exponent": {
          "type": "number",
          "description": "The exponent of the median growth: the cost grows as the size to this power."
        },
        "outcome": {
          "$ref": "#/$defs/BudgetOutcome"
        }
      },
      "required": [
        "from",
        "to",
        "growths",
        "median",
        "low",
        "high",
        "coverage",
        "exponent",
        "outcome"
      ]
    },
    "GrowthVerdict": {
      "type": "object",
      "properties": {
        "outcome": {
          "$ref": "#/$defs/BudgetOutcome",
          "description": "It is `beyond` when a step is beyond, `within` when each step is within, and `cannot decide` in the other cases."
        },
        "maxGrowth": {
          "type": "number"
        },
        "per": {
          "type": "number"
        },
        "steps": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/GrowthStep"
          }
        }
      },
      "required": [
        "outcome",
        "maxGrowth",
        "per",
        "steps"
      ]
    },
    "GuardRead": {
      "type": "object",
      "properties": {
        "control": {
          "type": "string"
        },
        "stratum": {
          "type": "string"
        },
        "status": {
          "enum": [
            "beaten",
            "no-rows",
            "too-few",
            "wins"
          ]
        },
        "partners": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PartnerRead"
          }
        }
      },
      "required": [
        "control",
        "status",
        "partners"
      ]
    },
    "HoldAcceptance": {
      "type": "object",
      "properties": {
        "case": {
          "type": "string"
        },
        "head": {
          "type": "string",
          "description": "The first 12 to 64 characters of the hash of the head arm, in lower case."
        },
        "cost": {
          "type": "string",
          "description": "The measured cost, as a person writes it, for example \"+8 % (interval +5 % to +11 %)\"."
        },
        "reason": {
          "type": "string"
        },
        "owner": {
          "type": "string"
        },
        "file": {
          "type": "string",
          "description": "The name of the file of the record."
        }
      },
      "required": [
        "case",
        "head",
        "cost",
        "reason",
        "owner",
        "file"
      ]
    },
    "HoldAcceptanceRead": {
      "type": "object",
      "properties": {
        "records": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/HoldAcceptance"
          }
        },
        "faults": {
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      },
      "required": [
        "records",
        "faults"
      ]
    },
    "HoldGate": {
      "type": "object",
      "properties": {
        "outcome": {
          "$ref": "#/$defs/HoldOutcome"
        },
        "reason": {
          "type": "string",
          "description": "The reason of the outcome, in one sentence."
        },
        "accepted": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/HoldAcceptance"
          },
          "description": "The record of each slower case that has one."
        },
        "held": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The slower cases that have no record."
        },
        "lines": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The line of each slower case, and of each fault of the records."
        }
      },
      "required": [
        "outcome",
        "reason",
        "accepted",
        "held",
        "lines"
      ]
    },
    "HoldOutcome": {
      "enum": [
        "accepted",
        "held",
        "no read",
        "pass"
      ]
    },
    "Interval": {
      "type": "object",
      "properties": {
        "estimate": {
          "type": "number",
          "description": "The statistic of all the data."
        },
        "low": {
          "type": "number",
          "description": "The low end of the interval."
        },
        "high": {
          "type": "number",
          "description": "The high end of the interval."
        },
        "level": {
          "type": "number",
          "description": "The two-sided level of the interval, for example 0.95."
        },
        "runs": {
          "type": "number",
          "description": "The number of bootstrap runs."
        },
        "finite": {
          "type": "number",
          "description": "The number of runs whose statistic is a finite number. Only these runs make the interval."
        },
        "seed": {
          "type": "number",
          "description": "The seed as a 32-bit number."
        },
        "against": {
          "type": "number",
          "description": "The value of the option `against`."
        },
        "pAbove": {
          "type": "number",
          "description": "The p of the claim \"the statistic is above `against`\": (1 + the finite runs at or below `against`) / (finite + 1)."
        },
        "pBelow": {
          "type": "number",
          "description": "The p of the claim \"the statistic is below `against`\": (1 + the finite runs at or above `against`) / (finite + 1)."
        }
      },
      "required": [
        "estimate",
        "low",
        "high",
        "level",
        "runs",
        "finite",
        "seed"
      ]
    },
    "JobAaStats": {
      "type": "object",
      "properties": {
        "job": {
          "type": "string"
        },
        "cases": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/CaseAaStat"
          }
        }
      },
      "required": [
        "job",
        "cases"
      ]
    },
    "JobCost": {
      "type": "object",
      "properties": {
        "job": {
          "type": "string"
        },
        "minutes": {
          "type": "number",
          "description": "The minutes of the bench step: `callMinutes` times `overhead`, plus `jobMinutes`."
        },
        "callMinutes": {
          "type": "number",
          "description": "The minutes of the calls of the cells that the job measures, and the budgets of the cells over budget."
        },
        "cells": {
          "type": "number",
          "description": "The expected count of the cells that the job measures in their budget."
        },
        "overruns": {
          "type": "number",
          "description": "The expected count of the cells over their budget."
        },
        "stopsAt": {
          "type": "number",
          "description": "The size where the job stops, or `undefined` when the expected overruns at each size are fewer than `overruns`."
        },
        "extrapolated": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The sizes with a time outside the probe sizes of the job, in increasing order."
        }
      },
      "required": [
        "job",
        "minutes",
        "callMinutes",
        "cells",
        "overruns",
        "extrapolated"
      ]
    },
    "JobDecide": {
      "type": "object",
      "properties": {
        "job": {
          "type": "string"
        },
        "median": {
          "type": "number",
          "description": "The median read noise of the job, on a log scale."
        },
        "reads": {
          "type": "number"
        },
        "valid": {
          "type": "number",
          "description": "The count of valid reads at the cap: the band contains 1, and the noise is at most the cap."
        },
        "decide": {
          "type": "number",
          "description": "The chance of at least k valid reads in `processes` reads, with the valid share of this job. This is the chance that a run of this job decides."
        }
      },
      "required": [
        "job",
        "median",
        "reads",
        "valid",
        "decide"
      ]
    },
    "JobEnv": {
      "type": "object",
      "properties": {
        "cpu": {
          "type": "string"
        },
        "cores": {
          "type": "number",
          "description": "The count of the cores of the job. `jobModels` reads it only with the option `cores`."
        }
      },
      "required": [
        "cpu"
      ]
    },
    "JobLimitVerdict": {
      "type": "object",
      "properties": {
        "job": {
          "type": "string"
        },
        "verdict": {
          "$ref": "#/$defs/LimitVerdict"
        }
      },
      "required": [
        "job",
        "verdict"
      ]
    },
    "JobModel": {
      "type": "object",
      "properties": {
        "model": {
          "type": "string"
        },
        "cores": {
          "type": "number",
          "description": "The count of the cores of the jobs on this model. Without it, the line names only the model."
        },
        "jobs": {
          "type": "number",
          "description": "The count of the jobs on this model."
        }
      },
      "required": [
        "model",
        "jobs"
      ]
    },
    "JobModelsOptions": {
      "type": "object",
      "properties": {
        "cores": {
          "type": "boolean",
          "description": "The value is `true` to keep the count of the cores. Then each model and count of cores has an entry. The default is `false`."
        }
      }
    },
    "JobReads": {
      "type": "object",
      "properties": {
        "job": {
          "type": "string",
          "description": "The label of the job, for example the id of its CI job."
        },
        "reads": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ProcessRead"
          },
          "description": "The reads of the processes of the job. Each read has an A/A band."
        }
      },
      "required": [
        "job",
        "reads"
      ]
    },
    "JobRecords": {
      "type": "object",
      "properties": {
        "job": {
          "type": "string",
          "description": "The label of the job, for example the index of its CI job. A record with a field `job` has this label, or `poolRecords` refuses it."
        },
        "candidate": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PairedTime"
          }
        },
        "aa": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PairedTime"
          }
        },
        "skipped": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "case": {
                "type": "string"
              }
            },
            "required": [
              "case"
            ]
          },
          "description": "The cases that the job skipped, as `freshRun` gives them. `poolRecords` removes each of these cases from all jobs."
        }
      },
      "required": [
        "job",
        "candidate",
        "aa"
      ]
    },
    "JobVerdict": {
      "type": "object",
      "properties": {
        "job": {
          "type": "string"
        },
        "verdict": {
          "$ref": "#/$defs/TimeVerdict"
        }
      },
      "required": [
        "job",
        "verdict"
      ]
    },
    "JointClaim": {
      "type": "object",
      "properties": {
        "entry": {
          "type": "string"
        },
        "stratum": {
          "type": "string"
        },
        "verdict": {
          "$ref": "#/$defs/JointVerdict"
        },
        "dominatedBy": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The controls that dominate the entry."
        },
        "equalledBy": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The controls with each test read, where neither side beats the other on any measure. The entry earned nothing over them, so a page shows this list."
        },
        "notAhead": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The measures where the entry clears no control."
        },
        "controls": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/JointControl"
          }
        },
        "measures": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/JointMeasure"
          }
        }
      },
      "required": [
        "entry",
        "verdict",
        "dominatedBy",
        "equalledBy",
        "notAhead",
        "controls",
        "measures"
      ]
    },
    "JointControl": {
      "type": "object",
      "properties": {
        "control": {
          "type": "string"
        },
        "beaten": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The measures where the entry beats this control."
        },
        "lostTo": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The measures where this control beats the entry."
        },
        "unread": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The measures with no read of the entry and this control: no test, or too few keys. A tie on enough keys is a read and does not count here."
        },
        "dominates": {
          "type": "boolean",
          "description": "This field is true when no measure is unread and the entry beats this control on none. This control also beats the entry on at least one."
        }
      },
      "required": [
        "control",
        "beaten",
        "lostTo",
        "unread",
        "dominates"
      ]
    },
    "JointMeasure": {
      "type": "object",
      "properties": {
        "measure": {
          "type": "string"
        },
        "beats": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The controls that the entry beats on this measure, each by its own test."
        },
        "clears": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The controls in `beats` that also pass the level divided by the count of controls on this measure. Only these count for `survives`."
        },
        "tied": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The controls that tie the entry on this measure: enough shared keys, and too few keys that differ."
        },
        "unread": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The controls of the set with no read on this measure: no test, or too few keys. A measure with no test lists each control of the set."
        }
      },
      "required": [
        "measure",
        "beats",
        "clears",
        "tied",
        "unread"
      ]
    },
    "JointVerdict": {
      "enum": [
        "dominated",
        "no-read",
        "not-ahead",
        "survives"
      ]
    },
    "Ladder": {
      "type": "object",
      "properties": {
        "format": {
          "const": "rigor-ladder/1"
        },
        "subject": {
          "type": "string",
          "description": "The product or the service that the ladder is for."
        },
        "dimensions": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/LadderDimension"
          }
        },
        "rungs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Rung"
          }
        }
      },
      "required": [
        "format",
        "subject",
        "dimensions",
        "rungs"
      ]
    },
    "LadderDimension": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "describe": {
          "type": "string",
          "description": "What one unit of the dimension is, in plain words."
        }
      },
      "required": [
        "name",
        "describe"
      ]
    },
    "LadderOptions": {
      "type": "object",
      "properties": {
        "now": {
          "type": "string",
          "description": "The time of the verdict, as an ISO 8601 string. It is an input, so that a verdict is the same at each read."
        },
        "maxAgeDays": {
          "type": "number",
          "description": "The largest age of a record, in days. An older record gives `cannot decide`. The default accepts any age."
        }
      },
      "required": [
        "now"
      ]
    },
    "LadderVerdict": {
      "type": "object",
      "properties": {
        "subject": {
          "type": "string"
        },
        "held": {
          "type": "string",
          "description": "The highest rung with each rung up to it `within`, or undefined when the first rung is not `within`."
        },
        "next": {
          "type": "string",
          "description": "The first rung that is not `within`, or undefined when each rung is `within`."
        },
        "failed": {
          "type": "boolean",
          "description": "True when a locked rung is not `within`. A rung with no result is not held, so `cannot decide` fails too."
        },
        "reason": {
          "type": "string",
          "description": "The reason of `failed`, in one sentence."
        },
        "rungs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RungVerdict"
          }
        }
      },
      "required": [
        "subject",
        "failed",
        "reason",
        "rungs"
      ]
    },
    "LimitChange": {
      "type": "object",
      "properties": {
        "case": {
          "type": "string"
        },
        "model": {
          "type": "string"
        },
        "kind": {
          "$ref": "#/$defs/LimitChangeKind"
        },
        "from": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ]
        },
        "to": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ]
        },
        "reason": {
          "type": "string",
          "description": "The reason of the new limit, if it has one."
        }
      },
      "required": [
        "case",
        "model",
        "kind",
        "from",
        "to"
      ]
    },
    "LimitChangeKind": {
      "enum": [
        "added",
        "looser",
        "removed",
        "same",
        "tighter"
      ]
    },
    "LimitChanges": {
      "type": "object",
      "properties": {
        "changes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/LimitChange"
          }
        },
        "refused": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The words of each refused change. An empty list accepts the new file."
        }
      },
      "required": [
        "changes",
        "refused"
      ]
    },
    "LimitOnModel": {
      "type": "object",
      "properties": {
        "limit": {
          "type": "number"
        },
        "holdsGain": {
          "type": "boolean",
          "description": "This field is true when a pass at this limit holds the gain."
        },
        "note": {
          "type": "string",
          "description": "The words for a read that does not hold the gain, or undefined when it holds the gain."
        }
      },
      "required": [
        "limit",
        "holdsGain"
      ]
    },
    "LimitOptions": {
      "type": "object",
      "properties": {
        "limit": {
          "type": "number",
          "description": "The largest ratio `b / a` that the claim permits, for example 2."
        },
        "caseLevel": {
          "type": "number",
          "description": "The level of the interval of each case. The default is 0.95."
        },
        "share": {
          "type": "number",
          "description": "The share of the cases that the claim needs `within`, above 0 and at most 1. The default 1 needs each case. With 0.95 and 20 cases, 1 case can be `beyond` or `cannot decide`. The option `timeTailQ` of a promotion record is this share."
        },
        "aaFrom": {
          "enum": [
            "cases",
            "rounds"
          ],
          "description": "The source of the A/A noise that widens each case. The default `\"cases\"` uses the band of `aaBand` over the A/A cases, with `minimum` cases or more. The value `\"rounds\"` uses the A/A rounds of the same case. Thus a bench of 1 case gets a verdict. The noise of a case is then the larger distance from 0 of the two ends of the interval of its A/A median. This interval is on a log scale, at `caseLevel`. A case with no A/A records cannot decide."
        },
        "noiseCap": {
          "type": "number",
          "description": "The noise cap on the A/A spread, on a log scale. A case with an A/A spread above the cap is `cannot decide`. So is a case with an A/A median ratio out of `[exp(-noiseCap), exp(noiseCap)]`. The default is no cap. With `aaFrom: \"rounds\"`, the spread of a case is the spread of its own A/A rounds, as `aaStats` gives it. With `\"cases\"`, each case has the spread of the A/A arm, as `aaSpread` gives it. Thus a noisy run cannot pass."
        },
        "spreadLevel": {
          "type": "number",
          "description": "The quantile of the A/A spread of the noise cap. The default is 0.9."
        },
        "kind": {
          "enum": [
            "case",
            "median"
          ],
          "description": "The kind of the band. The default is `median`, from the power test of `verdictPower`."
        },
        "level": {
          "type": "number",
          "description": "The quantile of the band `case`, or the level of the bootstrap of the band `median`. The default is 0.95."
        },
        "minimum": {
          "type": "number",
          "description": "The fewest A/A cases that give a band. The default is 5, the 5-seed rule."
        },
        "bootstrap": {
          "$ref": "#/$defs/BootstrapOptions",
          "description": "The bootstrap of the band `median`. The level of the band replaces its level."
        }
      },
      "required": [
        "limit"
      ]
    },
    "LimitVerdict": {
      "type": "object",
      "properties": {
        "outcome": {
          "$ref": "#/$defs/BudgetOutcome"
        },
        "reason": {
          "type": "string",
          "description": "The reason of the outcome, in one sentence."
        },
        "limit": {
          "type": "number"
        },
        "cases": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/CaseLimit"
          }
        },
        "band": {
          "$ref": "#/$defs/Band",
          "description": "The band of the A/A arm, or undefined when the A/A arm has too few cases or the A/A noise comes from the rounds."
        },
        "share": {
          "type": "number",
          "description": "The share of the option `share`."
        },
        "allowed": {
          "type": "number",
          "description": "The number of cases that can be other than `within`: the floor of the number of cases times `1 - share`."
        }
      },
      "required": [
        "outcome",
        "reason",
        "limit",
        "cases",
        "share",
        "allowed"
      ]
    },
    "MeasureCheck": {
      "type": "object",
      "properties": {
        "measure": {
          "type": "string"
        },
        "sense": {
          "enum": [
            "higher",
            "lower"
          ]
        },
        "basis": {
          "enum": [
            "test and resolution",
            "test only"
          ],
          "description": "`test only`: a measure with no resolution and no floors. `test and resolution`: a measure with one of these."
        },
        "method": {
          "type": "string",
          "description": "The only method of the rows. It is undefined when the rows give none."
        },
        "mixed": {
          "type": "boolean",
          "description": "This field is true when the rows mix methods. The check then has no read of the measure."
        },
        "guards": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/GuardRead"
          }
        },
        "spread": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SpreadRead"
          }
        },
        "entries": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/EntryCount"
          }
        },
        "partners": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The partners that the rule names."
        },
        "open": {
          "$ref": "#/$defs/NoControl",
          "description": "The reason and the date, for a measure with no control."
        }
      },
      "required": [
        "measure",
        "sense",
        "basis",
        "mixed",
        "guards",
        "spread",
        "entries",
        "partners"
      ]
    },
    "MeasureCheckOptions": {
      "type": "object",
      "properties": {
        "rules": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/MeasureRule"
          }
        },
        "controls": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "Each group that is a control. Each other group is a real entry."
        },
        "asOf": {
          "type": "string",
          "description": "The date of the check, as `YYYY-MM-DD`. The caller gives it, so the function stays pure."
        },
        "alpha": {
          "type": "number",
          "description": "The level of each family of tests. The default is 0.05."
        }
      },
      "required": [
        "rules",
        "controls",
        "asOf"
      ]
    },
    "MeasureChecks": {
      "type": "object",
      "properties": {
        "alpha": {
          "type": "number",
          "description": "The level of each family of tests."
        },
        "measures": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/MeasureCheck"
          }
        },
        "reads": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ControlRead"
          },
          "description": "Each read of a control, on its own measures and on their partners."
        },
        "findings": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/MeasureFinding"
          }
        }
      },
      "required": [
        "alpha",
        "measures",
        "reads",
        "findings"
      ]
    },
    "MeasureFinding": {
      "type": "object",
      "properties": {
        "kind": {
          "$ref": "#/$defs/MeasureFindingKind"
        },
        "measure": {
          "type": "string"
        },
        "stratum": {
          "type": "string"
        },
        "control": {
          "type": "string"
        },
        "partners": {
          "type": "number",
          "description": "The count of the partners of the rule, for a finding about the partners of a control."
        },
        "text": {
          "type": "string",
          "description": "The finding in plain words, with its numbers."
        },
        "comparisons": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Comparison_2"
          },
          "description": "The tests behind the finding."
        }
      },
      "required": [
        "kind",
        "measure",
        "text",
        "comparisons"
      ]
    },
    "MeasureFindingKind": {
      "enum": [
        "censored-win",
        "control-late",
        "mixed-method",
        "no-control",
        "no-rows",
        "no-rule",
        "no-spread",
        "too-few",
        "uncaught",
        "weak-control"
      ]
    },
    "MeasureRow": {
      "type": "object",
      "properties": {
        "measure": {
          "type": "string",
          "description": "The name of the measure."
        },
        "group": {
          "type": "string",
          "description": "The name of the entry: a real strategy or a control."
        },
        "key": {
          "type": "string",
          "description": "The name of the input. Equal keys in two groups name equal work, so the two values make a pair."
        },
        "value": {
          "type": "number",
          "description": "The value. It is finite. No test reads the value of a censored row."
        },
        "censored": {
          "type": "boolean",
          "description": "This field is true when the entry did not finish this input, for example over its budget."
        },
        "method": {
          "type": "string",
          "description": "The way that the value was made, for example a sample or a full count. Two ways in one measure do not compare."
        },
        "stratum": {
          "type": "string",
          "description": "The family of the input. A key has one stratum in all its rows. Rows without a stratum make one group."
        }
      },
      "required": [
        "measure",
        "group",
        "key",
        "value"
      ]
    },
    "MeasureRule": {
      "type": "object",
      "properties": {
        "measure": {
          "type": "string"
        },
        "sense": {
          "enum": [
            "higher",
            "lower"
          ],
          "description": "The direction of a better value."
        },
        "controls": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The controls made to win this measure. Each one is in `controls` of the options."
        },
        "partners": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The measures that a control of this measure is to lose. Each one has its own rule."
        },
        "resolution": {
          "type": "number",
          "description": "The smallest median paired difference that counts. Without it, only the test decides, and the output says so. It has no default."
        },
        "floors": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          },
          "description": "The smallest median paired difference that counts for each group. A comparison needs a size over the larger floor of its two groups. A group with no floor reads `resolution`. A group with neither makes the check throw, so a comparison does not fall back to the test alone."
        },
        "noControl": {
          "$ref": "#/$defs/NoControl",
          "description": "The reason and the date, for a rule with no controls."
        }
      },
      "required": [
        "measure",
        "sense",
        "controls",
        "partners"
      ]
    },
    "MedianBudget": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "median"
        },
        "measure": {
          "type": "string"
        },
        "unit": {
          "type": "string",
          "description": "The unit of the limit and of the values."
        },
        "limit": {
          "type": "number",
          "description": "The largest median that the budget permits."
        },
        "maxDifference": {
          "type": "number",
          "description": "The largest difference between the medians of the two arms. A larger difference makes the run too noisy."
        },
        "caseLevel": {
          "type": "number",
          "description": "The level of the interval of each median. The default is 0.95."
        }
      },
      "required": [
        "kind",
        "measure",
        "unit",
        "limit",
        "maxDifference"
      ]
    },
    "MergedCases_T": {
      "type": "object",
      "properties": {
        "cases": {
          "type": "object",
          "properties": {},
          "additionalProperties": {},
          "description": "The cases of all modules by name, in the order of the modules and of the cases in each module."
        },
        "moduleOf": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The name of the module of each case."
        }
      },
      "required": [
        "cases",
        "moduleOf"
      ]
    },
    "ModelCost": {
      "type": "object",
      "properties": {
        "model": {
          "type": "string"
        },
        "minutes": {
          "type": "number",
          "description": "The sum of the minutes of the jobs with a cost."
        },
        "jobs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/JobCost"
          }
        },
        "missing": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The jobs with no probe on this model, in the order of their names. Their cost is not in `minutes`."
        }
      },
      "required": [
        "model",
        "minutes",
        "jobs",
        "missing"
      ]
    },
    "ModelLimit": {
      "type": "object",
      "properties": {
        "limit": {
          "type": "number"
        },
        "mean": {
          "type": "number"
        },
        "sd": {
          "type": "number"
        },
        "values": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The reads of the limit, one for each job."
        },
        "commit": {
          "type": "string",
          "description": "The commit of the code that gave the reads."
        },
        "date": {
          "type": "string",
          "description": "The date of the freeze, as `YYYY-MM-DD`."
        },
        "reason": {
          "type": "string",
          "description": "The reason of a looser limit. A tighter limit or a new model does not need one."
        }
      },
      "required": [
        "limit",
        "mean",
        "sd",
        "values",
        "commit",
        "date"
      ]
    },
    "ModelLimitOutcome": {
      "enum": [
        "beyond",
        "no read",
        "within"
      ]
    },
    "ModelLimitRead": {
      "type": "object",
      "properties": {
        "case": {
          "type": "string"
        },
        "model": {
          "type": "string"
        },
        "value": {
          "type": "number"
        },
        "limit": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ]
        },
        "outcome": {
          "$ref": "#/$defs/ModelLimitOutcome"
        },
        "note": {
          "type": "string",
          "description": "The words of the read, for a gate line."
        }
      },
      "required": [
        "case",
        "model",
        "value",
        "limit",
        "outcome",
        "note"
      ]
    },
    "ModelLimitRule": {
      "type": "object",
      "properties": {
        "k": {
          "type": "number",
          "description": "The number of sample standard deviations."
        },
        "minimum": {
          "type": "number",
          "description": "The fewest reads of one model that give a limit."
        },
        "better": {
          "$ref": "#/$defs/Better"
        }
      },
      "required": [
        "k",
        "minimum",
        "better"
      ]
    },
    "ModelLimits": {
      "type": "object",
      "properties": {
        "gain": {
          "type": "number",
          "description": "The limit that holds the gain, on a model of `models`."
        },
        "ceiling": {
          "type": "number",
          "description": "The limit on each other model. It stops a loss, and it does not hold the gain."
        },
        "models": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The models with a read of the gain."
        }
      },
      "required": [
        "gain",
        "ceiling",
        "models"
      ]
    },
    "ModelLimitsFile": {
      "type": "object",
      "properties": {
        "format": {
          "const": "rigor-model-limits/1"
        },
        "measure": {
          "type": "string",
          "description": "The name of the measure, for example \"the p99 ms of the arm partition\"."
        },
        "rule": {
          "$ref": "#/$defs/ModelLimitRule"
        },
        "ruleReason": {
          "type": "string",
          "description": "The reason of a change of the rule or of the measure."
        },
        "limits": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/ModelLimit"
            }
          }
        }
      },
      "required": [
        "format",
        "measure",
        "rule",
        "limits"
      ]
    },
    "ModelRead": {
      "type": "object",
      "properties": {
        "case": {
          "type": "string"
        },
        "model": {
          "type": "string"
        },
        "value": {
          "type": "number",
          "description": "The value of the read: a ratio or a time. All the reads of a case have one unit."
        }
      },
      "required": [
        "case",
        "model",
        "value"
      ]
    },
    "ModelRow": {
      "type": "object",
      "properties": {
        "case": {
          "type": "string"
        },
        "model": {
          "type": "string"
        },
        "reads": {
          "type": "number"
        },
        "median": {
          "type": "number"
        },
        "low": {
          "type": "number"
        },
        "high": {
          "type": "number"
        },
        "restReads": {
          "type": "number",
          "description": "The count of the reads of the other models."
        },
        "restMedian": {
          "type": "number",
          "description": "The median of the reads of the other models, or undefined when no other model has a read."
        },
        "shift": {
          "type": "number",
          "description": "The median of this model minus the median of the rest, or undefined when no other model has a read."
        },
        "p": {
          "type": "number",
          "description": "The p after the Holm correction, or undefined for a row outside the family."
        },
        "status": {
          "$ref": "#/$defs/ModelStatus"
        },
        "visible": {
          "type": "number",
          "description": "The size of the smallest shift that this test can see at this count and family, in the direction of the shift of this row. It applies to a row of `no read`. It is undefined on each other row, and also when no shift can reach the family."
        },
        "floor": {
          "type": "number",
          "description": "The p of this row with its reads far from the rest, in the direction of its shift, for a row of `no read`. No shift gives a smaller p."
        },
        "level": {
          "type": "number",
          "description": "The first level of Holm in this family, alpha over the size of the family, for a row of `no read`. A row with a floor over this level reads `differs` only if other rows read `differs` before it. Each of those rows raises the level."
        }
      },
      "required": [
        "case",
        "model",
        "reads",
        "median",
        "low",
        "high",
        "restReads",
        "status"
      ]
    },
    "ModelStatus": {
      "enum": [
        "differs",
        "no read",
        "not asked",
        "too-few"
      ]
    },
    "ModelTableOptions": {
      "type": "object",
      "properties": {
        "minimumRuns": {
          "type": "number",
          "description": "The fewest CI runs of a model that give the model its own entry. The default is 5."
        }
      }
    },
    "ModelTable_T": {
      "type": "object",
      "properties": {
        "other": {}
      },
      "additionalProperties": {}
    },
    "ModelTest": {
      "type": "object",
      "properties": {
        "rows": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ModelRow"
          },
          "description": "Each model on each case, sorted by case and by model."
        },
        "family": {
          "type": "number",
          "description": "The count of the rows in the Holm family."
        },
        "differs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ModelRow"
          },
          "description": "Each row that reads `differs`."
        }
      },
      "required": [
        "rows",
        "family",
        "differs"
      ]
    },
    "ModelTestOptions": {
      "type": "object",
      "properties": {
        "minReads": {
          "type": "number",
          "description": "The smallest count of reads of a model that the test reads. The default is 5."
        },
        "alpha": {
          "type": "number",
          "description": "The level of the Holm family over all the rows that the test reads. The default is 0.05."
        },
        "resolution": {
          "type": "number",
          "description": "The smallest shift of a median that counts. Without it, only the test decides. It has no default."
        },
        "runs": {
          "type": "number",
          "description": "The largest number of splits of each test. The default gives 100 counts at the level of the strictest step of Holm, and 10 000 or more. A test reads each split when their count is this number or less, so its p is exact."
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
          "description": "The seed of the splits. The default is 1."
        },
        "asked": {
          "type": "object",
          "description": "The rows of the question, when a question has fewer rows than the data. Each other row reads `not asked`, and it stays out of the family. State the question before the reads: a family that is chosen after a read has no valid p. One call of a pure procedure, as data, for the function (row: { readonly case: string; readonly model: string; }) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: row.",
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
              "row"
            ],
            "inputs": [
              {
                "type": "object",
                "properties": {
                  "case": {
                    "type": "string"
                  },
                  "model": {
                    "type": "string"
                  }
                },
                "required": [
                  "case",
                  "model"
                ]
              }
            ],
            "output": {
              "type": "boolean"
            }
          }
        },
        "searchVisible": {
          "type": "boolean",
          "description": "With false, the test does not search for the smallest shift of a row of `no read`, and the words of the row say so. This search is most of the cost of the test. The default is true."
        }
      }
    },
    "ModuleListGaps": {
      "type": "object",
      "properties": {
        "unlisted": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The modules of the folder that are not in the list, in sorted order. No run starts their cases."
        },
        "missing": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The modules of the list that are not in the folder, in sorted order."
        }
      },
      "required": [
        "unlisted",
        "missing"
      ]
    },
    "NoControl": {
      "type": "object",
      "properties": {
        "because": {
          "type": "string",
          "description": "The reason that the measure has no control at this time."
        },
        "until": {
          "type": "string",
          "description": "The date of the control, as `YYYY-MM-DD`. A date before `asOf` gives the finding `control-late`."
        }
      },
      "required": [
        "because",
        "until"
      ]
    },
    "NoiseCap": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "jobs": {
              "type": "array",
              "items": {
                "type": "string"
              },
              "description": "The quiet jobs, in the order of the input."
            },
            "dropped": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/DroppedJob"
              },
              "description": "The jobs that are not quiet. The field `spread` holds the median read noise of the job."
            },
            "source": {
              "const": "jobs"
            },
            "cap": {
              "type": "number",
              "description": "The cap: the estimate of `quantile`, up to the next value with `digits` decimals."
            },
            "quantile": {
              "$ref": "#/$defs/Interval",
              "description": "The `level` quantile of the read noise of the quiet jobs, with its bootstrap interval over whole jobs."
            },
            "decideRate": {
              "type": "number",
              "description": "The mean `decide` of the quiet jobs: the chance that a quiet run decides at the cap."
            },
            "decides": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/JobDecide"
              }
            }
          },
          "required": [
            "jobs",
            "dropped",
            "source",
            "cap",
            "quantile",
            "decideRate",
            "decides"
          ]
        },
        {
          "type": "object",
          "properties": {
            "jobs": {
              "type": "array",
              "items": {
                "type": "string"
              },
              "description": "The quiet jobs, in the order of the input."
            },
            "dropped": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/DroppedJob"
              },
              "description": "The jobs that are not quiet. The field `spread` holds the median read noise of the job."
            },
            "source": {
              "const": "too few"
            }
          },
          "required": [
            "jobs",
            "dropped",
            "source"
          ]
        }
      ]
    },
    "NoiseCapOptions": {
      "type": "object",
      "properties": {
        "k": {
          "type": "number",
          "description": "The count of valid processes that decides a case: the option `k` of `processVerdict`."
        },
        "processes": {
          "type": "number",
          "description": "The most processes of a case in one run. The default is 2k."
        },
        "level": {
          "type": "number",
          "description": "The share of the quiet reads with a noise at most the cap, from 0 to 1. The default is 0.95."
        },
        "minimum": {
          "type": "number",
          "description": "The fewest quiet jobs that give a cap. The default is 5."
        },
        "cut": {
          "type": "number",
          "description": "The cut of the robust z-score of the median read noise of a job. A job above it is not quiet. The default is 3.5. `Infinity` keeps each job."
        },
        "digits": {
          "type": "number",
          "description": "The decimals of the cap. The cap goes up to the next value with these decimals. The default is 4."
        },
        "bootstrap": {
          "$ref": "#/$defs/BootstrapOptions",
          "description": "The options of the bootstrap interval of the quantile. Each draw takes whole jobs. The default is the default of `bootstrapClusters`."
        }
      },
      "required": [
        "k"
      ]
    },
    "NoiseCheck": {
      "type": "object",
      "properties": {
        "spread": {
          "type": "number",
          "description": "The A/A spread of the run, or undefined when the A/A arm has no cases."
        },
        "cap": {
          "type": "number"
        },
        "noisy": {
          "type": "boolean",
          "description": "This value is `true` when the spread is above the cap, or when the A/A arm has no cases."
        },
        "aaMedian": {
          "type": "number",
          "description": "The median ratio of the A/A cases of the run, or undefined when the A/A arm has no cases. A value far from 1 shows a bias of the order or of the arm slots."
        },
        "biased": {
          "type": "boolean",
          "description": "This value is `true` when the A/A median ratio of the run is out of `[exp(-cap), exp(cap)]`. With a spread level of 0.5 or more, a biased run is also noisy. The check decides alone only below that level."
        }
      },
      "required": [
        "cap",
        "noisy",
        "biased"
      ]
    },
    "NotSlowerOptions": {
      "type": "object",
      "properties": {
        "margin": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "type": "object",
              "description": "One call of a pure procedure, as data, for the function (name: string) => number. It reads each parameter as {\"$ref\": \"<name>\"}: name.",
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
                  "name"
                ],
                "inputs": [
                  {
                    "type": "string"
                  }
                ],
                "output": {
                  "type": "number"
                }
              }
            }
          ],
          "description": "The margin of each case on a log scale: a number, or a function of the name of the case."
        },
        "level": {
          "type": "number",
          "description": "The chance of a false \"not slower\", and apart from it the chance of a false \"slower\", over the family and all looks. The default is 0.05."
        },
        "looks": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The looks: even whole numbers in rising order. The default is `GATE_LOOKS`."
        },
        "jobs": {
          "type": "number",
          "description": "The count of jobs that each need the bound. The default is 2, because more rounds do not remove a difference between jobs."
        }
      },
      "required": [
        "margin"
      ]
    },
    "NotSlowerRead": {
      "enum": [
        "no read",
        "not slower",
        "slower"
      ]
    },
    "NotSlowerVerdict": {
      "type": "object",
      "properties": {
        "level": {
          "type": "number"
        },
        "looks": {
          "type": "array",
          "items": {
            "type": "number"
          }
        },
        "need": {
          "type": "number",
          "description": "The count of jobs that each need the bound."
        },
        "cases": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/CaseGate"
          }
        },
        "more": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/BudgetMore"
          },
          "description": "The cases with no outcome that can have another look. The list is empty when the verdict is final."
        },
        "outcome": {
          "$ref": "#/$defs/GateOutcome"
        },
        "reason": {
          "type": "string",
          "description": "The reason of the result, in one sentence."
        },
        "blocks": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The cases with the outcome `beyond`."
        },
        "noRead": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The cases with the outcome `cannot decide`."
        }
      },
      "required": [
        "level",
        "looks",
        "need",
        "cases",
        "more",
        "outcome",
        "reason",
        "blocks",
        "noRead"
      ]
    },
    "OrderRatio": {
      "type": "object",
      "properties": {
        "ratio": {
          "type": "number",
          "description": "The value `exp(median(log(b / a)))` over the rounds."
        },
        "low": {
          "type": "number",
          "description": "The low end of the interval of the median of `b / a`."
        },
        "high": {
          "type": "number",
          "description": "The high end of the interval of the median of `b / a`."
        },
        "coverage": {
          "type": "number",
          "description": "The chance that the interval holds the median. For 5 rounds or fewer, the interval is the range, and this chance is below the level."
        },
        "rounds": {
          "type": "number"
        }
      },
      "required": [
        "ratio",
        "low",
        "high",
        "coverage",
        "rounds"
      ]
    },
    "OrderSize": {
      "type": "object",
      "properties": {
        "aFirst": {
          "type": "number",
          "description": "The count of records with arm `a` first."
        },
        "bFirst": {
          "type": "number",
          "description": "The count of records with arm `b` first."
        },
        "cases": {
          "type": "number",
          "description": "The count of cases with records in both orders. The effect reads only these cases."
        },
        "effect": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The median over those cases of the mean `log(b / a)` with `b` first, less the mean with `a` first. With no such case, it is `null`."
        },
        "split": {
          "type": "number",
          "description": "The largest `|n1 - n2| / (n1 + n2)` of a case, where `n1` and `n2` are its counts in each order."
        },
        "size": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The value `split * |effect| / 2`: the amount that the unequal counts can move the mean of a case on a log scale. With no effect, it is `null`."
        }
      },
      "required": [
        "aFirst",
        "bFirst",
        "cases",
        "effect",
        "split",
        "size"
      ]
    },
    "PairedTime": {
      "type": "object",
      "properties": {
        "case": {
          "type": "string",
          "description": "The name of the case: one input of the bench."
        },
        "round": {
          "type": "number",
          "description": "The number of the round, a whole number of 0 or more."
        },
        "first": {
          "$ref": "#/$defs/Arm"
        },
        "a": {
          "type": "number",
          "description": "The time of the baseline arm, in milliseconds."
        },
        "b": {
          "type": "number",
          "description": "The time of the candidate arm, in milliseconds."
        }
      },
      "required": [
        "case",
        "round",
        "first",
        "a",
        "b"
      ]
    },
    "PartnerRead": {
      "type": "object",
      "properties": {
        "partner": {
          "type": "string"
        },
        "status": {
          "enum": [
            "lost",
            "no-rows",
            "not-lost",
            "too-few"
          ],
          "description": "`lost`: a real entry beats the control at the level divided by the count of partners. Each partner is one more chance to clear the control. `not-lost`: no real entry does. `too-few`: no test has the power at that level. `no-rows`: nothing to read."
        },
        "beatenBy": {
          "type": "number",
          "description": "The real entries that beat the control on the partner, at the level of `lost`."
        },
        "of": {
          "type": "number",
          "description": "The real entries with a read of the partner. An entry with too few untied keys is not one of them."
        },
        "excluded": {
          "type": "number",
          "description": "The real entries with too few untied keys for a read of the partner. A small `of` with a large `excluded` reads few entries."
        },
        "caught": {
          "type": "boolean",
          "description": "This field is true when `beatenBy` is over half of `of`: the median real entry beats the control on the partner. One outlier entry can make the status `lost`, but it cannot make `caught` true. It is a report, and no finding reads it."
        }
      },
      "required": [
        "partner",
        "status",
        "beatenBy",
        "of",
        "excluded",
        "caught"
      ]
    },
    "PoolFacts": {
      "type": "object",
      "properties": {
        "cases": {
          "type": "number",
          "description": "The count of the pooled A/A cases."
        },
        "runs": {
          "type": "number",
          "description": "The count of the runs of the pool, from the option `run`. It is undefined without that option."
        },
        "spread": {
          "type": "number",
          "description": "The A/A spread of the pooled cases, or undefined when the pool has fewer cases than `minimum`."
        },
        "floor": {
          "type": "number"
        },
        "pooled": {
          "type": "boolean",
          "description": "This value is `true` when the spread of the pool is larger than the floor, so the spread gives the noise of the band."
        }
      },
      "required": [
        "cases",
        "floor",
        "pooled"
      ]
    },
    "PoolOptions": {
      "type": "object",
      "properties": {
        "records": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PairedTime"
          },
          "description": "The A/A records of the earlier runs. Give each run its own case names, for example with the run id as a prefix."
        },
        "floor": {
          "type": "number",
          "description": "The smallest noise of the band, on a log scale. The default is 0. A floor of `Math.log(1.05)` gives at least the band `[1 / 1.05, 1.05]`."
        },
        "minimum": {
          "type": "number",
          "description": "The fewest pooled cases that give a spread. With fewer cases, the noise of the band is the floor. The default is 5."
        },
        "run": {
          "type": "object",
          "description": "The run of a record, for example the id of its CI run. The verdict counts the runs of the pool with it. The cases of one run share one runner, so they are not independent. Many cases from few runs show the noise of few runners. One call of a pure procedure, as data, for the function (record: PairedTime) => string. It reads each parameter as {\"$ref\": \"<name>\"}: record.",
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
              "record"
            ],
            "inputs": [
              {
                "$ref": "#/$defs/PairedTime"
              }
            ],
            "output": {
              "type": "string"
            }
          }
        }
      },
      "required": [
        "records"
      ]
    },
    "PooledJob": {
      "type": "object",
      "properties": {
        "job": {
          "type": "string"
        },
        "candidate": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PairedTime"
          }
        },
        "aa": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PairedTime"
          }
        }
      },
      "required": [
        "job",
        "candidate",
        "aa"
      ]
    },
    "PooledLimitVerdict": {
      "type": "object",
      "properties": {
        "outcome": {
          "$ref": "#/$defs/BudgetOutcome",
          "description": "The outcome of the pooled limit verdict, or `cannot decide` when a job gives the opposite outcome."
        },
        "pooled": {
          "$ref": "#/$defs/LimitVerdict",
          "description": "The limit verdict of the merged and balanced records of all jobs."
        },
        "jobs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/JobLimitVerdict"
          },
          "description": "The limit verdict of each job alone, with the options of the pooled verdict."
        },
        "opposed": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The jobs whose own outcome is the opposite of the pooled outcome: `beyond` against `within`, or the reverse."
        },
        "trimmed": {
          "type": "number",
          "description": "The count of the records that `balanceOrders` removed from the merged candidate and A/A records."
        },
        "dropped": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The cases that a job skipped, in sorted order. The verdicts use no record of these cases."
        },
        "reason": {
          "type": "string",
          "description": "The reason of the pooled limit verdict, and the opposed jobs."
        }
      },
      "required": [
        "outcome",
        "pooled",
        "jobs",
        "opposed",
        "trimmed",
        "dropped",
        "reason"
      ]
    },
    "PooledRecords": {
      "type": "object",
      "properties": {
        "candidate": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PairedTime"
          },
          "description": "The merged candidate records of all jobs, balanced with `balanceOrders`."
        },
        "aa": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PairedTime"
          },
          "description": "The merged A/A records of all jobs, balanced with `balanceOrders`."
        },
        "jobs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PooledJob"
          },
          "description": "The records of each job alone, in the order of the jobs."
        },
        "trimmed": {
          "type": "number",
          "description": "The count of the records that `balanceOrders` removed from the merged candidate and A/A records."
        },
        "dropped": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The cases that a job skipped, in sorted order. The pool has no record of these cases."
        }
      },
      "required": [
        "candidate",
        "aa",
        "jobs",
        "trimmed",
        "dropped"
      ]
    },
    "PooledVerdict": {
      "type": "object",
      "properties": {
        "outcome": {
          "$ref": "#/$defs/TimeOutcome",
          "description": "The outcome of the pooled verdict, or `cannot decide` when a job decides the opposite direction."
        },
        "pooled": {
          "$ref": "#/$defs/TimeVerdict",
          "description": "The verdict of the merged and balanced records of all jobs."
        },
        "jobs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/JobVerdict"
          },
          "description": "The verdict of each job alone, with the options of the pooled verdict."
        },
        "opposed": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The jobs whose own outcome is the opposite direction of the pooled outcome."
        },
        "trimmed": {
          "type": "number",
          "description": "The count of the records that `balanceOrders` removed from the merged candidate and A/A records."
        },
        "dropped": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The cases that a job skipped, in sorted order. The verdicts use no record of these cases."
        },
        "reason": {
          "type": "string",
          "description": "The reason of the pooled verdict, and the opposed jobs."
        }
      },
      "required": [
        "outcome",
        "pooled",
        "jobs",
        "opposed",
        "trimmed",
        "dropped",
        "reason"
      ]
    },
    "Power": {
      "type": "object",
      "properties": {
        "trials": {
          "type": "number"
        },
        "outcomes": {
          "type": "object",
          "properties": {
            "faster": {
              "type": "number"
            },
            "slower": {
              "type": "number"
            },
            "same": {
              "type": "number"
            },
            "cannot decide": {
              "type": "number"
            }
          },
          "required": [
            "faster",
            "slower",
            "same",
            "cannot decide"
          ]
        },
        "power": {
          "type": "number",
          "description": "The share of the trials whose outcome is the true one. For the rule `difference`, a ratio in the margin of the verdict has the true outcome `same`. That margin is the larger of `margin` and the noise of the pooled band. The pool is the same in each trial, so each trial has the same margin. Out of that margin, and for the rule `band`, the true outcome is `faster` below 1, `slower` above 1 and `same` at 1."
        }
      },
      "required": [
        "trials",
        "outcomes",
        "power"
      ]
    },
    "PowerOptions": {
      "type": "object",
      "properties": {
        "cases": {
          "type": "number",
          "description": "The count of the cases of the candidate and of the A/A arm."
        },
        "rounds": {
          "type": "number",
          "description": "The count of the rounds of each case. The default is 5."
        },
        "ratio": {
          "type": "number",
          "description": "The true ratio of the candidate time to the baseline time, for example 0.93 for a speedup of 7%."
        },
        "sigma": {
          "type": "number",
          "description": "The standard deviation of the log time of one arm in one round. The default is 0.1."
        },
        "trials": {
          "type": "number",
          "description": "The count of the seeded benches. The default is 200."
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
          "description": "The seed of the draws. The default is 1."
        },
        "verdict": {
          "$ref": "#/$defs/VerdictOptions",
          "description": "The options of the verdict of each bench."
        }
      },
      "required": [
        "cases",
        "ratio"
      ]
    },
    "ProcessArm": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "run": {
          "type": "object",
          "description": "One call of a pure procedure, as data, for the function () => number.",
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
            "params": [],
            "inputs": [],
            "output": {
              "type": "number"
            }
          }
        }
      },
      "required": [
        "id",
        "run"
      ]
    },
    "ProcessLimits": {
      "type": "object",
      "properties": {
        "limit": {
          "type": "number",
          "description": "The largest median ratio."
        },
        "slow": {
          "type": "number",
          "description": "The slow line. The default is `limit`."
        },
        "maxSlow": {
          "type": "number",
          "description": "The largest count of valid processes above the slow line. Without it, the count is a record only."
        },
        "noiseCap": {
          "type": "number",
          "description": "The largest A/A noise of a valid read, on a log scale, as `readNoise` gives it. A read above it is noisy, and the case does not use it. Without it, each band that contains 1 is valid. Take it from the A/A noise of earlier quiet runs."
        }
      },
      "required": [
        "limit"
      ]
    },
    "ProcessLimitsFit": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "source": {
              "const": "jobs"
            },
            "jobs": {
              "type": "array",
              "items": {
                "type": "string"
              },
              "description": "The jobs, in the order of the input."
            },
            "limits": {
              "$ref": "#/$defs/ProcessLimits",
              "description": "The limit, the slow line and `maxSlow`, ready for `processVerdict`. With the option `noiseCap`, also the noise cap."
            },
            "median": {
              "$ref": "#/$defs/RunLimit",
              "description": "The limit from the job medians, in the order of the jobs."
            },
            "slow": {
              "$ref": "#/$defs/SlowCount"
            }
          },
          "required": [
            "source",
            "jobs",
            "limits",
            "median",
            "slow"
          ]
        },
        {
          "type": "object",
          "properties": {
            "source": {
              "const": "too few"
            },
            "jobs": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "source",
            "jobs"
          ]
        }
      ]
    },
    "ProcessLimitsOptions": {
      "type": "object",
      "properties": {
        "k": {
          "type": "number",
          "description": "The count of valid processes that decides a case: the option `k` of `processVerdict`."
        },
        "minimum": {
          "type": "number",
          "description": "The fewest jobs that give limits. The default is 5."
        },
        "digits": {
          "type": "number",
          "description": "The decimals of the limit. The limit goes up to the next value with these decimals. The default is 4."
        },
        "z": {
          "type": "number",
          "description": "The z of the Wilson interval of the slow rate. The default is `Z95`, for a 95% interval."
        },
        "risk": {
          "type": "number",
          "description": "The largest chance that a job at the slow rate has more than `maxSlow` slow processes, above 0 and below 1. The default is 0.01."
        },
        "noiseCap": {
          "type": "number",
          "description": "The noise cap of the case. A read with a noise above it is not valid, as in `processVerdict`. The default is no cap."
        }
      },
      "required": [
        "k"
      ]
    },
    "ProcessOptions": {
      "type": "object",
      "properties": {
        "k": {
          "type": "number",
          "description": "The count of valid processes that decides each case: a whole number of 1 or more."
        },
        "limits": {
          "anyOf": [
            {
              "type": "object",
              "description": "One call of a pure procedure, as data, for the function (caseName: string) => ProcessLimits. It reads each parameter as {\"$ref\": \"<name>\"}: caseName.",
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
                  "caseName"
                ],
                "inputs": [
                  {
                    "type": "string"
                  }
                ],
                "output": {
                  "$ref": "#/$defs/ProcessLimits"
                }
              }
            },
            {
              "$ref": "#/$defs/ProcessLimits"
            }
          ],
          "description": "The limits of all the cases, or a function that gives the limits of one case."
        },
        "processes": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The ids of all the processes of the run, in their order. A process of the list with no read of a case is missing for that case, for example a process that stopped. The default is the processes of the reads, in the order of their first read."
        }
      },
      "required": [
        "k",
        "limits"
      ]
    },
    "ProcessRead": {
      "type": "object",
      "properties": {
        "process": {
          "type": "string",
          "description": "The id of the process."
        },
        "case": {
          "type": "string"
        },
        "ratio": {
          "type": "number",
          "description": "The ratio of the case in the process, where lower is better. It is a finite number above 0."
        },
        "aa": {
          "type": "array",
          "prefixItems": [
            {
              "type": "number"
            },
            {
              "type": "number"
            }
          ],
          "minItems": 2,
          "maxItems": 2,
          "description": "The A/A band of the process, low and high. The read is valid only when the band contains 1 and its noise is at most the noise cap of the case. A read with no band is valid only when the case has no noise cap."
        },
        "fault": {
          "type": "string",
          "description": "A fault of the case in the process, for example a wrong result. A fault blocks the case."
        }
      },
      "required": [
        "process",
        "case",
        "ratio"
      ]
    },
    "ProcessVerdict": {
      "type": "object",
      "properties": {
        "k": {
          "type": "number"
        },
        "cases": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/CaseProcesses"
          }
        },
        "more": {
          "type": "number",
          "description": "The largest `more` of a case. Start at least this count of processes before the next read."
        },
        "outcome": {
          "$ref": "#/$defs/GateOutcome"
        },
        "reason": {
          "type": "string",
          "description": "The reason of the result, in one sentence."
        },
        "blocks": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The cases with the outcome `beyond`."
        },
        "noRead": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The cases with the outcome `cannot decide`."
        }
      },
      "required": [
        "k",
        "cases",
        "more",
        "outcome",
        "reason",
        "blocks",
        "noRead"
      ]
    },
    "Proportion": {
      "type": "object",
      "properties": {
        "low": {
          "type": "number",
          "description": "The low end of the interval, from 0 to 1."
        },
        "high": {
          "type": "number",
          "description": "The high end of the interval, from 0 to 1."
        }
      },
      "required": [
        "low",
        "high"
      ]
    },
    "QuantileBudget": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "quantile"
        },
        "measure": {
          "type": "string"
        },
        "unit": {
          "type": "string",
          "description": "The unit of the limit and of the values."
        },
        "quantile": {
          "type": "number",
          "description": "The quantile, more than 0 and less than 1, for example 0.99."
        },
        "limit": {
          "type": "number",
          "description": "The largest quantile that the budget permits."
        },
        "level": {
          "type": "number",
          "description": "The level of the interval. The default is 0.95."
        }
      },
      "required": [
        "kind",
        "measure",
        "unit",
        "quantile",
        "limit"
      ]
    },
    "RateBudget": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "rate"
        },
        "measure": {
          "type": "string"
        },
        "limit": {
          "type": "number",
          "description": "The largest share of failures that the budget permits, from 0 to 1."
        }
      },
      "required": [
        "kind",
        "measure",
        "limit"
      ]
    },
    "RecentRunsOptions": {
      "type": "object",
      "properties": {
        "perModel": {
          "type": "number",
          "description": "The count of the last CI runs that each CPU model keeps. It is `minimumRuns` or more."
        },
        "minimumRuns": {
          "type": "number",
          "description": "The fewest CI runs of a model that give the model its own entry in `modelTable`. The default is 5. A window of fewer runs can take away the entry of a model, so the function refuses it."
        },
        "order": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The CI runs from the oldest to the newest. Each run of an item is in it. The default is the order of the first item of each run."
        }
      },
      "required": [
        "perModel"
      ]
    },
    "ResultRead": {
      "type": "object",
      "properties": {
        "outcome": {
          "enum": [
            "accepted",
            "refused"
          ]
        },
        "line": {
          "type": "string",
          "description": "The line that the check prints. A refused line gives the path through."
        },
        "case": {
          "type": "string"
        },
        "base": {
          "type": "string"
        },
        "head": {
          "type": "string"
        }
      },
      "required": [
        "outcome",
        "line",
        "case",
        "base",
        "head"
      ]
    },
    "ResultRow": {
      "type": "object",
      "properties": {
        "case": {
          "type": "string"
        },
        "base": {
          "type": "string",
          "description": "The hash of the result of the base arm. The caller makes the hash, so a large result stays out of the file of rows."
        },
        "head": {
          "type": "string",
          "description": "The hash of the result of the head arm."
        },
        "reason": {
          "type": "string",
          "description": "The reason for the change, in plain words. The verdict prints it."
        }
      },
      "required": [
        "case",
        "base",
        "head",
        "reason"
      ]
    },
    "ResultRows": {
      "type": "object",
      "properties": {
        "base": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResultRow"
          }
        },
        "head": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResultRow"
          }
        }
      },
      "required": [
        "base",
        "head"
      ]
    },
    "ResultVerdict": {
      "type": "object",
      "properties": {
        "outcome": {
          "enum": [
            "fail",
            "pass"
          ],
          "description": "The value \"fail\" means a refused case, or a new row that accepted nothing."
        },
        "cases": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResultRead"
          },
          "description": "The cases with two different results."
        },
        "unused": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RowRead"
          },
          "description": "The new rows of a case with one result, or with another change. Each one fails the verdict."
        },
        "absent": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RowRead"
          },
          "description": "The new rows of a case with no result in this run. The case can be skipped or filtered out. A missing read is no pass, so each one fails the verdict."
        },
        "spent": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResultRow"
          },
          "description": "The rows of the base that the head keeps. They accept nothing, and they do not fail the verdict."
        },
        "lines": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The lines of `cases`, `unused` and `absent`, then one line with the count of `spent`."
        }
      },
      "required": [
        "outcome",
        "cases",
        "unused",
        "absent",
        "spent",
        "lines"
      ]
    },
    "Rounds": {
      "type": "object",
      "properties": {
        "records": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PairedTime"
          }
        },
        "count": {
          "type": "number",
          "description": "The count of calls of each arm in one batch."
        },
        "sink": {
          "type": "number",
          "description": "The sum of the numbers that the arms gave. The engine cannot remove the work of a call, because this sum uses it."
        }
      },
      "required": [
        "records",
        "count",
        "sink"
      ]
    },
    "RoundsOptions": {
      "type": "object",
      "properties": {
        "case": {
          "type": "string",
          "description": "The name of the case."
        },
        "rounds": {
          "type": "number",
          "description": "The count of the rounds."
        },
        "offset": {
          "type": "number",
          "description": "The offset of `firstArm`: give the index of the case, so half of the cases start with each arm. The default is 0."
        },
        "targetMs": {
          "type": "number",
          "description": "The least time in milliseconds of one batch of arm `a`. The default is 10."
        },
        "warmMs": {
          "type": "number",
          "description": "The time in milliseconds of the warm-up of the two arms. The default is 1000."
        },
        "now": {
          "type": "object",
          "description": "The clock in milliseconds. The default is `performance.now` of the global `performance` of Node and of each browser. One call of a pure procedure, as data, for the function () => number.",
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
            "params": [],
            "inputs": [],
            "output": {
              "type": "number"
            }
          }
        }
      },
      "required": [
        "case",
        "rounds"
      ]
    },
    "RowRead": {
      "type": "object",
      "properties": {
        "row": {
          "$ref": "#/$defs/ResultRow"
        },
        "line": {
          "type": "string"
        }
      },
      "required": [
        "row",
        "line"
      ]
    },
    "RunCost": {
      "type": "object",
      "properties": {
        "models": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ModelCost"
          },
          "description": "The cost on each model, in the order of the model names."
        },
        "low": {
          "type": "number",
          "description": "The least cost over the models with no missing job, or `undefined` when each model has a missing job."
        },
        "high": {
          "type": "number",
          "description": "The largest cost over the models with no missing job, or `undefined` when each model has a missing job."
        }
      },
      "required": [
        "models"
      ]
    },
    "RunCostOptions": {
      "type": "object",
      "properties": {
        "calls": {
          "type": "number",
          "description": "The count of the calls of one cell: the warmup calls and the timed calls. It is a whole number of 1 or more."
        },
        "slow": {
          "type": "object",
          "properties": {
            "ms": {
              "type": "number"
            },
            "calls": {
              "type": "number"
            }
          },
          "required": [
            "ms",
            "calls"
          ],
          "description": "A cell with a call slower than `ms` gets the count `calls` in place of `options.calls`."
        },
        "budgets": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/CellBudget"
          },
          "description": "The budgets of one cell. A size gets the budget with the smallest `upTo` that is not less than the size."
        },
        "overruns": {
          "type": "number",
          "description": "The count of the cells over budget at one size that stops a job. The default is 2."
        },
        "overhead": {
          "type": "number",
          "description": "The minutes of the bench step for each minute of calls, from an earlier run. The default is 1."
        },
        "jobMinutes": {
          "type": "number",
          "description": "The minutes of each job that do not change with its cells. The default is 0."
        }
      },
      "required": [
        "calls"
      ]
    },
    "RunLimit": {
      "type": "object",
      "properties": {
        "limit": {
          "type": "number"
        },
        "worst": {
          "type": "number",
          "description": "The worst value: the largest value for `lower`, the smallest value for `higher`."
        },
        "spread": {
          "type": "number",
          "description": "The spread of the values: max - min for `range`, and the distance from the median to the worst value for `worse-half`."
        },
        "values": {
          "type": "array",
          "items": {
            "type": "number"
          }
        }
      },
      "required": [
        "limit",
        "worst",
        "spread",
        "values"
      ]
    },
    "RunLimitOptions": {
      "type": "object",
      "properties": {
        "minimum": {
          "type": "number",
          "description": "The fewest values that give a limit. The default is 5."
        },
        "digits": {
          "type": "number",
          "description": "The decimals of the limit. The default is 4."
        },
        "better": {
          "enum": [
            "higher",
            "lower"
          ],
          "description": "The direction of a good change of the measure. The default is `lower`."
        },
        "bound": {
          "type": "number",
          "description": "The limit is at least `bound` for `lower`, and at most `bound` for `higher`. The default is no bound."
        },
        "spread": {
          "enum": [
            "range",
            "worse-half"
          ],
          "description": "The spread that the limit adds to the worst value (`RunSpread`). The default is `range`. Since 0.3.6."
        }
      }
    },
    "RunMethod": {
      "enum": [
        "one run",
        "sentinel",
        "two runs"
      ]
    },
    "RunMethodOptions": {
      "type": "object",
      "properties": {
        "limitMs": {
          "type": "number",
          "description": "The limit of a first run in milliseconds. With no limit, each case keeps its second run."
        },
        "sentinel": {
          "type": "boolean",
          "description": "True for a sentinel case of `sentinelCases`. The default is false."
        }
      }
    },
    "RunPairs": {
      "type": "object",
      "properties": {
        "pairs": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PairedTime"
            }
          }
        }
      },
      "required": [
        "pairs"
      ]
    },
    "RunValue": {
      "type": "object",
      "properties": {
        "model": {
          "type": "string",
          "description": "The full name of the CPU model. `UNKNOWN_MODEL` and `other` get no entry of their own in `modelTable`."
        },
        "run": {
          "type": "string",
          "description": "The CI run of the value."
        },
        "value": {
          "type": "number"
        }
      },
      "required": [
        "model",
        "run",
        "value"
      ]
    },
    "Rung": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The name of the rung, unique in the ladder."
        },
        "at": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          },
          "description": "The size of the rung in each dimension that it names."
        },
        "budgets": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RungBudget"
          }
        },
        "test": {
          "type": "string",
          "description": "The name of the automatic test that holds the rung."
        },
        "locked": {
          "type": "boolean",
          "description": "True when a gate holds the rung: the verdict fails when the rung is not `within`."
        }
      },
      "required": [
        "name",
        "at",
        "budgets",
        "test"
      ]
    },
    "RungBudget": {
      "anyOf": [
        {
          "$ref": "#/$defs/MedianBudget"
        },
        {
          "$ref": "#/$defs/QuantileBudget"
        },
        {
          "$ref": "#/$defs/RateBudget"
        },
        {
          "$ref": "#/$defs/WorstBudget"
        }
      ]
    },
    "RungEvidence": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "median"
            },
            "measure": {
              "type": "string"
            },
            "rounds": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/BudgetRound"
              }
            },
            "aa": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/BudgetRound"
              }
            }
          },
          "required": [
            "kind",
            "measure",
            "rounds",
            "aa"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "quantile"
            },
            "measure": {
              "type": "string"
            },
            "values": {
              "type": "array",
              "items": {
                "type": "number"
              }
            },
            "censored": {
              "type": "array",
              "items": {
                "type": "number"
              }
            }
          },
          "required": [
            "kind",
            "measure",
            "values"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "rate"
            },
            "measure": {
              "type": "string"
            },
            "failures": {
              "type": "number"
            },
            "trials": {
              "type": "number"
            }
          },
          "required": [
            "kind",
            "measure",
            "failures",
            "trials"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "worst"
            },
            "measure": {
              "type": "string"
            },
            "values": {
              "type": "array",
              "items": {
                "type": "number"
              }
            }
          },
          "required": [
            "kind",
            "measure",
            "values"
          ]
        }
      ]
    },
    "RungRecord": {
      "type": "object",
      "properties": {
        "rung": {
          "type": "string",
          "description": "The name of the rung."
        },
        "commit": {
          "type": "string",
          "description": "The commit that the run measured."
        },
        "at": {
          "type": "string",
          "description": "The time of the run, as an ISO 8601 string."
        },
        "real": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "What the run did for real, for example \"2 processes\" or \"a restore from a real backup\"."
        },
        "synthetic": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "What the run made up, for example \"90 % of the tenants as data at rest\". An empty list states that nothing was synthetic."
        },
        "evidence": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RungEvidence"
          }
        }
      },
      "required": [
        "rung",
        "commit",
        "at",
        "real",
        "synthetic",
        "evidence"
      ]
    },
    "RungVerdict": {
      "type": "object",
      "properties": {
        "rung": {
          "type": "string"
        },
        "test": {
          "type": "string"
        },
        "locked": {
          "type": "boolean"
        },
        "outcome": {
          "$ref": "#/$defs/BudgetOutcome"
        },
        "reason": {
          "type": "string",
          "description": "The reason of the outcome, in one sentence."
        },
        "budgets": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/BudgetResult"
          }
        },
        "commit": {
          "type": "string",
          "description": "The commit of the record, or undefined when the rung has no record."
        },
        "real": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "synthetic": {
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      },
      "required": [
        "rung",
        "test",
        "locked",
        "outcome",
        "reason",
        "budgets",
        "real",
        "synthetic"
      ]
    },
    "Sentinel": {
      "type": "object",
      "properties": {
        "key": {
          "type": "string"
        },
        "group": {
          "type": "string"
        },
        "reason": {
          "enum": [
            "rotating",
            "smallest"
          ],
          "description": "`smallest`: the case over the limit with the smallest time. `rotating`: the case of its group for this seed."
        }
      },
      "required": [
        "key",
        "group",
        "reason"
      ]
    },
    "SentinelOptions": {
      "type": "object",
      "properties": {
        "limitMs": {
          "type": "number",
          "description": "The limit of a first run in milliseconds. With no limit, no case is a sentinel."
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
          "description": "The seed of the run. Give a new seed to each run, for example its date, so that the rotating cases turn."
        }
      },
      "required": [
        "seed"
      ]
    },
    "SlopeOptions": {
      "type": "object",
      "properties": {
        "limit": {
          "type": "number",
          "description": "The highest slope that the claim permits, for example 1.2."
        },
        "holds": {
          "type": "number",
          "description": "A slope that the interval must meet, with `band`. The claim \"linear\" gives 1. Without it, the claim is only \"at most `limit`\"."
        },
        "band": {
          "type": "number",
          "description": "The half width of the band around `holds`. The default is 0."
        },
        "interval": {
          "enum": [
            "median",
            "spread"
          ],
          "description": "The kind of the interval of the slopes. The default `\"spread\"` is the quantiles `(1 - level) / 2` and `(1 + level) / 2` of the slopes of all counted rounds. The value `\"median\"` is the distribution-free interval of the median slope at `level`. It is narrower, and it reads the typical round, not each round."
        },
        "level": {
          "type": "number",
          "description": "The level of the interval. The default is 0.9."
        },
        "aaLevel": {
          "type": "number",
          "description": "The level of the A/A band of a run: the quantiles `(1 - aaLevel) / 2` and `(1 + aaLevel) / 2` of its A/A ratios. The default is 0.9."
        },
        "minRuns": {
          "type": "number",
          "description": "The fewest counted runs that give a read. The default is 1."
        }
      },
      "required": [
        "limit"
      ]
    },
    "SlopeRound": {
      "type": "object",
      "properties": {
        "run": {
          "type": "string",
          "description": "The run of the round, for example the id of its CI job. The A/A check reads the rounds of each run."
        },
        "rungs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SlopeRung"
          },
          "description": "The rungs of the round, 3 or more, with 2 different sizes or more."
        },
        "aa": {
          "type": "number",
          "description": "The A/A ratio of the round: the value of a second copy of one rung over the value of the first copy."
        }
      },
      "required": [
        "run",
        "rungs",
        "aa"
      ]
    },
    "SlopeRun": {
      "type": "object",
      "properties": {
        "run": {
          "type": "string"
        },
        "rounds": {
          "type": "number"
        },
        "median": {
          "type": "number",
          "description": "The median slope of the rounds of the run."
        },
        "aaLow": {
          "type": "number",
          "description": "The ends of the A/A band of the run."
        },
        "aaHigh": {
          "type": "number"
        },
        "counts": {
          "type": "boolean",
          "description": "The value is `true` when the A/A band of the run contains 1. Only the rounds of a counted run go into the interval."
        }
      },
      "required": [
        "run",
        "rounds",
        "median",
        "aaLow",
        "aaHigh",
        "counts"
      ]
    },
    "SlopeRung": {
      "type": "object",
      "properties": {
        "size": {
          "type": "number"
        },
        "value": {
          "type": "number"
        }
      },
      "required": [
        "size",
        "value"
      ]
    },
    "SlopeVerdict": {
      "type": "object",
      "properties": {
        "outcome": {
          "$ref": "#/$defs/BudgetOutcome"
        },
        "reason": {
          "type": "string",
          "description": "The reason of the outcome, in one sentence."
        },
        "slopes": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The slope of each round of the counted runs, in the order of the rounds."
        },
        "slope": {
          "type": "number",
          "description": "The median of `slopes`. It is NaN when too few runs count."
        },
        "low": {
          "type": "number",
          "description": "The ends of the interval of the slopes. They are NaN when too few runs count."
        },
        "high": {
          "type": "number"
        },
        "runs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SlopeRun"
          },
          "description": "The facts of each run, in the order of the first round of each run."
        },
        "limit": {
          "type": "number"
        },
        "holds": {
          "type": "number"
        },
        "band": {
          "type": "number"
        }
      },
      "required": [
        "outcome",
        "reason",
        "slopes",
        "slope",
        "low",
        "high",
        "runs",
        "limit",
        "band"
      ]
    },
    "SlowCount": {
      "type": "object",
      "properties": {
        "above": {
          "type": "number",
          "description": "The count of used reads above the limit, in all jobs."
        },
        "reads": {
          "type": "number",
          "description": "The count of used reads in all jobs."
        },
        "rate": {
          "$ref": "#/$defs/Proportion",
          "description": "The Wilson interval of the share of used reads above the limit. Its upper end is the slow rate."
        },
        "maxSlow": {
          "type": "number"
        },
        "chance": {
          "type": "number",
          "description": "P(Binomial(k, slow rate) > maxSlow): the chance that a job at the slow rate fails check (b). It is under `risk`."
        }
      },
      "required": [
        "above",
        "reads",
        "rate",
        "maxSlow",
        "chance"
      ]
    },
    "SpreadRead": {
      "type": "object",
      "properties": {
        "stratum": {
          "type": "string"
        },
        "pairs": {
          "type": "number",
          "description": "The pairs of real entries that share a finished key."
        },
        "separated": {
          "type": "number",
          "description": "The pairs with a test that passes in one direction."
        },
        "tooFew": {
          "type": "number",
          "description": "The pairs with too few shared keys for the test. A pair that ties on enough keys does not count here."
        },
        "widest": {
          "type": "number",
          "description": "The largest absolute median paired difference of a pair."
        },
        "entries": {
          "type": "number",
          "description": "The real entries with at least one pair that has a read."
        },
        "share": {
          "type": "number",
          "description": "The median, over these entries, of the share of the other entries that a test separates from the entry. A pair with no read does not count in a share. It is undefined with no such entry."
        },
        "apart": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The entries that a test separates from more than half of the others that they have a read with."
        },
        "narrow": {
          "type": "boolean",
          "description": "Some pair separates and `share` is under `NARROW_SPREAD_SHARE`. A few entries then carry the separated pairs. This field is a report, and no finding reads it."
        }
      },
      "required": [
        "pairs",
        "separated",
        "tooFew",
        "entries",
        "apart",
        "narrow"
      ]
    },
    "TailFalseFails": {
      "type": "object",
      "properties": {
        "fails": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The cases that the rule fails on the A/A arm. Print the count of this list on the gate."
        },
        "gains": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/TailGainCase"
          },
          "description": "The cases with a limit under 1. These cases are not in `fails`, because an A/A pair shows no gain."
        }
      },
      "required": [
        "fails",
        "gains"
      ]
    },
    "TailGainCase": {
      "type": "object",
      "properties": {
        "case": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "description": "The reason in one sentence. It names the limit under 1."
        }
      },
      "required": [
        "case",
        "reason"
      ]
    },
    "TailLimit": {
      "type": "object",
      "properties": {
        "median": {
          "type": "number",
          "description": "The largest median of the ratio `b / a` that the claim permits."
        },
        "tail": {
          "type": "number",
          "description": "The largest tail of the ratio `b / a` that the claim permits."
        }
      },
      "required": [
        "median",
        "tail"
      ]
    },
    "TailLimitOptions": {
      "type": "object",
      "properties": {
        "aaCap": {
          "type": "number",
          "description": "The largest tail of the A/A arm that lets a run decide. Each row under the tail of the A/A arm passes the tail limit, so a loud run has no power. This option has no default, because a run with no cap passes each row when it is loud."
        },
        "minimum": {
          "type": "number",
          "description": "The smallest number of A/A cases with a tail. The default is 5."
        },
        "expected": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names of the cases that the run must have. A case of this list with no record reads `cannot decide`. Without this option, the verdict reads only the cases of the candidate, so a run that loses a case can read `within`."
        },
        "limit": {
          "anyOf": [
            {
              "type": "object",
              "description": "One call of a pure procedure, as data, for the function (caseName: string) => TailLimit. It reads each parameter as {\"$ref\": \"<name>\"}: caseName.",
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
                  "caseName"
                ],
                "inputs": [
                  {
                    "type": "string"
                  }
                ],
                "output": {
                  "$ref": "#/$defs/TailLimit"
                }
              }
            },
            {
              "$ref": "#/$defs/TailLimit"
            }
          ],
          "description": "The limits of all the cases, or a function that gives the limits of one case."
        },
        "rank": {
          "type": "number",
          "description": "The rank of the tail, from the largest. The default 2 reads the second largest ratio, so one slow process cannot move it."
        }
      },
      "required": [
        "aaCap",
        "limit"
      ]
    },
    "TailLimitVerdict": {
      "type": "object",
      "properties": {
        "outcome": {
          "$ref": "#/$defs/BudgetOutcome"
        },
        "reason": {
          "type": "string",
          "description": "The reason of the outcome, in one sentence."
        },
        "cases": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/CaseTailLimit"
          }
        },
        "aaTail": {
          "type": "number",
          "description": "The largest tail over the cases of the A/A arm, or undefined when that arm has too few cases."
        },
        "aaCap": {
          "type": "number"
        },
        "rank": {
          "type": "number"
        }
      },
      "required": [
        "outcome",
        "reason",
        "cases",
        "aaCap",
        "rank"
      ]
    },
    "TailRuleOptions": {
      "type": "object",
      "properties": {
        "limit": {
          "anyOf": [
            {
              "type": "object",
              "description": "One call of a pure procedure, as data, for the function (caseName: string) => TailLimit. It reads each parameter as {\"$ref\": \"<name>\"}: caseName.",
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
                  "caseName"
                ],
                "inputs": [
                  {
                    "type": "string"
                  }
                ],
                "output": {
                  "$ref": "#/$defs/TailLimit"
                }
              }
            },
            {
              "$ref": "#/$defs/TailLimit"
            }
          ],
          "description": "The limits of all the cases, or a function that gives the limits of one case."
        },
        "rank": {
          "type": "number",
          "description": "The rank of the tail, from the largest. The default 2 reads the second largest ratio, so one slow process cannot move it."
        }
      },
      "required": [
        "limit"
      ]
    },
    "TimeOutcome": {
      "enum": [
        "cannot decide",
        "faster",
        "same",
        "slower"
      ]
    },
    "TimeVerdict": {
      "type": "object",
      "properties": {
        "outcome": {
          "$ref": "#/$defs/TimeOutcome"
        },
        "reason": {
          "type": "string",
          "description": "The reason of the outcome, in one sentence."
        },
        "cases": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/CaseRatio"
          }
        },
        "rule": {
          "$ref": "#/$defs/VerdictRule"
        },
        "interval": {
          "$ref": "#/$defs/Interval",
          "description": "The interval that the rule compares, or undefined when there are no candidate cases. With too few A/A cases, it is the interval of the median ratio of the candidate. For the rule `band`, it is the bootstrap interval of the median ratio of the candidate. For the rule `difference`, it is the interval of the candidate median ratio over the A/A median ratio."
        },
        "band": {
          "$ref": "#/$defs/Band",
          "description": "The band of the A/A arm, or undefined when the A/A arm has too few cases."
        },
        "comparison": {
          "$ref": "#/$defs/Comparison",
          "description": "The counts of the cases out of the band, or undefined without a band. The comparison uses the value `1 + log(ratio)` of each case and the noise of the band, so its two sides are the ends of the band."
        },
        "pool": {
          "$ref": "#/$defs/PoolFacts",
          "description": "The facts of the pooled band. The verdict has this field only with the option `pool`."
        },
        "noise": {
          "$ref": "#/$defs/NoiseCheck",
          "description": "The noise cap. The verdict has this field only with the option `noiseCap`."
        },
        "pSlower": {
          "type": "number",
          "description": "The bootstrap p of the claim \"the candidate is slower\": the median difference is above 0. A family correction reads it. The value comes from the draws of `interval`, so it does not change the outcome. The verdict has this field only with the option `pValues`, the rule `difference` and a band."
        },
        "pFaster": {
          "type": "number",
          "description": "The bootstrap p of the claim \"the candidate is faster\". It has the same source as `pSlower`."
        }
      },
      "required": [
        "outcome",
        "reason",
        "cases",
        "rule"
      ]
    },
    "TimedCase": {
      "type": "object",
      "properties": {
        "key": {
          "type": "string",
          "description": "The key of the case. Each key occurs once."
        },
        "group": {
          "type": "string",
          "description": "The group of the case, for example the engine that it runs."
        },
        "ms": {
          "type": "number",
          "description": "The time of the first run in milliseconds, from this run or from an earlier run."
        }
      },
      "required": [
        "key",
        "group",
        "ms"
      ]
    },
    "TwoRunTimes": {
      "type": "object",
      "properties": {
        "group": {
          "type": "string"
        },
        "firstMs": {
          "type": "number"
        },
        "secondMs": {
          "type": "number"
        }
      },
      "required": [
        "group",
        "firstMs",
        "secondMs"
      ]
    },
    "TwoSamplePermutationOptions": {
      "type": "object",
      "properties": {
        "runs": {
          "type": "number",
          "description": "The largest number of splits that the test reads. The default is 10 000."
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
          "description": "The default is 1."
        },
        "statistic": {
          "type": "object",
          "description": "The statistic of the two groups. The default is the median of `a` minus the median of `b`. One call of a pure procedure, as data, for the function (a: readonly number[], b: readonly number[]) => number. It reads each parameter as {\"$ref\": \"<name>\"}: a, b.",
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
              "a",
              "b"
            ],
            "inputs": [
              {
                "type": "array",
                "items": {
                  "type": "number"
                }
              },
              {
                "type": "array",
                "items": {
                  "type": "number"
                }
              }
            ],
            "output": {
              "type": "number"
            }
          }
        }
      }
    },
    "VerdictOptions": {
      "type": "object",
      "properties": {
        "rule": {
          "enum": [
            "band",
            "difference"
          ],
          "description": "The rule of the verdict. The default is `difference`, from the power test of `verdictPower`."
        },
        "margin": {
          "type": "number",
          "description": "The half width on a log scale of the ratios that the rule `difference` calls `same`. The default is 0.05. An interval in the margin is `same`, also when it is wholly below 1."
        },
        "noiseCap": {
          "type": "number",
          "description": "The noise cap on the A/A spread of the run, on a log scale. Above the cap, the outcome is `cannot decide`. The cap also limits the bias of the A/A arm: an A/A median ratio out of `[exp(-noiseCap), exp(noiseCap)]` gives `cannot decide`. The default is no cap."
        },
        "spreadLevel": {
          "type": "number",
          "description": "The quantile of the A/A spread of the noise cap and of the pooled band. The default is 0.9."
        },
        "pool": {
          "$ref": "#/$defs/PoolOptions",
          "description": "The pooled band. It replaces the band of the A/A arm of the run in the rule `band` and in `comparison`. The rule `difference` uses the larger of `margin` and the noise of the pooled band as its margin. The default is no pool."
        },
        "pValues": {
          "type": "boolean",
          "description": "This option adds `pSlower` and `pFaster` to a verdict of the rule `difference`. The default is off, so the output of a verdict stays the same. `familyRead` needs the two fields."
        },
        "kind": {
          "enum": [
            "case",
            "median"
          ],
          "description": "The kind of the band. The default is `median`, from the power test of `verdictPower`."
        },
        "level": {
          "type": "number",
          "description": "The quantile of the band `case`, or the level of the bootstrap of the band `median`. The default is 0.95."
        },
        "minimum": {
          "type": "number",
          "description": "The fewest A/A cases that give a band. The default is 5, the 5-seed rule."
        },
        "bootstrap": {
          "$ref": "#/$defs/BootstrapOptions",
          "description": "The bootstrap of the band `median`. The level of the band replaces its level."
        }
      }
    },
    "VerdictRule": {
      "enum": [
        "band",
        "difference"
      ]
    },
    "VisibleShift": {
      "type": "object",
      "properties": {
        "shift": {
          "type": "number",
          "description": "The size of the smallest shift that reaches the level, or undefined when no shift reaches it."
        },
        "floor": {
          "type": "number",
          "description": "The p with the values far from the rest, in this direction. No shift in this direction gives a smaller p."
        }
      },
      "required": [
        "floor"
      ]
    },
    "WarmArm": {
      "type": "object",
      "properties": {
        "ok": {
          "type": "boolean"
        },
        "cases": {
          "type": "number",
          "description": "The count of the cases with a warm value."
        },
        "median": {
          "type": "number"
        },
        "p10": {
          "type": "number"
        },
        "p90": {
          "type": "number"
        },
        "outside": {
          "type": "number",
          "description": "The share of the cases whose warm value is outside the band. Such a case is not a result."
        }
      },
      "required": [
        "ok",
        "cases",
        "median",
        "p10",
        "p90",
        "outside"
      ]
    },
    "WarmBand": {
      "type": "object",
      "properties": {
        "low": {
          "type": "number"
        },
        "high": {
          "type": "number"
        }
      },
      "required": [
        "low",
        "high"
      ]
    },
    "WarmCheck": {
      "type": "object",
      "properties": {
        "cases": {
          "type": "number",
          "description": "The count of the cases with a warm value."
        },
        "median": {
          "type": "number"
        },
        "p10": {
          "type": "number"
        },
        "p90": {
          "type": "number"
        },
        "outside": {
          "type": "number",
          "description": "The share of the cases whose warm value is outside the band. Such a case is not a result."
        }
      },
      "required": [
        "cases",
        "median",
        "p10",
        "p90",
        "outside"
      ]
    },
    "WarmOptions": {
      "type": "object",
      "properties": {
        "aa": {
          "type": "string",
          "description": "The id of the A/A pair in the pairs."
        },
        "band": {
          "$ref": "#/$defs/WarmBand",
          "description": "The band of the warm values, for example `aaBand(pairs[aa], { kind: \"case\", level: 0.8 })`."
        },
        "arms": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The pairs that the rule examines. The default is each pair except the A/A pair."
        },
        "slack": {
          "type": "number",
          "description": "The share of cases outside the band that an arm can have in addition to the share of the A/A pair. The default is 0.1."
        },
        "median": {
          "type": "array",
          "prefixItems": [
            {
              "type": "number"
            },
            {
              "type": "number"
            }
          ],
          "minItems": 2,
          "maxItems": 2,
          "description": "The range of the median warm value of a warm arm. The default is [0.97, 1.03]."
        }
      },
      "required": [
        "aa",
        "band"
      ]
    },
    "WarmRecord": {
      "type": "object",
      "properties": {
        "case": {
          "type": "string"
        },
        "fields": {
          "type": "object",
          "properties": {
            "a": {
              "type": "object",
              "properties": {
                "warm": {
                  "type": "number"
                }
              }
            },
            "b": {
              "type": "object",
              "properties": {
                "warm": {
                  "type": "number"
                }
              }
            }
          },
          "required": [
            "a",
            "b"
          ]
        }
      },
      "required": [
        "case"
      ]
    },
    "WarmVerdict": {
      "type": "object",
      "properties": {
        "ok": {
          "type": "boolean",
          "description": "The value `true` when each examined pair is warm."
        },
        "aa": {
          "$ref": "#/$defs/WarmCheck",
          "description": "The warm checks of the A/A pair."
        },
        "arms": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/WarmArm"
          }
        },
        "steady": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The cases with the warm value of each examined pair and of the A/A pair in the band. A time gate can read only these cases."
        }
      },
      "required": [
        "ok",
        "aa",
        "arms",
        "steady"
      ]
    },
    "WinClaim": {
      "type": "object",
      "properties": {
        "alone": {
          "type": "boolean",
          "description": "This field is true only when a control was read on this measure and this entry beats each control on it. A win by another entry does not count."
        },
        "show": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The partners that a winning control loses. When this entry does not beat a control that does not win, or with no read of a control, all partners of the rule."
        },
        "likeControl": {
          "type": "boolean",
          "description": "This field is true when this entry does not beat a control on this measure and beats it on no partner. The win then reads the same as the trick. The status of the control does not change this."
        },
        "censored": {
          "type": "object",
          "properties": {
            "entry": {
              "type": "number"
            },
            "controls": {
              "type": "array",
              "items": {
                "type": "object",
                "properties": {
                  "control": {
                    "type": "string"
                  },
                  "censored": {
                    "type": "number"
                  }
                },
                "required": [
                  "control",
                  "censored"
                ]
              }
            }
          },
          "required": [
            "entry",
            "controls"
          ],
          "description": "The censored keys of this entry and of each control that it does not beat. A page shows them beside the win."
        },
        "open": {
          "$ref": "#/$defs/NoControl",
          "description": "The reason and the date, for a measure with no control."
        }
      },
      "required": [
        "alone",
        "show",
        "likeControl",
        "censored"
      ]
    },
    "WorstBudget": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "worst"
        },
        "measure": {
          "type": "string"
        },
        "unit": {
          "type": "string"
        },
        "limit": {
          "type": "number",
          "description": "The largest value that the budget permits in any drill."
        },
        "minDrills": {
          "type": "number",
          "description": "The number of drills that a verdict needs, 1 or more. With fewer, the budget is `cannot decide`."
        }
      },
      "required": [
        "kind",
        "measure",
        "unit",
        "limit",
        "minDrills"
      ]
    }
  },
  "procedures": [
    {
      "name": "aaBand",
      "path": [
        "bench",
        "aaBand"
      ],
      "description": "This function gives the band of the A/A arm. The band is symmetric on a log scale. It refuses fewer cases than `minimum`.",
      "params": [
        "aa",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "aa": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PairedTime"
            }
          },
          "options": {
            "$ref": "#/$defs/BandOptions"
          }
        },
        "required": [
          "aa"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Band"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "aaLimitOf",
      "path": [
        "bench",
        "aaLimitOf"
      ],
      "description": "This function gives the options `margin` and `noiseCap` of `timeVerdict` for a family, or the fallback limits for no family.",
      "params": [
        "limits",
        "family"
      ],
      "input": {
        "type": "object",
        "properties": {
          "limits": {
            "$ref": "#/$defs/AaLimits"
          },
          "family": {
            "type": "string"
          }
        },
        "required": [
          "limits",
          "family"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "margin": {
            "type": "number"
          },
          "noiseCap": {
            "type": "number"
          },
          "source": {
            "enum": [
              "fallback",
              "family"
            ]
          }
        },
        "required": [
          "margin",
          "noiseCap",
          "source"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "aaLimits",
      "path": [
        "bench",
        "aaLimits"
      ],
      "description": "This function gives the margin and the noise cap of each family of cases, and the fallback limits of all cases. - Each job gives its worst `abs(median)` and its worst `spread` over the cases of a group. - A job whose worst spread has a robust z-score above `cut`, on the high side, goes out of the group. - The margin and the noise cap are `runLimit` over the jobs that stay. A family with fewer than `minimum` jobs uses the fallback limits. - The function refuses fewer than `minimum` jobs for the fallback limits, and two jobs with one label.",
      "params": [
        "jobs",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "jobs": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/JobAaStats"
            }
          },
          "options": {
            "$ref": "#/$defs/AaLimitOptions"
          }
        },
        "required": [
          "jobs"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/AaLimits"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "aaOrders",
      "path": [
        "bench",
        "aaOrders"
      ],
      "description": "This function gives the A/A ratio of each case over all rounds and over the rounds of each order, at `level` (default 0.9). The order is the order of the first record of each case. It examines each record, and it refuses two records of one round of a case. It accepts orders with different counts, because it shows their effect.",
      "params": [
        "aa",
        "level"
      ],
      "input": {
        "type": "object",
        "properties": {
          "aa": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PairedTime"
            }
          },
          "level": {
            "type": "number"
          }
        },
        "required": [
          "aa"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/AaOrders"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "aaSpread",
      "path": [
        "bench",
        "aaSpread"
      ],
      "description": "This function gives the A/A spread: the `level` quantile of `abs(log(ratio))` over the A/A cases. The default level is 0.9. It refuses an A/A arm with no cases.",
      "params": [
        "aa",
        "level"
      ],
      "input": {
        "type": "object",
        "properties": {
          "aa": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PairedTime"
            }
          },
          "level": {
            "type": "number"
          }
        },
        "required": [
          "aa"
        ],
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
      "name": "aaStats",
      "path": [
        "bench",
        "aaStats"
      ],
      "description": "This function gives the A/A statistics of each case of the A/A records of one job. The order is the order of the first record of each case. It checks the records as `caseRatios` does. The default level of the spread is 0.9, the level of `aaSpread`.",
      "params": [
        "aa",
        "level"
      ],
      "input": {
        "type": "object",
        "properties": {
          "aa": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PairedTime"
            }
          },
          "level": {
            "type": "number"
          }
        },
        "required": [
          "aa"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/CaseAaStat"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "armModels",
      "path": [
        "bench",
        "armModels"
      ],
      "description": "This function gives the sorted CPU models of each arm, and tells if all the reads come from one known model.",
      "params": [
        "pairs"
      ],
      "input": {
        "type": "object",
        "properties": {
          "pairs": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ArmPair"
            }
          }
        },
        "required": [
          "pairs"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ArmModels"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "armOrder",
      "path": [
        "bench",
        "armOrder"
      ],
      "description": "This function gives the order of three or more arms in one round. Each odd round is the reverse of the round before it, and each even round turns the arms by one more place. So each pair of arms has each order one time in each two rounds, at each count of arms. After any count of rounds, the two orders of a pair differ by 1 or less, and `caseRatios` accepts the records.",
      "params": [
        "arms",
        "round"
      ],
      "input": {
        "type": "object",
        "properties": {
          "arms": {
            "type": "array",
            "items": {}
          },
          "round": {
            "type": "number"
          }
        },
        "required": [
          "arms",
          "round"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {}
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "armVerdicts",
      "path": [
        "bench",
        "armVerdicts"
      ],
      "description": "This function gives the verdict of each candidate pair of a run against its A/A pair `aaPair`. It balances the records of each pair with `balanceOrders` first. It refuses an `aaPair` that the run does not have.",
      "params": [
        "run",
        "aaPair",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "run": {
            "$ref": "#/$defs/RunPairs"
          },
          "aaPair": {
            "type": "string"
          },
          "options": {
            "$ref": "#/$defs/VerdictOptions"
          }
        },
        "required": [
          "run",
          "aaPair"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "$ref": "#/$defs/TimeVerdict"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "balanceOrders",
      "path": [
        "bench",
        "balanceOrders"
      ],
      "description": "This function removes records until the two orders of each case differ in count by 1 or less. It removes the records of the larger order with the highest rounds first. The other records keep their order. A job that stopped early, or a missing job, can leave a case with 2 more rounds of one order. `caseRatios` refuses such a case.",
      "params": [
        "records"
      ],
      "input": {
        "type": "object",
        "properties": {
          "records": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PairedTime"
            }
          }
        },
        "required": [
          "records"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Balanced_T"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "balancedRounds",
      "path": [
        "bench",
        "balancedRounds"
      ],
      "description": "This function gives the count of rounds that balances `armOrder`: 2 times the count of arms. In each run of this many rounds, each arm is at each position 2 times. Each pair of arms also has each order the same count of times. Another count puts some arms at some positions more often. Then the A/A pair can show a bias of order.",
      "params": [
        "arms"
      ],
      "input": {
        "type": "object",
        "properties": {
          "arms": {
            "type": "number"
          }
        },
        "required": [
          "arms"
        ],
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
      "name": "budgetLookSpend",
      "path": [
        "bench",
        "budgetLookSpend"
      ],
      "description": "This function gives the chance of error that a list of looks spends: the sum of 1 - coverage of each look. This sum is the Bonferroni bound over the looks. A look that has too few rounds for its level gives a `RangeError`.",
      "params": [
        "looks"
      ],
      "input": {
        "type": "object",
        "properties": {
          "looks": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/BudgetLook"
            }
          }
        },
        "required": [
          "looks"
        ],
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
      "name": "budgetLooksVerdict",
      "path": [
        "bench",
        "budgetLooksVerdict"
      ],
      "description": "This function gives the budget verdict of a run that adds rounds. A caller gives all rounds so far, and it gets a verdict and the field `more`. It adds the rounds of `more` to both arms, and it calls the function again.",
      "params": [
        "rounds",
        "aa",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rounds": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/BudgetRound"
            }
          },
          "aa": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/BudgetRound"
            }
          },
          "options": {
            "$ref": "#/$defs/BudgetLooksOptions"
          }
        },
        "required": [
          "rounds",
          "aa",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/BudgetLooksVerdict"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "budgetRecordCases",
      "path": [
        "bench",
        "budgetRecordCases"
      ],
      "description": "This function gives the record cases of a budget verdict. The value is the median, with the interval of the median.",
      "params": [
        "verdict",
        "unit"
      ],
      "input": {
        "type": "object",
        "properties": {
          "verdict": {
            "type": "object",
            "properties": {
              "limit": {
                "type": "number"
              },
              "cases": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/CaseBudget"
                }
              }
            },
            "required": [
              "limit",
              "cases"
            ]
          },
          "unit": {
            "type": "string"
          }
        },
        "required": [
          "verdict"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/GateRecordCase"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "budgetVerdict",
      "path": [
        "bench",
        "budgetVerdict"
      ],
      "description": "This function gives the verdict of the claim \"the median of each case is at most `limit`\". The arm `aa` is a second arm of the same build, and it shows the noise of the run as a difference. Values of 0 are valid. - A case is `cannot decide` when the A/A arm does not have it, or when an arm has too few rounds for the level. - A case is also `cannot decide` when the medians of the two arms differ by more than `maxDifference`. - Other cases are `within` when the high end of the interval is at most the limit. - They are `beyond` when the low end of the interval is above the limit. - The verdict is `beyond` when a case is `beyond`, and `within` when each case is `within`. - Each other verdict is `cannot decide`, and so is a verdict with no cases.",
      "params": [
        "rounds",
        "aa",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rounds": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/BudgetRound"
            }
          },
          "aa": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/BudgetRound"
            }
          },
          "options": {
            "$ref": "#/$defs/BudgetOptions"
          }
        },
        "required": [
          "rounds",
          "aa",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/BudgetVerdict"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "candidateLimits",
      "path": [
        "bench",
        "candidateLimits"
      ],
      "description": "This function gives the candidate limit of each case on each CPU model, sorted by case and then by model. A read with no CPU model does not give a limit, because its runner is not known.",
      "params": [
        "reads",
        "rule"
      ],
      "input": {
        "type": "object",
        "properties": {
          "reads": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ModelRead"
            }
          },
          "rule": {
            "$ref": "#/$defs/ModelLimitRule"
          }
        },
        "required": [
          "reads"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/CandidateLimit"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "caseIntervals",
      "path": [
        "bench",
        "caseIntervals"
      ],
      "description": "This function gives the ratio of each case with a distribution-free interval of its median, in the order of `caseRatios`. It needs enough rounds for the level: 6 rounds or more for the level 0.95.",
      "params": [
        "records",
        "level"
      ],
      "input": {
        "type": "object",
        "properties": {
          "records": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PairedTime"
            }
          },
          "level": {
            "type": "number"
          }
        },
        "required": [
          "records"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/CaseInterval"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "caseRatios",
      "path": [
        "bench",
        "caseRatios"
      ],
      "description": "This function gives the ratio of each case, in the order of the first record of each case. It examines each record. It refuses a case with 2 records of one round. It also refuses a case whose two orders differ in count by more than 1, because that order did not turn each round.",
      "params": [
        "records"
      ],
      "input": {
        "type": "object",
        "properties": {
          "records": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PairedTime"
            }
          }
        },
        "required": [
          "records"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/CaseRatio"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "caseTails",
      "path": [
        "bench",
        "caseTails"
      ],
      "description": "This function gives the value at one rank of the ratios of each case, from the largest, in the order of `caseRatios`. It examines the records as `caseRatios` does. A case needs `2 * rank + 1` rounds, so that the value is above the median.",
      "params": [
        "records",
        "rank"
      ],
      "input": {
        "type": "object",
        "properties": {
          "records": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PairedTime"
            }
          },
          "rank": {
            "type": "number"
          }
        },
        "required": [
          "records"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/CaseTail"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "caseWarms",
      "path": [
        "bench",
        "caseWarms"
      ],
      "description": "This function gives the warm value of each case for the arm `arm` of the records. The order is the order of the first record of each case. A record with no warm check of the arm does not count. A case with no warm check is not in the list.",
      "params": [
        "records",
        "arm"
      ],
      "input": {
        "type": "object",
        "properties": {
          "records": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/WarmRecord"
            }
          },
          "arm": {
            "enum": [
              "a",
              "b"
            ]
          }
        },
        "required": [
          "records"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/CaseWarm"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "checkLadder",
      "path": [
        "bench",
        "checkLadder"
      ],
      "description": "This function gives each problem of a ladder as data, or an empty list. A ladder needs a subject, one dimension or more, and one rung or more. Names are unique. Each rung names a test and has budgets. From one rung to the next, each dimension that the two rungs name grows.",
      "params": [
        "ladder"
      ],
      "input": {
        "type": "object",
        "properties": {
          "ladder": {
            "$ref": "#/$defs/Ladder"
          }
        },
        "required": [
          "ladder"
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
      "name": "checkMeasures",
      "path": [
        "bench",
        "checkMeasures"
      ],
      "description": "This function reads the controls and the spread of each measure of a bench.",
      "params": [
        "rows",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rows": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/MeasureRow"
            }
          },
          "options": {
            "$ref": "#/$defs/MeasureCheckOptions"
          }
        },
        "required": [
          "rows",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/MeasureChecks"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "checkModelLimits",
      "path": [
        "bench",
        "checkModelLimits"
      ],
      "description": "This function gives the faults of a file of frozen limits. A fault is a wrong format, a bad rule or stamp, or too few reads. A limit, a mean or a standard deviation that its values do not give is also a fault. An empty list is a valid file.",
      "params": [
        "file"
      ],
      "input": {
        "type": "object",
        "properties": {
          "file": {
            "$ref": "#/$defs/ModelLimitsFile"
          }
        },
        "required": [
          "file"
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
      "name": "checkPairedTime",
      "path": [
        "bench",
        "checkPairedTime"
      ],
      "description": "This function examines one record. A time that is not a finite number above 0 is an error.",
      "params": [
        "record"
      ],
      "input": {
        "type": "object",
        "properties": {
          "record": {
            "$ref": "#/$defs/PairedTime"
          }
        },
        "required": [
          "record"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PairedTime"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "childRecords",
      "path": [
        "bench",
        "childRecords"
      ],
      "description": "This function gives the records of one paired child from its order and the time of each sample.",
      "params": [
        "caseName",
        "round",
        "offset",
        "order",
        "times"
      ],
      "input": {
        "type": "object",
        "properties": {
          "caseName": {
            "type": "string"
          },
          "round": {
            "type": "number"
          },
          "offset": {
            "type": "number"
          },
          "order": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ChildStep"
            }
          },
          "times": {
            "type": "array",
            "items": {
              "type": "number"
            }
          }
        },
        "required": [
          "caseName",
          "round",
          "offset",
          "order",
          "times"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ChildRecords"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "childTimes",
      "path": [
        "bench",
        "childTimes"
      ],
      "description": "This function gives the sample times of each source of each pair, in the order of the samples.",
      "params": [
        "order",
        "times"
      ],
      "input": {
        "type": "object",
        "properties": {
          "order": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ChildStep"
            }
          },
          "times": {
            "type": "array",
            "items": {
              "type": "number"
            }
          }
        },
        "required": [
          "order",
          "times"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "candidate": {
            "type": "object",
            "properties": {
              "base": {
                "type": "array",
                "items": {
                  "type": "number"
                }
              },
              "candidate": {
                "type": "array",
                "items": {
                  "type": "number"
                }
              },
              "copy": {
                "type": "array",
                "items": {
                  "type": "number"
                }
              }
            },
            "required": [
              "base",
              "candidate",
              "copy"
            ]
          },
          "aa": {
            "type": "object",
            "properties": {
              "base": {
                "type": "array",
                "items": {
                  "type": "number"
                }
              },
              "candidate": {
                "type": "array",
                "items": {
                  "type": "number"
                }
              },
              "copy": {
                "type": "array",
                "items": {
                  "type": "number"
                }
              }
            },
            "required": [
              "base",
              "candidate",
              "copy"
            ]
          }
        },
        "required": [
          "candidate",
          "aa"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "cpuEntry",
      "path": [
        "bench",
        "cpuEntry"
      ],
      "description": "This function gives the entry of `table` for the CPU name `cpu`. It is the first entry whose key is a part of the name, or the entry `other`. - The comparison ignores the case of the letters, because a runner can give the name of a model in capital letters. - The key `other` is not a part of a name at any time. Its entry holds, for example, the worst limits of all the models.",
      "params": [
        "table",
        "cpu"
      ],
      "input": {
        "type": "object",
        "properties": {
          "table": {
            "type": "object",
            "properties": {
              "other": {}
            },
            "additionalProperties": {}
          },
          "cpu": {
            "type": "string"
          }
        },
        "required": [
          "table",
          "cpu"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/CpuEntry_T"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "cpuInfoMachine",
      "path": [
        "bench",
        "cpuInfoMachine"
      ],
      "description": "This function gives the kind of the machine from the text of `/proc/cpuinfo`. It reads only the first processor. It gives `undefined` when the text has none of the fields.",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string",
            "description": "The text of `/proc/cpuinfo`"
          }
        },
        "required": [
          "text"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/BenchMachine"
          },
          {
            "type": "null"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "familyPower",
      "path": [
        "bench",
        "familyPower"
      ],
      "description": "This function draws `trials` families of pooled verdicts and gives the share of each read. Each arm of each round adds a normal noise of `sigma` to the log time. Without `jobShift`, the jobs have no shift between them, so the read of each job has its best case.",
      "params": [
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "$ref": "#/$defs/FamilyPowerOptions"
          }
        },
        "required": [
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/FamilyPower"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "familyRead",
      "path": [
        "bench",
        "familyRead"
      ],
      "description": "This function gives the Holm read and the read of each job over a family of cases, as a report. The default `level` is 0.025 for each side. It reads `pSlower` and `pFaster` of each time verdict, and of the pooled verdict of a pooled case. The option `pValues` of a verdict gives them. A case with no p keeps its outcome in the Holm read, and a line gives the count of such cases.",
      "params": [
        "items",
        "level"
      ],
      "input": {
        "type": "object",
        "properties": {
          "items": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/FamilyItem"
            }
          },
          "level": {
            "type": "number"
          }
        },
        "required": [
          "items"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/FamilyRead"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "firstAgainstSecond",
      "path": [
        "bench",
        "firstAgainstSecond"
      ],
      "description": "This function gives the ratio second / first of each group, in the order of the group names. A ratio under 1 tells that the second run is faster, so a time of the first run alone is a different measure. It refuses a first time of 0.",
      "params": [
        "rows"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rows": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/TwoRunTimes"
            }
          }
        },
        "required": [
          "rows"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/FirstAgainstSecond"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "firstAgainstSecondLine",
      "path": [
        "bench",
        "firstAgainstSecondLine"
      ],
      "description": "This function gives one line of text for the result of `firstAgainstSecond`, with 2 decimals for each ratio.",
      "params": [
        "groups"
      ],
      "input": {
        "type": "object",
        "properties": {
          "groups": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/FirstAgainstSecond"
            }
          }
        },
        "required": [
          "groups"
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
      "name": "firstArm",
      "path": [
        "bench",
        "firstArm"
      ],
      "description": "This function gives the arm that runs first in a round. The order turns each round. A case with an odd `offset` starts with arm `b`, so half of the cases start with each arm.",
      "params": [
        "round",
        "offset"
      ],
      "input": {
        "type": "object",
        "properties": {
          "round": {
            "type": "number"
          },
          "offset": {
            "type": "number"
          }
        },
        "required": [
          "round"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Arm"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "freezeLimits",
      "path": [
        "bench",
        "freezeLimits"
      ],
      "description": "This function gives a file of frozen limits from the candidates with the status `limit`. The other candidates stay out.",
      "params": [
        "measure",
        "candidates",
        "stamp",
        "rule"
      ],
      "input": {
        "type": "object",
        "properties": {
          "measure": {
            "type": "string"
          },
          "candidates": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/CandidateLimit"
            }
          },
          "stamp": {
            "$ref": "#/$defs/FreezeStamp"
          },
          "rule": {
            "$ref": "#/$defs/ModelLimitRule"
          }
        },
        "required": [
          "measure",
          "candidates",
          "stamp"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ModelLimitsFile"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "gateCaseMargin",
      "path": [
        "bench",
        "gateCaseMargin"
      ],
      "description": "This function gives the margin of a case to its limit, as a share of the limit: `(limit - high) / limit`. - Without `high`, the value decides. A negative margin is a case above its limit. - The result is undefined when the case has no limit, no value and no high end, or a limit of 0.",
      "params": [
        "c"
      ],
      "input": {
        "type": "object",
        "properties": {
          "c": {
            "$ref": "#/$defs/GateRecordCase"
          }
        },
        "required": [
          "c"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "number"
          },
          {
            "type": "null"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "gateLine",
      "path": [
        "bench",
        "gateLine"
      ],
      "description": "This function gives the check line of a list of case outcomes. - The result is undefined when each case passed. - An empty list is a no-read, as in `gateOf`: the line tells that the read has no cases. - The line names the blocks and the no-reads, not only the first. It names at most `GATE_LINE_NAMES` of each kind, and tells the count of the others. - The text has at most `GATE_LINE_LIMIT` characters. A case name of more than 120 characters ends with an ellipsis in the text. - The level is `error` for an enforced gate, and `warning` for a read that only reports.",
      "params": [
        "reads",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "reads": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/CaseRead"
            },
            "description": "The case outcomes, for example the cases of a gate or one entry for each `timeVerdict`."
          },
          "options": {
            "$ref": "#/$defs/GateLineOptions",
            "description": "The title, the enforcement, the reason and the CPU models."
          }
        },
        "required": [
          "reads",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/GateLine"
          },
          {
            "type": "null"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "gateOf",
      "path": [
        "bench",
        "gateOf"
      ],
      "description": "This function gives the gate of a list of case outcomes. - The result is \"block\" when a case is `beyond`. - The result is \"pass\" when each case is `within`. - Each other result is \"no read\", and so is a list with no cases. A caller does not count \"no read\" as a pass.",
      "params": [
        "cases"
      ],
      "input": {
        "type": "object",
        "properties": {
          "cases": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/GateCaseOutcome"
            }
          }
        },
        "required": [
          "cases"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Gate"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "gateRecord",
      "path": [
        "bench",
        "gateRecord"
      ],
      "description": "This function gives the record of a gate run, and checks it with `readGateRecord`.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/GateRecordInput"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/GateRecord"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "gateRecordFile",
      "path": [
        "bench",
        "gateRecordFile"
      ],
      "description": "This function gives the file name of the record of a gate. Each character of the id that is not a letter, a digit, `.`, `_` or `-` becomes `-`.",
      "params": [
        "gate"
      ],
      "input": {
        "type": "object",
        "properties": {
          "gate": {
            "type": "string"
          }
        },
        "required": [
          "gate"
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
      "name": "gateRecordMargin",
      "path": [
        "bench",
        "gateRecordMargin"
      ],
      "description": "This function gives the smallest margin of the cases of a record, or undefined when no case has a margin.",
      "params": [
        "record"
      ],
      "input": {
        "type": "object",
        "properties": {
          "record": {
            "type": "object",
            "properties": {
              "cases": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/GateRecordCase"
                }
              }
            },
            "required": [
              "cases"
            ]
          }
        },
        "required": [
          "record"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "number"
          },
          {
            "type": "null"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "gateRecordOutcome",
      "path": [
        "bench",
        "gateRecordOutcome"
      ],
      "description": "This function gives the outcome of a gate run from the words of its cases. - The result is \"block\" when a case is a block, and else \"no read\" when a case is a no-read. - A run with no cases is \"no read\". Each other run is \"pass\".",
      "params": [
        "cases"
      ],
      "input": {
        "type": "object",
        "properties": {
          "cases": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "outcome": {
                  "type": "string"
                }
              },
              "required": [
                "outcome"
              ]
            }
          }
        },
        "required": [
          "cases"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/GateOutcome"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "gateRunPlace",
      "path": [
        "bench",
        "gateRunPlace"
      ],
      "description": "This function gives the repository, the commit and the address of the run from the variables of a GitHub Actions job.",
      "params": [
        "env"
      ],
      "input": {
        "type": "object",
        "properties": {
          "env": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "string"
            }
          }
        },
        "required": [
          "env"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/GateRunPlace"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "gateVerdictWord",
      "path": [
        "bench",
        "gateVerdictWord"
      ],
      "description": "This function gives the word of a gate outcome in the verdict file. The outcome `no read` has the word `no-read`.",
      "params": [
        "outcome"
      ],
      "input": {
        "type": "object",
        "properties": {
          "outcome": {
            "$ref": "#/$defs/GateOutcome"
          }
        },
        "required": [
          "outcome"
        ],
        "additionalProperties": false
      },
      "output": {
        "enum": [
          "block",
          "no-read",
          "pass"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "growthVerdict",
      "path": [
        "bench",
        "growthVerdict"
      ],
      "description": "This function gives the growth verdict of a cost over its sizes, from the values of one or more jobs.",
      "params": [
        "rounds",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rounds": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/GrowthRound"
            }
          },
          "options": {
            "$ref": "#/$defs/GrowthOptions"
          }
        },
        "required": [
          "rounds",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/GrowthVerdict"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "holdAcceptances",
      "path": [
        "bench",
        "holdAcceptances"
      ],
      "description": "This function reads the records of a list of files. A file that is not a list of correct records gives a fault, and none of its records count. Thus one record with an empty field gives the hold the outcome `no read`.",
      "params": [
        "files"
      ],
      "input": {
        "type": "object",
        "properties": {
          "files": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "name": {
                  "type": "string"
                },
                "text": {
                  "type": "string"
                }
              },
              "required": [
                "name",
                "text"
              ]
            },
            "description": "The name and the text of each file."
          }
        },
        "required": [
          "files"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/HoldAcceptanceRead"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "holdGate",
      "path": [
        "bench",
        "holdGate"
      ],
      "description": "This function gives the hold of a gate. The slower cases are the blocks of the gate. - A fault in the records, or a gate with no read, gives `no read`. - A gate that passes gives `pass`. - A gate that blocks gives `accepted` when each slower case has a record, and else `held`.",
      "params": [
        "gate",
        "heads",
        "read"
      ],
      "input": {
        "type": "object",
        "properties": {
          "gate": {
            "$ref": "#/$defs/Gate",
            "description": "The gate, for example a `notSlowerVerdict` or the result of `gateOf`."
          },
          "heads": {
            "type": "array",
            "items": {
              "anyOf": [
                {
                  "type": "string"
                },
                {
                  "type": "null",
                  "x-procedures-codec": "undefined"
                }
              ]
            },
            "description": "The hash of the head arm of each run."
          },
          "read": {
            "$ref": "#/$defs/HoldAcceptanceRead",
            "description": "The records, from `holdAcceptances` or `readHoldAcceptances`."
          }
        },
        "required": [
          "gate",
          "heads",
          "read"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/HoldGate"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "holdPasses",
      "path": [
        "bench",
        "holdPasses"
      ],
      "description": "This function tells if a summary check passes with a hold outcome: only `pass` and `accepted` pass.",
      "params": [
        "outcome"
      ],
      "input": {
        "type": "object",
        "properties": {
          "outcome": {
            "$ref": "#/$defs/HoldOutcome"
          }
        },
        "required": [
          "outcome"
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
      "name": "holdVerdictWord",
      "path": [
        "bench",
        "holdVerdictWord"
      ],
      "description": "This function gives the word of a hold outcome in the verdict file of a gate job: `accepted` is `pass`, and `held` is `block`.",
      "params": [
        "outcome"
      ],
      "input": {
        "type": "object",
        "properties": {
          "outcome": {
            "$ref": "#/$defs/HoldOutcome"
          }
        },
        "required": [
          "outcome"
        ],
        "additionalProperties": false
      },
      "output": {
        "enum": [
          "block",
          "no-read",
          "pass"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "isBlock",
      "path": [
        "bench",
        "isBlock"
      ],
      "description": "This function tells if an outcome is a block: `beyond` or `slower`.",
      "params": [
        "outcome"
      ],
      "input": {
        "type": "object",
        "properties": {
          "outcome": {
            "type": "string"
          }
        },
        "required": [
          "outcome"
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
      "name": "isNoRead",
      "path": [
        "bench",
        "isNoRead"
      ],
      "description": "This function tells if an outcome is a no-read: `cannot decide` or `no read`.",
      "params": [
        "outcome"
      ],
      "input": {
        "type": "object",
        "properties": {
          "outcome": {
            "type": "string"
          }
        },
        "required": [
          "outcome"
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
      "name": "isValidRead",
      "path": [
        "bench",
        "isValidRead"
      ],
      "description": "This function tells if a read is valid. Its A/A band contains 1, and its noise is at most `noiseCap`. Without `noiseCap`, a read with no band is valid. With `noiseCap`, a read with no band is not valid, because its noise is not known.",
      "params": [
        "read",
        "noiseCap"
      ],
      "input": {
        "type": "object",
        "properties": {
          "read": {
            "$ref": "#/$defs/ProcessRead"
          },
          "noiseCap": {
            "type": "number"
          }
        },
        "required": [
          "read"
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
      "name": "jobModels",
      "path": [
        "bench",
        "jobModels"
      ],
      "description": "This function gives the count of the jobs on each CPU model, sorted by the name of the model. The order of the names is the order of their code units, so it does not change with the locale. - With the option `cores`, each model and count of cores has an entry. The entries of one model are sorted by the cores. An entry with no cores is first. - Without the option, the function does not read the cores. Thus the entries are the same as before the option.",
      "params": [
        "envs",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "envs": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/JobEnv"
            },
            "description": "The computer of each job, for example as `benchEnv` gives it."
          },
          "options": {
            "$ref": "#/$defs/JobModelsOptions",
            "description": "The option `cores` keeps the count of the cores."
          }
        },
        "required": [
          "envs"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/JobModel"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "jointClaim",
      "path": [
        "bench",
        "jointClaim"
      ],
      "description": "This function tells what one real entry earned on a set of measures taken together. Each win of a control loses a partner, so one measure cannot call a win. A control dominates the entry when the entry beats it on no measure of the set, and it beats the entry on at least one. A tie does not clear a control. The entry survives when no control dominates it and it clears at least one control on each measure. The function adds no test: it reads the tests of `check`. One win over any control is enough on a measure, so a beat clears only at the level divided by the count of controls there. All measures must hold, so the measures add no division. Dominance reads the plain tests, because that is the cautious direction. With a stratum, the function reads that stratum. Without one, it reads the rows with no stratum. The function throws a `RangeError` for an empty set, a repeat, a measure with no rule and an entry that the rows do not hold.",
      "params": [
        "check",
        "measures",
        "entry",
        "stratum"
      ],
      "input": {
        "type": "object",
        "properties": {
          "check": {
            "$ref": "#/$defs/MeasureChecks"
          },
          "measures": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "entry": {
            "type": "string"
          },
          "stratum": {
            "type": "string"
          }
        },
        "required": [
          "check",
          "measures",
          "entry"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/JointClaim"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "ladderVerdict",
      "path": [
        "bench",
        "ladderVerdict"
      ],
      "description": "This function gives the verdict of a ladder from the records of its rungs. It uses the newest record of each rung, so an older pass does not hide a newer failure. A rung high up does not count when a rung below it is not `within`. It throws a `RangeError` for a ladder with problems, because a verdict on a bad ladder has no meaning. See `checkLadder`.",
      "params": [
        "ladder",
        "records",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "ladder": {
            "$ref": "#/$defs/Ladder"
          },
          "records": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/RungRecord"
            }
          },
          "options": {
            "$ref": "#/$defs/LadderOptions"
          }
        },
        "required": [
          "ladder",
          "records",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LadderVerdict"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "limitChanges",
      "path": [
        "bench",
        "limitChanges"
      ],
      "description": "This function reads the change from one file of frozen limits to the next. A tighter limit, a new model and a removed model are free. A removed model gives `no read`, which is not a pass. A looser limit needs a reason that differs from the reason of the old limit. A change of the rule or of the measure needs a new `ruleReason`.",
      "params": [
        "before",
        "after"
      ],
      "input": {
        "type": "object",
        "properties": {
          "before": {
            "$ref": "#/$defs/ModelLimitsFile"
          },
          "after": {
            "$ref": "#/$defs/ModelLimitsFile"
          }
        },
        "required": [
          "before",
          "after"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LimitChanges"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "limitOnModel",
      "path": [
        "bench",
        "limitOnModel"
      ],
      "description": "This function gives the limit of a gain on one CPU model. A model with no earlier reads gets the ceiling.",
      "params": [
        "limits",
        "model"
      ],
      "input": {
        "type": "object",
        "properties": {
          "limits": {
            "$ref": "#/$defs/ModelLimits"
          },
          "model": {
            "type": "string"
          }
        },
        "required": [
          "limits",
          "model"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LimitOnModel"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "limitRecordCases",
      "path": [
        "bench",
        "limitRecordCases"
      ],
      "description": "This function gives the record cases of a limit verdict. The value is the ratio, and the interval is the floor and the bound of each case.",
      "params": [
        "verdict"
      ],
      "input": {
        "type": "object",
        "properties": {
          "verdict": {
            "type": "object",
            "properties": {
              "limit": {
                "type": "number"
              },
              "cases": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/CaseLimit"
                }
              }
            },
            "required": [
              "limit",
              "cases"
            ]
          }
        },
        "required": [
          "verdict"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/GateRecordCase"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "limitVerdict",
      "path": [
        "bench",
        "limitVerdict"
      ],
      "description": "This function gives the verdict of the claim \"the ratio `b / a` of each case is at most `limit`\". The A/A band widens the interval of each case: the bound is the high end times the high end of the band. - A case is `within` when its bound is at most the limit, and `beyond` when its floor is above the limit. - The verdict is `within` when `allowed` cases or fewer are other than `within`. With the default share 1, `allowed` is 0. - The verdict is `beyond` when more than `allowed` cases are `beyond`. - Each other verdict is `cannot decide`, and so is an A/A arm with too few cases or a candidate with no cases. - With `aaFrom: \"rounds\"`, the A/A rounds of each case give its band, and the count of the A/A cases does not matter. - With `noiseCap`, a case with a noisy or biased A/A arm is `cannot decide`, also when its bound is at most the limit.",
      "params": [
        "candidate",
        "aa",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "candidate": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PairedTime"
            }
          },
          "aa": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PairedTime"
            }
          },
          "options": {
            "$ref": "#/$defs/LimitOptions"
          }
        },
        "required": [
          "candidate",
          "aa",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LimitVerdict"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "mergeCaseModules",
      "path": [
        "bench",
        "mergeCaseModules"
      ],
      "description": "This function merges the cases of a list of modules into one record. The key of `modules` is the name of a module, for example its file name. Two cases with one name are an error that names the two modules.",
      "params": [
        "modules"
      ],
      "input": {
        "type": "object",
        "properties": {
          "modules": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "object",
              "properties": {},
              "additionalProperties": {}
            }
          }
        },
        "required": [
          "modules"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/MergedCases_T"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "modelLimitRead",
      "path": [
        "bench",
        "modelLimitRead"
      ],
      "description": "This function reads one value against the frozen limit of its case and CPU model. A model with no limit gives `no read`.",
      "params": [
        "file",
        "read"
      ],
      "input": {
        "type": "object",
        "properties": {
          "file": {
            "$ref": "#/$defs/ModelLimitsFile"
          },
          "read": {
            "$ref": "#/$defs/ModelRead"
          }
        },
        "required": [
          "file",
          "read"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ModelLimitRead"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "modelRowText",
      "path": [
        "bench",
        "modelRowText"
      ],
      "description": "This function gives the words of one row. No word says that a model is the same as the rest.",
      "params": [
        "row",
        "family"
      ],
      "input": {
        "type": "object",
        "properties": {
          "row": {
            "$ref": "#/$defs/ModelRow"
          },
          "family": {
            "type": "number"
          }
        },
        "required": [
          "row",
          "family"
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
      "name": "modelRuns",
      "path": [
        "bench",
        "modelRuns"
      ],
      "description": "This function groups values by CPU model and by CI run. The result keeps the models with `minimumRuns` runs or more. - The models and the runs are in the order of their first value. The values of a run are in their order. - The models `UNKNOWN_MODEL` and `other` are not in the result. Since 0.3.6.",
      "params": [
        "values",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "values": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/RunValue"
            }
          },
          "options": {
            "$ref": "#/$defs/ModelTableOptions"
          }
        },
        "required": [
          "values"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "prefixItems": [
            {
              "type": "string"
            },
            {
              "type": "array",
              "items": {
                "type": "array",
                "items": {
                  "type": "number"
                }
              }
            }
          ],
          "minItems": 2,
          "maxItems": 2
        },
        "x-procedures-codec": "map"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "modelTable",
      "path": [
        "bench",
        "modelTable"
      ],
      "description": "This function gives a limit for each CPU model with `minimumRuns` CI runs or more, and the pooled limit `other`.",
      "params": [
        "values",
        "limit",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "values": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/RunValue"
            }
          },
          "limit": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (runs: readonly (readonly number[])[]) => T. It reads each parameter as {\"$ref\": \"<name>\"}: runs.",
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
                "runs"
              ],
              "inputs": [
                {
                  "type": "array",
                  "items": {
                    "type": "array",
                    "items": {
                      "type": "number"
                    }
                  }
                }
              ],
              "output": {}
            }
          },
          "options": {
            "$ref": "#/$defs/ModelTableOptions"
          }
        },
        "required": [
          "values",
          "limit"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ModelTable_T"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "modelTest",
      "path": [
        "bench",
        "modelTest"
      ],
      "description": "This function reads each CPU model against the rest, for each case.",
      "params": [
        "reads",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "reads": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ModelRead"
            }
          },
          "options": {
            "$ref": "#/$defs/ModelTestOptions"
          }
        },
        "required": [
          "reads"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ModelTest"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "moduleListGaps",
      "path": [
        "bench",
        "moduleListGaps"
      ],
      "description": "This function compares the modules of a folder with the list of modules of a bench. The test of a bench reads its folder, removes each file that is not a module of cases, and expects no difference.",
      "params": [
        "files",
        "listed"
      ],
      "input": {
        "type": "object",
        "properties": {
          "files": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "listed": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "files",
          "listed"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ModuleListGaps"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "notSlowerVerdict",
      "path": [
        "bench",
        "notSlowerVerdict"
      ],
      "description": "This function gives the gate of the claim \"the candidate is not slower than the A/A arm by more than the margin\" for each case. A one-sided bound answers the claim. Thus a case with its whole interval under the margin reads \"not slower\", also when its interval holds 1.",
      "params": [
        "jobs",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "jobs": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/JobRecords"
            }
          },
          "options": {
            "$ref": "#/$defs/NotSlowerOptions"
          }
        },
        "required": [
          "jobs",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/NotSlowerVerdict"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "orderSize",
      "path": [
        "bench",
        "orderSize"
      ],
      "description": "This function gives the order effect of paired records, and the amount that unequal counts of the two orders can move a ratio. With `n1` and `n2` rounds in each order, the mean of `log(b / a)` moves by `(n1 - n2) / (n1 + n2) * effect / 2`. It examines each record, and it refuses no record for its order.",
      "params": [
        "records"
      ],
      "input": {
        "type": "object",
        "properties": {
          "records": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PairedTime"
            }
          }
        },
        "required": [
          "records"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/OrderSize"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "overLimit",
      "path": [
        "bench",
        "overLimit"
      ],
      "description": "This function tells if a first run is over the limit. With no limit, no run is over it. A time equal to the limit is not over it.",
      "params": [
        "firstMs",
        "limitMs"
      ],
      "input": {
        "type": "object",
        "properties": {
          "firstMs": {
            "type": "number"
          },
          "limitMs": {
            "type": "number"
          }
        },
        "required": [
          "firstMs"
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
      "name": "pairedChildOrder",
      "path": [
        "bench",
        "pairedChildOrder"
      ],
      "description": "This function gives the order of the samples of one child, for the round and the offset of the case. - Each step has a block of four samples for each pair, in the order A B B A. `firstArm(round, offset)` gives A. - The two blocks change places at each step, and the first block turns each round. - Each source of a pair thus gives two samples in each step, one before and one after the other source.",
      "params": [
        "round",
        "offset",
        "steps"
      ],
      "input": {
        "type": "object",
        "properties": {
          "round": {
            "type": "number"
          },
          "offset": {
            "type": "number"
          },
          "steps": {
            "type": "number"
          }
        },
        "required": [
          "round",
          "offset",
          "steps"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/ChildStep"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "poolRecords",
      "path": [
        "bench",
        "poolRecords"
      ],
      "description": "This function gives the pool of the jobs. `pooledVerdict` and `pooledLimitVerdict` use it. - It refuses two jobs with one label, and a record with a different job label. It also refuses two jobs with a record of one case and one round. - It removes each case that a job skipped from all jobs, so all jobs have the same cases. - It merges the records of the jobs, and it balances the merged records and the records of each job with `balanceOrders`.",
      "params": [
        "jobs"
      ],
      "input": {
        "type": "object",
        "properties": {
          "jobs": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/JobRecords"
            }
          }
        },
        "required": [
          "jobs"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PooledRecords"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "pooledBand",
      "path": [
        "bench",
        "pooledBand"
      ],
      "description": "This function gives the pooled band of the kind `case`. Its noise is the larger of the floor and the A/A spread of the pooled records. The spread is the `level` quantile of `abs(log(ratio))`, with the default level 0.9.",
      "params": [
        "pool",
        "level"
      ],
      "input": {
        "type": "object",
        "properties": {
          "pool": {
            "$ref": "#/$defs/PoolOptions"
          },
          "level": {
            "type": "number"
          }
        },
        "required": [
          "pool"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Band"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "pooledLimitVerdict",
      "path": [
        "bench",
        "pooledLimitVerdict"
      ],
      "description": "This function gives the limit verdict over the records of all jobs, for example for a speed gate on limits over a CI matrix. - It makes the pool of the jobs with `poolRecords`, and it gives the limit verdict of the merged records. - The verdict of each job alone uses the same options. A job with `cannot decide` does not change the outcome. - A job with `beyond` against a pooled `within`, or the reverse, makes the outcome `cannot decide`.",
      "params": [
        "jobs",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "jobs": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/JobRecords"
            }
          },
          "options": {
            "$ref": "#/$defs/LimitOptions"
          }
        },
        "required": [
          "jobs",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PooledLimitVerdict"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "pooledVerdict",
      "path": [
        "bench",
        "pooledVerdict"
      ],
      "description": "This function gives the time verdict over the records of all jobs. - It makes the pool of the jobs with `poolRecords`, and it gives the time verdict of the merged records. - The verdict of each job alone uses the same options. A job with `cannot decide` or `same` does not change the outcome. - A job that decides the opposite direction of the pooled outcome makes the outcome `cannot decide`.",
      "params": [
        "jobs",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "jobs": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/JobRecords"
            }
          },
          "options": {
            "$ref": "#/$defs/VerdictOptions"
          }
        },
        "required": [
          "jobs"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PooledVerdict"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "processCaseLine",
      "path": [
        "bench",
        "processCaseLine"
      ],
      "description": "This function gives one line of a case: its outcome, the median, the slow count and the ratio of each process.",
      "params": [
        "c"
      ],
      "input": {
        "type": "object",
        "properties": {
          "c": {
            "$ref": "#/$defs/CaseProcesses"
          }
        },
        "required": [
          "c"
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
      "name": "processLimits",
      "path": [
        "bench",
        "processLimits"
      ],
      "description": "This function gives the limits of `processVerdict` for one case from the reads of earlier jobs, with their derivation. - With fewer than `minimum` jobs, the result has no limits. - The function refuses a bad option, two jobs with one label and a job with no valid read. - It also refuses a ratio that is not a finite number above 0.",
      "params": [
        "jobs",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "jobs": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/JobReads"
            }
          },
          "options": {
            "$ref": "#/$defs/ProcessLimitsOptions"
          }
        },
        "required": [
          "jobs",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ProcessLimitsFit"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "processNoiseCap",
      "path": [
        "bench",
        "processNoiseCap"
      ],
      "description": "This function gives the noise cap of one case from the reads of earlier jobs, with its derivation. With the level 0.95, a quiet read passes the cap 95% of the time. The decide rate is a different value: the chance that a quiet run decides. - A job whose median read noise has a robust z-score above `cut`, on the high side, is not quiet. - The cap is the `level` quantile of the read noise of the quiet jobs. It goes up to `digits` decimals. - Each quiet job gives the chance of a decision at the cap. Their mean is the decide rate of the cap. - With fewer than `minimum` quiet jobs, the result has no cap. - The function refuses a bad option, two jobs with one label, a job with no reads and a read with no band.",
      "params": [
        "jobs",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "jobs": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/JobReads"
            }
          },
          "options": {
            "$ref": "#/$defs/NoiseCapOptions"
          }
        },
        "required": [
          "jobs",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/NoiseCap"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "processVerdict",
      "path": [
        "bench",
        "processVerdict"
      ],
      "description": "This function gives the verdict of each case over k processes, and the gate of the cases. - A case with a fault in a process is `beyond`. A case with a missing process is `cannot decide`. - The case reads its first k valid processes, in the order of the processes. Each other valid process is not used. - A process is valid when its A/A band contains 1, and its noise is at most the noise cap of the case. - The case is `beyond` when check (a) or check (b) fails, and else `within`. - With fewer than k valid processes, the case is `cannot decide`, and `more` tells the count that it still needs. - A case is `beyond` before k valid processes when the reads already fail a check for each value of the other processes. This occurs when more than `maxSlow` ratios are above the slow line, or when more than half of k ratios are above the limit. - The function refuses a bad option, a bad read and two reads of one case in one process. - It also refuses a read of a process that the option `processes` does not name.",
      "params": [
        "reads",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "reads": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ProcessRead"
            }
          },
          "options": {
            "$ref": "#/$defs/ProcessOptions"
          }
        },
        "required": [
          "reads",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ProcessVerdict"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readGateRecord",
      "path": [
        "bench",
        "readGateRecord"
      ],
      "description": "This function reads a gate record from a parsed JSON value. It refuses a field that `gate-run/1` does not know.",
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
        "$ref": "#/$defs/GateRecord"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readHoldAcceptances",
      "path": [
        "bench",
        "readHoldAcceptances"
      ],
      "description": "This function reads the JSON files of a folder of records, in the order of their names. A folder that does not exist has no records.",
      "params": [
        "dir"
      ],
      "input": {
        "type": "object",
        "properties": {
          "dir": {
            "type": "string",
            "description": "The folder, for example `bench/accepted` of the repository."
          }
        },
        "required": [
          "dir"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/HoldAcceptanceRead"
      },
      "effects": {
        "reads": [
          "fs"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "paths": [
          "dir"
        ]
      }
    },
    {
      "name": "readNoise",
      "path": [
        "bench",
        "readNoise"
      ],
      "description": "This function gives the A/A noise of a read on a log scale. The noise is the larger distance from 0 of the logs of the two ends of its band. A read with no band has no known noise, so the value is undefined.",
      "params": [
        "read"
      ],
      "input": {
        "type": "object",
        "properties": {
          "read": {
            "$ref": "#/$defs/ProcessRead"
          }
        },
        "required": [
          "read"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "number"
          },
          {
            "type": "null"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "recentRuns",
      "path": [
        "bench",
        "recentRuns"
      ],
      "description": "This function keeps the items of the last `perModel` CI runs of each CPU model, in their order. - A limit from all the runs can only grow when new runs come in, because the worst run stays. A window of recent runs lets a limit go down again when the runners get faster. - Each model keeps its own last runs. So a model that is rare in the new runs keeps its old runs, up to `perModel`. - A model with `minimumRuns` runs or more keeps `minimumRuns` runs or more, so it keeps its entry of `modelTable`. - An item with the model `UNKNOWN_MODEL` is in the window of that name, as for each other name. Since 0.3.7.",
      "params": [
        "items",
        "read",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "items": {
            "type": "array",
            "items": {}
          },
          "read": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (item: T) => { readonly model: string; readonly run: string; }. It reads each parameter as {\"$ref\": \"<name>\"}: item.",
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
                "type": "object",
                "properties": {
                  "model": {
                    "type": "string"
                  },
                  "run": {
                    "type": "string"
                  }
                },
                "required": [
                  "model",
                  "run"
                ]
              }
            }
          },
          "options": {
            "$ref": "#/$defs/RecentRunsOptions"
          }
        },
        "required": [
          "items",
          "read",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {}
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "resultRows",
      "path": [
        "bench",
        "resultRows"
      ],
      "description": "This function checks the parsed content of a file of rows. A row with an empty field, or the same row two times, stops the read with an error.",
      "params": [
        "content"
      ],
      "input": {
        "type": "object",
        "properties": {
          "content": {}
        },
        "required": [
          "content"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/ResultRow"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "resultVerdict",
      "path": [
        "bench",
        "resultVerdict"
      ],
      "description": "This function gives the verdict over the results of a run. A case with two different results passes only with a new row of its exact hashes. The verdict reads results only, so an accepted case still needs its time verdict.",
      "params": [
        "results",
        "rows"
      ],
      "input": {
        "type": "object",
        "properties": {
          "results": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/CaseResults"
            }
          },
          "rows": {
            "$ref": "#/$defs/ResultRows"
          }
        },
        "required": [
          "results",
          "rows"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ResultVerdict"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "roundSlope",
      "path": [
        "bench",
        "roundSlope"
      ],
      "description": "This function gives the slope of one round: the least-squares slope of `log value` against `log size`. It refuses fewer than 3 rungs and a round with one size only. It also refuses a size or a value that is not a finite number above 0.",
      "params": [
        "rungs"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rungs": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/SlopeRung"
            }
          }
        },
        "required": [
          "rungs"
        ],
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
      "name": "runCost",
      "path": [
        "bench",
        "runCost"
      ],
      "description": "This function gives the cost of a bench run on each CPU model of the probes. It refuses a value out of its range and two entries of `cells` for one job and size with a `RangeError`. A job with no probe on a model is missing on that model.",
      "params": [
        "cells",
        "probes",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "cells": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/CostCells"
            }
          },
          "probes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/CostProbe"
            }
          },
          "options": {
            "$ref": "#/$defs/RunCostOptions"
          }
        },
        "required": [
          "cells",
          "probes",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RunCost"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "runLimit",
      "path": [
        "bench",
        "runLimit"
      ],
      "description": "This function gives the limit of the rule of the gate limits. For `lower`, the limit is the worst value plus the spread. For `higher`, it is the worst value minus the spread. It rounds the limit away from the values to `digits` decimals. It refuses fewer values than `minimum` and a value that is not finite. With the option `spread` set to `worse-half`, the spread is the distance from the median to the worst value.",
      "params": [
        "values",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "values": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "options": {
            "$ref": "#/$defs/RunLimitOptions"
          }
        },
        "required": [
          "values"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RunLimit"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "runMethod",
      "path": [
        "bench",
        "runMethod"
      ],
      "description": "This function gives the method of one case from the time of its first run.",
      "params": [
        "firstMs",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "firstMs": {
            "type": "number"
          },
          "options": {
            "$ref": "#/$defs/RunMethodOptions"
          }
        },
        "required": [
          "firstMs"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RunMethod"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "rungVerdict",
      "path": [
        "bench",
        "rungVerdict"
      ],
      "description": "This function gives the verdict of one rung from its record. With no record, the rung is `cannot decide`.",
      "params": [
        "rung",
        "record",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rung": {
            "$ref": "#/$defs/Rung"
          },
          "record": {
            "$ref": "#/$defs/RungRecord"
          },
          "options": {
            "$ref": "#/$defs/LadderOptions"
          }
        },
        "required": [
          "rung",
          "record",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RungVerdict"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "sameResult",
      "path": [
        "bench",
        "sameResult"
      ],
      "description": "This function gives the claim of one case that the result stays the same. The claim is `true` for equal hashes and `false` for different hashes. The method `one run` makes no claim, so its claim is `null`. It refuses a second hash for the method `one run`, and no second hash for the other methods.",
      "params": [
        "method",
        "firstHash",
        "secondHash"
      ],
      "input": {
        "type": "object",
        "properties": {
          "method": {
            "$ref": "#/$defs/RunMethod"
          },
          "firstHash": {
            "type": "string"
          },
          "secondHash": {
            "type": "string"
          }
        },
        "required": [
          "method",
          "firstHash"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "boolean"
          },
          {
            "type": "null"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "sentinelCases",
      "path": [
        "bench",
        "sentinelCases"
      ],
      "description": "This function gives the sentinel cases of a run. These cases keep their second run when their first run is over the limit.",
      "params": [
        "cases",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "cases": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/TimedCase"
            }
          },
          "options": {
            "$ref": "#/$defs/SentinelOptions"
          }
        },
        "required": [
          "cases",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Sentinel"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "slopeVerdict",
      "path": [
        "bench",
        "slopeVerdict"
      ],
      "description": "This function gives the verdict of the claim \"the slope is at most `limit`\", and with `holds`, \"the slope is near `holds`\". - A run counts when the A/A band of its rounds contains 1. The interval reads only the rounds of the counted runs. - The outcome is `within` when the high end is at most `limit`, and the interval meets the band `holds` plus or minus `band`. - The outcome is `beyond` when the low end is above `limit`, or when the interval is outside the band around `holds`. - Each other outcome is `cannot decide`, and so is a ladder with fewer counted runs than `minRuns`.",
      "params": [
        "rounds",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rounds": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/SlopeRound"
            }
          },
          "options": {
            "$ref": "#/$defs/SlopeOptions"
          }
        },
        "required": [
          "rounds",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/SlopeVerdict"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "tailFalseFails",
      "path": [
        "bench",
        "tailFalseFails"
      ],
      "description": "This function applies the rule of `tailLimitVerdict` to each case of the A/A arm, and gives the cases that fail. Each case reads the tail of the other cases, because a case cannot be the noise of itself. An arm with one case gives no failed case.",
      "params": [
        "aa",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "aa": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PairedTime"
            }
          },
          "options": {
            "$ref": "#/$defs/TailRuleOptions"
          }
        },
        "required": [
          "aa",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/TailFalseFails"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "tailLimitVerdict",
      "path": [
        "bench",
        "tailLimitVerdict"
      ],
      "description": "This function gives the verdict of the claim \"the median and the tail of each case are at most their limits\". - A case is `beyond` when its median is over its limit. It is also `beyond` when its tail is over its limit and over the largest tail of the A/A arm of the run. - A case with too few rounds for the rank is `cannot decide`, unless its median is over its limit. - A case of `expected` with no record is `cannot decide`. - The verdict is `beyond` when a case is `beyond`, and `within` when each case is `within`. - Each case and the verdict are `cannot decide` when the largest tail of the A/A arm is over `aaCap`. The same applies when the A/A arm has fewer than `minimum` cases with a tail. This is not a pass, so the caller takes another read.",
      "params": [
        "candidate",
        "aa",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "candidate": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PairedTime"
            }
          },
          "aa": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PairedTime"
            }
          },
          "options": {
            "$ref": "#/$defs/TailLimitOptions"
          }
        },
        "required": [
          "candidate",
          "aa",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/TailLimitVerdict"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "timeArm",
      "path": [
        "bench",
        "timeArm"
      ],
      "description": "This function times one arm in this process. First the arm operates for the warm-up time. Then the count of calls of one sample grows until a sample takes the target time. The function gives the median time of one call over the counted samples. Start it in a fresh process for each arm, each case and each round.",
      "params": [
        "run",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "run": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function () => unknown.",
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
              "params": [],
              "inputs": [],
              "output": {}
            }
          },
          "options": {
            "type": "object",
            "properties": {
              "samples": {
                "type": "number",
                "description": "The count of the counted samples, a whole number of 1 or more."
              },
              "calls": {
                "type": "number",
                "description": "The calls of one sample from an earlier process. With this value, the function does not calibrate, thus each process does the same work. Without it, the function calibrates the calls to the target time."
              },
              "targetMs": {
                "type": "number",
                "description": "The least time in milliseconds of one sample at the calibration. The default is 10."
              },
              "warmMs": {
                "type": "number",
                "description": "The time in milliseconds of the warm-up before the calibration. The default is 300."
              },
              "warmSamples": {
                "type": "number",
                "description": "The count of the samples after the calibration that the function does not count. The default is 1."
              },
              "now": {
                "type": "object",
                "description": "The clock in milliseconds. The default is `performance.now` of the global `performance` of Node and of each browser. One call of a pure procedure, as data, for the function () => number.",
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
                  "params": [],
                  "inputs": [],
                  "output": {
                    "type": "number"
                  }
                }
              },
              "slow": {
                "type": "number",
                "description": "The slowdown factor of a flip test, 1 or more. The default is 1. Above 1, each sample waits in the timed part until its time is `slow` times the time of its calls. Thus the timer reads a real slowdown of this factor."
              }
            },
            "required": [
              "samples"
            ],
            "additionalProperties": false,
            "description": "The procedure does not take options.mark: it is not JSON."
          }
        },
        "required": [
          "run",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ArmTime"
      },
      "omitted": [
        "options.mark"
      ],
      "effects": {
        "reads": [
          "clock"
        ],
        "writes": []
      }
    },
    {
      "name": "timeArmRounds",
      "path": [
        "bench",
        "timeArmRounds"
      ],
      "description": "This function times a base arm and one or more candidate arms of one case, in this process. - The arms first operate in turn for the warm-up time. Then the count of calls of one batch grows until a batch of the base takes the target time. - Each round times one batch of each arm. The order is `armOrder` of the arms, turned by `offset` first. Thus the two arms of each pair have each order one time in each two rounds. - With `warmBatches`, each arm first operates its untimed batches, and then its timed batch, in each round. - Each candidate pair and the A/A pair use the one base batch of the round. The first arm of a record is the arm of its pair that came first. - The result keeps the start and the end of each timed batch in `spans`. - Each call of an arm gives a number, and the sum of these numbers keeps the work.",
      "params": [
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "$ref": "#/$defs/ArmRoundsOptions"
          }
        },
        "required": [
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ArmRounds"
      },
      "effects": {
        "reads": [
          "clock"
        ],
        "writes": []
      }
    },
    {
      "name": "timeRounds",
      "path": [
        "bench",
        "timeRounds"
      ],
      "description": "This function times the arms `a` and `b` of one case, and gives one `PairedTime` record for each round. The time of a record is the time of one batch, in milliseconds. Each call of an arm gives a number, and the sum of these numbers keeps the work.",
      "params": [
        "arms",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "arms": {
            "type": "object",
            "properties": {
              "a": {
                "type": "object",
                "description": "One call of a pure procedure, as data, for the function () => number.",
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
                  "params": [],
                  "inputs": [],
                  "output": {
                    "type": "number"
                  }
                }
              },
              "b": {
                "type": "object",
                "description": "One call of a pure procedure, as data, for the function () => number.",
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
                  "params": [],
                  "inputs": [],
                  "output": {
                    "type": "number"
                  }
                }
              }
            },
            "required": [
              "a",
              "b"
            ]
          },
          "options": {
            "$ref": "#/$defs/RoundsOptions"
          }
        },
        "required": [
          "arms",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Rounds"
      },
      "effects": {
        "reads": [
          "clock"
        ],
        "writes": []
      }
    },
    {
      "name": "timeVerdict",
      "path": [
        "bench",
        "timeVerdict"
      ],
      "description": "This function gives the time verdict of the candidate arm `b` against the baseline arm `a`. - The rule `difference` gives `same` when the interval is in `[exp(-margin), exp(margin)]`. This test comes first, so an interval in the margin and below 1 is `same`, not `faster`. - Out of the margin, the rule `difference` gives `faster` when the whole interval is below 1, and `slower` when it is above 1. With the margin 0, each outcome stays the same as in 0.1.2. - The rule `band` gives `faster` below the band, `slower` above the band, and `same` in the band. - Each other case is `cannot decide`, and so is an A/A arm with too few cases. - With `noiseCap`, an A/A spread of the run above the cap gives `cannot decide`. - With `noiseCap`, an A/A median ratio of the run out of `[exp(-noiseCap), exp(noiseCap)]` also gives `cannot decide`. - With `pool`, the pooled band replaces the band of the A/A arm of the run. The run still needs `minimum` A/A cases.",
      "params": [
        "candidate",
        "aa",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "candidate": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PairedTime"
            }
          },
          "aa": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PairedTime"
            }
          },
          "options": {
            "$ref": "#/$defs/VerdictOptions"
          }
        },
        "required": [
          "candidate",
          "aa"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/TimeVerdict"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "verdictMargin",
      "path": [
        "bench",
        "verdictMargin"
      ],
      "description": "This function gives the margin that the rule `difference` of `timeVerdict` uses with these options, on a log scale. The margin is the larger of the option `margin` (default 0.05) and the noise of the pooled band. It uses the same code as the verdict. The pooled band comes from the records of the option `pool`, not from the records of the run. An interval in `[exp(-margin), exp(margin)]` has the outcome `same`. A page can draw that zone with this function.",
      "params": [
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "$ref": "#/$defs/VerdictOptions"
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
      "name": "verdictPower",
      "path": [
        "bench",
        "verdictPower"
      ],
      "description": "This function draws `trials` benches and gives the share of each verdict. Each case has its own log scale. Each arm of each round adds a normal noise of `sigma` to the log time.",
      "params": [
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "$ref": "#/$defs/PowerOptions"
          }
        },
        "required": [
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Power"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "visibleShift",
      "path": [
        "bench",
        "visibleShift"
      ],
      "description": "This function finds the smallest shift of the median of `values` from the median of `rest` that gives a p of `level` or less. It keeps the spread of the values, and it reads one direction: 1 for a shift up, and -1 for a shift down. The two directions can differ, because the spread of the values and of the rest need not be symmetric.",
      "params": [
        "values",
        "rest",
        "level",
        "direction",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "values": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "rest": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "level": {
            "type": "number"
          },
          "direction": {
            "enum": [
              -1,
              1
            ]
          },
          "options": {
            "$ref": "#/$defs/TwoSamplePermutationOptions"
          }
        },
        "required": [
          "values",
          "rest",
          "level",
          "direction"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/VisibleShift"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "warmVerdict",
      "path": [
        "bench",
        "warmVerdict"
      ],
      "description": "This function applies the warm rule to the pairs of a fresh run. It reads the warm checks of the arm `b` of each pair. - A pair is warm when its share of cases outside the band is at most the share of the A/A pair plus `slack`. Its median warm value must also be in the range `median`. - The rule compares each pair with the A/A pair. A fixed limit on the share fails, because the A/A pair also has cases outside. - A pair with no warm check is an error. Thus a rule that cannot read a pair does not pass.",
      "params": [
        "pairs",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "pairs": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/WarmRecord"
              }
            }
          },
          "options": {
            "$ref": "#/$defs/WarmOptions"
          }
        },
        "required": [
          "pairs",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/WarmVerdict"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "winClaim",
      "path": [
        "bench",
        "winClaim"
      ],
      "description": "This function tells what a page says about the win of one real entry on one measure. The claim is about this entry: only this entry beating the control, on this measure or on a partner, clears the entry. A win by another entry clears nothing. With a stratum, the function reads that stratum. Without one, it reads the rows with no stratum. The function throws a `RangeError` for a measure with no read and for an entry that the rows do not hold.",
      "params": [
        "check",
        "measure",
        "entry",
        "stratum"
      ],
      "input": {
        "type": "object",
        "properties": {
          "check": {
            "$ref": "#/$defs/MeasureChecks"
          },
          "measure": {
            "type": "string"
          },
          "entry": {
            "type": "string"
          },
          "stratum": {
            "type": "string"
          }
        },
        "required": [
          "check",
          "measure",
          "entry"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/WinClaim"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "writeGateLine",
      "path": [
        "bench",
        "writeGateLine"
      ],
      "description": "This function writes a gate line as an annotation and as a line of the step summary. A report-only run also writes it, so its check shows the read. With no line, it writes nothing. - The annotation has the level of the line: `error` for an enforced gate, `warning` for a read that only reports. - The title gives the name, the outcome and the counts. A read that only reports says so in the title. The title has at most 255 characters. - The log is the standard output. With `stream: \"stderr\"`, the log is the standard error.",
      "params": [
        "line",
        "outputs"
      ],
      "input": {
        "type": "object",
        "properties": {
          "line": {
            "$ref": "#/$defs/GateLine",
            "description": "The line of `gateLine`."
          },
          "outputs": {
            "type": "object",
            "properties": {
              "stream": {
                "enum": [
                  "stderr",
                  "stdout"
                ],
                "description": "The stream of the log when there is no `log`: `stdout` or `stderr`. The default is `stdout`. GitHub Actions reads workflow commands from the two streams."
              },
              "summary": {
                "type": "string",
                "description": "The file of the step summary. The default is the variable `GITHUB_STEP_SUMMARY`. With no file, only the log gets the line."
              }
            },
            "additionalProperties": false,
            "description": "The log, its stream and the file of the step summary. The procedure does not take outputs.log: it is not JSON."
          }
        },
        "required": [
          "line"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/GateLineWritten"
          },
          {
            "type": "null"
          }
        ]
      },
      "omitted": [
        "outputs.log"
      ],
      "effects": {
        "reads": [
          "env"
        ],
        "writes": [
          "fs",
          "process"
        ]
      },
      "fsRoot": {
        "refuse": "the file is a field of its input, and its default is a variable of the host"
      }
    },
    {
      "name": "writeGateRecord",
      "path": [
        "bench",
        "writeGateRecord"
      ],
      "description": "This function writes a gate record as JSON into a folder, and gives the path of the file. - The default folder is the variable `GATE_RECORD_DIR`. With no folder, the function writes nothing and gives undefined. - The function makes the folder when it does not exist. A second record of the same gate replaces the first.",
      "params": [
        "record",
        "dir"
      ],
      "input": {
        "type": "object",
        "properties": {
          "record": {
            "$ref": "#/$defs/GateRecord"
          },
          "dir": {
            "type": "string"
          }
        },
        "required": [
          "record"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "string"
          },
          {
            "type": "null"
          }
        ]
      },
      "effects": {
        "reads": [
          "env"
        ],
        "writes": [
          "fs"
        ],
        "idempotent": true
      },
      "fsRoot": {
        "paths": [
          "dir"
        ],
        "required": [
          "dir"
        ]
      }
    },
    {
      "name": "writeGateVerdict",
      "path": [
        "bench",
        "writeGateVerdict"
      ],
      "description": "This function adds the word of a gate outcome as one line to the verdict file of the job. - The default file is the variable `GATE_VERDICT_FILE`. With no file, the function writes nothing. - Each gate of the job adds its own line. The job reads all the lines: a block decides first, then a no read. - Write the verdict of each gate that decides the check. A read that only reports writes no verdict.",
      "params": [
        "outcome",
        "file"
      ],
      "input": {
        "type": "object",
        "properties": {
          "outcome": {
            "$ref": "#/$defs/GateOutcome",
            "description": "The outcome of the gate, as `gateOf` gives it."
          },
          "file": {
            "type": "string",
            "description": "The verdict file. The default is the variable `GATE_VERDICT_FILE`."
          }
        },
        "required": [
          "outcome"
        ],
        "additionalProperties": false
      },
      "output": {
        "enum": [
          "block",
          "no-read",
          "pass",
          null
        ]
      },
      "effects": {
        "reads": [
          "env"
        ],
        "writes": [
          "fs"
        ]
      },
      "fsRoot": {
        "paths": [
          "file"
        ],
        "required": [
          "file"
        ]
      }
    }
  ],
  "exempt": [
    {
      "name": "controlFactor",
      "reason": "output-not-json",
      "detail": "factors.factor: undefined"
    },
    {
      "name": "gateLineCli",
      "reason": "function-parameter",
      "detail": "io.stdout: (text: string) => void"
    },
    {
      "name": "pairedChild",
      "reason": "function-parameter",
      "detail": "options.sample.base: (tag: string) => Promise<number>"
    }
  ],
  "others": {
    "classes": [],
    "values": 15,
    "types": 229
  }
};
