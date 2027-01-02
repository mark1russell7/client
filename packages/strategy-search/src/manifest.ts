// The manifest of @mark1russell7/strategy-search 0.1.8, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/strategy-search",
  "version": "0.1.8",
  "entry": ".",
  "namespace": [
    "strategy",
    "search"
  ],
  "$defs": {
    "Attempt": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The id of the attempt, from its parent, its strategy, its seed and its start state."
        },
        "parent": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "The id of the attempt that this attempt continues, or `null` for the first attempt of a tree."
        },
        "strategy": {
          "type": "string",
          "description": "The id of the strategy, for example from `configId`."
        },
        "seed": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          ],
          "description": "The seed of the strategy, or `null` for a strategy with no seed."
        },
        "from": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "The content hash of the start state, or `null` for the start of the problem."
        },
        "state": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "The content hash of the state at the end, or `null` while the attempt is open."
        },
        "values": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "anyOf": [
              {
                "type": "null"
              },
              {
                "anyOf": [
                  {
                    "type": "number"
                  },
                  {
                    "enum": [
                      "Infinity",
                      "-Infinity",
                      "NaN"
                    ],
                    "x-procedures-codec": "non-finite"
                  }
                ]
              }
            ]
          },
          "description": "The value of each objective at the end. An open attempt has no value. A value that is not a finite number is `null`."
        }
      },
      "required": [
        "id",
        "parent",
        "strategy",
        "seed",
        "from",
        "state",
        "values"
      ]
    },
    "AttemptChoice": {
      "type": "object",
      "properties": {
        "strategy": {
          "type": "string"
        },
        "seed": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          ],
          "description": "The seed of the strategy. The default is `null`."
        }
      },
      "required": [
        "strategy"
      ]
    },
    "AttemptResult": {
      "type": "object",
      "properties": {
        "state": {
          "type": "string"
        },
        "values": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "anyOf": [
              {
                "type": "number"
              },
              {
                "enum": [
                  "Infinity",
                  "-Infinity",
                  "NaN"
                ],
                "x-procedures-codec": "non-finite"
              }
            ]
          }
        }
      },
      "required": [
        "state"
      ]
    },
    "EvaluationRow": {
      "type": "object",
      "properties": {
        "run": {
          "type": "string",
          "description": "The id of the run."
        },
        "index": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The place of the config in the order of the evaluations, from 0. A repeat of a config gets no row."
        },
        "config": {
          "type": "string",
          "description": "The id of the config, from `configId`."
        },
        "seed": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          ],
          "description": "The seed of the run, or `null` for a grid."
        },
        "status": {
          "$ref": "#/$defs/RowStatus",
          "description": "The status. A break of a hard constraint comes before a value that is not a read."
        },
        "breaks": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The hard constraints that the config breaks."
        },
        "missing": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The objectives without a finite value."
        },
        "values": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "anyOf": [
              {
                "type": "null"
              },
              {
                "anyOf": [
                  {
                    "type": "number"
                  },
                  {
                    "enum": [
                      "Infinity",
                      "-Infinity",
                      "NaN"
                    ],
                    "x-procedures-codec": "non-finite"
                  }
                ]
              }
            ]
          },
          "description": "The value of each objective, or `null` when the value is not a finite number."
        },
        "rank": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          ],
          "description": "The Pareto rank among the feasible rows, from 1. A row that is not feasible has no rank."
        },
        "front": {
          "type": "boolean",
          "description": "This value is `true` when the rank is 1."
        }
      },
      "required": [
        "run",
        "index",
        "config",
        "seed",
        "status",
        "breaks",
        "missing",
        "values",
        "rank",
        "front"
      ]
    },
    "EvolveOptions": {
      "type": "object",
      "properties": {
        "objectives": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Objective"
          },
          "description": "The objectives, with unique names."
        },
        "evaluate": {
          "type": "object",
          "description": "The evaluation of one config. It is a pure function: the same config gives the same measure. One call of a pure procedure, as data, for the function (config: StrategyConfig) => Measure. It reads each parameter as {\"$ref\": \"<name>\"}: config.",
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
              "config"
            ],
            "inputs": [
              {
                "$ref": "#/$defs/StrategyConfig"
              }
            ],
            "output": {
              "$ref": "#/$defs/Measure"
            }
          }
        },
        "seed": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          ],
          "description": "The seed of the run: a whole number, or a name for `seedOf`."
        },
        "evaluations": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The most evaluations of the run, a whole number of 1 or more. A repeat of a config costs no evaluation."
        },
        "population": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The count of the configs of a generation, a whole number of 2 or more. The default is 40."
        },
        "mutation": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The chance that a child takes a new choice at a stage, from 0 to 1. The default is 1 over the count of the stages."
        },
        "crossover": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The chance that two parents mix their stages, from 0 to 1. The default is 0.9."
        },
        "sample": {
          "$ref": "#/$defs/EvolveSample",
          "description": "The options of the samples of the first population and of the new choices."
        },
        "evaluator": {
          "type": "string",
          "description": "The name and the version of the evaluation. It is part of the id of the run."
        }
      },
      "required": [
        "objectives",
        "evaluate",
        "seed",
        "evaluations"
      ]
    },
    "EvolveRow": {
      "type": "object",
      "properties": {
        "generation": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ]
        },
        "run": {
          "type": "string",
          "description": "The id of the run."
        },
        "index": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The place of the config in the order of the evaluations, from 0. A repeat of a config gets no row."
        },
        "config": {
          "type": "string",
          "description": "The id of the config, from `configId`."
        },
        "seed": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          ],
          "description": "The seed of the run, or `null` for a grid."
        },
        "status": {
          "$ref": "#/$defs/RowStatus",
          "description": "The status. A break of a hard constraint comes before a value that is not a read."
        },
        "breaks": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The hard constraints that the config breaks."
        },
        "missing": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The objectives without a finite value."
        },
        "values": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "anyOf": [
              {
                "type": "null"
              },
              {
                "anyOf": [
                  {
                    "type": "number"
                  },
                  {
                    "enum": [
                      "Infinity",
                      "-Infinity",
                      "NaN"
                    ],
                    "x-procedures-codec": "non-finite"
                  }
                ]
              }
            ]
          },
          "description": "The value of each objective, or `null` when the value is not a finite number."
        },
        "rank": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          ],
          "description": "The Pareto rank among the feasible rows, from 1. A row that is not feasible has no rank."
        },
        "front": {
          "type": "boolean",
          "description": "This value is `true` when the rank is 1."
        }
      },
      "required": [
        "generation",
        "run",
        "index",
        "config",
        "seed",
        "status",
        "breaks",
        "missing",
        "values",
        "rank",
        "front"
      ]
    },
    "EvolveRun": {
      "type": "object",
      "properties": {
        "schema": {
          "const": "strategy-search/1"
        },
        "run": {
          "type": "string",
          "description": "The id of the run: the first 16 hex characters of the hash of the space, the options, the objectives and the evaluator."
        },
        "engine": {
          "type": "string",
          "description": "The `engine` of the space."
        },
        "version": {
          "type": "string",
          "description": "The `version` of the space."
        },
        "method": {
          "const": "evolve"
        },
        "seed": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ]
        },
        "objectives": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Objective"
          }
        },
        "evaluator": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ]
        },
        "population": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ]
        },
        "mutation": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ]
        },
        "crossover": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ]
        },
        "generations": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The count of the generations after the first population."
        },
        "stop": {
          "$ref": "#/$defs/EvolveStop"
        },
        "draws": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The count of the configs that the run proposed, with the repeats."
        },
        "repeats": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The count of the proposed configs that the run evaluated before. A repeat gets no second evaluation."
        },
        "counts": {
          "$ref": "#/$defs/SweepCounts"
        },
        "rows": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/EvolveRow"
          }
        },
        "configs": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/StrategyConfig"
          },
          "description": "The canonical config of each row, by its id."
        }
      },
      "required": [
        "schema",
        "run",
        "engine",
        "version",
        "method",
        "seed",
        "objectives",
        "evaluator",
        "population",
        "mutation",
        "crossover",
        "generations",
        "stop",
        "draws",
        "repeats",
        "counts",
        "rows",
        "configs"
      ]
    },
    "EvolveSample": {
      "type": "object",
      "properties": {
        "meta": {
          "enum": [
            "sample",
            "skip"
          ],
          "description": "With `skip` (the default), the sample has no meta option. With `sample`, a meta option draws its members from base samples, or one entry of its `pool`."
        },
        "maxTries": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The largest count of option draws. The default is the larger value of 1000 and `100 * n`."
        },
        "draw": {
          "enum": [
            "reject",
            "walk"
          ],
          "description": "How a point keeps the constraints. With `reject` (the default), a point that breaks a constraint draws again. With `walk`, a point draws its stages from the largest to the smallest. Each stage draws only from the options that keep the constraints with the stages before it. The stages of `fixed` draw before the other stages. A space whose constraints reject most draws gets its sample with `walk`. The two values give different configs for one seed. A sample of `walk` is not uniform over the valid configs. Each option of the largest stage gets an equal share, whatever count of valid configs it has. Thus a mean over this sample is not a mean of the space."
        },
        "shapes": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The shape kinds of the input. Only the options that support each of these kinds count."
        },
        "kinds": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The list of the known shape kinds, for example `SHAPE_KIND_IDS` of `layout-contract`. A kind that is not in the list is a problem."
        }
      }
    },
    "EvolveStop": {
      "enum": [
        "budget",
        "stall"
      ]
    },
    "FrontEntry": {
      "type": "object",
      "properties": {
        "row": {
          "$ref": "#/$defs/EvaluationRow"
        },
        "config": {
          "$ref": "#/$defs/StrategyConfig"
        }
      },
      "required": [
        "row",
        "config"
      ]
    },
    "Goal": {
      "enum": [
        "max",
        "min"
      ]
    },
    "GreedyCost": {
      "anyOf": [
        {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ]
        },
        {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "anyOf": [
              {
                "type": "number"
              },
              {
                "enum": [
                  "Infinity",
                  "-Infinity",
                  "NaN"
                ],
                "x-procedures-codec": "non-finite"
              }
            ]
          }
        }
      ]
    },
    "GreedyItem_C": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "cost": {
          "$ref": "#/$defs/GreedyCost",
          "description": "The cost of one unit. A number is a finite number more than 0. A record names only budgets of the choice. Each amount is a finite number of 0 or more, and one amount at least is more than 0."
        },
        "max": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The largest count of units that the choice adds to `start`. The default is 1."
        }
      },
      "required": [
        "id",
        "cost"
      ]
    },
    "GreedyOptions_C": {
      "type": "object",
      "properties": {
        "items": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/GreedyItem_C"
          }
        },
        "budget": {
          "$ref": "#/$defs/GreedyCost",
          "description": "The money for the units: a finite number of 0 or more, or a record of such amounts by the id of each budget."
        },
        "value": {
          "type": "object",
          "description": "The value of a choice, the most important number first. It is a pure function. Each list has the same length. One call of a pure procedure, as data, for the function (selection: Readonly<Record<string, number>>) => readonly number[]. It reads each parameter as {\"$ref\": \"<name>\"}: selection.",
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
              "selection"
            ],
            "inputs": [
              {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "anyOf": [
                    {
                      "type": "number"
                    },
                    {
                      "enum": [
                        "Infinity",
                        "-Infinity",
                        "NaN"
                      ],
                      "x-procedures-codec": "non-finite"
                    }
                  ]
                }
              }
            ],
            "output": {
              "type": "array",
              "items": {
                "anyOf": [
                  {
                    "type": "number"
                  },
                  {
                    "enum": [
                      "Infinity",
                      "-Infinity",
                      "NaN"
                    ],
                    "x-procedures-codec": "non-finite"
                  }
                ]
              }
            }
          }
        },
        "goal": {
          "enum": [
            "max",
            "min"
          ],
          "description": "The goal of each number of the value. The default is `max`."
        },
        "start": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "anyOf": [
              {
                "type": "number"
              },
              {
                "enum": [
                  "Infinity",
                  "-Infinity",
                  "NaN"
                ],
                "x-procedures-codec": "non-finite"
              }
            ]
          },
          "description": "The units that the choice has before the first step. Their cost is not in the budget."
        },
        "lazy": {
          "type": "boolean",
          "description": "With `false`, each step evaluates each item again. The default is `true`."
        },
        "single": {
          "type": "boolean",
          "description": "With `true`, the result is the best single unit when that unit has a better value than the greedy choice. The default is `true`."
        },
        "tolerance": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "A part of a gain at or below `tolerance * max(1, |value|)` is 0. The default is `1e-9`."
        }
      },
      "required": [
        "items",
        "budget",
        "value"
      ]
    },
    "GreedyPick_C": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "cost": {
          "$ref": "#/$defs/GreedyCost"
        },
        "gain": {
          "type": "array",
          "items": {
            "anyOf": [
              {
                "type": "number"
              },
              {
                "enum": [
                  "Infinity",
                  "-Infinity",
                  "NaN"
                ],
                "x-procedures-codec": "non-finite"
              }
            ]
          },
          "description": "The gain of the unit, in the direction of the goal. A positive part is better."
        },
        "value": {
          "type": "array",
          "items": {
            "anyOf": [
              {
                "type": "number"
              },
              {
                "enum": [
                  "Infinity",
                  "-Infinity",
                  "NaN"
                ],
                "x-procedures-codec": "non-finite"
              }
            ]
          },
          "description": "The value of the choice after the step."
        }
      },
      "required": [
        "id",
        "cost",
        "gain",
        "value"
      ]
    },
    "GreedyRun_C": {
      "type": "object",
      "properties": {
        "method": {
          "enum": [
            "greedy",
            "single"
          ],
          "description": "`greedy` is the result of the steps. `single` tells that the best single unit has a better value."
        },
        "picks": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/GreedyPick_C"
          },
          "description": "The steps, one for each unit, in the order of the choice."
        },
        "selection": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "anyOf": [
              {
                "type": "number"
              },
              {
                "enum": [
                  "Infinity",
                  "-Infinity",
                  "NaN"
                ],
                "x-procedures-codec": "non-finite"
              }
            ]
          },
          "description": "The units of the result, with the units of `start`."
        },
        "spent": {
          "$ref": "#/$defs/GreedyCost",
          "description": "The cost of the units of the result, without `start`. With several budgets, it is a record of the amount of each budget."
        },
        "before": {
          "type": "array",
          "items": {
            "anyOf": [
              {
                "type": "number"
              },
              {
                "enum": [
                  "Infinity",
                  "-Infinity",
                  "NaN"
                ],
                "x-procedures-codec": "non-finite"
              }
            ]
          },
          "description": "The value of `start`."
        },
        "after": {
          "type": "array",
          "items": {
            "anyOf": [
              {
                "type": "number"
              },
              {
                "enum": [
                  "Infinity",
                  "-Infinity",
                  "NaN"
                ],
                "x-procedures-codec": "non-finite"
              }
            ]
          },
          "description": "The value of the result."
        },
        "stop": {
          "$ref": "#/$defs/GreedyStop",
          "description": "The reason that the steps stop."
        },
        "evaluations": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The count of the calls of `value`."
        }
      },
      "required": [
        "method",
        "picks",
        "selection",
        "spent",
        "before",
        "after",
        "stop",
        "evaluations"
      ]
    },
    "GreedyStop": {
      "enum": [
        "budget",
        "no-gain",
        "units"
      ]
    },
    "GridOptions": {
      "type": "object",
      "properties": {
        "mode": {
          "const": "grid"
        },
        "levels": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ]
        },
        "limit": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The largest count of configs. A larger grid causes a `RangeError`. The default is 100000."
        },
        "shapes": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The shape kinds of the input. Only the options that support each of these kinds count."
        },
        "kinds": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The list of the known shape kinds, for example `SHAPE_KIND_IDS` of `layout-contract`. A kind that is not in the list is a problem."
        }
      },
      "required": [
        "mode",
        "levels"
      ]
    },
    "HalvingCell": {
      "type": "object",
      "properties": {
        "loss": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The loss. A smaller loss is better."
        },
        "hash": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "The hash of the output. Two candidates with the same hash on each input of a rung are copies. No hash means no output."
        }
      },
      "required": [
        "loss"
      ]
    },
    "HalvingOptions": {
      "type": "object",
      "properties": {
        "ids": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The ids of the candidates."
        },
        "cell": {
          "type": "object",
          "description": "The result of a candidate on the input with an index from 0. The halving uses it one time for each cell. One call of a pure procedure, as data, for the function (id: string, input: number) => HalvingCell. It reads each parameter as {\"$ref\": \"<name>\"}: id, input.",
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
              "id",
              "input"
            ],
            "inputs": [
              {
                "type": "string"
              },
              {
                "anyOf": [
                  {
                    "type": "number"
                  },
                  {
                    "enum": [
                      "Infinity",
                      "-Infinity",
                      "NaN"
                    ],
                    "x-procedures-codec": "non-finite"
                  }
                ]
              }
            ],
            "output": {
              "$ref": "#/$defs/HalvingCell"
            }
          }
        },
        "schedule": {
          "$ref": "#/$defs/HalvingSchedule"
        }
      },
      "required": [
        "ids",
        "cell",
        "schedule"
      ]
    },
    "HalvingRound": {
      "type": "object",
      "properties": {
        "rung": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ]
        },
        "inputs": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ]
        },
        "live": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The count of the candidates that the rung compares."
        },
        "cells": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The count of the new cells that the rung measured."
        }
      },
      "required": [
        "rung",
        "inputs",
        "live",
        "cells"
      ]
    },
    "HalvingRun": {
      "type": "object",
      "properties": {
        "live": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/HalvingStanding"
          },
          "description": "The candidates that finished the last rung, from the best to the worst."
        },
        "drops": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/HalvingStanding"
          },
          "description": "The dropped candidates, in the order of the drops."
        },
        "rounds": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/HalvingRound"
          },
          "description": "The cost of each rung."
        },
        "cells": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The count of the measured cells: the sum over the rounds."
        }
      },
      "required": [
        "live",
        "drops",
        "rounds",
        "cells"
      ]
    },
    "HalvingSchedule": {
      "type": "object",
      "properties": {
        "rungs": {
          "type": "array",
          "items": {
            "anyOf": [
              {
                "type": "number"
              },
              {
                "enum": [
                  "Infinity",
                  "-Infinity",
                  "NaN"
                ],
                "x-procedures-codec": "non-finite"
              }
            ]
          },
          "description": "The count of the inputs of each rung. The counts increase."
        },
        "eta": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "Each rung keeps one of `eta` candidates."
        },
        "keep": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "A rung keeps this count of candidates or more. The default is 1."
        }
      },
      "required": [
        "rungs",
        "eta"
      ]
    },
    "HalvingStanding": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "rung": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The index of the last rung that measured the candidate."
        },
        "inputs": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The count of the inputs of that rung."
        },
        "mean": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ]
        },
        "sameAs": {
          "type": "string",
          "description": "The id of a candidate with a better place and the same output on each input of that rung."
        }
      },
      "required": [
        "id",
        "rung",
        "inputs",
        "mean"
      ]
    },
    "Measure": {
      "type": "object",
      "properties": {
        "breaks": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "values": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "anyOf": [
              {
                "type": "number"
              },
              {
                "enum": [
                  "Infinity",
                  "-Infinity",
                  "NaN"
                ],
                "x-procedures-codec": "non-finite"
              }
            ]
          }
        }
      },
      "required": [
        "breaks",
        "values"
      ]
    },
    "MemberRule": {
      "type": "object",
      "properties": {
        "min": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ]
        },
        "max": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ]
        },
        "ordered": {
          "type": "boolean"
        },
        "pool": {
          "type": "array",
          "items": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/StrategyConfig"
            }
          },
          "description": "The member lists that the option permits. Each entry is a list of whole configs of the space of the members. Without `pool`, each list of base configs with a good count is a member list. With `pool`, a config of the option has the members of one entry, and `spaceSize` counts each entry one time."
        },
        "view": {
          "const": "bounds",
          "description": "The view of the items that the members get. With `bounds`, the option gives its members the bounding box of each item. Then a shape filter checks the members with the kind `rect`, and the option itself with the kinds of the input. Without `view`, the members get the kinds of the input."
        },
        "chooses": {
          "type": "boolean",
          "description": "With `true`, the option only chooses the output of one member, for example the best member by a score. It does not change that output. Such an option needs no operator. A meta option that changes the output of its members, for example a search over their layouts, is an operator."
        }
      },
      "required": [
        "min",
        "max",
        "ordered"
      ]
    },
    "Objective": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "goal": {
          "$ref": "#/$defs/Goal"
        },
        "unit": {
          "type": "string",
          "description": "The unit of the values, as text for a reader. The search does not read it."
        }
      },
      "required": [
        "name",
        "goal"
      ]
    },
    "OptionRef": {
      "type": "object",
      "properties": {
        "stage": {
          "type": "string"
        },
        "option": {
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
        "stage",
        "option"
      ]
    },
    "OptionSupports": {
      "type": "object",
      "properties": {
        "shape": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The shape kinds of the boxes, as tags (for example `rect` or `circle`). Without it, the option supports each kind."
        }
      }
    },
    "ParamKind": {
      "enum": [
        "bool",
        "enum",
        "int",
        "real"
      ]
    },
    "ParamValue": {
      "anyOf": [
        {
          "type": "boolean"
        },
        {
          "type": "string"
        },
        {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ]
        }
      ]
    },
    "ParamWhen": {
      "type": "object",
      "properties": {
        "param": {
          "type": "string",
          "description": "The name of an earlier param of the same option."
        },
        "in": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ParamValue"
          },
          "description": "The values of that param that make this param active."
        }
      },
      "required": [
        "param",
        "in"
      ]
    },
    "RowStatus": {
      "enum": [
        "breaks",
        "feasible",
        "unread"
      ]
    },
    "RunRows": {
      "type": "object",
      "properties": {
        "rows": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/EvaluationRow"
          }
        },
        "configs": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/StrategyConfig"
          }
        }
      },
      "required": [
        "rows",
        "configs"
      ]
    },
    "SpaceConstraint": {
      "type": "object",
      "properties": {
        "if": {
          "$ref": "#/$defs/OptionRef"
        },
        "then": {
          "anyOf": [
            {
              "$ref": "#/$defs/OptionRef"
            },
            {
              "type": "object",
              "properties": {
                "not": {
                  "$ref": "#/$defs/OptionRef"
                }
              },
              "required": [
                "not"
              ]
            }
          ]
        }
      },
      "required": [
        "if",
        "then"
      ]
    },
    "SpaceParam": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "kind": {
          "$ref": "#/$defs/ParamKind"
        },
        "min": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The smallest value of an `int` or `real` param."
        },
        "max": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The largest value of an `int` or `real` param."
        },
        "step": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The step of the values from `min`. An `int` param has the step 1 by default."
        },
        "scale": {
          "enum": [
            "linear",
            "log"
          ],
          "description": "The scale of the grid and of the samples. The scale `log` needs a `min` above 0. The default is `linear`."
        },
        "values": {
          "type": "array",
          "items": {
            "anyOf": [
              {
                "type": "string"
              },
              {
                "anyOf": [
                  {
                    "type": "number"
                  },
                  {
                    "enum": [
                      "Infinity",
                      "-Infinity",
                      "NaN"
                    ],
                    "x-procedures-codec": "non-finite"
                  }
                ]
              }
            ]
          },
          "description": "The values of an `enum` param."
        },
        "default": {
          "$ref": "#/$defs/ParamValue",
          "description": "The value that a config gets when it does not set the param."
        },
        "when": {
          "$ref": "#/$defs/ParamWhen",
          "description": "Without `when`, the param is active each time its option is chosen."
        }
      },
      "required": [
        "name",
        "kind",
        "default"
      ]
    },
    "SpaceStage": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "options": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/StageOption"
          }
        },
        "optional": {
          "type": "boolean"
        },
        "omitUnused": {
          "type": "boolean",
          "description": "With `true`, the canonical form of a config leaves out this stage when the config does not use it. Without it, an unused optional stage is `null`. A space that gains a new optional stage with `omitUnused` keeps the id of each earlier config. Only an `optional` stage can have it."
        }
      },
      "required": [
        "name",
        "options"
      ]
    },
    "StageChoice": {
      "type": "object",
      "properties": {
        "option": {
          "type": "string"
        },
        "params": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/ParamValue"
          },
          "description": "The values of the active params. A param that is not set gets its default."
        },
        "members": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/StrategyConfig"
          },
          "description": "The members of a meta option: configs of the same space, with no meta option."
        }
      },
      "required": [
        "option"
      ]
    },
    "StageOption": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "params": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SpaceParam"
          }
        },
        "members": {
          "$ref": "#/$defs/MemberRule"
        },
        "supports": {
          "$ref": "#/$defs/OptionSupports",
          "description": "The inputs that the option supports. It describes the option, so it is not part of a config or of its id."
        },
        "identity": {
          "type": "boolean",
          "description": "With `true`, the option gives its input with no change, for example the order of the input or no local search. It needs no operator. An identity option has no params and no members. The field describes the option, so it is not part of a config or of its id."
        }
      },
      "required": [
        "id",
        "params"
      ]
    },
    "StrategyConfig": {
      "type": "object",
      "properties": {
        "space": {
          "type": "string",
          "description": "The `engine` of the space, without its version."
        },
        "stages": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "anyOf": [
              {
                "type": "null"
              },
              {
                "$ref": "#/$defs/StageChoice"
              }
            ]
          }
        }
      },
      "required": [
        "space",
        "stages"
      ]
    },
    "StrategySpace": {
      "type": "object",
      "properties": {
        "schema": {
          "const": "strategy-space/1"
        },
        "engine": {
          "type": "string",
          "description": "The name of the space. A config names the space with this value."
        },
        "version": {
          "type": "string",
          "description": "The version of the space. It is not part of a config or of its id. A record writes it."
        },
        "stages": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SpaceStage"
          }
        },
        "constraints": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SpaceConstraint"
          }
        },
        "named": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/StrategyConfig"
          },
          "description": "The named strategies of the engine, as points of the space. Old records stay comparable through them."
        },
        "parts": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/StrategySpace"
          },
          "description": "The spaces of a product space, from `productSpace`. A meta option of a part takes members of that part."
        }
      },
      "required": [
        "schema",
        "engine",
        "version",
        "stages"
      ]
    },
    "SweepCounts": {
      "type": "object",
      "properties": {
        "feasible": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ]
        },
        "breaks": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ]
        },
        "unread": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ]
        },
        "front": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ]
        }
      },
      "required": [
        "feasible",
        "breaks",
        "unread",
        "front"
      ]
    },
    "SweepOptions": {
      "type": "object",
      "properties": {
        "objectives": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Objective"
          },
          "description": "The objectives, with unique names."
        },
        "evaluate": {
          "type": "object",
          "description": "The evaluation of one config. It is a pure function: the same config gives the same measure. One call of a pure procedure, as data, for the function (config: StrategyConfig) => Measure. It reads each parameter as {\"$ref\": \"<name>\"}: config.",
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
              "config"
            ],
            "inputs": [
              {
                "$ref": "#/$defs/StrategyConfig"
              }
            ],
            "output": {
              "$ref": "#/$defs/Measure"
            }
          }
        },
        "enumerate": {
          "anyOf": [
            {
              "$ref": "#/$defs/SweepSample"
            },
            {
              "$ref": "#/$defs/GridOptions"
            }
          ],
          "description": "The configs to evaluate: a grid or a seeded sample of the space."
        },
        "evaluator": {
          "type": "string",
          "description": "The name and the version of the evaluation. It is part of the id of the run."
        }
      },
      "required": [
        "objectives",
        "evaluate",
        "enumerate"
      ]
    },
    "SweepRun": {
      "type": "object",
      "properties": {
        "schema": {
          "const": "strategy-search/1"
        },
        "run": {
          "type": "string",
          "description": "The id of the run: the first 16 hex characters of the hash of the space, the enumeration, the objectives and the evaluator."
        },
        "engine": {
          "type": "string",
          "description": "The `engine` of the space."
        },
        "version": {
          "type": "string",
          "description": "The `version` of the space."
        },
        "method": {
          "enum": [
            "grid",
            "sample"
          ]
        },
        "seed": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          ],
          "description": "The seed of the run, or `null` for a grid."
        },
        "objectives": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Objective"
          }
        },
        "evaluator": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ]
        },
        "draws": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The count of the configs of the enumeration, with the repeats."
        },
        "repeats": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The count of the configs that the enumeration gave again. A repeat gets no second evaluation."
        },
        "counts": {
          "$ref": "#/$defs/SweepCounts"
        },
        "rows": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/EvaluationRow"
          }
        },
        "configs": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/StrategyConfig"
          },
          "description": "The canonical config of each row, by its id."
        }
      },
      "required": [
        "schema",
        "run",
        "engine",
        "version",
        "method",
        "seed",
        "objectives",
        "evaluator",
        "draws",
        "repeats",
        "counts",
        "rows",
        "configs"
      ]
    },
    "SweepSample": {
      "type": "object",
      "properties": {
        "mode": {
          "const": "sample"
        },
        "n": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The count of the configs, a whole number of 0 or more."
        },
        "fixed": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The options that each config of the sample has. A key is the name of a stage, and its value is the id of one option of that stage. The other stages draw as before. A stage of a product space has the name of its part before its own name, for example `pack.placement`. A fixed meta option needs `meta: \"sample\"`. A meta option of another stage of the same part goes out, because such an option replaces the fixed stage. A fixed option that the shape filter removes, or that the constraints forbid, gets a `RangeError` with the reason."
        },
        "meta": {
          "enum": [
            "sample",
            "skip"
          ],
          "description": "With `skip` (the default), the sample has no meta option. With `sample`, a meta option draws its members from base samples, or one entry of its `pool`."
        },
        "maxTries": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The largest count of option draws. The default is the larger value of 1000 and `100 * n`."
        },
        "draw": {
          "enum": [
            "reject",
            "walk"
          ],
          "description": "How a point keeps the constraints. With `reject` (the default), a point that breaks a constraint draws again. With `walk`, a point draws its stages from the largest to the smallest. Each stage draws only from the options that keep the constraints with the stages before it. The stages of `fixed` draw before the other stages. A space whose constraints reject most draws gets its sample with `walk`. The two values give different configs for one seed. A sample of `walk` is not uniform over the valid configs. Each option of the largest stage gets an equal share, whatever count of valid configs it has. Thus a mean over this sample is not a mean of the space."
        },
        "shapes": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The shape kinds of the input. Only the options that support each of these kinds count."
        },
        "kinds": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The list of the known shape kinds, for example `SHAPE_KIND_IDS` of `layout-contract`. A kind that is not in the list is a problem."
        },
        "seed": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          ]
        }
      },
      "required": [
        "mode",
        "n",
        "seed"
      ]
    }
  },
  "procedures": [
    {
      "name": "attemptLeaves",
      "path": [
        "strategy",
        "search",
        "attemptLeaves"
      ],
      "description": "This function gives the attempts with no fork, in the order of the list. They are the ends of the work at this time.",
      "params": [
        "attempts"
      ],
      "input": {
        "type": "object",
        "properties": {
          "attempts": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Attempt"
            }
          }
        },
        "required": [
          "attempts"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Attempt"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "attemptPath",
      "path": [
        "strategy",
        "search",
        "attemptPath"
      ],
      "description": "This function gives the path of an attempt: the first attempt of its tree, then each fork, then the attempt. The strategies of the path in this order tell how the work came to its state.",
      "params": [
        "attempts",
        "id"
      ],
      "input": {
        "type": "object",
        "properties": {
          "attempts": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Attempt"
            },
            "description": "The attempts of the tree"
          },
          "id": {
            "type": "string",
            "description": "The id of the attempt"
          }
        },
        "required": [
          "attempts",
          "id"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Attempt"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "attemptProblems",
      "path": [
        "strategy",
        "search",
        "attemptProblems"
      ],
      "description": "This function gives the problems of a list of attempts, for example a list that a store gave back.",
      "params": [
        "attempts"
      ],
      "input": {
        "type": "object",
        "properties": {
          "attempts": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Attempt"
            },
            "description": "The attempts, each parent before its children"
          }
        },
        "required": [
          "attempts"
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
      "name": "crowdingDistances",
      "path": [
        "strategy",
        "search",
        "crowdingDistances"
      ],
      "description": "This function gives the crowding distance of each point of one rank (Deb and others, 2002). For each objective, the points go in the order of their values. Each of the two ends gets `Infinity`. Each other point gets the gap between its two neighbours, over the range of the objective. The distance of a point is the sum over the objectives.",
      "params": [
        "points"
      ],
      "input": {
        "type": "object",
        "properties": {
          "points": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {
                "anyOf": [
                  {
                    "type": "number"
                  },
                  {
                    "enum": [
                      "Infinity",
                      "-Infinity",
                      "NaN"
                    ],
                    "x-procedures-codec": "non-finite"
                  }
                ]
              }
            },
            "description": "The values of each point. Each value is a finite number (rule 3)."
          }
        },
        "required": [
          "points"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ]
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "dominates",
      "path": [
        "strategy",
        "search",
        "dominates"
      ],
      "description": "This function tells if the point `a` dominates the point `b` (rule 1). A point that is not a read gives `false` (rule 3).",
      "params": [
        "a",
        "b",
        "goals"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "type": "array",
            "items": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            },
            "description": "The values of the first point, in the order of the goals"
          },
          "b": {
            "type": "array",
            "items": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            },
            "description": "The values of the second point, in the order of the goals"
          },
          "goals": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Goal"
            },
            "description": "The goal of each objective"
          }
        },
        "required": [
          "a",
          "b",
          "goals"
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
      "name": "endAttempt",
      "path": [
        "strategy",
        "search",
        "endAttempt"
      ],
      "description": "This function ends an open attempt with its last state and its values.",
      "params": [
        "attempts",
        "id",
        "result"
      ],
      "input": {
        "type": "object",
        "properties": {
          "attempts": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Attempt"
            },
            "description": "The attempts of the tree"
          },
          "id": {
            "type": "string",
            "description": "The id of the attempt"
          },
          "result": {
            "$ref": "#/$defs/AttemptResult",
            "description": "The content hash of the last state, and the value of each objective"
          }
        },
        "required": [
          "attempts",
          "id",
          "result"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Attempt"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "evolve",
      "path": [
        "strategy",
        "search",
        "evolve"
      ],
      "description": "This function searches a space with a genetic algorithm, and gives the record of the run.",
      "params": [
        "space",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "space": {
            "$ref": "#/$defs/StrategySpace",
            "description": "The strategy space"
          },
          "options": {
            "$ref": "#/$defs/EvolveOptions",
            "description": "The objectives, the evaluation, the seed, the count of the evaluations, and the options of the algorithm"
          }
        },
        "required": [
          "space",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/EvolveRun"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "evolveProblems",
      "path": [
        "strategy",
        "search",
        "evolveProblems"
      ],
      "description": "This function gives the problems of the options of a genetic search. A problem is a bad objective, a bad count of evaluations, a bad population, or a chance that is not from 0 to 1.",
      "params": [
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "$ref": "#/$defs/EvolveOptions",
            "description": "The options of a genetic search"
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
      "name": "forkAttempt",
      "path": [
        "strategy",
        "search",
        "forkAttempt"
      ],
      "description": "This function forks an attempt that ended: the new attempt starts from its last state. The new attempt is the last of the list, and it is open. The attempt that it forks does not change, so it can have many forks.",
      "params": [
        "attempts",
        "parent",
        "choice"
      ],
      "input": {
        "type": "object",
        "properties": {
          "attempts": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Attempt"
            },
            "description": "The attempts of the tree"
          },
          "parent": {
            "type": "string",
            "description": "The id of the attempt to continue"
          },
          "choice": {
            "$ref": "#/$defs/AttemptChoice",
            "description": "The strategy and the seed of the new attempt"
          }
        },
        "required": [
          "attempts",
          "parent",
          "choice"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Attempt"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "frontOf",
      "path": [
        "strategy",
        "search",
        "frontOf"
      ],
      "description": "This function gives the rows of the Pareto front of a run and their configs, in the order of the evaluations.",
      "params": [
        "run"
      ],
      "input": {
        "type": "object",
        "properties": {
          "run": {
            "$ref": "#/$defs/RunRows",
            "description": "The record of a sweep or of a genetic search"
          }
        },
        "required": [
          "run"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/FrontEntry"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "greedy",
      "path": [
        "strategy",
        "search",
        "greedy"
      ],
      "description": "This function makes a budgeted greedy choice. Each step adds one unit of the item with the largest gain for each unit of cost. The comparison of two gains is by their first different part. A step that does not fit the money left, or that has no gain, is not a step. Equal gains go to the item that comes first in `items`.",
      "params": [
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "$ref": "#/$defs/GreedyOptions_C",
            "description": "The items, the budget, the value of a choice and the goal"
          }
        },
        "required": [
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/GreedyRun_C"
      },
      "generics": [
        "C"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "greedyProblems",
      "path": [
        "strategy",
        "search",
        "greedyProblems"
      ],
      "description": "This function gives the problems of the options of a greedy choice: bad items, a bad budget, a bad goal and a bad start.",
      "params": [
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "$ref": "#/$defs/GreedyOptions_C",
            "description": "The options"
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
      "generics": [
        "C"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "halve",
      "path": [
        "strategy",
        "search",
        "halve"
      ],
      "description": "This function halves a list of candidates. It measures each cell one time, and each later rung uses the cell again.",
      "params": [
        "arg0"
      ],
      "input": {
        "type": "object",
        "properties": {
          "arg0": {
            "$ref": "#/$defs/HalvingOptions",
            "description": "The candidates, the loss of a cell and the schedule"
          }
        },
        "required": [
          "arg0"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/HalvingRun"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "halvingProblems",
      "path": [
        "strategy",
        "search",
        "halvingProblems"
      ],
      "description": "This function gives the problems of a schedule: rungs that do not increase, an `eta` of 1 or less, and a `keep` below 1.",
      "params": [
        "arg0",
        "inputs"
      ],
      "input": {
        "type": "object",
        "properties": {
          "arg0": {
            "$ref": "#/$defs/HalvingSchedule",
            "description": "The schedule"
          },
          "inputs": {
            "anyOf": [
              {
                "type": "number"
              },
              {
                "enum": [
                  "Infinity",
                  "-Infinity",
                  "NaN"
                ],
                "x-procedures-codec": "non-finite"
              }
            ],
            "description": "The count of the inputs that exist. Without it, the last rung has no limit."
          }
        },
        "required": [
          "arg0"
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
      "name": "isRead",
      "path": [
        "strategy",
        "search",
        "isRead"
      ],
      "description": "This function tells if each value of a point is a finite number. Rule 3 refuses a point with another value.",
      "params": [
        "point"
      ],
      "input": {
        "type": "object",
        "properties": {
          "point": {
            "type": "array",
            "items": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          }
        },
        "required": [
          "point"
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
      "name": "liveCounts",
      "path": [
        "strategy",
        "search",
        "liveCounts"
      ],
      "description": "This function gives the count of the live candidates at the start of each rung.",
      "params": [
        "n",
        "arg1"
      ],
      "input": {
        "type": "object",
        "properties": {
          "n": {
            "anyOf": [
              {
                "type": "number"
              },
              {
                "enum": [
                  "Infinity",
                  "-Infinity",
                  "NaN"
                ],
                "x-procedures-codec": "non-finite"
              }
            ],
            "description": "The count of the candidates"
          },
          "arg1": {
            "$ref": "#/$defs/HalvingSchedule",
            "description": "The schedule"
          }
        },
        "required": [
          "n",
          "arg1"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ]
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "objectiveProblems",
      "path": [
        "strategy",
        "search",
        "objectiveProblems"
      ],
      "description": "This function gives the problems of a list of objectives: an empty list, a name that is empty or not unique, and a bad goal.",
      "params": [
        "objectives"
      ],
      "input": {
        "type": "object",
        "properties": {
          "objectives": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Objective"
            },
            "description": "The objectives of a search"
          }
        },
        "required": [
          "objectives"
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
      "name": "paretoRanks",
      "path": [
        "strategy",
        "search",
        "paretoRanks"
      ],
      "description": "This function gives the Pareto rank of each point (rule 4), or `null` for a point that is not a read (rule 3).",
      "params": [
        "points",
        "goals"
      ],
      "input": {
        "type": "object",
        "properties": {
          "points": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {
                "anyOf": [
                  {
                    "type": "number"
                  },
                  {
                    "enum": [
                      "Infinity",
                      "-Infinity",
                      "NaN"
                    ],
                    "x-procedures-codec": "non-finite"
                  }
                ]
              }
            },
            "description": "The values of each point, in the order of the goals"
          },
          "goals": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Goal"
            },
            "description": "The goal of each objective"
          }
        },
        "required": [
          "points",
          "goals"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          ]
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "rankCells",
      "path": [
        "strategy",
        "search",
        "rankCells"
      ],
      "description": "This function ranks candidates that have cells on the same inputs.",
      "params": [
        "rows"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rows": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string"
                },
                "cells": {
                  "type": "array",
                  "items": {
                    "$ref": "#/$defs/HalvingCell"
                  }
                }
              },
              "required": [
                "id",
                "cells"
              ]
            },
            "description": "The candidates with their cells"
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
          "type": "object",
          "properties": {
            "id": {
              "type": "string"
            },
            "mean": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            },
            "sameAs": {
              "type": "string"
            }
          },
          "required": [
            "id",
            "mean"
          ]
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "startAttempt",
      "path": [
        "strategy",
        "search",
        "startAttempt"
      ],
      "description": "This function adds a first attempt, with no parent. The new attempt is the last of the list, and it is open.",
      "params": [
        "attempts",
        "choice",
        "from"
      ],
      "input": {
        "type": "object",
        "properties": {
          "attempts": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Attempt"
            },
            "description": "The attempts of the tree, or an empty list"
          },
          "choice": {
            "$ref": "#/$defs/AttemptChoice",
            "description": "The strategy and the seed"
          },
          "from": {
            "anyOf": [
              {
                "type": "null"
              },
              {
                "type": "string"
              }
            ],
            "description": "The content hash of the start state. The default is `null`, the start of the problem."
          }
        },
        "required": [
          "attempts",
          "choice"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Attempt"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "survivalBound",
      "path": [
        "strategy",
        "search",
        "survivalBound"
      ],
      "description": "This function gives a lower bound of the chance that the best candidate reaches the last rung.",
      "params": [
        "n",
        "schedule",
        "gap"
      ],
      "input": {
        "type": "object",
        "properties": {
          "n": {
            "anyOf": [
              {
                "type": "number"
              },
              {
                "enum": [
                  "Infinity",
                  "-Infinity",
                  "NaN"
                ],
                "x-procedures-codec": "non-finite"
              }
            ],
            "description": "The count of the candidates"
          },
          "schedule": {
            "$ref": "#/$defs/HalvingSchedule",
            "description": "The schedule"
          },
          "gap": {
            "anyOf": [
              {
                "type": "number"
              },
              {
                "enum": [
                  "Infinity",
                  "-Infinity",
                  "NaN"
                ],
                "x-procedures-codec": "non-finite"
              }
            ],
            "description": "The smallest gap of the best candidate, in standard deviations of a paired difference"
          }
        },
        "required": [
          "n",
          "schedule",
          "gap"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "number"
          },
          {
            "enum": [
              "Infinity",
              "-Infinity",
              "NaN"
            ],
            "x-procedures-codec": "non-finite"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "sweep",
      "path": [
        "strategy",
        "search",
        "sweep"
      ],
      "description": "This function evaluates each config of a grid or of a seeded sample of a space, and gives the record of the run.",
      "params": [
        "space",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "space": {
            "$ref": "#/$defs/StrategySpace",
            "description": "The strategy space"
          },
          "options": {
            "$ref": "#/$defs/SweepOptions",
            "description": "The objectives, the evaluation, the enumeration and the name of the evaluator"
          }
        },
        "required": [
          "space",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/SweepRun"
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
    "values": 3,
    "types": 32
  }
};
