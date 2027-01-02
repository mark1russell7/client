// The manifest of @mark1russell7/rigor-statistics 0.2.48, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/rigor-statistics",
  "version": "0.2.48",
  "entry": ".",
  "namespace": [
    "statistics"
  ],
  "$defs": {
    "BinomialSide": {
      "enum": [
        "greater",
        "less"
      ]
    },
    "BlockBootstrapOptions": {
      "type": "object",
      "properties": {
        "block": {
          "type": "number",
          "description": "The length of each block, a whole number from 1 to the length of the series. The default is from `blockLength`."
        },
        "circular": {
          "type": "boolean",
          "description": "With `true`, a block can wrap from the end of the series to its start. The default is `false`."
        },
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
    "BlockInterval": {
      "type": "object",
      "properties": {
        "block": {
          "type": "number",
          "description": "The length of each block."
        },
        "circular": {
          "type": "boolean",
          "description": "The value `true` tells that the blocks can wrap from the end of the series to its start."
        },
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
        "block",
        "circular",
        "estimate",
        "low",
        "high",
        "level",
        "runs",
        "finite",
        "seed"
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
    "BradleyTerryFit": {
      "type": "object",
      "properties": {
        "strengths": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The log-strength of each item. An item with no comparison has the prior mean."
        },
        "se": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The standard error of each log-strength: the square root of the diagonal of the inverse of the Hessian of the negative log posterior. An item with no comparison has the prior SD."
        },
        "tie": {
          "type": "number",
          "description": "The Davidson tie parameter. It is 0 with the model `\"half\"`, and when no comparison is a tie."
        },
        "logLikelihood": {
          "type": "number",
          "description": "The log-likelihood of the comparisons at the fit, with no prior term."
        },
        "iterations": {
          "type": "number",
          "description": "The number of Newton steps."
        },
        "converged": {
          "type": "boolean",
          "description": "True when the last full Newton step moved no parameter more than the tolerance."
        }
      },
      "required": [
        "strengths",
        "se",
        "tie",
        "logLikelihood",
        "iterations",
        "converged"
      ]
    },
    "BradleyTerryOptions": {
      "type": "object",
      "properties": {
        "priorMean": {
          "type": "number",
          "description": "The mean of the prior of each log-strength. The default is 0."
        },
        "priorSd": {
          "type": "number",
          "description": "The standard deviation of the prior of each log-strength. The default is 1. A smaller value pulls the strengths together."
        },
        "ties": {
          "enum": [
            "davidson",
            "half"
          ],
          "description": "The model of a tie. With `\"davidson\"` (the default), the fit also gives a tie parameter. With `\"half\"`, a tie counts as half a win and half a loss of each item, and the tie parameter is 0."
        },
        "tiePriorSd": {
          "type": "number",
          "description": "The standard deviation of the normal prior of the log of the tie parameter, with mean 0. The default is 10. The prior is weak. It keeps the parameter finite when each comparison is a tie."
        },
        "maxIterations": {
          "type": "number",
          "description": "The largest number of Newton steps. The default is 100."
        },
        "tolerance": {
          "type": "number",
          "description": "The fit stops when the full Newton step moves no parameter more than this value. The default is 1e-10."
        },
        "start": {
          "$ref": "#/$defs/BradleyTerryStart",
          "description": "The point where the fit starts. The default is the prior mean for each log-strength, and 1 for the tie parameter. A start near the optimum saves steps. An example is the fit of the log before its last comparisons. The optimum does not change."
        }
      }
    },
    "BradleyTerrySparseFit": {
      "type": "object",
      "properties": {
        "se": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The approximate standard error of each log-strength. For an item in a connected group of `n` items, the variance is `1 / (n * p) + (1 - 1 / n) / h`. Here `p` is the prior precision, and `h` is the diagonal entry of the Hessian. The first term is the variance of the mean of the group, which only the prior sets. An item with no comparison has the prior SD, as in `bradleyTerry`."
        },
        "iterations": {
          "type": "number",
          "description": "The number of Newton steps."
        },
        "converged": {
          "type": "boolean",
          "description": "True when `bound` is the tolerance or less, or when the gradient is at the rounding level of floating point. At the rounding level, a step gains nothing, but a weak prior can keep `bound` above the tolerance."
        },
        "bound": {
          "type": "number",
          "description": "An upper bound of the distance of the parameters from the exact optimum: the norm of the gradient over the smallest prior precision. The objective is strongly convex, so this bound holds."
        },
        "pairs": {
          "type": "number",
          "description": "The number of distinct pairs of items with a comparison. The memory of the fit is in proportion to it."
        },
        "strengths": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The log-strength of each item. An item with no comparison has the prior mean."
        },
        "tie": {
          "type": "number",
          "description": "The Davidson tie parameter. It is 0 with the model `\"half\"`, and when no comparison is a tie."
        },
        "logLikelihood": {
          "type": "number",
          "description": "The log-likelihood of the comparisons at the fit, with no prior term."
        }
      },
      "required": [
        "se",
        "iterations",
        "converged",
        "bound",
        "pairs",
        "strengths",
        "tie",
        "logLikelihood"
      ]
    },
    "BradleyTerrySparseOptions": {
      "type": "object",
      "properties": {
        "maxIterations": {
          "type": "number",
          "description": "The largest number of Newton steps. The default is 100."
        },
        "tolerance": {
          "type": "number",
          "description": "The largest distance of the parameters from the exact optimum at the stop. The default is 1e-8. The distance is the Euclidean norm over the log-strengths and the log of the tie parameter."
        },
        "priorMean": {
          "type": "number",
          "description": "The mean of the prior of each log-strength. The default is 0."
        },
        "priorSd": {
          "type": "number",
          "description": "The standard deviation of the prior of each log-strength. The default is 1. A smaller value pulls the strengths together."
        },
        "ties": {
          "enum": [
            "davidson",
            "half"
          ],
          "description": "The model of a tie. With `\"davidson\"` (the default), the fit also gives a tie parameter. With `\"half\"`, a tie counts as half a win and half a loss of each item, and the tie parameter is 0."
        },
        "tiePriorSd": {
          "type": "number",
          "description": "The standard deviation of the normal prior of the log of the tie parameter, with mean 0. The default is 10. The prior is weak. It keeps the parameter finite when each comparison is a tie."
        },
        "start": {
          "$ref": "#/$defs/BradleyTerryStart",
          "description": "The point where the fit starts. The default is the prior mean for each log-strength, and 1 for the tie parameter. A start near the optimum saves steps. An example is the fit of the log before its last comparisons. The optimum does not change."
        }
      }
    },
    "BradleyTerryStart": {
      "type": "object",
      "properties": {
        "strengths": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The log-strength of each item, in the order of the indexes. Each value is a finite number."
        },
        "tie": {
          "type": "number",
          "description": "The Davidson tie parameter, a finite number above 0. The default is 1. A fit with no Davidson tie does not use it."
        }
      },
      "required": [
        "strengths"
      ]
    },
    "CalibrationLevel": {
      "type": "object",
      "properties": {
        "stated": {
          "type": "number",
          "description": "The stated probability of the level."
        },
        "n": {
          "type": "number",
          "description": "The number of predictions of the level."
        },
        "hits": {
          "type": "number",
          "description": "The number of predictions that came true."
        },
        "rate": {
          "type": "number",
          "description": "hits / n. A calibrated level has a rate near `stated`."
        },
        "interval": {
          "$ref": "#/$defs/Proportion",
          "description": "The Wilson interval of the rate. A level is overconfident when `stated` is above it."
        }
      },
      "required": [
        "stated",
        "n",
        "hits",
        "rate",
        "interval"
      ]
    },
    "CategoricalDimension": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "categorical"
        },
        "levels": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "id": {
          "type": "string",
          "description": "The key of the dimension in the values of a point."
        },
        "label": {
          "type": "string",
          "description": "The name that a view shows."
        },
        "unit": {
          "type": "string",
          "description": "The unit. An empty string means that the dimension has no unit."
        },
        "when": {
          "$ref": "#/$defs/ResponseWhen",
          "description": "With this field, a point has a value only at the stated levels of the parent. Each other point has `null`."
        }
      },
      "required": [
        "kind",
        "levels",
        "id",
        "label",
        "unit"
      ]
    },
    "ClassForecast": {
      "type": "object",
      "properties": {
        "probabilities": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The probability of each class, in the order of the indexes. Each is from 0 to 1, and their sum is 1."
        },
        "label": {
          "type": "number",
          "description": "The index of the true class, from 0 to the number of classes minus 1."
        }
      },
      "required": [
        "probabilities",
        "label"
      ]
    },
    "ClassScore_T": {
      "type": "object",
      "properties": {
        "label": {
          "description": "The class."
        },
        "support": {
          "type": "number",
          "description": "The number of items with this true class."
        },
        "predicted": {
          "type": "number",
          "description": "The number of items with this predicted class."
        },
        "hits": {
          "type": "number",
          "description": "The number of items with this true class and this predicted class."
        },
        "recall": {
          "type": "number",
          "description": "The recall `hits / support`. It is `undefined` when `support` is 0."
        },
        "recallInterval": {
          "$ref": "#/$defs/Proportion",
          "description": "The Wilson interval of the recall. It is 0 to 1 when `support` is 0."
        },
        "precision": {
          "type": "number",
          "description": "The precision `hits / predicted`. It is `undefined` when `predicted` is 0."
        },
        "f1": {
          "type": "number",
          "description": "The harmonic mean of the precision and the recall. It is `undefined` when one of them is `undefined`."
        }
      },
      "required": [
        "support",
        "predicted",
        "hits",
        "recallInterval"
      ]
    },
    "CompareOptions": {
      "type": "object",
      "properties": {
        "better": {
          "enum": [
            "higher",
            "lower"
          ],
          "description": "\"higher\" (the default): a ratio above 1 is a gain. \"lower\": a ratio below 1 is a gain, as for a time or a cost."
        },
        "tie": {
          "type": "number",
          "description": "A ratio at this distance from 1 or nearer is a tie. The default is 0: only a ratio of exactly 1 is a tie."
        },
        "noise": {
          "type": "number",
          "description": "A gain or a loss counts only beyond this distance from 1. The default is 0. Use noiseFloor."
        }
      }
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
    "ConcentrationOptions": {
      "type": "object",
      "properties": {
        "low": {
          "type": "number",
          "description": "The lowest concentration of the search. The default is 0.001."
        },
        "high": {
          "type": "number",
          "description": "The highest finite concentration of the search. The default is 1000."
        }
      }
    },
    "Confusion_T": {
      "type": "object",
      "properties": {
        "labels": {
          "type": "array",
          "items": {},
          "description": "The classes: the option `labels` first, then each other class in the order of its first item."
        },
        "counts": {
          "type": "array",
          "items": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "description": "`counts[i][j]` is the number of items with the true class `labels[i]` and the predicted class `labels[j]`."
        },
        "n": {
          "type": "number",
          "description": "The number of items."
        },
        "correct": {
          "type": "number",
          "description": "The number of items where the predicted class is the true class."
        }
      },
      "required": [
        "labels",
        "counts",
        "n",
        "correct"
      ]
    },
    "ContinuousDimension": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "continuous"
        },
        "range": {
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
          "description": "The smallest and the largest value. The first is less than the second."
        },
        "log": {
          "type": "boolean",
          "description": "When true, a model and an axis use the base-10 logarithm of the value. All of the range is above 0."
        },
        "id": {
          "type": "string",
          "description": "The key of the dimension in the values of a point."
        },
        "label": {
          "type": "string",
          "description": "The name that a view shows."
        },
        "unit": {
          "type": "string",
          "description": "The unit. An empty string means that the dimension has no unit."
        },
        "when": {
          "$ref": "#/$defs/ResponseWhen",
          "description": "With this field, a point has a value only at the stated levels of the parent. Each other point has `null`."
        }
      },
      "required": [
        "kind",
        "range",
        "id",
        "label",
        "unit"
      ]
    },
    "Corrected": {
      "type": "object",
      "properties": {
        "p": {
          "type": "number",
          "description": "The p of the test."
        },
        "adjusted": {
          "type": "number",
          "description": "The p after the correction: compare it with the level of the whole family."
        },
        "reject": {
          "type": "boolean",
          "description": "The adjusted p is less than the level."
        }
      },
      "required": [
        "p",
        "adjusted",
        "reject"
      ]
    },
    "CorrelationPermutationOptions": {
      "type": "object",
      "properties": {
        "method": {
          "anyOf": [
            {
              "const": "pearson"
            },
            {
              "const": "spearman"
            },
            {
              "type": "object",
              "description": "One call of a pure procedure, as data, for the function (a: readonly number[], b: readonly number[]) => number. It reads each parameter as {\"$ref\": \"<name>\"}: a, b.",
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
          ],
          "description": "The statistic of the pairs. The default is `\"pearson\"`."
        },
        "side": {
          "enum": [
            "both",
            "greater",
            "less"
          ],
          "description": "The side of the test. The default is `\"both\"`."
        },
        "runs": {
          "type": "number",
          "description": "The largest count of orders that the test reads, and the count of random orders above it. The default is 10 000."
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
        }
      }
    },
    "CorrelationPermutationResult": {
      "type": "object",
      "properties": {
        "exact": {
          "type": "boolean",
          "description": "This field is true when the test read each order of the second list, so the p has no noise from the draws."
        },
        "observed": {
          "type": "number",
          "description": "The statistic of the observed differences `candidate[i] - baseline[i]`."
        },
        "p": {
          "type": "number",
          "description": "The two-sided p: (1 + the flips with a statistic as far from 0 or farther) / (1 + runs)."
        },
        "runs": {
          "type": "number",
          "description": "The number of sign flips or shuffles."
        }
      },
      "required": [
        "exact",
        "observed",
        "p",
        "runs"
      ]
    },
    "CorrelationRatio": {
      "type": "object",
      "properties": {
        "eta2": {
          "type": "number",
          "description": "The correlation ratio η²: the part of the variance of the values that lies between the groups, from 0 to 1."
        },
        "eps2": {
          "type": "number",
          "description": "This field is the bias-corrected form ε² of Kelley (1935)."
        }
      },
      "required": [
        "eta2",
        "eps2"
      ]
    },
    "CountInterval": {
      "type": "object",
      "properties": {
        "low": {
          "type": "number",
          "description": "The smallest count of the interval."
        },
        "high": {
          "type": "number",
          "description": "The largest count of the interval."
        },
        "coverage": {
          "type": "number",
          "description": "The chance of a count from `low` to `high`. It is `level` or more."
        }
      },
      "required": [
        "low",
        "high",
        "coverage"
      ]
    },
    "CoverageBar": {
      "type": "object",
      "properties": {
        "level": {
          "type": "number",
          "description": "The coverage that the method claims, for example 0.95. Each cell has a one-sided exact binomial test of it."
        },
        "alpha": {
          "type": "number",
          "description": "The level of the Holm family of the cell tests, for example 0.05."
        },
        "pooledLow": {
          "type": "number",
          "description": "The smallest Wilson lower end of the pooled coverage, for example 0.94."
        },
        "z": {
          "type": "number",
          "description": "The z of the Wilson interval. The default is `Z95`."
        }
      },
      "required": [
        "level",
        "alpha",
        "pooledLow"
      ]
    },
    "CoverageCell": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The name of the cell, for example `\"skewed 120/108\"`. The result names the rejected cells with it."
        },
        "sample": {
          "type": "number",
          "description": "The sample size `m` of the cell, a whole number of 1 or more."
        },
        "hits": {
          "type": "number",
          "description": "The count of samples whose interval holds the true value, a whole number from 0 to `draws`."
        },
        "draws": {
          "type": "number",
          "description": "The count of samples of the cell, a whole number of 1 or more."
        }
      },
      "required": [
        "name",
        "sample",
        "hits",
        "draws"
      ]
    },
    "CoverageMinSample": {
      "type": "object",
      "properties": {
        "minSample": {
          "type": "number",
          "description": "The smallest sample size `m` of the cells such that each size of `m` or more passes the bar. It is infinite when the largest size fails."
        },
        "blocking": {
          "type": "number",
          "description": "The largest sample size that fails the bar. It blocks each smaller size. The result has no `blocking` when each size passes."
        },
        "steps": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/CoverageStep"
          },
          "description": "One step for each sample size of the cells, from the smallest to the largest."
        }
      },
      "required": [
        "minSample",
        "steps"
      ]
    },
    "CoverageReason": {
      "enum": [
        "cell-rejected",
        "cell-rejected-and-pooled-low",
        "pooled-low",
        "qualifies"
      ]
    },
    "CoverageStep": {
      "type": "object",
      "properties": {
        "sample": {
          "type": "number",
          "description": "The sample size `m` of the step."
        },
        "cells": {
          "type": "number",
          "description": "The count of cells with a sample of `m` or more."
        },
        "rejected": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names of the cells that reject the coverage `level`, after the Holm correction."
        },
        "smallestAdjusted": {
          "type": "number",
          "description": "The smallest Holm-adjusted p of the cells of the step."
        },
        "hits": {
          "type": "number",
          "description": "The sum of the hits of the cells of the step."
        },
        "draws": {
          "type": "number",
          "description": "The sum of the draws of the cells of the step."
        },
        "pooled": {
          "$ref": "#/$defs/Proportion",
          "description": "The Wilson interval of the pooled coverage `hits / draws`."
        },
        "qualifies": {
          "type": "boolean",
          "description": "The sample size `m` passes the two tests of the bar."
        },
        "reason": {
          "$ref": "#/$defs/CoverageReason"
        }
      },
      "required": [
        "sample",
        "cells",
        "rejected",
        "smallestAdjusted",
        "hits",
        "draws",
        "pooled",
        "qualifies",
        "reason"
      ]
    },
    "DispersionOptions": {
      "type": "object",
      "properties": {
        "exposures": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The exposure of each cell, each a finite number of more than 0, for example the days of each year. The default is 1 for each cell."
        },
        "draws": {
          "type": "number",
          "description": "The number of draws of the multinomial law, a whole number from 1. The default is 10000."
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
        "maxWork": {
          "type": "number",
          "description": "The most uniform draws: `draws` times the total, a whole number of 1 or more. The default is `DISPERSION_MAX_WORK`."
        },
        "method": {
          "enum": [
            "auto",
            "draws",
            "exact"
          ],
          "description": "The method of the p value. The default is `draws`. Since 0.2.26. - `draws`: the seeded draws of the multinomial law. - `exact`: the sum of the chances over the partitions of the total. It needs equal exposures and `maxPartitions` partitions or fewer. Otherwise it throws a `RangeError`. - `auto`: `exact` when it can, and `draws` otherwise."
        },
        "maxPartitions": {
          "type": "number",
          "description": "The most partitions of the total for the method `exact` or `auto`, a whole number of 1 or more. The default is `DISPERSION_MAX_PARTITIONS`. Since 0.2.26."
        }
      }
    },
    "DispersionTest": {
      "type": "object",
      "properties": {
        "statistic": {
          "type": "number",
          "description": "The Pearson statistic of the counts."
        },
        "p": {
          "type": "number",
          "description": "The p value of one rate, from more than 0 to 1."
        },
        "hits": {
          "type": "number",
          "description": "The count of the draws with a statistic at or above the statistic of the counts."
        },
        "draws": {
          "type": "number",
          "description": "The number of draws. It is 0 when the test needs no draw: a total of 0, one cell, or an exact p."
        },
        "seed": {
          "type": "number",
          "description": "The seed of the draws, as a 32-bit number."
        },
        "total": {
          "type": "number",
          "description": "The sum of the counts."
        },
        "exact": {
          "type": "boolean",
          "description": "This field is true when the p value is exact: no draws were used. Since 0.2.26."
        }
      },
      "required": [
        "statistic",
        "p",
        "hits",
        "draws",
        "seed",
        "total",
        "exact"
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
    "EloOptions": {
      "type": "object",
      "properties": {
        "k": {
          "type": "number",
          "description": "The largest change of a rating after one result (the K factor). The default is 32."
        },
        "center": {
          "type": "number",
          "description": "The rating of the log-strength 0. The default is 1500. Elo uses only differences, so it does not read it."
        },
        "scale": {
          "type": "number",
          "description": "The number of points that gives odds of `base` to 1. The default is 400."
        },
        "base": {
          "type": "number",
          "description": "The base of the odds. The default is 10."
        }
      }
    },
    "EloReplayOptions": {
      "type": "object",
      "properties": {
        "start": {
          "type": "number",
          "description": "The rating of each item before its first pick. The default is 1500."
        },
        "k": {
          "type": "number",
          "description": "The largest change of a rating after one result (the K factor). The default is 32."
        },
        "center": {
          "type": "number",
          "description": "The rating of the log-strength 0. The default is 1500. Elo uses only differences, so it does not read it."
        },
        "scale": {
          "type": "number",
          "description": "The number of points that gives odds of `base` to 1. The default is 400."
        },
        "base": {
          "type": "number",
          "description": "The base of the odds. The default is 10."
        }
      }
    },
    "EloUpdate": {
      "type": "object",
      "properties": {
        "a": {
          "type": "number",
          "description": "The new rating of the first item."
        },
        "b": {
          "type": "number",
          "description": "The new rating of the second item."
        },
        "expected": {
          "type": "number",
          "description": "The expected score of the first item before the result."
        }
      },
      "required": [
        "a",
        "b",
        "expected"
      ]
    },
    "Err_SetsReliabilityOverBudget_N": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "err",
          "description": "The mark of a result with an error."
        },
        "error": {
          "$ref": "#/$defs/SetsReliabilityOverBudget_N",
          "description": "The error."
        }
      },
      "required": [
        "tag",
        "error"
      ]
    },
    "FitError": {
      "type": "object",
      "properties": {
        "mae": {
          "type": "number",
          "description": "The mean of the absolute residuals. With no finite residual, it is NaN."
        },
        "rmse": {
          "type": "number",
          "description": "The square root of the mean of the squared residuals. With no finite residual, it is NaN."
        },
        "n": {
          "type": "number",
          "description": "The number of finite residuals."
        },
        "missing": {
          "type": "number",
          "description": "The number of residuals that are not finite."
        }
      },
      "required": [
        "mae",
        "rmse",
        "n",
        "missing"
      ]
    },
    "FixedActions": {
      "type": "object",
      "properties": {
        "before": {
          "type": "number",
          "description": "The row of the loss table that the asker takes with no answer."
        },
        "after": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The row that the asker takes after the answer `x`, one for each answer."
        }
      },
      "required": [
        "before",
        "after"
      ]
    },
    "FoldRuleOptions": {
      "type": "object",
      "properties": {
        "minFolds": {
          "type": "number",
          "description": "The least count of folds. The default is `FOLD_RULE_MIN_FOLDS`. With fewer folds, the rule has no read."
        },
        "bar": {
          "type": "number",
          "description": "The least mean skill. The default is `FOLD_RULE_BAR`."
        }
      }
    },
    "FoldVerdict": {
      "type": "object",
      "properties": {
        "verdict": {
          "$ref": "#/$defs/FoldVerdictKind",
          "description": "The verdict: `pass`, `fail` or `no read`."
        },
        "folds": {
          "type": "number",
          "description": "The count of folds."
        },
        "beaten": {
          "type": "number",
          "description": "The count of folds where the model beats the mean: a skill above 0."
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
          "description": "The mean skill of the folds. It is `null` with no fold."
        },
        "chance": {
          "type": "number",
          "description": "The chance that a model with no skill beats the mean on each fold: 1/2 to the power of the folds. The sum of this value over many models gives the expected count of false passes. The value is an approximation, because the folds share training points."
        },
        "reasons": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The reason of each rule that does not hold. A pass has no reasons."
        }
      },
      "required": [
        "verdict",
        "folds",
        "beaten",
        "mean",
        "chance",
        "reasons"
      ]
    },
    "FoldVerdictKind": {
      "enum": [
        "fail",
        "no read",
        "pass"
      ]
    },
    "Forecast": {
      "type": "object",
      "properties": {
        "p": {
          "type": "number"
        },
        "hit": {
          "type": "boolean"
        }
      },
      "required": [
        "p",
        "hit"
      ]
    },
    "GammaRates": {
      "type": "object",
      "properties": {
        "shape": {
          "type": "number",
          "description": "The shape of the law, above 0."
        },
        "mean": {
          "type": "number",
          "description": "The mean of the rates."
        }
      },
      "required": [
        "shape",
        "mean"
      ]
    },
    "GammaRatesOptions": {
      "type": "object",
      "properties": {
        "low": {
          "type": "number",
          "description": "The lowest shape of the search. The default is 0.001."
        },
        "high": {
          "type": "number",
          "description": "The highest finite shape of the search. The default is 10000."
        }
      }
    },
    "GapReading": {
      "type": "object",
      "properties": {
        "gaps": {
          "type": "number",
          "description": "The count of the gaps: one less than the count of the times."
        },
        "least": {
          "type": "number",
          "description": "The shortest gap."
        },
        "under": {
          "type": "number",
          "description": "The count of the gaps that are shorter than the limit. A gap equal to the limit is not short."
        }
      },
      "required": [
        "gaps",
        "least",
        "under"
      ]
    },
    "Glicko2Game": {
      "type": "object",
      "properties": {
        "rating": {
          "type": "number",
          "description": "The rating of the opponent."
        },
        "rd": {
          "type": "number",
          "description": "The rating deviation of the opponent."
        },
        "score": {
          "type": "number",
          "description": "The score of the player: 1 for a win, 0.5 for a tie and 0 for a loss."
        }
      },
      "required": [
        "rating",
        "rd",
        "score"
      ]
    },
    "Glicko2Options": {
      "type": "object",
      "properties": {
        "tau": {
          "type": "number",
          "description": "The constraint on the change of the volatility over time (tau). The default is 0.5. Glickman uses 0.3 to 1.2."
        },
        "tolerance": {
          "type": "number",
          "description": "The tolerance of the iteration for the new volatility (epsilon). The default is 0.000001, as in the paper."
        }
      }
    },
    "Glicko2Rating": {
      "type": "object",
      "properties": {
        "rating": {
          "type": "number",
          "description": "The rating, in rating points."
        },
        "rd": {
          "type": "number",
          "description": "The rating deviation, in rating points. It is above 0."
        },
        "volatility": {
          "type": "number",
          "description": "The volatility: the expected size of a change of the true strength in one rating period. It is above 0."
        }
      },
      "required": [
        "rating",
        "rd",
        "volatility"
      ]
    },
    "Glicko2ReplayOptions": {
      "type": "object",
      "properties": {
        "start": {
          "$ref": "#/$defs/Glicko2Rating",
          "description": "The rating of each item before its first pick. The default is the rating 1500, the RD 350 and the volatility 0.06."
        },
        "tau": {
          "type": "number",
          "description": "The constraint on the change of the volatility over time (tau). The default is 0.5. Glickman uses 0.3 to 1.2."
        },
        "tolerance": {
          "type": "number",
          "description": "The tolerance of the iteration for the new volatility (epsilon). The default is 0.000001, as in the paper."
        }
      }
    },
    "GreenwoodRead": {
      "type": "object",
      "properties": {
        "time": {
          "type": "number",
          "description": "The time of the read, a finite number of 0 or more."
        },
        "chance": {
          "type": "number",
          "description": "The chance `S(time)` of the curve, in the range 0 to 1."
        },
        "sum": {
          "type": "number",
          "description": "The Greenwood sum `V(time) = sum(events / (atRisk * (atRisk - events)))` over the steps to `time`. A step with no survivor adds no term."
        }
      },
      "required": [
        "time",
        "chance",
        "sum"
      ]
    },
    "GroupLaw": {
      "type": "object",
      "properties": {
        "units": {
          "type": "number",
          "description": "The count of the units of the group."
        },
        "count": {
          "type": "number",
          "description": "The sum of the counts of the units of the group."
        },
        "from": {
          "enum": [
            "group",
            "groups"
          ],
          "description": "`group` for a law of the fit of the group. `groups` for a group with no event: its mean is its pooled rate toward the law of the groups."
        },
        "shape": {
          "type": "number",
          "description": "The shape of the law, above 0."
        },
        "mean": {
          "type": "number",
          "description": "The mean of the rates."
        }
      },
      "required": [
        "units",
        "count",
        "from",
        "shape",
        "mean"
      ]
    },
    "GroupedRateUnit": {
      "type": "object",
      "properties": {
        "group": {
          "type": "string",
          "description": "The code of the group of the unit, for example the code of a state for a county."
        },
        "count": {
          "type": "number",
          "description": "The count of events, a whole number of 0 or more."
        },
        "exposure": {
          "type": "number",
          "description": "The exposure of the count, a finite number of more than 0."
        }
      },
      "required": [
        "group",
        "count",
        "exposure"
      ]
    },
    "Histogram": {
      "type": "object",
      "properties": {
        "relativeError": {
          "type": "number",
          "description": "The largest relative error of a quantile, from 0 to 1, with 0 and 1 not included."
        },
        "n": {
          "type": "number",
          "description": "The count of the values."
        },
        "sum": {
          "type": "number",
          "description": "The sum of the values, added in their order."
        },
        "min": {
          "type": "number",
          "description": "The smallest value, or `Infinity` for no value."
        },
        "max": {
          "type": "number",
          "description": "The largest value, or `-Infinity` for no value."
        },
        "zeros": {
          "type": "number",
          "description": "The count of the values that are 0."
        },
        "positive": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/HistogramBucket"
          },
          "description": "The buckets of the values above 0, by index in increasing order. Each count is 1 or more."
        },
        "negative": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/HistogramBucket"
          },
          "description": "The buckets of the values below 0, by the index of the magnitude in increasing order. Each count is 1 or more."
        }
      },
      "required": [
        "relativeError",
        "n",
        "sum",
        "min",
        "max",
        "zeros",
        "positive",
        "negative"
      ]
    },
    "HistogramBucket": {
      "type": "object",
      "properties": {
        "index": {
          "type": "number"
        },
        "count": {
          "type": "number"
        }
      },
      "required": [
        "index",
        "count"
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
    "Kappa": {
      "type": "object",
      "properties": {
        "n": {
          "type": "number",
          "description": "The number of items."
        },
        "observed": {
          "type": "number",
          "description": "The part of the items where the two raters give the same category."
        },
        "chance": {
          "type": "number",
          "description": "The part of agreement that two independent raters with the same frequencies of categories give."
        },
        "kappa": {
          "type": "number",
          "description": "Cohen's kappa: `(observed − chance) / (1 − chance)`. It is `undefined` when `chance` is 1."
        }
      },
      "required": [
        "n",
        "observed",
        "chance"
      ]
    },
    "KsCriticalOptions": {
      "type": "object",
      "properties": {
        "fitted": {
          "type": "boolean",
          "description": "True when the mean and the SD of the law come from the same values as the distance. For a log-normal law, they are the mean and the SD of the logs. The default is false: the law is known before the values."
        }
      }
    },
    "LeastSquaresFit": {
      "type": "object",
      "properties": {
        "coefficients": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The coefficients. With an intercept, coefficient 0 is the intercept and coefficient `j + 1` is predictor `j`."
        },
        "residualSd": {
          "type": "number",
          "description": "The residual standard deviation: the square root of the residual sum of squares divided by `n - k`."
        },
        "r2": {
          "type": "number",
          "description": "The coefficient of determination: 1 minus the residual sum of squares divided by the total sum of squares. With an intercept, the total sum uses the distances from the mean of `y`. Without an intercept, it uses the values."
        },
        "n": {
          "type": "number",
          "description": "The number of rows."
        },
        "k": {
          "type": "number",
          "description": "The number of coefficients, with the intercept."
        }
      },
      "required": [
        "coefficients",
        "residualSd",
        "r2",
        "n",
        "k"
      ]
    },
    "LeastSquaresOptions": {
      "type": "object",
      "properties": {
        "intercept": {
          "type": "boolean",
          "description": "When true, the fit adds an intercept as coefficient 0. The default is true."
        }
      }
    },
    "LeastSquaresReplicates": {
      "type": "object",
      "properties": {
        "estimate": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The coefficients of the fit of all the rows."
        },
        "replicates": {
          "type": "array",
          "items": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "description": "The coefficients of each run with a design of full rank, in the order of the runs."
        },
        "runs": {
          "type": "number",
          "description": "The number of runs, with the runs that do not count."
        },
        "seed": {
          "type": "number",
          "description": "The seed of the draws, as a number."
        }
      },
      "required": [
        "estimate",
        "replicates",
        "runs",
        "seed"
      ]
    },
    "LinearHistogram": {
      "type": "object",
      "properties": {
        "lo": {
          "type": "number",
          "description": "The low end of the range."
        },
        "hi": {
          "type": "number",
          "description": "The high end of the range."
        },
        "width": {
          "type": "number",
          "description": "The width of each part: `(hi - lo) / bins`."
        },
        "counts": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The count of the values in each part, from the part at `lo`."
        },
        "below": {
          "type": "number",
          "description": "The count of the values below `lo` that are not in `counts`. With `clamp`, it is 0."
        },
        "above": {
          "type": "number",
          "description": "The count of the values above `hi` that are not in `counts`. With `clamp`, it is 0."
        },
        "n": {
          "type": "number",
          "description": "The count of all the values."
        }
      },
      "required": [
        "lo",
        "hi",
        "width",
        "counts",
        "below",
        "above",
        "n"
      ]
    },
    "LinearHistogramOptions": {
      "type": "object",
      "properties": {
        "lo": {
          "type": "number",
          "description": "The start of the range. It is a finite number."
        },
        "hi": {
          "type": "number",
          "description": "The end of the range. It is a finite number above `lo`."
        },
        "bins": {
          "type": "number",
          "description": "The count of the parts. It is a whole number of 1 or more."
        },
        "clamp": {
          "type": "boolean",
          "description": "With true, a value below `lo` counts in the first part, and a value above `hi` counts in the last part. The default is false."
        }
      },
      "required": [
        "lo",
        "hi",
        "bins"
      ]
    },
    "LogNormalLaw": {
      "type": "object",
      "properties": {
        "meanLog": {
          "type": "number",
          "description": "The mean of the logs of the values."
        },
        "sdLog": {
          "type": "number",
          "description": "The standard deviation of the logs of the values."
        },
        "n": {
          "type": "number",
          "description": "The number of values of the fit."
        }
      },
      "required": [
        "meanLog",
        "sdLog",
        "n"
      ]
    },
    "Loss": {
      "anyOf": [
        {
          "const": "log"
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
      ]
    },
    "MeanInterval": {
      "type": "object",
      "properties": {
        "mean": {
          "type": "number",
          "description": "The mean of the values."
        },
        "half": {
          "type": "number",
          "description": "The half width: `t * sd / sqrt(n)`."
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
          "description": "The two-sided level of the interval."
        },
        "df": {
          "type": "number",
          "description": "The degrees of freedom of the t law: the count of values minus 1."
        },
        "t": {
          "type": "number",
          "description": "The t quantile of the interval: `tQuantile((1 + level) / 2, df)`."
        }
      },
      "required": [
        "mean",
        "half",
        "low",
        "high",
        "level",
        "df",
        "t"
      ]
    },
    "MedianInterval": {
      "type": "object",
      "properties": {
        "low": {
          "type": "number",
          "description": "The low end of the interval."
        },
        "high": {
          "type": "number",
          "description": "The high end of the interval."
        },
        "rank": {
          "type": "number",
          "description": "The rank k of `low`, from 1. The interval is from x_(k) to x_(n + 1 - k) of the sorted values."
        },
        "coverage": {
          "type": "number",
          "description": "The chance that the interval holds the median of the population: 1 - 2 P(X <= k - 1), for X ~ Binomial(n, 1/2)."
        }
      },
      "required": [
        "low",
        "high",
        "rank",
        "coverage"
      ]
    },
    "MinimumTerm": {
      "type": "object",
      "properties": {
        "low": {
          "type": "number",
          "description": "The low end of the interval of the term, at the quantile (1 - level) / 2."
        },
        "high": {
          "type": "number",
          "description": "The high end of the interval of the term, at the quantile 1 - (1 - level) / 2."
        },
        "wideHigh": {
          "type": "number",
          "description": "The high end at the quantile 1 - (1 - level) / (2 k) for k terms, for example 1 - 0.05 / 4 for two terms at the level 0.95. Give the same seed and the option `ends`, so the draws are the draws of `low` and `high`. A constant term gives its value three times."
        }
      },
      "required": [
        "low",
        "high",
        "wideHigh"
      ]
    },
    "ModeOptions": {
      "type": "object",
      "properties": {
        "minShare": {
          "type": "number",
          "description": "The smallest share of the mass that makes a mode. The default is `0.1`. Half of the mass of the largest mode also makes a mode, so many equal modes each count."
        },
        "valleyRatio": {
          "type": "number",
          "description": "The valley between two peaks of the kernel is under this share of the lower peak. The default is `0.5`."
        }
      }
    },
    "ModifiedZ": {
      "type": "object",
      "properties": {
        "median": {
          "type": "number",
          "description": "The median of the sample."
        },
        "mad": {
          "type": "number",
          "description": "The median absolute deviation from the median."
        },
        "scores": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The score of each value, in the order of the values."
        },
        "outliers": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The indices of the outliers, in increasing order."
        }
      },
      "required": [
        "median",
        "mad",
        "scores",
        "outliers"
      ]
    },
    "ModifiedZOptions": {
      "type": "object",
      "properties": {
        "cut": {
          "type": "number",
          "description": "The cut of the absolute score. The default is `MODIFIED_Z_CUT`, 3.5."
        },
        "side": {
          "enum": [
            "both",
            "high",
            "low"
          ],
          "description": "The side of an outlier. The default is `both`."
        }
      }
    },
    "NoiseOptions": {
      "type": "object",
      "properties": {
        "k": {
          "type": "number",
          "description": "The number of standard deviations. The default is 2."
        },
        "minimum": {
          "type": "number",
          "description": "The fewest values (seeds or folds) that give a floor. The default is 5, the 5-seed rule."
        },
        "margin": {
          "type": "number",
          "description": "The margin of practical effect, in the units of the values. A difference that is real but smaller than the margin is too small to matter, so it is not a result. Give the reason of the margin from the problem of the user. The default is 0: no margin."
        }
      }
    },
    "NoiseState": {
      "enum": [
        "gain",
        "loss",
        "no-spread",
        "noise"
      ]
    },
    "NoiseVerdict": {
      "type": "object",
      "properties": {
        "n": {
          "type": "number",
          "description": "The number of values."
        },
        "mean": {
          "type": "number",
          "description": "The mean of the values."
        },
        "sd": {
          "type": "number",
          "description": "The sample standard deviation of the values."
        },
        "spread": {
          "type": "number",
          "description": "k times the standard deviation."
        },
        "margin": {
          "type": "number",
          "description": "The smallest difference that counts, from the options."
        },
        "threshold": {
          "type": "number",
          "description": "The larger of `spread` and `margin`. The absolute mean must be above it."
        },
        "state": {
          "$ref": "#/$defs/NoiseState",
          "description": "The verdict: a gain, a loss, noise, or values with no spread."
        }
      },
      "required": [
        "n",
        "mean",
        "sd",
        "spread",
        "margin",
        "threshold",
        "state"
      ]
    },
    "NormalMode": {
      "type": "object",
      "properties": {
        "share": {
          "type": "number",
          "description": "The share of the values in the mode, from 0 to 1."
        },
        "mean": {
          "type": "number",
          "description": "The mean of the mode."
        },
        "sd": {
          "type": "number",
          "description": "The standard deviation of the mode."
        }
      },
      "required": [
        "share",
        "mean",
        "sd"
      ]
    },
    "Ok_SetsReliability_N": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok",
          "description": "The mark of a result with a value."
        },
        "value": {
          "$ref": "#/$defs/SetsReliability_N",
          "description": "The value."
        }
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "OptionFloorOptions": {
      "type": "object",
      "properties": {
        "sigma": {
          "type": "number",
          "description": "The standard deviation of one value about the mean of its option. All options have the same value."
        },
        "delta": {
          "type": "number",
          "description": "The smallest difference between the means of two options that the comparison finds."
        },
        "tests": {
          "type": "number",
          "description": "The count of tests in the family. The level of each test is `alpha / tests`."
        },
        "alpha": {
          "type": "number",
          "description": "The two-sided level of the family. The default is 0.05."
        },
        "power": {
          "type": "number",
          "description": "The share of comparisons that find a difference of `delta`. The default is 0.8."
        }
      },
      "required": [
        "sigma",
        "delta",
        "tests"
      ]
    },
    "OrdinalDimension": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "ordinal"
        },
        "levels": {
          "anyOf": [
            {
              "type": "array",
              "items": {
                "type": "number"
              }
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          ]
        },
        "log": {
          "type": "boolean",
          "description": "When true, a model uses the base-10 logarithm of the level. The levels are numbers above 0."
        },
        "id": {
          "type": "string",
          "description": "The key of the dimension in the values of a point."
        },
        "label": {
          "type": "string",
          "description": "The name that a view shows."
        },
        "unit": {
          "type": "string",
          "description": "The unit. An empty string means that the dimension has no unit."
        },
        "when": {
          "$ref": "#/$defs/ResponseWhen",
          "description": "With this field, a point has a value only at the stated levels of the parent. Each other point has `null`."
        }
      },
      "required": [
        "kind",
        "levels",
        "id",
        "label",
        "unit"
      ]
    },
    "PairChoice": {
      "type": "object",
      "properties": {
        "a": {
          "type": "string"
        },
        "b": {
          "type": "string"
        },
        "information": {
          "type": "number",
          "description": "The information of the pair."
        }
      },
      "required": [
        "a",
        "b",
        "information"
      ]
    },
    "PairChoiceOptions_T": {
      "type": "object",
      "properties": {
        "seed": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "number"
            }
          ],
          "description": "The seed of the draws."
        },
        "recent": {
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "string"
              },
              {
                "type": "string"
              }
            ],
            "minItems": 2,
            "maxItems": 2
          },
          "description": "The pairs of the last duels, by key, in each order. The choice takes a recent pair only when there is no other pair."
        },
        "candidates": {
          "type": "number",
          "description": "The number of second items to examine for the first item. It is a whole number of 1 or more. The default is 24."
        },
        "information": {
          "type": "object",
          "description": "This function gives the information of a pick between two items, or `undefined` when the pair is not permitted. The value is a finite number. The default is `pairInformation` with the default scale, and it permits each pair. One call of a pure procedure, as data, for the function (a: T, b: T) => number | undefined. It reads each parameter as {\"$ref\": \"<name>\"}: a, b.",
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
                "$ref": "#/$defs/RatedItem"
              },
              {
                "$ref": "#/$defs/RatedItem"
              }
            ],
            "output": {
              "type": "number"
            },
            "undefinedForNull": true
          }
        }
      },
      "required": [
        "seed"
      ]
    },
    "PairComparison": {
      "type": "object",
      "properties": {
        "a": {
          "type": "number"
        },
        "b": {
          "type": "number"
        },
        "outcome": {
          "$ref": "#/$defs/PairOutcome"
        },
        "weight": {
          "type": "number",
          "description": "The weight of the comparison. The default is 1. A weight of 2 counts as two equal comparisons."
        }
      },
      "required": [
        "a",
        "b",
        "outcome"
      ]
    },
    "PairOutcome": {
      "enum": [
        "a",
        "b",
        "tie"
      ]
    },
    "PairProbabilities": {
      "type": "object",
      "properties": {
        "a": {
          "type": "number",
          "description": "The probability that the first item wins."
        },
        "b": {
          "type": "number",
          "description": "The probability that the second item wins."
        },
        "tie": {
          "type": "number",
          "description": "The probability of a tie. It is 0 when the tie parameter is 0."
        }
      },
      "required": [
        "a",
        "b",
        "tie"
      ]
    },
    "ParsedResponseRecord": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": false
            },
            "faults": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/ResponseFault"
              }
            }
          },
          "required": [
            "ok",
            "faults"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            },
            "record": {
              "$ref": "#/$defs/ResponseRecord"
            }
          },
          "required": [
            "ok",
            "record"
          ]
        }
      ]
    },
    "PermutationOptions": {
      "type": "object",
      "properties": {
        "runs": {
          "type": "number",
          "description": "The number of random sign flips. The default is 10 000."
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
          "description": "The statistic of the differences. The default is the mean. One call of a pure procedure, as data, for the function (differences: readonly number[]) => number. It reads each parameter as {\"$ref\": \"<name>\"}: differences.",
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
              "differences"
            ],
            "inputs": [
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
    "PermutationResult": {
      "type": "object",
      "properties": {
        "observed": {
          "type": "number",
          "description": "The statistic of the observed differences `candidate[i] - baseline[i]`."
        },
        "p": {
          "type": "number",
          "description": "The two-sided p: (1 + the flips with a statistic as far from 0 or farther) / (1 + runs)."
        },
        "runs": {
          "type": "number",
          "description": "The number of sign flips or shuffles."
        }
      },
      "required": [
        "observed",
        "p",
        "runs"
      ]
    },
    "PolyaUnit": {
      "type": "object",
      "properties": {
        "observations": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "base": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          }
        }
      },
      "required": [
        "observations",
        "base"
      ]
    },
    "PredictionInterval": {
      "type": "object",
      "properties": {
        "low": {
          "type": "number",
          "description": "The low end of the interval."
        },
        "high": {
          "type": "number",
          "description": "The high end of the interval."
        },
        "rank": {
          "type": "number",
          "description": "The rank of `low`, from 1. The rank of `high` is n + 1 - rank."
        },
        "coverage": {
          "type": "number",
          "description": "The chance that the interval holds one new value: (n + 1 - 2 rank) / (n + 1)."
        }
      },
      "required": [
        "low",
        "high",
        "rank",
        "coverage"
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
    "QuantileInterval": {
      "type": "object",
      "properties": {
        "low": {
          "type": "number",
          "description": "The value x_(lowRank), or `-Infinity` when the sample has no rank for a lower bound."
        },
        "high": {
          "type": "number",
          "description": "The value x_(highRank), or `Infinity` when the sample has no rank for an upper bound."
        },
        "lowRank": {
          "type": "number",
          "description": "The rank of `low`, from 1, or 0 when `low` is `-Infinity`."
        },
        "highRank": {
          "type": "number",
          "description": "The rank of `high`, from 1, or n + 1 when `high` is `Infinity`."
        },
        "coverage": {
          "type": "number",
          "description": "The chance that the interval holds the quantile of the population."
        }
      },
      "required": [
        "low",
        "high",
        "lowRank",
        "highRank",
        "coverage"
      ]
    },
    "QuantileOptions": {
      "type": "object",
      "properties": {
        "nan": {
          "enum": [
            "omit",
            "propagate",
            "raise"
          ],
          "description": "This policy tells what a NaN in the list does. The default is `\"raise\"`."
        }
      }
    },
    "QuantileSummary": {
      "type": "object",
      "properties": {
        "min": {
          "type": "number",
          "description": "The smallest value."
        },
        "p25": {
          "type": "number",
          "description": "The 0.25 quantile."
        },
        "median": {
          "type": "number",
          "description": "The 0.5 quantile."
        },
        "p75": {
          "type": "number",
          "description": "The 0.75 quantile."
        },
        "p90": {
          "type": "number",
          "description": "The 0.9 quantile."
        },
        "max": {
          "type": "number",
          "description": "The largest value."
        }
      },
      "required": [
        "min",
        "p25",
        "median",
        "p75",
        "p90",
        "max"
      ]
    },
    "Question": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The id of the question."
        },
        "likelihood": {
          "type": "array",
          "items": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "description": "The probability `likelihood[h][x]` of the answer `x` when the variable has the value `h`."
        },
        "cost": {
          "type": "number",
          "description": "The cost of the question, for example its time in seconds. When two values are equal, the lower cost comes first. The default is 0."
        },
        "fixed": {
          "$ref": "#/$defs/FixedActions",
          "description": "With fixed actions, the value of the question is `fixedAnswerValue`. With no fixed actions, the value is `answerValue`."
        }
      },
      "required": [
        "id",
        "likelihood"
      ]
    },
    "QuestionValue": {
      "type": "object",
      "properties": {
        "question": {
          "$ref": "#/$defs/Question"
        },
        "value": {
          "type": "number",
          "description": "The expected value of the answer, in the unit of the loss."
        }
      },
      "required": [
        "question",
        "value"
      ]
    },
    "Ratchet": {
      "type": "object",
      "properties": {
        "n": {
          "type": "number",
          "description": "The count of readings"
        },
        "state": {
          "$ref": "#/$defs/RatchetState",
          "description": "The verdict on the newest readings."
        },
        "value": {
          "type": "number",
          "description": "The median of the `recent` newest readings, or of each reading when the record has fewer"
        },
        "level": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The level, or null when the state is \"too-few\""
        },
        "noise": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The robust standard deviation of one reading, from each reading of the record, or null when the state is \"too-few\""
        },
        "band": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The larger of `k * noise` and the margin, or null when the state is \"too-few\""
        },
        "limit": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The level minus the band when higher is better, or plus the band when lower is better. A value past it is a loss."
        },
        "steps": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RatchetStep"
          },
          "description": "The first level and each move of the level, from the oldest"
        }
      },
      "required": [
        "n",
        "state",
        "value",
        "level",
        "noise",
        "band",
        "limit",
        "steps"
      ]
    },
    "RatchetOptions": {
      "type": "object",
      "properties": {
        "better": {
          "enum": [
            "higher",
            "lower"
          ],
          "description": "\"higher\" (the default): a larger value is a gain. \"lower\": a smaller value is a gain, as for a time or a share of errors."
        },
        "window": {
          "type": "number",
          "description": "The count of readings in a row whose median can set the level. It is a whole number of 3 or more. The default is 5."
        },
        "recent": {
          "type": "number",
          "description": "The count of the newest readings whose median is the value of the verdict, from 1 to `window`. The default is 1."
        },
        "k": {
          "type": "number",
          "description": "The count of noise standard deviations in the band. It is a finite number above 0. The default is 3."
        },
        "margin": {
          "type": "number",
          "description": "The margin of practical effect, in the units of the readings. The band is not narrower than the margin. Give the reason of the margin from the problem of the user. The default is 0: no margin."
        }
      }
    },
    "RatchetState": {
      "enum": [
        "gain",
        "hold",
        "loss",
        "too-few"
      ]
    },
    "RatchetStep": {
      "type": "object",
      "properties": {
        "at": {
          "type": "number",
          "description": "The index of the newest reading of the window that set the level"
        },
        "level": {
          "type": "number",
          "description": "The level from that reading."
        },
        "band": {
          "type": "number",
          "description": "The band at that reading"
        }
      },
      "required": [
        "at",
        "level",
        "band"
      ]
    },
    "RateInterval": {
      "type": "object",
      "properties": {
        "low": {
          "type": "number",
          "description": "The low end of the interval."
        },
        "high": {
          "type": "number",
          "description": "The high end of the interval."
        }
      },
      "required": [
        "low",
        "high"
      ]
    },
    "RateUnit": {
      "type": "object",
      "properties": {
        "count": {
          "type": "number",
          "description": "The count of events, a whole number of 0 or more."
        },
        "exposure": {
          "type": "number",
          "description": "The exposure of the count, a finite number of more than 0."
        }
      },
      "required": [
        "count",
        "exposure"
      ]
    },
    "RatedItem": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The key of the item. Each key occurs one time in a pool. A second item with the same key does not count."
        },
        "rating": {
          "type": "number",
          "description": "The rating, on the Elo scale of the options."
        },
        "se": {
          "type": "number",
          "description": "The standard error of the rating, in rating points, or `undefined` when the model gives none."
        },
        "picks": {
          "type": "number",
          "description": "The number of picks of the item."
        }
      },
      "required": [
        "id",
        "rating",
        "picks"
      ]
    },
    "RatingFit": {
      "type": "object",
      "properties": {
        "strengths": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The log-strength of each item. `strengthToRating` gives the rating."
        },
        "se": {
          "type": "array",
          "items": {
            "anyOf": [
              {
                "type": "number"
              },
              {
                "type": "null",
                "x-procedures-codec": "undefined"
              }
            ]
          },
          "description": "The standard error of each log-strength. Elo has no standard error, so each value is `undefined`. For Glicko-2, it is the RD as a log-strength."
        },
        "tie": {
          "type": "number",
          "description": "The Davidson tie parameter of the Bradley-Terry fit, or 0 for the other models."
        }
      },
      "required": [
        "strengths",
        "se",
        "tie"
      ]
    },
    "RatingFitOptions": {
      "type": "object",
      "properties": {
        "bradleyTerry": {
          "$ref": "#/$defs/BradleyTerryOptions",
          "description": "The options of the Bradley-Terry fit. They go to `bradleyTerry` and to `bradleyTerrySparse`."
        },
        "denseLimit": {
          "type": "number",
          "description": "The largest number of items for the dense fit `bradleyTerry`. A larger log uses `bradleyTerrySparse`. The default is 200."
        },
        "elo": {
          "$ref": "#/$defs/EloReplayOptions",
          "description": "The options of the Elo replay. Its scale also converts the ratings to log-strengths."
        },
        "glicko2": {
          "$ref": "#/$defs/Glicko2ReplayOptions",
          "description": "The options of the Glicko-2 replay."
        }
      }
    },
    "RatingModel": {
      "enum": [
        "bradley-terry",
        "elo",
        "glicko2"
      ]
    },
    "RatingModelChoice": {
      "type": "object",
      "properties": {
        "model": {
          "$ref": "#/$defs/RatingModel",
          "description": "The model with the lowest log-loss, or `\"bradley-terry\"` when the log has too few picks for a test."
        },
        "scores": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RatingModelScore"
          },
          "description": "The score of each model, from the best to the worst. It is empty when the log has too few picks for a test."
        },
        "trained": {
          "type": "number",
          "description": "The number of picks that the models learn from."
        },
        "tested": {
          "type": "number",
          "description": "The number of held-out picks."
        }
      },
      "required": [
        "model",
        "scores",
        "trained",
        "tested"
      ]
    },
    "RatingModelOptions": {
      "type": "object",
      "properties": {
        "holdout": {
          "type": "number",
          "description": "The part of the picks, at the end of the log, that the test uses. It is above 0 and below 1. The default is 0.2."
        },
        "minimum": {
          "type": "number",
          "description": "The fewest picks for a test. With fewer picks, the choice is `\"bradley-terry\"`. The default is 30."
        },
        "models": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RatingModel"
          },
          "description": "The models to compare. The default is all three, in the order `\"bradley-terry\"`, `\"elo\"` and `\"glicko2\"`."
        },
        "bradleyTerry": {
          "$ref": "#/$defs/BradleyTerryOptions",
          "description": "The options of the Bradley-Terry fit. They go to `bradleyTerry` and to `bradleyTerrySparse`."
        },
        "denseLimit": {
          "type": "number",
          "description": "The largest number of items for the dense fit `bradleyTerry`. A larger log uses `bradleyTerrySparse`. The default is 200."
        },
        "elo": {
          "$ref": "#/$defs/EloReplayOptions",
          "description": "The options of the Elo replay. Its scale also converts the ratings to log-strengths."
        },
        "glicko2": {
          "$ref": "#/$defs/Glicko2ReplayOptions",
          "description": "The options of the Glicko-2 replay."
        }
      }
    },
    "RatingModelScore": {
      "type": "object",
      "properties": {
        "model": {
          "$ref": "#/$defs/RatingModel"
        },
        "logLoss": {
          "type": "number",
          "description": "The mean of `-ln(p)` over the held-out picks, with `p` the forecast of the outcome of the pick. Lower is better."
        }
      },
      "required": [
        "model",
        "logLoss"
      ]
    },
    "RatingScale": {
      "type": "object",
      "properties": {
        "center": {
          "type": "number",
          "description": "The rating of the log-strength 0. The default is 1500. Elo uses only differences, so it does not read it."
        },
        "scale": {
          "type": "number",
          "description": "The number of points that gives odds of `base` to 1. The default is 400."
        },
        "base": {
          "type": "number",
          "description": "The base of the odds. The default is 10."
        }
      }
    },
    "RecallStratum": {
      "type": "object",
      "properties": {
        "population": {
          "type": "number",
          "description": "The count of the items of the stratum in the population."
        },
        "sample": {
          "type": "number",
          "description": "The count of the labeled items of the stratum. It is 1 or more, and not more than `population`."
        },
        "found": {
          "type": "number",
          "description": "The count of the labeled items that are positive and that the detector found."
        },
        "missed": {
          "type": "number",
          "description": "The count of the labeled items that are positive and that the detector missed."
        }
      },
      "required": [
        "population",
        "sample"
      ]
    },
    "ReliabilityBin": {
      "type": "object",
      "properties": {
        "low": {
          "type": "number",
          "description": "The lower end of the bin. A p equal to `low` is in the bin."
        },
        "high": {
          "type": "number",
          "description": "The upper end of the bin. Only the last bin holds a p equal to `high`."
        },
        "n": {
          "type": "number",
          "description": "The count of predictions in the bin."
        },
        "stated": {
          "type": "number",
          "description": "The mean stated p of the predictions in the bin."
        },
        "hits": {
          "type": "number"
        },
        "rate": {
          "type": "number",
          "description": "hits / n. A calibrated bin has a rate near `stated`."
        },
        "interval": {
          "$ref": "#/$defs/Proportion",
          "description": "The Wilson interval of the rate. A bin is overconfident when `stated` is above it."
        }
      },
      "required": [
        "low",
        "high",
        "n",
        "stated",
        "hits",
        "rate",
        "interval"
      ]
    },
    "ReliabilityOptions": {
      "type": "object",
      "properties": {
        "bins": {
          "type": "number",
          "description": "The number of bins of equal width from 0 to 1. It is a whole number of 1 or more. The default is 10."
        }
      }
    },
    "ReliabilityTestOptions": {
      "type": "object",
      "properties": {
        "minCount": {
          "type": "number",
          "description": "The least count of predictions of a bin with a test. A bin with fewer predictions gets no test. The default is 30."
        },
        "level": {
          "type": "number",
          "description": "The level of the family of the tests, more than 0 and less than 1. The default is 0.05."
        },
        "bins": {
          "type": "number",
          "description": "The number of bins of equal width from 0 to 1. It is a whole number of 1 or more. The default is 10."
        }
      }
    },
    "ResponseAbsentPoint": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The id of the point."
        },
        "at": {
          "$ref": "#/$defs/ResponseValue",
          "description": "The value of the varied dimension."
        },
        "reason": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "The id of the declared reason. The value `null` means that the point states no reason."
        },
        "group": {
          "type": "string"
        }
      },
      "required": [
        "id",
        "at",
        "reason"
      ]
    },
    "ResponseBand": {
      "type": "object",
      "properties": {
        "value": {
          "type": "number",
          "description": "The fitted value."
        },
        "low": {
          "type": "number",
          "description": "The low end of the band."
        },
        "high": {
          "type": "number",
          "description": "The high end of the band."
        },
        "nearest": {
          "type": "number",
          "description": "The distance from this place to the nearest measured point with a value of the measure, from 0 to 1. The value 0 means that a point was measured here. A number or rank dimension counts as its share of the axis. A different categorical level counts 1, and an absent value against a present value counts 1. The distance is the largest count over the dimensions."
        },
        "clipped": {
          "const": true,
          "description": "This field is true when the measure has a `range` and the view moved `value`, `low` or `high` into it."
        }
      },
      "required": [
        "value",
        "low",
        "high",
        "nearest"
      ]
    },
    "ResponseCurvePoint": {
      "type": "object",
      "properties": {
        "at": {
          "$ref": "#/$defs/ResponseValue",
          "description": "The value of the varied dimension."
        },
        "value": {
          "type": "number",
          "description": "The fitted value."
        },
        "low": {
          "type": "number",
          "description": "The low end of the band."
        },
        "high": {
          "type": "number",
          "description": "The high end of the band."
        },
        "nearest": {
          "type": "number",
          "description": "The distance from this place to the nearest measured point with a value of the measure, from 0 to 1. The value 0 means that a point was measured here. A number or rank dimension counts as its share of the axis. A different categorical level counts 1, and an absent value against a present value counts 1. The distance is the largest count over the dimensions."
        },
        "clipped": {
          "const": true,
          "description": "This field is true when the measure has a `range` and the view moved `value`, `low` or `high` into it."
        }
      },
      "required": [
        "at",
        "value",
        "low",
        "high",
        "nearest"
      ]
    },
    "ResponseData": {
      "type": "object",
      "properties": {
        "schema": {
          "const": "response-records/1",
          "description": "The name and the version of the format."
        },
        "name": {
          "type": "string",
          "description": "The name of the record."
        },
        "dimensions": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseDimension"
          },
          "description": "The dimensions that the points vary."
        },
        "measures": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseMeasure"
          },
          "description": "The measures that the points have."
        },
        "reasons": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseReason"
          },
          "description": "The reasons that a measure of a point can be absent. Each id in the field `absent` of a point is in this list."
        },
        "points": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponsePoint"
          },
          "description": "The measured points."
        }
      },
      "required": [
        "schema",
        "name",
        "dimensions",
        "measures",
        "points"
      ]
    },
    "ResponseDimension": {
      "anyOf": [
        {
          "$ref": "#/$defs/CategoricalDimension"
        },
        {
          "$ref": "#/$defs/ContinuousDimension"
        },
        {
          "$ref": "#/$defs/OrdinalDimension"
        }
      ]
    },
    "ResponseFactor": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "dimension": {
              "type": "string"
            },
            "level": {
              "$ref": "#/$defs/ResponseValue"
            }
          },
          "required": [
            "dimension",
            "level"
          ]
        },
        {
          "type": "object",
          "properties": {
            "dimension": {
              "type": "string"
            },
            "power": {
              "type": "number"
            }
          },
          "required": [
            "dimension",
            "power"
          ]
        }
      ]
    },
    "ResponseFault": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string",
          "description": "The place of the fault, for example `points[3].values.size`. An empty string is the record itself."
        },
        "message": {
          "type": "string",
          "description": "What is wrong, and what the format needs."
        }
      },
      "required": [
        "path",
        "message"
      ]
    },
    "ResponseFitOptions": {
      "type": "object",
      "properties": {
        "folds": {
          "type": "number",
          "description": "The number of folds, 3 or more. With fewer groups, each group is one fold. The default is 5."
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
          "description": "The seed of the split. The default is 1."
        },
        "model": {
          "enum": [
            "auto",
            "ridge",
            "table"
          ],
          "description": "The kind of model. The default `auto` gives a table when each dimension is categorical, and a ridge fit otherwise."
        },
        "degree": {
          "type": "number",
          "description": "The largest total power of a term of a ridge fit, from 1 to 8. The default is 2."
        },
        "interactions": {
          "anyOf": [
            {
              "type": "boolean"
            },
            {
              "const": "seen"
            }
          ],
          "description": "When true, a ridge fit also has the products of two dimensions, up to `degree`. The default is true. The value false also removes the products of a conditional dimension with the levels of its parent. Thus this option is the way out of the limit `RESPONSE_MAX_TERMS`."
        },
        "terms": {
          "type": "array",
          "items": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ResponseFactor"
            }
          },
          "description": "The stated terms of a ridge fit, in place of `degree` and `interactions`."
        },
        "lambdas": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The penalties that a ridge fit chooses from, each above 0. The default is `RESPONSE_LAMBDAS`."
        },
        "log": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The ids of the measures to fit on a log scale."
        },
        "logFloor": {
          "type": "number",
          "description": "On a log scale, each smaller value takes this value. With no floor, a value of 0 or less is an error."
        },
        "outOfFold": {
          "type": "boolean",
          "description": "When true, each fold stores the prediction of each held-out point with a value. Then `heldOutErrorAt` gives the error of a chosen set of points. The default is false, and the record then has no field `predictions`."
        }
      }
    },
    "ResponseFold": {
      "type": "object",
      "properties": {
        "heldOut": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The ids of the held-out points."
        },
        "errors": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/ResponseFoldError"
          },
          "description": "The error of each measure. A measure with no held-out point or no training point has no entry."
        },
        "predictions": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "number"
            }
          },
          "description": "The prediction of each held-out point with a value, on the scale of the model. The keys are the id of the measure, then the id of the point. The model of this fold gave them. Only the option `outOfFold` of `fitResponse` writes this field."
        }
      },
      "required": [
        "heldOut",
        "errors"
      ]
    },
    "ResponseFoldError": {
      "type": "object",
      "properties": {
        "n": {
          "type": "number",
          "description": "The number of held-out points with a value of the measure."
        },
        "mae": {
          "type": "number",
          "description": "The mean absolute error."
        },
        "rmse": {
          "type": "number",
          "description": "The root mean square error."
        },
        "baselineMae": {
          "type": "number",
          "description": "The mean absolute error of the mean of the training points, used as the prediction."
        }
      },
      "required": [
        "n",
        "mae",
        "rmse",
        "baselineMae"
      ]
    },
    "ResponseHeldOutError": {
      "type": "object",
      "properties": {
        "n": {
          "type": "number",
          "description": "The number of held-out points."
        },
        "folds": {
          "type": "number",
          "description": "The number of folds with this measure."
        },
        "mae": {
          "type": "number",
          "description": "The mean absolute error of all the held-out points."
        },
        "rmse": {
          "type": "number",
          "description": "The root mean square error of all the held-out points."
        },
        "baselineMae": {
          "type": "number",
          "description": "The mean absolute error of the baseline."
        },
        "skill": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The value `1 - mae / baselineMae`. The value 0 is no better than the mean. A baseline of 0 gives `null`."
        }
      },
      "required": [
        "n",
        "folds",
        "mae",
        "rmse",
        "baselineMae",
        "skill"
      ]
    },
    "ResponseInputValue": {
      "anyOf": [
        {
          "type": "null"
        },
        {
          "type": "string"
        },
        {
          "type": "number"
        }
      ]
    },
    "ResponseMeasure": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The key of the measure in the measures of a point."
        },
        "label": {
          "type": "string"
        },
        "unit": {
          "type": "string",
          "description": "The unit. An empty string means that the measure has no unit."
        },
        "direction": {
          "enum": [
            "higher",
            "lower",
            "none"
          ],
          "description": "The better direction of the value. The value `none` means that no direction is better."
        },
        "range": {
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
          "description": "The low and the high end of the possible values, for example `[0, 1]` for a share. Each measured value is in this range. A view clips its fitted values to it, and a fit does not use it."
        }
      },
      "required": [
        "id",
        "label",
        "unit",
        "direction"
      ]
    },
    "ResponseModel": {
      "anyOf": [
        {
          "$ref": "#/$defs/RidgeResponseModel"
        },
        {
          "$ref": "#/$defs/TableResponseModel"
        }
      ]
    },
    "ResponsePoint": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "values": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/ResponseInputValue"
          },
          "description": "The value of each dimension."
        },
        "measures": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "anyOf": [
              {
                "type": "null"
              },
              {
                "type": "number"
              }
            ]
          },
          "description": "The value of each measure. The value `null` means that the run did not give the measure at this point."
        },
        "group": {
          "type": "string",
          "description": "The points of one group stay on one side of each split, for example the repeats of one seed."
        },
        "absent": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The reason of a measure with `null`: a map from the id of the measure to the id of a declared reason."
        }
      },
      "required": [
        "id",
        "values",
        "measures"
      ]
    },
    "ResponseReason": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The key of the reason in the field `absent` of a point."
        },
        "label": {
          "type": "string",
          "description": "The name that a view shows."
        }
      },
      "required": [
        "id",
        "label"
      ]
    },
    "ResponseRecord": {
      "type": "object",
      "properties": {
        "models": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseModel"
          },
          "description": "The fitted models, one for each measure."
        },
        "folds": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseFold"
          },
          "description": "The folds of the cross-validation, each with its held-out points and its errors."
        },
        "schema": {
          "const": "response-records/1",
          "description": "The name and the version of the format."
        },
        "name": {
          "type": "string",
          "description": "The name of the record."
        },
        "dimensions": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseDimension"
          },
          "description": "The dimensions that the points vary."
        },
        "measures": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseMeasure"
          },
          "description": "The measures that the points have."
        },
        "reasons": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseReason"
          },
          "description": "The reasons that a measure of a point can be absent. Each id in the field `absent` of a point is in this list."
        },
        "points": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponsePoint"
          },
          "description": "The measured points."
        }
      },
      "required": [
        "models",
        "folds",
        "schema",
        "name",
        "dimensions",
        "measures",
        "points"
      ]
    },
    "ResponseSlice": {
      "type": "object",
      "properties": {
        "measure": {
          "type": "string",
          "description": "The id of the measure."
        },
        "vary": {
          "type": "string",
          "description": "The id of the dimension that changes."
        },
        "held": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/ResponseInputValue"
          },
          "description": "The value of each other dimension."
        },
        "curve": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseCurvePoint"
          },
          "description": "The fitted places of the curve, in the order of the dimension."
        },
        "points": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseSlicePoint"
          },
          "description": "The measured points that match the held values."
        },
        "absent": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseAbsentPoint"
          },
          "description": "The points that match the held values and have no value of the measure, each with its reason."
        },
        "error": {
          "$ref": "#/$defs/ResponseHeldOutError",
          "description": "The held-out error of the model of the measure."
        },
        "clipped": {
          "type": "number",
          "description": "The number of places of `curve` with the field `clipped`."
        }
      },
      "required": [
        "measure",
        "vary",
        "held",
        "curve",
        "points",
        "absent",
        "error",
        "clipped"
      ]
    },
    "ResponseSliceOptions": {
      "type": "object",
      "properties": {
        "vary": {
          "type": "string",
          "description": "The id of the dimension of the curve."
        },
        "hold": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/ResponseInputValue"
          },
          "description": "The value of each held dimension. Each other dimension takes its usual value, as `sliceResponse` tells."
        },
        "steps": {
          "type": "number",
          "description": "The number of values on a continuous axis, 2 or more. The default is 33."
        },
        "tolerance": {
          "type": "number",
          "description": "The share of the range of a held number dimension in which a point matches. A log dimension uses the log scale. The default is 0: only an equal value matches."
        },
        "width": {
          "type": "number",
          "description": "The half width of the band, as a multiple of the held-out root mean square error. The default is 1."
        }
      },
      "required": [
        "vary"
      ]
    },
    "ResponseSlicePoint": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The id of the point."
        },
        "at": {
          "$ref": "#/$defs/ResponseValue",
          "description": "The value of the varied dimension."
        },
        "value": {
          "type": "number",
          "description": "The measured value."
        },
        "group": {
          "type": "string"
        }
      },
      "required": [
        "id",
        "at",
        "value"
      ]
    },
    "ResponseSurface": {
      "type": "object",
      "properties": {
        "measure": {
          "type": "string",
          "description": "The id of the measure."
        },
        "vary": {
          "type": "array",
          "prefixItems": [
            {
              "type": "string"
            },
            {
              "type": "string"
            }
          ],
          "minItems": 2,
          "maxItems": 2,
          "description": "The ids of the two dimensions that change: first the dimension of `x`, then the dimension of `y`."
        },
        "held": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/ResponseInputValue"
          },
          "description": "The value of each other dimension."
        },
        "x": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseValue"
          },
          "description": "The values of the first dimension."
        },
        "y": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseValue"
          },
          "description": "The values of the second dimension."
        },
        "cells": {
          "type": "array",
          "items": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ResponseBand"
            }
          },
          "description": "One row for each value of `y`. Each row has one cell for each value of `x`."
        },
        "points": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseSurfacePoint"
          },
          "description": "The measured points that match the held values."
        },
        "absent": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseSurfaceAbsentPoint"
          },
          "description": "The points that match the held values and have no value of the measure, each with its reason."
        },
        "error": {
          "$ref": "#/$defs/ResponseHeldOutError",
          "description": "The held-out error of the model of the measure."
        },
        "clipped": {
          "type": "number",
          "description": "The number of places of `cells` with the field `clipped`."
        }
      },
      "required": [
        "measure",
        "vary",
        "held",
        "x",
        "y",
        "cells",
        "points",
        "absent",
        "error",
        "clipped"
      ]
    },
    "ResponseSurfaceAbsentPoint": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "at": {
          "type": "array",
          "prefixItems": [
            {
              "$ref": "#/$defs/ResponseValue"
            },
            {
              "$ref": "#/$defs/ResponseValue"
            }
          ],
          "minItems": 2,
          "maxItems": 2,
          "description": "The values of the two varied dimensions."
        },
        "reason": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "The id of the declared reason. The value `null` means that the point states no reason."
        },
        "group": {
          "type": "string"
        }
      },
      "required": [
        "id",
        "at",
        "reason"
      ]
    },
    "ResponseSurfaceOptions": {
      "type": "object",
      "properties": {
        "vary": {
          "type": "array",
          "prefixItems": [
            {
              "type": "string"
            },
            {
              "type": "string"
            }
          ],
          "minItems": 2,
          "maxItems": 2,
          "description": "The ids of the two dimensions of the surface: first the x axis, then the y axis."
        },
        "hold": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/ResponseInputValue"
          },
          "description": "The value of each held dimension. Each other dimension takes its usual value, as `sliceResponse` tells."
        },
        "steps": {
          "type": "number",
          "description": "The number of values on a continuous axis, 2 or more. The default is 33."
        },
        "tolerance": {
          "type": "number",
          "description": "The share of the range of a held number dimension in which a point matches. A log dimension uses the log scale. The default is 0: only an equal value matches."
        },
        "width": {
          "type": "number",
          "description": "The half width of the band, as a multiple of the held-out root mean square error. The default is 1."
        }
      },
      "required": [
        "vary"
      ]
    },
    "ResponseSurfacePoint": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "at": {
          "type": "array",
          "prefixItems": [
            {
              "$ref": "#/$defs/ResponseValue"
            },
            {
              "$ref": "#/$defs/ResponseValue"
            }
          ],
          "minItems": 2,
          "maxItems": 2,
          "description": "The values of the two varied dimensions."
        },
        "value": {
          "type": "number"
        },
        "group": {
          "type": "string"
        }
      },
      "required": [
        "id",
        "at",
        "value"
      ]
    },
    "ResponseTableCell": {
      "type": "object",
      "properties": {
        "at": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseInputValue"
          },
          "description": "The value of each dimension of the table, in the order of its `dimensions`. An absent dimension has `null`."
        },
        "value": {
          "type": "number",
          "description": "The mean of the measured values of the cell, on the scale of the model."
        },
        "n": {
          "type": "number",
          "description": "The number of points of the cell."
        }
      },
      "required": [
        "at",
        "value",
        "n"
      ]
    },
    "ResponseValue": {
      "anyOf": [
        {
          "type": "string"
        },
        {
          "type": "number"
        }
      ]
    },
    "ResponseWhen": {
      "type": "object",
      "properties": {
        "dimension": {
          "type": "string",
          "description": "The id of the parent: a categorical or ordinal dimension with no condition."
        },
        "levels": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseValue"
          }
        }
      },
      "required": [
        "dimension",
        "levels"
      ]
    },
    "Result_SetsReliability_N_SetsReliabilityOverBudget_N": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_SetsReliabilityOverBudget_N"
        },
        {
          "$ref": "#/$defs/Ok_SetsReliability_N"
        }
      ]
    },
    "RidgeInput": {
      "anyOf": [
        {
          "$ref": "#/$defs/RidgeLevelInput"
        },
        {
          "$ref": "#/$defs/RidgeNumberInput"
        },
        {
          "$ref": "#/$defs/RidgeRankInput"
        }
      ]
    },
    "RidgeLevelInput": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "level"
        },
        "levels": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "dimension": {
          "type": "string"
        },
        "conditional": {
          "type": "boolean",
          "description": "When true, the dimension is conditional, so `null` is a good value. Each term of an absent dimension is 0."
        }
      },
      "required": [
        "kind",
        "levels",
        "dimension"
      ]
    },
    "RidgeNumberInput": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "number"
        },
        "center": {
          "type": "number"
        },
        "spread": {
          "type": "number"
        },
        "log": {
          "type": "boolean"
        },
        "dimension": {
          "type": "string"
        },
        "conditional": {
          "type": "boolean",
          "description": "When true, the dimension is conditional, so `null` is a good value. Each term of an absent dimension is 0."
        }
      },
      "required": [
        "kind",
        "center",
        "spread",
        "dimension"
      ]
    },
    "RidgeOptions": {
      "type": "object",
      "properties": {
        "free": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The indexes of the coefficients with no penalty, for example 0 for an intercept. The default is none."
        }
      }
    },
    "RidgeRankInput": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "rank"
        },
        "levels": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "center": {
          "type": "number"
        },
        "spread": {
          "type": "number"
        },
        "dimension": {
          "type": "string"
        },
        "conditional": {
          "type": "boolean",
          "description": "When true, the dimension is conditional, so `null` is a good value. Each term of an absent dimension is 0."
        }
      },
      "required": [
        "kind",
        "levels",
        "center",
        "spread",
        "dimension"
      ]
    },
    "RidgeResponseModel": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "ridge"
        },
        "lambda": {
          "type": "number",
          "description": "The penalty of the fit."
        },
        "inputs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RidgeInput"
          }
        },
        "intercept": {
          "type": "number"
        },
        "terms": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RidgeTerm"
          }
        },
        "measure": {
          "type": "string",
          "description": "The id of the measure of the model."
        },
        "scale": {
          "enum": [
            "linear",
            "log"
          ],
          "description": "With `log`, the model and the held-out errors use the base-10 logarithm of the measure."
        },
        "floor": {
          "type": "number",
          "description": "With the scale `log`, the fit gave this value to each smaller measured value."
        }
      },
      "required": [
        "kind",
        "lambda",
        "inputs",
        "intercept",
        "terms",
        "measure",
        "scale"
      ]
    },
    "RidgeTerm": {
      "type": "object",
      "properties": {
        "factors": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseFactor"
          }
        },
        "weight": {
          "type": "number"
        }
      },
      "required": [
        "factors",
        "weight"
      ]
    },
    "RooflineFit": {
      "type": "object",
      "properties": {
        "a": {
          "type": "number",
          "description": "The factor of the first limit. It is `Infinity` when no row is bound by `x`."
        },
        "b": {
          "type": "number",
          "description": "The factor of the second limit. It is `Infinity` when no row is bound by `u`."
        },
        "boundByX": {
          "type": "number",
          "description": "The count of the rows that the first limit binds: `a × x < b × u`."
        },
        "logRms": {
          "type": "number",
          "description": "The root mean square of the log residuals, `log(y / min(a × x, b × u))`."
        },
        "n": {
          "type": "number",
          "description": "The count of the rows."
        }
      },
      "required": [
        "a",
        "b",
        "boundByX",
        "logRms",
        "n"
      ]
    },
    "RooflineRow": {
      "type": "object",
      "properties": {
        "y": {
          "type": "number",
          "description": "The value that the law gives."
        },
        "x": {
          "type": "number",
          "description": "The variable of the first limit, `a × x`."
        },
        "u": {
          "type": "number",
          "description": "The variable of the second limit, `b × u`."
        }
      },
      "required": [
        "y",
        "x",
        "u"
      ]
    },
    "RunningSummary": {
      "type": "object",
      "properties": {
        "n": {
          "type": "number",
          "description": "The count of the values."
        },
        "sum": {
          "type": "number",
          "description": "The sum of the values, added in their order."
        },
        "min": {
          "type": "number",
          "description": "The smallest value, or `Infinity` for no value."
        },
        "max": {
          "type": "number",
          "description": "The largest value, or `-Infinity` for no value."
        },
        "m2": {
          "type": "number",
          "description": "The sum of the squares of the differences from the mean (Welford). `runningSd` reads it."
        }
      },
      "required": [
        "n",
        "sum",
        "min",
        "max",
        "m2"
      ]
    },
    "SaltelliIndex": {
      "type": "object",
      "properties": {
        "first": {
          "type": "number",
          "description": "The first-order index: the estimator of Saltelli (2010)."
        },
        "total": {
          "type": "number",
          "description": "The total index: the estimator of Jansen (1999)."
        }
      },
      "required": [
        "first",
        "total"
      ]
    },
    "SaltelliRow": {
      "type": "object",
      "properties": {
        "a": {
          "type": "number",
          "description": "The output of the row of A."
        },
        "b": {
          "type": "number",
          "description": "The output of the row of B."
        },
        "ab": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The output of the row of `AB_i` for each factor `i`. Each row has the same factors in the same order."
        }
      },
      "required": [
        "a",
        "b",
        "ab"
      ]
    },
    "SampleTotalOptions": {
      "type": "object",
      "properties": {
        "population": {
          "type": "number",
          "description": "The number of items in the whole population, `n`. It is a whole number, and it is not less than the sample."
        },
        "scale": {
          "type": "number",
          "description": "The factor from the sum of the sample to the total of the population. The default is `population / values.length`."
        },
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
      },
      "required": [
        "population"
      ]
    },
    "SetsReliabilityOptions": {
      "type": "object",
      "properties": {
        "atLeast": {
          "type": "number",
          "description": "The fewest sets that work. A whole number from 0. The default is 1."
        },
        "maxSteps": {
          "type": "number",
          "description": "The largest count of steps. A step is one subproblem of the factoring, or one comparison of two sets. The default is 1000000."
        }
      }
    },
    "SetsReliabilityOverBudget_N": {
      "type": "object",
      "properties": {
        "low": {},
        "high": {},
        "open": {
          "type": "number",
          "description": "The count of the open subproblems."
        },
        "steps": {
          "type": "number",
          "description": "The count of the steps. It is equal to `maxSteps`."
        }
      },
      "required": [
        "open",
        "steps"
      ]
    },
    "SetsReliabilityRing_N": {
      "type": "object",
      "properties": {
        "zero": {},
        "one": {},
        "add": {
          "type": "object",
          "description": "One call of a pure procedure, as data, for the function (a: N, b: N) => N. It reads each parameter as {\"$ref\": \"<name>\"}: a, b.",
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
              {},
              {}
            ],
            "output": {}
          }
        },
        "sub": {
          "type": "object",
          "description": "One call of a pure procedure, as data, for the function (a: N, b: N) => N. It reads each parameter as {\"$ref\": \"<name>\"}: a, b.",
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
              {},
              {}
            ],
            "output": {}
          }
        },
        "mul": {
          "type": "object",
          "description": "One call of a pure procedure, as data, for the function (a: N, b: N) => N. It reads each parameter as {\"$ref\": \"<name>\"}: a, b.",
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
              {},
              {}
            ],
            "output": {}
          }
        },
        "compare": {
          "type": "object",
          "description": "The order of `a` and `b`: below 0, 0 or above 0. It is `NaN` when they have no order. One call of a pure procedure, as data, for the function (a: N, b: N) => number. It reads each parameter as {\"$ref\": \"<name>\"}: a, b.",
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
              {},
              {}
            ],
            "output": {
              "type": "number"
            }
          }
        }
      },
      "required": [
        "add",
        "sub",
        "mul",
        "compare"
      ]
    },
    "SetsReliability_N": {
      "type": "object",
      "properties": {
        "value": {
          "description": "The chance that at least `atLeast` sets work."
        },
        "importance": {
          "type": "array",
          "items": {},
          "description": "The Birnbaum importance of each part, by index: the value when the part works, minus the value when it fails."
        },
        "steps": {
          "type": "number",
          "description": "The count of the steps."
        }
      },
      "required": [
        "importance",
        "steps"
      ]
    },
    "SignFlipOptions": {
      "type": "object",
      "properties": {
        "exactMax": {
          "type": "number",
          "description": "The largest count of terms for which the test reads each of the `2^n` sign sets. The default is 16. The most is 24."
        },
        "runs": {
          "type": "number",
          "description": "The count of random sign sets above `exactMax`. The default is 10 000."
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
        }
      }
    },
    "SignFlipResult": {
      "type": "object",
      "properties": {
        "observed": {
          "type": "number",
          "description": "The absolute value of the sum of the terms."
        },
        "p": {
          "type": "number",
          "description": "The two-sided p."
        },
        "exact": {
          "type": "boolean",
          "description": "This field is true when the test read each sign set, so the p has no noise from the draws."
        },
        "runs": {
          "type": "number",
          "description": "The count of the sign sets that the test read: `2^n` when it is exact, otherwise the count of the draws."
        }
      },
      "required": [
        "observed",
        "p",
        "exact",
        "runs"
      ]
    },
    "SmoothLaw": {
      "enum": [
        "exponential",
        "log-normal",
        "normal",
        "pareto",
        "uniform"
      ]
    },
    "SmoothLawScore": {
      "type": "object",
      "properties": {
        "law": {
          "$ref": "#/$defs/SmoothLaw"
        },
        "meanLogDensity": {
          "type": "number",
          "description": "The mean log density of the values at the fit of the law. A larger value is a better fit."
        }
      },
      "required": [
        "law",
        "meanLogDensity"
      ]
    },
    "SobolIndex": {
      "type": "object",
      "properties": {
        "dimension": {
          "type": "string",
          "description": "The id of the dimension."
        },
        "first": {
          "type": "number",
          "description": "The first-order index S_i: the estimator of Saltelli (2010)."
        },
        "total": {
          "type": "number",
          "description": "The total index ST_i: the estimator of Jansen (1999)."
        },
        "firstInterval": {
          "$ref": "#/$defs/Interval",
          "description": "The bootstrap interval of `first`. Only the option `interval` writes this field."
        },
        "totalInterval": {
          "$ref": "#/$defs/Interval",
          "description": "The bootstrap interval of `total`. Only the option `interval` writes this field."
        }
      },
      "required": [
        "dimension",
        "first",
        "total"
      ]
    },
    "SobolIndices": {
      "type": "object",
      "properties": {
        "measure": {
          "type": "string",
          "description": "The id of the measure."
        },
        "scale": {
          "enum": [
            "measure",
            "model"
          ],
          "description": "The scale of the output."
        },
        "n": {
          "type": "number",
          "description": "The number N of rows of each base matrix."
        },
        "evaluations": {
          "type": "number",
          "description": "The number of model evaluations: N * (d + 2)."
        },
        "seed": {
          "type": "number",
          "description": "The seed as a 32-bit number."
        },
        "mean": {
          "type": "number",
          "description": "The mean of the outputs of A and B."
        },
        "variance": {
          "type": "number",
          "description": "The variance of the outputs of A and B, with the divisor 2N."
        },
        "indices": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SobolIndex"
          },
          "description": "The indices of each dimension of the record, in the order of the record."
        }
      },
      "required": [
        "measure",
        "scale",
        "n",
        "evaluations",
        "seed",
        "mean",
        "variance",
        "indices"
      ]
    },
    "SobolOptions": {
      "type": "object",
      "properties": {
        "n": {
          "type": "number",
          "description": "The number N of rows of each base matrix. The default is 4096."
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
        "scale": {
          "enum": [
            "measure",
            "model"
          ],
          "description": "The scale of the output. The value `measure` uses `predictResponse`. The value `model` uses the scale of the model, so a model with a log scale gives the indices of the logarithm. The default is `measure`."
        },
        "interval": {
          "$ref": "#/$defs/BootstrapOptions",
          "description": "With this option, each index also gets a percentile bootstrap interval over the N rows. Each run draws N rows with replacement, and it calculates all the indices from these rows. The default is no interval."
        }
      }
    },
    "SplitHoldout": {
      "type": "object",
      "properties": {
        "seenUnits": {
          "type": "number",
          "description": "The count of the units with one event or more in the fit part."
        },
        "methods": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/ThinningScore"
          },
          "description": "The scores of each method, by its name. Each score is a sum over the units."
        }
      },
      "required": [
        "seenUnits",
        "methods"
      ]
    },
    "StratifiedRecall": {
      "type": "object",
      "properties": {
        "recall": {
          "type": "number",
          "description": "The estimate `found / (found + missed)`. It is `undefined` when the sample has no positive item."
        },
        "found": {
          "type": "number",
          "description": "The estimated count of the positive items of the population that the detector found."
        },
        "missed": {
          "type": "number",
          "description": "The estimated count of the positive items of the population that the detector missed."
        },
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
        "found",
        "missed",
        "low",
        "high"
      ]
    },
    "Summary": {
      "type": "object",
      "properties": {
        "n": {
          "type": "number",
          "description": "The number of values."
        },
        "mean": {
          "type": "number",
          "description": "The mean of the values."
        },
        "sd": {
          "type": "number",
          "description": "The sample standard deviation, or NaN for one value."
        },
        "min": {
          "type": "number",
          "description": "The smallest value."
        },
        "q1": {
          "type": "number",
          "description": "The 0.25 quantile."
        },
        "median": {
          "type": "number",
          "description": "The median: the 0.5 quantile."
        },
        "q3": {
          "type": "number",
          "description": "The 0.75 quantile."
        },
        "max": {
          "type": "number",
          "description": "The largest value."
        },
        "iqr": {
          "type": "number",
          "description": "The interquartile range: q3 - q1."
        }
      },
      "required": [
        "n",
        "mean",
        "sd",
        "min",
        "q1",
        "median",
        "q3",
        "max",
        "iqr"
      ]
    },
    "SurvivalBand": {
      "type": "object",
      "properties": {
        "low": {
          "type": "number",
          "description": "The low end of the interval."
        },
        "chance": {
          "type": "number",
          "description": "The chance of the curve at the time."
        },
        "high": {
          "type": "number",
          "description": "The high end of the interval."
        }
      },
      "required": [
        "low",
        "chance",
        "high"
      ]
    },
    "SurvivalCombination": {
      "type": "object",
      "properties": {
        "value": {
          "type": "number",
          "description": "The sum of `weight * chance` over the terms."
        },
        "se": {
          "type": "number",
          "description": "The Greenwood standard error of `value`. It includes the covariance of each pair of reads."
        },
        "low": {
          "type": "number",
          "description": "`value - z * se`. The function does not clamp it."
        },
        "high": {
          "type": "number",
          "description": "`value + z * se`. The function does not clamp it."
        }
      },
      "required": [
        "value",
        "se",
        "low",
        "high"
      ]
    },
    "SurvivalCurve": {
      "type": "object",
      "properties": {
        "steps": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SurvivalStep"
          },
          "description": "One step for each time with an event, from the earliest time to the latest time."
        },
        "count": {
          "type": "number",
          "description": "The count of the observations."
        },
        "events": {
          "type": "number",
          "description": "The count of the events."
        },
        "censored": {
          "type": "number",
          "description": "The count of the censored observations."
        },
        "last": {
          "type": "number",
          "description": "The largest observed time, of an event or of a censored observation."
        }
      },
      "required": [
        "steps",
        "count",
        "events",
        "censored",
        "last"
      ]
    },
    "SurvivalDifference": {
      "type": "object",
      "properties": {
        "from": {
          "type": "number",
          "description": "The first time."
        },
        "to": {
          "type": "number",
          "description": "The second time."
        },
        "difference": {
          "type": "number",
          "description": "The chance at `from` minus the chance at `to`. If `from` is not after `to`, it is the chance of an event after `from` and not after `to`."
        },
        "se": {
          "type": "number",
          "description": "The Greenwood standard error of `difference`. It includes the covariance of the two chances."
        },
        "low": {
          "type": "number",
          "description": "The low end of the interval of `difference`."
        },
        "high": {
          "type": "number",
          "description": "The high end of the interval of `difference`."
        }
      },
      "required": [
        "from",
        "to",
        "difference",
        "se",
        "low",
        "high"
      ]
    },
    "SurvivalQuantileInterval": {
      "type": "object",
      "properties": {
        "low": {
          "type": "number"
        },
        "quantile": {
          "type": "number",
          "description": "The value of `survivalQuantile`."
        },
        "high": {
          "type": "number"
        }
      }
    },
    "SurvivalStep": {
      "type": "object",
      "properties": {
        "time": {
          "type": "number"
        },
        "atRisk": {
          "type": "number",
          "description": "The count of the observations at risk at `time`, before its events leave. A censored time at `time` is at risk."
        },
        "events": {
          "type": "number",
          "description": "The count of the events at `time`."
        },
        "chance": {
          "type": "number",
          "description": "The estimate of the chance that the time to the event is more than `time`."
        },
        "se": {
          "type": "number",
          "description": "The Greenwood standard error of `chance`. It is 0 when `chance` is 0."
        }
      },
      "required": [
        "time",
        "atRisk",
        "events",
        "chance",
        "se"
      ]
    },
    "SurvivalTerm": {
      "type": "object",
      "properties": {
        "read": {
          "$ref": "#/$defs/GreenwoodRead"
        },
        "weight": {
          "type": "number",
          "description": "The weight of the chance of `read`. It can be negative."
        }
      },
      "required": [
        "read",
        "weight"
      ]
    },
    "TableResponseModel": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "table",
          "description": "The kind of the model."
        },
        "dimensions": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The ids of the dimensions of the table."
        },
        "conditional": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The ids of the dimensions of the table with a condition. Only these dimensions take `null`."
        },
        "cells": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResponseTableCell"
          },
          "description": "The measured combinations, each with its mean."
        },
        "fallback": {
          "type": "number",
          "description": "The value of a combination with no cell: the mean of all the fitted points, on the scale of the model."
        },
        "measure": {
          "type": "string",
          "description": "The id of the measure of the model."
        },
        "scale": {
          "enum": [
            "linear",
            "log"
          ],
          "description": "With `log`, the model and the held-out errors use the base-10 logarithm of the measure."
        },
        "floor": {
          "type": "number",
          "description": "With the scale `log`, the fit gave this value to each smaller measured value."
        }
      },
      "required": [
        "kind",
        "dimensions",
        "cells",
        "fallback",
        "measure",
        "scale"
      ]
    },
    "TestedBin": {
      "type": "object",
      "properties": {
        "p": {
          "type": "number",
          "description": "The two-sided p of `totalCalibration` on the predictions of the bin. A bin under `minCount` has no p."
        },
        "adjusted": {
          "type": "number",
          "description": "The p after the Holm correction over the bins with a test. A bin under `minCount` has no adjusted p."
        },
        "reject": {
          "type": "boolean",
          "description": "True when the adjusted p is less than the level. Then the stated chances of the bin are not calibrated."
        },
        "low": {
          "type": "number",
          "description": "The lower end of the bin. A p equal to `low` is in the bin."
        },
        "high": {
          "type": "number",
          "description": "The upper end of the bin. Only the last bin holds a p equal to `high`."
        },
        "n": {
          "type": "number",
          "description": "The count of predictions in the bin."
        },
        "stated": {
          "type": "number",
          "description": "The mean stated p of the predictions in the bin."
        },
        "hits": {
          "type": "number"
        },
        "rate": {
          "type": "number",
          "description": "hits / n. A calibrated bin has a rate near `stated`."
        },
        "interval": {
          "$ref": "#/$defs/Proportion",
          "description": "The Wilson interval of the rate. A bin is overconfident when `stated` is above it."
        }
      },
      "required": [
        "reject",
        "low",
        "high",
        "n",
        "stated",
        "hits",
        "rate",
        "interval"
      ]
    },
    "ThinningHoldout": {
      "type": "object",
      "properties": {
        "rounds": {
          "type": "number",
          "description": "The number of splits."
        },
        "seenUnits": {
          "type": "number",
          "description": "The mean count of the units with one event or more in the fit half."
        },
        "methods": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/ThinningScore"
          },
          "description": "The scores of each method, by its name."
        }
      },
      "required": [
        "rounds",
        "seenUnits",
        "methods"
      ]
    },
    "ThinningHoldoutOptions": {
      "type": "object",
      "properties": {
        "draw": {
          "type": "object",
          "description": "This function gives `true` for an event of the fit half. A seeded stream makes the holdout repeatable. One call of a pure procedure, as data, for the function () => boolean.",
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
              "type": "boolean"
            }
          }
        },
        "rounds": {
          "type": "number",
          "description": "The number of splits. Each score is the mean over the splits. The default is 5."
        }
      },
      "required": [
        "draw"
      ]
    },
    "ThinningScore": {
      "type": "object",
      "properties": {
        "logLikelihood": {
          "type": "number",
          "description": "The Poisson log-likelihood of the counts of the score half, with the rate of each unit times its exposure."
        },
        "squared": {
          "type": "number",
          "description": "The sum of the squared errors of the counts of the score half: `(count - rate * exposure)^2`."
        },
        "seen": {
          "type": "number",
          "description": "The Poisson log-likelihood of the units with one event or more in the fit half. A raw rate of these units is above 0, so this score is finite for it."
        },
        "lost": {
          "type": "number",
          "description": "The count of the units with the rate 0 and one event or more in the score half. Each such unit gives a log-likelihood of `-Infinity`."
        }
      },
      "required": [
        "logLikelihood",
        "squared",
        "seen",
        "lost"
      ]
    },
    "TimeToEvent": {
      "type": "object",
      "properties": {
        "time": {
          "type": "number",
          "description": "The time from the start to the event, or to the end of the observation."
        },
        "censored": {
          "type": "boolean",
          "description": "When `censored` is true, the observation stopped at `time` before the event. The default is false."
        },
        "count": {
          "type": "number",
          "description": "The count of equal observations. The default is 1. A count lets a caller give grouped times."
        }
      },
      "required": [
        "time"
      ]
    },
    "TotalCalibration": {
      "type": "object",
      "properties": {
        "n": {
          "type": "number",
          "description": "The count of predictions."
        },
        "expected": {
          "type": "number",
          "description": "The sum of the stated chances: the expected count of hits."
        },
        "hits": {
          "type": "number",
          "description": "The count of hits."
        },
        "sd": {
          "type": "number",
          "description": "The sd of the count of hits of calibrated, independent predictions: `sqrt(sum of p (1 - p))`."
        },
        "z": {
          "type": "number",
          "description": "The value `(hits - expected) / sd`, from the normal approximation. It is NaN when `sd` is 0. A positive value means more hits than expected, so the stated chances are too low."
        },
        "within2": {
          "type": "boolean",
          "description": "True when `|hits - expected| <= 2 sd`. When `sd` is 0, it is true only when `hits` is equal to `expected`."
        },
        "pLess": {
          "type": "number",
          "description": "The exact `P(X <= hits)` of the Poisson binomial law of the stated chances. A small value means too few hits."
        },
        "pGreater": {
          "type": "number",
          "description": "The exact `P(X >= hits)` of the same law. A small value means too many hits."
        },
        "pTwoSided": {
          "type": "number",
          "description": "Two times the smaller of `pLess` and `pGreater`, and not more than 1: the p of the two-sided test."
        }
      },
      "required": [
        "n",
        "expected",
        "hits",
        "sd",
        "z",
        "within2",
        "pLess",
        "pGreater",
        "pTwoSided"
      ]
    },
    "TwoLevelRates": {
      "type": "object",
      "properties": {
        "groups": {
          "$ref": "#/$defs/GammaRates",
          "description": "The law of the groups as units: the count of each group in the sum of the exposures of its units."
        },
        "laws": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/GroupLaw"
          },
          "description": "The law of each group, by the code of the group in its order."
        },
        "rates": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The pooled rate of each unit, in the order of the units."
        }
      },
      "required": [
        "groups",
        "laws",
        "rates"
      ]
    },
    "TwoModesOptions": {
      "type": "object",
      "properties": {
        "minShare": {
          "type": "number",
          "description": "The smallest share of a mode. A smaller group is a tail and not a mode. The default is 0.1."
        },
        "minSeparation": {
          "type": "number",
          "description": "The smallest separation of the modes. The default is 2."
        },
        "minGain": {
          "type": "number",
          "description": "The smallest held-out gain in natural logarithms. The default is `Math.log(20)`: the held-out values are 20 times more likely under two modes."
        },
        "minSd": {
          "type": "number",
          "description": "The smallest standard deviation of a mode. The default is 5 % of the standard deviation of all values. Without a floor, a mode on two equal values has no limit of its density. Give at least the step of the values for rounded values."
        },
        "background": {
          "type": "number",
          "description": "The share of the values that belong to no mode, from 0 to 0.2. These stray values follow a normal law with 3 times the spread of all values. Without it, one stray value can decide the held-out score of a law, or take a mode for itself. The default is 0.02."
        }
      }
    },
    "TwoModesTest": {
      "type": "object",
      "properties": {
        "twoModes": {
          "type": "boolean",
          "description": "The value is `true` when the gain, the shares and the separation all reach their limits."
        },
        "reason": {
          "type": "string",
          "description": "The reason of the result, in one sentence."
        },
        "gain": {
          "type": "number",
          "description": "The held-out log likelihood of two modes minus that of the best one-mode law."
        },
        "bestOneMode": {
          "enum": [
            "Student t",
            "normal",
            "shifted log-normal",
            "uniform"
          ],
          "description": "The one-mode law with the best held-out score."
        },
        "scores": {
          "type": "object",
          "properties": {
            "uniform": {
              "type": "number"
            },
            "normal": {
              "type": "number"
            },
            "shifted log-normal": {
              "type": "number"
            },
            "Student t": {
              "type": "number"
            },
            "two modes": {
              "type": "number"
            }
          },
          "required": [
            "uniform",
            "normal",
            "shifted log-normal",
            "Student t",
            "two modes"
          ],
          "description": "The held-out log likelihood of each law."
        },
        "fit": {
          "$ref": "#/$defs/TwoNormals",
          "description": "The fit of two normal laws to all values."
        }
      },
      "required": [
        "twoModes",
        "reason",
        "gain",
        "bestOneMode",
        "scores",
        "fit"
      ]
    },
    "TwoNormals": {
      "type": "object",
      "properties": {
        "lower": {
          "$ref": "#/$defs/NormalMode",
          "description": "The mode with the smaller mean."
        },
        "upper": {
          "$ref": "#/$defs/NormalMode",
          "description": "The mode with the larger mean."
        },
        "cut": {
          "type": "number",
          "description": "The value between the two means where a value has the same chance for each mode. A value above it is in the upper mode."
        },
        "separation": {
          "type": "number",
          "description": "The distance of the means over the root of the mean of the two variances. The sum of two equal modes has two peaks above 2."
        },
        "logLikelihood": {
          "type": "number",
          "description": "The log-likelihood of the values under the fit."
        }
      },
      "required": [
        "lower",
        "upper",
        "cut",
        "separation",
        "logLikelihood"
      ]
    },
    "TwoNormalsOptions": {
      "type": "object",
      "properties": {
        "minSd": {
          "type": "number",
          "description": "The smallest standard deviation of a mode. The default is 5 % of the standard deviation of all values. Without a floor, a mode on two equal values has no limit of its density. Give at least the step of the values for rounded values."
        },
        "background": {
          "type": "number",
          "description": "The share of the values that belong to no mode, from 0 to 0.2. These stray values follow a normal law with 3 times the spread of all values. Without it, one stray value can decide the held-out score of a law, or take a mode for itself. The default is 0.02."
        }
      }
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
    "TwoSamplePermutationResult": {
      "type": "object",
      "properties": {
        "exact": {
          "type": "boolean",
          "description": "This field is true when the test read each split, so the p has no noise from the draws."
        },
        "observed": {
          "type": "number",
          "description": "The statistic of the observed differences `candidate[i] - baseline[i]`."
        },
        "p": {
          "type": "number",
          "description": "The two-sided p: (1 + the flips with a statistic as far from 0 or farther) / (1 + runs)."
        },
        "runs": {
          "type": "number",
          "description": "The number of sign flips or shuffles."
        }
      },
      "required": [
        "exact",
        "observed",
        "p",
        "runs"
      ]
    },
    "UStatisticInterval": {
      "type": "object",
      "properties": {
        "estimate": {
          "type": "number",
          "description": "The estimate of the total of the population: `S * C(n, r) / C(m, r)`, with `S` the total of the sample."
        },
        "low": {
          "type": "number",
          "description": "The low end of the interval of the total."
        },
        "high": {
          "type": "number",
          "description": "The high end of the interval of the total."
        },
        "level": {
          "type": "number",
          "description": "The two-sided level of the interval, for example 0.95."
        },
        "method": {
          "enum": [
            "conservative",
            "tight"
          ],
          "description": "The method that made the interval. It is not `requested` after a fallback or a choice of the method `\"auto\"`."
        },
        "requested": {
          "$ref": "#/$defs/UStatisticMethod",
          "description": "The method of the options."
        },
        "mean": {
          "$ref": "#/$defs/UStatisticMean",
          "description": "The mean of the kernel, with its interval."
        },
        "subsets": {
          "type": "number",
          "description": "The number of sets of `r` units in the population, `C(n, r)`."
        },
        "standardError": {
          "type": "number",
          "description": "The standard error of the total. Only an interval of the method `\"tight\"` has it."
        },
        "df": {
          "type": "number",
          "description": "The degrees of freedom of the t quantile, `m - 1`. Only an interval of the method `\"tight\"` has it."
        }
      },
      "required": [
        "estimate",
        "low",
        "high",
        "level",
        "method",
        "requested",
        "mean",
        "subsets"
      ]
    },
    "UStatisticMean": {
      "type": "object",
      "properties": {
        "estimate": {
          "type": "number",
          "description": "The U-statistic: the mean of the kernel over the sets of `r` units of the sample."
        },
        "low": {
          "type": "number",
          "description": "The low end of the interval of the mean."
        },
        "high": {
          "type": "number",
          "description": "The high end of the interval of the mean."
        }
      },
      "required": [
        "estimate",
        "low",
        "high"
      ]
    },
    "UStatisticMethod": {
      "enum": [
        "auto",
        "conservative",
        "tight"
      ]
    },
    "UStatisticOptions": {
      "type": "object",
      "properties": {
        "order": {
          "type": "number",
          "description": "The order `r` of the kernel: the number of units in each set. It is a whole number of 1 or more."
        },
        "population": {
          "type": "number",
          "description": "The number of units in the whole population, `n`. It is a whole number, and it is not less than the sample."
        },
        "method": {
          "$ref": "#/$defs/UStatisticMethod",
          "description": "The method of the interval. The methods `\"conservative\"` and `\"auto\"` need `range`."
        },
        "level": {
          "type": "number",
          "description": "The level of the interval. The default is 0.95."
        },
        "range": {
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
          "description": "The smallest and the largest value of the kernel. With it, the interval stays in this range."
        }
      },
      "required": [
        "order",
        "population",
        "method"
      ]
    },
    "VectorScaling": {
      "type": "object",
      "properties": {
        "slopes": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The slope of the log of the probability of each class. With the form `\"scalar\"`, each slope is the same."
        },
        "biases": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The bias of each class, as a natural logarithm."
        }
      },
      "required": [
        "slopes",
        "biases"
      ]
    },
    "VectorScalingFit": {
      "type": "object",
      "properties": {
        "slopeSe": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The standard error of each slope. With the form `\"scalar\"`, each value is the standard error of the one slope."
        },
        "biasSe": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The standard error of each bias."
        },
        "logLikelihood": {
          "type": "number",
          "description": "The log-likelihood of the forecasts that the fit uses, at the fit, with no prior term."
        },
        "iterations": {
          "type": "number",
          "description": "The number of Newton steps."
        },
        "converged": {
          "type": "boolean",
          "description": "True when the last full Newton step moved no parameter more than the tolerance."
        },
        "skipped": {
          "type": "number",
          "description": "The number of forecasts that give the probability 0 to the true class. No map changes that probability, so the fit does not use these forecasts. Their log-likelihood has no finite value."
        },
        "slopes": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The slope of the log of the probability of each class. With the form `\"scalar\"`, each slope is the same."
        },
        "biases": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The bias of each class, as a natural logarithm."
        }
      },
      "required": [
        "slopeSe",
        "biasSe",
        "logLikelihood",
        "iterations",
        "converged",
        "skipped",
        "slopes",
        "biases"
      ]
    },
    "VectorScalingOptions": {
      "type": "object",
      "properties": {
        "form": {
          "enum": [
            "diagonal",
            "scalar"
          ],
          "description": "The form of the map. The default is `\"diagonal\"`."
        },
        "priorSd": {
          "type": "number",
          "description": "The standard deviation of the normal prior of each parameter. The prior of a slope has the mean 1, and the prior of a bias has the mean 0. The default is 10. The prior is weak. It keeps a parameter finite when a class has no data."
        },
        "maxIterations": {
          "type": "number",
          "description": "The largest number of Newton steps. The default is 100."
        },
        "tolerance": {
          "type": "number",
          "description": "The fit stops when the full Newton step moves no parameter more than this value. The default is 1e-10."
        }
      }
    },
    "WeightedTail": {
      "type": "object",
      "properties": {
        "low": {
          "type": "number",
          "description": "The lower bound, from 0 to 1."
        },
        "high": {
          "type": "number",
          "description": "The upper bound, from `low` to 1. A test that rejects only when `high` is small keeps its level."
        }
      },
      "required": [
        "low",
        "high"
      ]
    },
    "WeightedTailOptions": {
      "type": "object",
      "properties": {
        "cells": {
          "type": "number",
          "description": "The count of grid steps up to the largest weight, a whole number from 1 to 1 000 000. The default is 1024."
        },
        "maxWork": {
          "type": "number",
          "description": "The most steps of the recursion, a whole number of 1 or more. A larger input throws a `RangeError`. The default is `WEIGHTED_TAIL_MAX_WORK`."
        }
      }
    }
  },
  "procedures": [
    {
      "name": "addAllToHistogram",
      "path": [
        "statistics",
        "addAllToHistogram"
      ],
      "description": "This function gives the histogram with the values of a list or another iterable added, in their order. It copies the buckets once. It throws a RangeError for a value that is not a finite number, and then adds no value.",
      "params": [
        "h",
        "values"
      ],
      "input": {
        "type": "object",
        "properties": {
          "h": {
            "$ref": "#/$defs/Histogram"
          },
          "values": {
            "type": "array",
            "items": {
              "type": "number"
            },
            "x-procedures-codec": "iterable"
          }
        },
        "required": [
          "h",
          "values"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Histogram"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "addToHistogram",
      "path": [
        "statistics",
        "addToHistogram"
      ],
      "description": "This function gives the histogram with one more value. It throws a RangeError for a value that is not a finite number.",
      "params": [
        "h",
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "h": {
            "$ref": "#/$defs/Histogram"
          },
          "value": {
            "type": "number"
          }
        },
        "required": [
          "h",
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Histogram"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "addToRunning",
      "path": [
        "statistics",
        "addToRunning"
      ],
      "description": "This function gives the summary with one more value. It throws a RangeError for NaN, as the functions of a list do. The mean of each step is `sum / n`, so the mean of the fold is the mean of the list.",
      "params": [
        "s",
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "s": {
            "$ref": "#/$defs/RunningSummary"
          },
          "value": {
            "type": "number"
          }
        },
        "required": [
          "s",
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RunningSummary"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "answerValue",
      "path": [
        "statistics",
        "answerValue"
      ],
      "description": "The expected value of an answer: the decrease of the Bayes risk that an observation gives, in the unit of the loss.",
      "params": [
        "prior",
        "likelihood",
        "loss"
      ],
      "input": {
        "type": "object",
        "properties": {
          "prior": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "likelihood": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {
                "type": "number"
              }
            }
          },
          "loss": {
            "$ref": "#/$defs/Loss"
          }
        },
        "required": [
          "prior",
          "likelihood",
          "loss"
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
      "name": "bayesRisk",
      "path": [
        "statistics",
        "bayesRisk"
      ],
      "description": "The Bayes risk of a discrete distribution: the expected loss of the best action (DeGroot, 1970).",
      "params": [
        "probabilities",
        "loss"
      ],
      "input": {
        "type": "object",
        "properties": {
          "probabilities": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "loss": {
            "$ref": "#/$defs/Loss"
          }
        },
        "required": [
          "probabilities",
          "loss"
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
      "name": "bestSmoothLaw",
      "path": [
        "statistics",
        "bestSmoothLaw"
      ],
      "description": "This function gives the smooth law with the highest likelihood. Under 300 values the result is not reliable: the normal and the log-normal law lose to the laws with a fitted end. The README gives the measured shares of correct results. The function throws as `smoothLawScores` does.",
      "params": [
        "values"
      ],
      "input": {
        "type": "object",
        "properties": {
          "values": {
            "type": "array",
            "items": {
              "type": "number"
            }
          }
        },
        "required": [
          "values"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/SmoothLaw"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "binomialInterval",
      "path": [
        "statistics",
        "binomialInterval"
      ],
      "description": "The central interval of a count X ~ Binomial(n, p). `low` is the smallest k with P(X <= k) > (1 - level) / 2. `high` is the largest k with P(X >= k) > (1 - level) / 2. Each tail outside the interval holds (1 - level) / 2 or less. The two tails are separate sums, so that a small upper tail keeps its digits.",
      "params": [
        "n",
        "p",
        "level"
      ],
      "input": {
        "type": "object",
        "properties": {
          "n": {
            "type": "number"
          },
          "p": {
            "type": "number"
          },
          "level": {
            "type": "number"
          }
        },
        "required": [
          "n",
          "p"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/CountInterval"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "binomialTest",
      "path": [
        "statistics",
        "binomialTest"
      ],
      "description": "This function gives the p of the exact one-sided binomial test of `k` successes in `n` trials, with X ~ Binomial(n, p). The side `\"less\"` gives `P(X <= k)`. A small value rejects the claim \"the chance is `p` or more\". The side `\"greater\"` gives `P(X >= k)`. A small value rejects the claim \"the chance is `p` or less\".",
      "params": [
        "k",
        "n",
        "p",
        "side"
      ],
      "input": {
        "type": "object",
        "properties": {
          "k": {
            "type": "number",
            "description": "The count of successes, a whole number from 0 to `n`."
          },
          "n": {
            "type": "number",
            "description": "The count of trials, a whole number of 0 or more."
          },
          "p": {
            "type": "number",
            "description": "The chance of a success under the claim, from 0 to 1."
          },
          "side": {
            "$ref": "#/$defs/BinomialSide",
            "description": "The side of the tail."
          }
        },
        "required": [
          "k",
          "n",
          "p",
          "side"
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
      "name": "blockLength",
      "path": [
        "statistics",
        "blockLength"
      ],
      "description": "This function gives a block length for a moving-block or a circular bootstrap of the mean of a series. The rule is the rule of Politis and White (2004), with the correction of Patton, Politis and White (2009). - The lag window `M` is 2 times the first lag after which `K` autocorrelations are below `2 * sqrt(log10(n) / n)`. `K` is `max(5, ceil(sqrt(log10(n))))`, and `M` is at most `ceil(sqrt(n)) + K`. - The flat-top window of `M` gives `G`, the sum of `|k| R(k)`, and `g`, the sum of `R(k)`. The length is `(3 G^2 / (2 g^2))^(1/3) n^(1/3)`, rounded up. - The length is from 1 to `ceil(min(3 sqrt(n), n / 3))`. A series with no spread, `G = 0` or `g = 0` gives 1.",
      "params": [
        "series"
      ],
      "input": {
        "type": "object",
        "properties": {
          "series": {
            "type": "array",
            "items": {
              "type": "number"
            }
          }
        },
        "required": [
          "series"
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
      "name": "bootstrap",
      "path": [
        "statistics",
        "bootstrap"
      ],
      "description": "A percentile bootstrap interval of `statistic` over `data`. A run whose statistic is not finite (NaN or an infinity) does not count. When no run is finite, low and high are equal to the estimate.",
      "params": [
        "data",
        "statistic",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "data": {
            "type": "array",
            "items": {}
          },
          "statistic": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (sample: readonly T[]) => number. It reads each parameter as {\"$ref\": \"<name>\"}: sample.",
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
                "sample"
              ],
              "inputs": [
                {
                  "type": "array",
                  "items": {}
                }
              ],
              "output": {
                "type": "number"
              }
            }
          },
          "options": {
            "$ref": "#/$defs/BootstrapOptions"
          }
        },
        "required": [
          "data",
          "statistic"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Interval"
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
      "name": "bootstrapClusters",
      "path": [
        "statistics",
        "bootstrapClusters"
      ],
      "description": "A cluster bootstrap: each run draws whole clusters with replacement, and the statistic reads the rows of the drawn clusters. Use it when the rows of one cluster (one board, one seed, one site) are not independent. The clusters are in the order of their first row.",
      "params": [
        "rows",
        "cluster",
        "statistic",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rows": {
            "type": "array",
            "items": {}
          },
          "cluster": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (row: T) => string. It reads each parameter as {\"$ref\": \"<name>\"}: row.",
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
                {}
              ],
              "output": {
                "type": "string"
              }
            }
          },
          "statistic": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (rows: readonly T[]) => number. It reads each parameter as {\"$ref\": \"<name>\"}: rows.",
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
                "rows"
              ],
              "inputs": [
                {
                  "type": "array",
                  "items": {}
                }
              ],
              "output": {
                "type": "number"
              }
            }
          },
          "options": {
            "$ref": "#/$defs/BootstrapOptions"
          }
        },
        "required": [
          "rows",
          "cluster",
          "statistic"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Interval"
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
      "name": "bootstrapLeastSquares",
      "path": [
        "statistics",
        "bootstrapLeastSquares"
      ],
      "description": "A percentile bootstrap interval of each coefficient of the least-squares fit of `y` on the rows of `x`. Each run draws `n` row indexes with replacement, and fits the drawn rows and their `y` values. All the intervals come from the same draws. The estimate of each interval is the coefficient of the fit of all the data. A run with a singular design gives NaN coefficients, so it does not count. The shape errors are the errors of `leastSquares`.",
      "params": [
        "x",
        "y",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "x": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {
                "type": "number"
              }
            }
          },
          "y": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "options": {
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
              },
              "intercept": {
                "type": "boolean",
                "description": "When true, the fit adds an intercept as coefficient 0. The default is true."
              }
            }
          }
        },
        "required": [
          "x",
          "y"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Interval"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "bootstrapLeastSquaresReplicates",
      "path": [
        "statistics",
        "bootstrapLeastSquaresReplicates"
      ],
      "description": "The coefficients of each run of `bootstrapLeastSquares`, with the same draws for the same seed. Thus the percentiles of column `j` of the replicates are the ends of interval `j`. A row of the replicates keeps the correlation of the coefficients. Thus a caller can give the doubt of each value that the coefficients calculate together. A run with a singular design gives NaN coefficients, so it is not a replicate.",
      "params": [
        "x",
        "y",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "x": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {
                "type": "number"
              }
            }
          },
          "y": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "options": {
            "type": "object",
            "properties": {
              "runs": {
                "type": "number",
                "description": "The number of samples. The default is 10 000."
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
              "intercept": {
                "type": "boolean",
                "description": "When true, the fit adds an intercept as coefficient 0. The default is true."
              }
            }
          }
        },
        "required": [
          "x",
          "y"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LeastSquaresReplicates"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "bootstrapMedian",
      "path": [
        "statistics",
        "bootstrapMedian"
      ],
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
            "$ref": "#/$defs/BootstrapOptions"
          }
        },
        "required": [
          "values"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Interval"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "bootstrapMedianDifference",
      "path": [
        "statistics",
        "bootstrapMedianDifference"
      ],
      "description": "A bootstrap interval of the difference `median(a) - median(b)` of two independent samples. Since 0.2.46. It is `bootstrapTwo` with the option `shrink` at `medianDifferenceShrink`, so its coverage is near the level. Your own `shrink` replaces that factor, and `shrink: 1` gives the plain percentile interval. The draws are the draws of `bootstrapTwo` with the same seed.",
      "params": [
        "a",
        "b",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "b": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "options": {
            "$ref": "#/$defs/BootstrapOptions"
          }
        },
        "required": [
          "a",
          "b"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Interval"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "bootstrapMedianRatio",
      "path": [
        "statistics",
        "bootstrapMedianRatio"
      ],
      "description": "A bootstrap interval of the ratio `median(numerator) / median(denominator)` of two independent samples. The interval is the uncertainty of the ratio of the two medians. It is not the spread of the samples. A run whose denominator median is 0 is not finite, so it does not count.",
      "params": [
        "numerator",
        "denominator",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "numerator": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "denominator": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "options": {
            "$ref": "#/$defs/BootstrapOptions"
          }
        },
        "required": [
          "numerator",
          "denominator"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Interval"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "bootstrapMovingBlock",
      "path": [
        "statistics",
        "bootstrapMovingBlock"
      ],
      "description": "A moving-block bootstrap interval of `statistic` over a series in time order. Each run draws blocks of `block` items that follow each other, with replacement, and the statistic reads the joined sample. The estimate is the statistic of the series. - Without `block`, each item is a number, and the length comes from `blockLength`. Else the default is a `RangeError`. - With `block` 1, the interval is equal to the interval of `bootstrap` with the same seed. - A run whose statistic is not finite does not count, as in `bootstrap`.",
      "params": [
        "series",
        "statistic",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "series": {
            "type": "array",
            "items": {}
          },
          "statistic": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (sample: readonly T[]) => number. It reads each parameter as {\"$ref\": \"<name>\"}: sample.",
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
                "sample"
              ],
              "inputs": [
                {
                  "type": "array",
                  "items": {}
                }
              ],
              "output": {
                "type": "number"
              }
            }
          },
          "options": {
            "$ref": "#/$defs/BlockBootstrapOptions"
          }
        },
        "required": [
          "series",
          "statistic"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/BlockInterval"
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
      "name": "bootstrapMovingBlockLeastSquares",
      "path": [
        "statistics",
        "bootstrapMovingBlockLeastSquares"
      ],
      "description": "A moving-block bootstrap interval of each coefficient of the least-squares fit of `y` on the rows of `x`. The rows are in time order, for example a column of the time and other columns. Each run draws blocks of whole rows, as `bootstrapMovingBlock` does, and fits the drawn rows. All the intervals come from the same draws. - Without `block`, the length is `blockLength` of the residuals of the fit of all the rows. For a singular fit, it is `blockLength` of `y`. - A run with a singular design gives NaN coefficients, so it does not count. The shape errors are the errors of `leastSquares`.",
      "params": [
        "x",
        "y",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "x": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {
                "type": "number"
              }
            }
          },
          "y": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "options": {
            "type": "object",
            "properties": {
              "block": {
                "type": "number",
                "description": "The length of each block, a whole number from 1 to the length of the series. The default is from `blockLength`."
              },
              "circular": {
                "type": "boolean",
                "description": "With `true`, a block can wrap from the end of the series to its start. The default is `false`."
              },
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
              },
              "intercept": {
                "type": "boolean",
                "description": "When true, the fit adds an intercept as coefficient 0. The default is true."
              }
            }
          }
        },
        "required": [
          "x",
          "y"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/BlockInterval"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "bootstrapStrata",
      "path": [
        "statistics",
        "bootstrapStrata"
      ],
      "description": "A stratified bootstrap: each run draws, inside each stratum, as many items as the stratum has, with replacement. So each sample keeps the size of each stratum. Use it when the strata are fixed by the design, for example the families of the inputs of a benchmark. The draws of one run go through the strata in the order of the list. With one stratum, the draws are equal to the draws of `bootstrap` with the same seed. The estimate is the statistic of all the strata. A run whose statistic is not finite does not count.",
      "params": [
        "strata",
        "statistic",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "strata": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {}
            }
          },
          "statistic": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (samples: readonly (readonly T[])[]) => number. It reads each parameter as {\"$ref\": \"<name>\"}: samples.",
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
                "samples"
              ],
              "inputs": [
                {
                  "type": "array",
                  "items": {
                    "type": "array",
                    "items": {}
                  }
                }
              ],
              "output": {
                "type": "number"
              }
            }
          },
          "options": {
            "$ref": "#/$defs/BootstrapOptions"
          }
        },
        "required": [
          "strata",
          "statistic"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Interval"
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
      "name": "bootstrapTwo",
      "path": [
        "statistics",
        "bootstrapTwo"
      ],
      "description": "A percentile bootstrap interval of `statistic` over two independent samples `a` and `b`. Use it when the two samples are not paired, for example two arms of a benchmark. Each run draws `a.length` items of `a` with replacement, and then `b.length` items of `b` with replacement. All the draws come from one stream of `random(seed)`. The statistic reads the two drawn samples. The estimate is the statistic of all of `a` and `b`. A run whose statistic is not finite does not count. When no run is finite, low and high are equal to the estimate.",
      "params": [
        "a",
        "b",
        "statistic",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "type": "array",
            "items": {}
          },
          "b": {
            "type": "array",
            "items": {}
          },
          "statistic": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (a: readonly A[], b: readonly B[]) => number. It reads each parameter as {\"$ref\": \"<name>\"}: a, b.",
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
                  "items": {}
                },
                {
                  "type": "array",
                  "items": {}
                }
              ],
              "output": {
                "type": "number"
              }
            }
          },
          "options": {
            "$ref": "#/$defs/BootstrapOptions"
          }
        },
        "required": [
          "a",
          "b",
          "statistic"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Interval"
      },
      "generics": [
        "A",
        "B"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "bradleyTerry",
      "path": [
        "statistics",
        "bradleyTerry"
      ],
      "description": "The Bradley-Terry fit of `comparisons` among `items` items. The function does not sort or change its inputs. An empty list of comparisons gives the prior for each item. The function throws a RangeError for a bad index, a bad outcome, a bad weight and a bad option.",
      "params": [
        "items",
        "comparisons",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "items": {
            "type": "number"
          },
          "comparisons": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PairComparison"
            }
          },
          "options": {
            "$ref": "#/$defs/BradleyTerryOptions"
          }
        },
        "required": [
          "items",
          "comparisons"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/BradleyTerryFit"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "bradleyTerrySparse",
      "path": [
        "statistics",
        "bradleyTerrySparse"
      ],
      "description": "The sparse Bradley-Terry fit of `comparisons` among `items` items. It has the model, the options and the checks of `bradleyTerry`, and its memory is in proportion to `items` plus the distinct pairs. The function does not sort or change its inputs. It throws a RangeError for a bad index, a bad outcome, a bad weight and a bad option.",
      "params": [
        "items",
        "comparisons",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "items": {
            "type": "number"
          },
          "comparisons": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PairComparison"
            }
          },
          "options": {
            "$ref": "#/$defs/BradleyTerrySparseOptions"
          }
        },
        "required": [
          "items",
          "comparisons"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/BradleyTerrySparseFit"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "brier",
      "path": [
        "statistics",
        "brier"
      ],
      "description": "The Brier score: the mean of (p - outcome)^2. 0 is perfect, and 0.25 is a constant 0.5. Lower is better.",
      "params": [
        "forecasts"
      ],
      "input": {
        "type": "object",
        "properties": {
          "forecasts": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Forecast"
            }
          }
        },
        "required": [
          "forecasts"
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
      "name": "calibration",
      "path": [
        "statistics",
        "calibration"
      ],
      "description": "The hit rate of each stated level, from the lowest level. Each distinct p is a level. For continuous probabilities, use `reliability`, because then each prediction is a level.",
      "params": [
        "forecasts"
      ],
      "input": {
        "type": "object",
        "properties": {
          "forecasts": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Forecast"
            }
          }
        },
        "required": [
          "forecasts"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/CalibrationLevel"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "calibrationError",
      "path": [
        "statistics",
        "calibrationError"
      ],
      "description": "The expected calibration error of predictions: the sum over the bins of `reliability` of `(n / N) * |stated - rate|`. 0 is perfect, and lower is better. With few predictions in each bin, the value is above 0 also for calibrated predictions. The function throws a `RangeError` for the same inputs as `reliability`.",
      "params": [
        "forecasts",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "forecasts": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Forecast"
            }
          },
          "options": {
            "$ref": "#/$defs/ReliabilityOptions"
          }
        },
        "required": [
          "forecasts"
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
      "name": "choosePair",
      "path": [
        "statistics",
        "choosePair"
      ],
      "description": "The choice of the next pair of a duel from a pool of rated items. The pool goes in the order of the ratings, from the highest. These are the steps:",
      "params": [
        "items",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "items": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/RatedItem"
            }
          },
          "options": {
            "$ref": "#/$defs/PairChoiceOptions_T"
          }
        },
        "required": [
          "items",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/PairChoice"
          },
          {
            "type": "null"
          }
        ]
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
      "name": "classScores",
      "path": [
        "statistics",
        "classScores"
      ],
      "description": "The scores of each class of a confusion table, in the order of its labels. The recall of a class is its hit rate, and `recallInterval` is its Wilson interval at `z`. A gate on the lower end of each class holds the worst class.",
      "params": [
        "table",
        "z"
      ],
      "input": {
        "type": "object",
        "properties": {
          "table": {
            "$ref": "#/$defs/Confusion_T"
          },
          "z": {
            "type": "number"
          }
        },
        "required": [
          "table"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/ClassScore_T"
        }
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
      "name": "clopperPearson",
      "path": [
        "statistics",
        "clopperPearson"
      ],
      "description": "This function gives the Clopper-Pearson interval of `k` successes in `n` trials (Clopper and Pearson, 1934). It is the exact two-sided interval of a proportion. Let X ~ Binomial(n, p). `high` is the p with P(X <= k) = (1 - level) / 2. `low` is the p with P(X >= k) = (1 - level) / 2.",
      "params": [
        "k",
        "n",
        "level"
      ],
      "input": {
        "type": "object",
        "properties": {
          "k": {
            "type": "number",
            "description": "The count of successes, a whole number from 0 to `n`."
          },
          "n": {
            "type": "number",
            "description": "The count of trials, a whole number of 0 or more."
          },
          "level": {
            "type": "number",
            "description": "The level of the interval, more than 0 and less than 1."
          }
        },
        "required": [
          "k",
          "n"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Proportion"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "cohenKappa",
      "path": [
        "statistics",
        "cohenKappa"
      ],
      "description": "Cohen's kappa of two raters (Cohen, 1960). Item `i` has the category `a[i]` from one rater and `b[i]` from the other. Two categories are the same when they are `===`. A kappa of 1 is full agreement, and 0 is the agreement of chance.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "type": "array",
            "items": {}
          },
          "b": {
            "type": "array",
            "items": {}
          }
        },
        "required": [
          "a",
          "b"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Kappa"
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
      "name": "compareRatios",
      "path": [
        "statistics",
        "compareRatios"
      ],
      "description": "The comparison of a candidate with a baseline, from the ratio candidate / baseline of each input. It answers the three questions of a promotion. How often is the candidate better? By how much? How often is it worse beyond the noise? A promotion reads `gains` against `drops` and `effect`, not `signP` alone, because a sign test counts a win of any size.",
      "params": [
        "ratios",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "ratios": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "options": {
            "$ref": "#/$defs/CompareOptions"
          }
        },
        "required": [
          "ratios"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Comparison"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "confusion",
      "path": [
        "statistics",
        "confusion"
      ],
      "description": "The confusion table of a classifier. Item `i` has the true class `truth[i]` and the predicted class `predicted[i]`. Two classes are the same when they are `===`. The option `labels` sets the first classes and their order, also when no item has them. Thus each class of a catalog gets a row.",
      "params": [
        "truth",
        "predicted",
        "labels"
      ],
      "input": {
        "type": "object",
        "properties": {
          "truth": {
            "type": "array",
            "items": {}
          },
          "predicted": {
            "type": "array",
            "items": {}
          },
          "labels": {
            "type": "array",
            "items": {}
          }
        },
        "required": [
          "truth",
          "predicted"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Confusion_T"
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
      "name": "correlationPermutation",
      "path": [
        "statistics",
        "correlationPermutation"
      ],
      "description": "The permutation test of a correlation. Under the null, the two lists are independent, so each order of the second list has the same chance. The statistic is `pearson`, `spearman` or a function of the two lists, for example `kendallTau`.",
      "params": [
        "a",
        "b",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "b": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "options": {
            "$ref": "#/$defs/CorrelationPermutationOptions"
          }
        },
        "required": [
          "a",
          "b"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/CorrelationPermutationResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "correlationRatio",
      "path": [
        "statistics",
        "correlationRatio"
      ],
      "description": "This function gives the correlation ratio of the values with their group labels, and its bias-corrected form. It tells how much of the spread of the values the group explains, for example the option of one stage of a config.",
      "params": [
        "values",
        "labels"
      ],
      "input": {
        "type": "object",
        "properties": {
          "values": {
            "type": "array",
            "items": {
              "type": "number"
            },
            "description": "The values, all finite. There is one value or more."
          },
          "labels": {
            "type": "array",
            "items": {},
            "description": "The group of each value, in the order of the values. Two labels are the same group when they are `===`."
          }
        },
        "required": [
          "values",
          "labels"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/CorrelationRatio"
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
      "name": "coverageMinSample",
      "path": [
        "statistics",
        "coverageMinSample"
      ],
      "description": "This function applies a fixed bar of coverage to the cells of a study. It gives the smallest sample size `m` from which an interval method keeps its level. The method qualifies at `m` when the cells with a sample of `m` or more pass two tests:",
      "params": [
        "cells",
        "bar"
      ],
      "input": {
        "type": "object",
        "properties": {
          "cells": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/CoverageCell"
            },
            "description": "The hits and the draws of each cell. Each cell has its own sample size."
          },
          "bar": {
            "$ref": "#/$defs/CoverageBar",
            "description": "The level, the alpha of the Holm family and the pooled lower end."
          }
        },
        "required": [
          "cells",
          "bar"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/CoverageMinSample"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "dispersionTest",
      "path": [
        "statistics",
        "dispersionTest"
      ],
      "description": "This function tests if the counts of the cells agree with one rate, given their total.",
      "params": [
        "counts",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "counts": {
            "type": "array",
            "items": {
              "type": "number"
            },
            "description": "The count of each cell, each a whole number of 0 or more. There is one cell or more."
          },
          "options": {
            "$ref": "#/$defs/DispersionOptions",
            "description": "The exposures of the cells, the number of draws and the seed"
          }
        },
        "required": [
          "counts"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/DispersionTest"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "eloExpected",
      "path": [
        "statistics",
        "eloExpected"
      ],
      "description": "The expected score of the first item against the second item: `1 / (1 + base ** ((rb - ra) / scale))`. A win counts 1, a tie 0.5 and a loss 0. The expected score of the second item is 1 minus this value.",
      "params": [
        "ra",
        "rb",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "ra": {
            "type": "number"
          },
          "rb": {
            "type": "number"
          },
          "options": {
            "$ref": "#/$defs/RatingScale"
          }
        },
        "required": [
          "ra",
          "rb"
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
      "name": "eloReplay",
      "path": [
        "statistics",
        "eloReplay"
      ],
      "description": "The Elo ratings of `items` items after each pick of `comparisons`, in the order of the list. Each item starts at `start`. The update of each pick is `eloUpdate` with the options. The order of the picks changes the result.",
      "params": [
        "items",
        "comparisons",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "items": {
            "type": "number"
          },
          "comparisons": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PairComparison"
            }
          },
          "options": {
            "$ref": "#/$defs/EloReplayOptions"
          }
        },
        "required": [
          "items",
          "comparisons"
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
    },
    {
      "name": "eloUpdate",
      "path": [
        "statistics",
        "eloUpdate"
      ],
      "description": "The Elo update of a pair after one result. The `score` is the score of the first item: 1 for a win, 0.5 for a tie and 0 for a loss. Each rating moves by `k` times the difference between the score and the expected score. Thus the sum of the two ratings does not change.",
      "params": [
        "ra",
        "rb",
        "score",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "ra": {
            "type": "number"
          },
          "rb": {
            "type": "number"
          },
          "score": {
            "type": "number"
          },
          "options": {
            "$ref": "#/$defs/EloOptions"
          }
        },
        "required": [
          "ra",
          "rb",
          "score"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/EloUpdate"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "emptyHistogram",
      "path": [
        "statistics",
        "emptyHistogram"
      ],
      "description": "This function gives the empty histogram with a relative error. It throws a RangeError for a relative error that is not above 0 and below 1.",
      "params": [
        "relativeError"
      ],
      "input": {
        "type": "object",
        "properties": {
          "relativeError": {
            "type": "number"
          }
        },
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Histogram"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "entropy",
      "path": [
        "statistics",
        "entropy"
      ],
      "description": "The entropy of a discrete distribution, in bits (Shannon, 1948). The values are the probabilities of the outcomes, and their sum is 1. An outcome with the probability 0 adds nothing. One sure outcome gives 0, and `n` equal outcomes give `log2(n)`.",
      "params": [
        "probabilities"
      ],
      "input": {
        "type": "object",
        "properties": {
          "probabilities": {
            "type": "array",
            "items": {
              "type": "number"
            }
          }
        },
        "required": [
          "probabilities"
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
      "name": "fitConcentration",
      "path": [
        "statistics",
        "fitConcentration"
      ],
      "description": "This function gives the concentration with the largest sum of the log-likelihoods of the units.",
      "params": [
        "units",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "units": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PolyaUnit"
            }
          },
          "options": {
            "$ref": "#/$defs/ConcentrationOptions"
          }
        },
        "required": [
          "units"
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
      "name": "fitError",
      "path": [
        "statistics",
        "fitError"
      ],
      "description": "This function gives the mean absolute residual and the root mean square residual. A residual that is not finite, for example NaN, counts as missing. It does not count in the means. This function throws a RangeError for an empty list.",
      "params": [
        "residuals"
      ],
      "input": {
        "type": "object",
        "properties": {
          "residuals": {
            "type": "array",
            "items": {
              "type": "number"
            }
          }
        },
        "required": [
          "residuals"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/FitError"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "fitGammaRates",
      "path": [
        "statistics",
        "fitGammaRates"
      ],
      "description": "This function gives the gamma law of the rates with the largest likelihood of the counts of the units.",
      "params": [
        "units",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "units": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/RateUnit"
            }
          },
          "options": {
            "$ref": "#/$defs/GammaRatesOptions"
          }
        },
        "required": [
          "units"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/GammaRates"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "fitLogNormal",
      "path": [
        "statistics",
        "fitLogNormal"
      ],
      "description": "This function fits a log-normal law to the values: the mean and the sample SD of their logs (the divisor is n - 1). The function throws a RangeError for fewer than 2 values or for a value that is not positive and finite. It also throws for equal values, because they give no spread.",
      "params": [
        "values"
      ],
      "input": {
        "type": "object",
        "properties": {
          "values": {
            "type": "array",
            "items": {
              "type": "number"
            }
          }
        },
        "required": [
          "values"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LogNormalLaw"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "fitRatings",
      "path": [
        "statistics",
        "fitRatings"
      ],
      "description": "The log-strengths of `items` items with one rating model. The model `\"bradley-terry\"` uses `bradleyTerry`, or `bradleyTerrySparse` above `denseLimit` items. The models `\"elo\"` and `\"glicko2\"` use `eloReplay` and `glicko2Replay`, and they refuse a weight other than 1. A log of 0 items gives empty lists.",
      "params": [
        "model",
        "items",
        "comparisons",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "model": {
            "$ref": "#/$defs/RatingModel"
          },
          "items": {
            "type": "number"
          },
          "comparisons": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PairComparison"
            }
          },
          "options": {
            "$ref": "#/$defs/RatingFitOptions"
          }
        },
        "required": [
          "model",
          "items",
          "comparisons"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RatingFit"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "fitResponse",
      "path": [
        "statistics",
        "fitResponse"
      ],
      "description": "This function fits each measure of `data`, and it gives a record with the models and the folds.",
      "params": [
        "data",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "data": {
            "$ref": "#/$defs/ResponseData"
          },
          "options": {
            "$ref": "#/$defs/ResponseFitOptions"
          }
        },
        "required": [
          "data"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ResponseRecord"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "fitRoofline",
      "path": [
        "statistics",
        "fitRoofline"
      ],
      "description": "This function fits `y = min(a × x, b × u)` to the rows by least squares on the log scale. The result is exact: the function examines each split of the rows in the order of `log(u / x)`, and each row on the kink.",
      "params": [
        "rows"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rows": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/RooflineRow"
            }
          }
        },
        "required": [
          "rows"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RooflineFit"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "fitTwoLevelGammaRates",
      "path": [
        "statistics",
        "fitTwoLevelGammaRates"
      ],
      "description": "This function gives the two-level gamma-Poisson fit of the rates of units in groups.",
      "params": [
        "units",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "units": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/GroupedRateUnit"
            },
            "description": "The units, each with a count, an exposure and the code of its group"
          },
          "options": {
            "$ref": "#/$defs/GammaRatesOptions",
            "description": "The range of the search of each shape, as in `fitGammaRates`"
          }
        },
        "required": [
          "units"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/TwoLevelRates"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "fixedAnswerValue",
      "path": [
        "statistics",
        "fixedAnswerValue"
      ],
      "description": "The expected value of an answer for an asker with fixed actions, in the unit of the loss.",
      "params": [
        "prior",
        "likelihood",
        "loss",
        "fixed"
      ],
      "input": {
        "type": "object",
        "properties": {
          "prior": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "likelihood": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {
                "type": "number"
              }
            }
          },
          "loss": {
            "$ref": "#/$defs/Loss"
          },
          "fixed": {
            "$ref": "#/$defs/FixedActions"
          }
        },
        "required": [
          "prior",
          "likelihood",
          "loss",
          "fixed"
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
      "name": "foldRule",
      "path": [
        "statistics",
        "foldRule"
      ],
      "description": "This function applies the fold rule to the held-out skill of each fold. The verdict is:",
      "params": [
        "skills",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "skills": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "options": {
            "$ref": "#/$defs/FoldRuleOptions"
          }
        },
        "required": [
          "skills"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/FoldVerdict"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "foldSkills",
      "path": [
        "statistics",
        "foldSkills"
      ],
      "description": "This function gives the held-out skill of each fold of a measure: `1 - mae / baselineMae`. A skill above 0 tells that the model beats the mean of the training points on the fold. A fold with a baseline error of 0 gives 0, because no model beats it. A fold with no error of the measure gives no skill.",
      "params": [
        "record",
        "measure"
      ],
      "input": {
        "type": "object",
        "properties": {
          "record": {
            "type": "object",
            "properties": {
              "folds": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/ResponseFold"
                },
                "description": "The folds of the cross-validation, each with its held-out points and its errors."
              }
            },
            "required": [
              "folds"
            ]
          },
          "measure": {
            "type": "string"
          }
        },
        "required": [
          "record",
          "measure"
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
    },
    {
      "name": "gammaCdf",
      "path": [
        "statistics",
        "gammaCdf"
      ],
      "description": "This function gives the chance that a value of the gamma law with the shape `shape` and the rate `rate` is `x` or less. A value `x` of 0 or less gives 0. The value `Infinity` gives 1.",
      "params": [
        "x",
        "shape",
        "rate"
      ],
      "input": {
        "type": "object",
        "properties": {
          "x": {
            "type": "number"
          },
          "shape": {
            "type": "number"
          },
          "rate": {
            "type": "number"
          }
        },
        "required": [
          "x",
          "shape",
          "rate"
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
      "name": "gammaPoissonLogLikelihood",
      "path": [
        "statistics",
        "gammaPoissonLogLikelihood"
      ],
      "description": "This function gives the sum of the log-likelihoods of the counts of the units, with the constant `log(count!)` of each count. The shape `Infinity` gives the Poisson law with the rate `mean`. The order of the units does not change the result.",
      "params": [
        "units",
        "shape",
        "mean"
      ],
      "input": {
        "type": "object",
        "properties": {
          "units": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/RateUnit"
            }
          },
          "shape": {
            "type": "number"
          },
          "mean": {
            "type": "number"
          }
        },
        "required": [
          "units",
          "shape",
          "mean"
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
      "name": "gammaQuantile",
      "path": [
        "statistics",
        "gammaQuantile"
      ],
      "description": "This function gives the quantile of the gamma law with the shape `shape` and the rate `rate`: the value `x` with `gammaCdf(x) = p`.",
      "params": [
        "p",
        "shape",
        "rate"
      ],
      "input": {
        "type": "object",
        "properties": {
          "p": {
            "type": "number"
          },
          "shape": {
            "type": "number"
          },
          "rate": {
            "type": "number"
          }
        },
        "required": [
          "p",
          "shape",
          "rate"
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
      "name": "gapReading",
      "path": [
        "statistics",
        "gapReading"
      ],
      "description": "This function reads the gaps between the times of a list. It sorts a copy of the times from the smallest to the largest, and takes the difference of each two next times. It gives the count of the gaps, the shortest gap and the count of the gaps that are shorter than `limit`. Two equal times make a gap of 0. The function throws a RangeError for fewer than 2 times, for a time that is not finite, and for a limit that is NaN.",
      "params": [
        "times",
        "limit"
      ],
      "input": {
        "type": "object",
        "properties": {
          "times": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "limit": {
            "type": "number"
          }
        },
        "required": [
          "times",
          "limit"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/GapReading"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "glicko2Idle",
      "path": [
        "statistics",
        "glicko2Idle"
      ],
      "description": "The Glicko-2 rating of a player after a rating period with no games. The rating and the volatility stay the same. The RD grows to `sqrt(RD^2 + (173.7178 * volatility)^2)`.",
      "params": [
        "player"
      ],
      "input": {
        "type": "object",
        "properties": {
          "player": {
            "$ref": "#/$defs/Glicko2Rating"
          }
        },
        "required": [
          "player"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Glicko2Rating"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "glicko2Replay",
      "path": [
        "statistics",
        "glicko2Replay"
      ],
      "description": "The Glicko-2 ratings of `items` items after each pick of `comparisons`, in the order of the list. Each pick is one rating period of its two items. Each item of a pick gets `glicko2Update` against the rating of the other item before the pick. An item that is not in a pick does not change in that period. The order of the picks changes the result.",
      "params": [
        "items",
        "comparisons",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "items": {
            "type": "number"
          },
          "comparisons": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PairComparison"
            }
          },
          "options": {
            "$ref": "#/$defs/Glicko2ReplayOptions"
          }
        },
        "required": [
          "items",
          "comparisons"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Glicko2Rating"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "glicko2Update",
      "path": [
        "statistics",
        "glicko2Update"
      ],
      "description": "The Glicko-2 update of one player after one rating period (Glickman, \"Example of the Glicko-2 system\", 2012). The function uses the Illinois algorithm for the new volatility. The games use the ratings of the opponents from the start of the period. An empty list of games gives `glicko2Idle(player)`.",
      "params": [
        "player",
        "games",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "player": {
            "$ref": "#/$defs/Glicko2Rating"
          },
          "games": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Glicko2Game"
            }
          },
          "options": {
            "$ref": "#/$defs/Glicko2Options"
          }
        },
        "required": [
          "player",
          "games"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Glicko2Rating"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "greenwoodRead",
      "path": [
        "statistics",
        "greenwoodRead"
      ],
      "description": "This function gives the chance of a curve at `time` and the Greenwood sum to `time`. A caller can keep these reads in place of the full curve. Then `survivalDifferenceOf` and `survivalCombination` give the errors. The function gives `undefined` when `survivalAt` gives `undefined`: no read.",
      "params": [
        "curve",
        "time"
      ],
      "input": {
        "type": "object",
        "properties": {
          "curve": {
            "$ref": "#/$defs/SurvivalCurve",
            "description": "The curve, for example of `kaplanMeier`"
          },
          "time": {
            "type": "number",
            "description": "The time, a finite number of 0 or more"
          }
        },
        "required": [
          "curve",
          "time"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/GreenwoodRead"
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
      "name": "heldOutError",
      "path": [
        "statistics",
        "heldOutError"
      ],
      "description": "This function gives the held-out error of a measure over all the folds. Each point has the same weight, so a small fold has a small effect. The function throws a RangeError when no fold has the measure.",
      "params": [
        "record",
        "measure"
      ],
      "input": {
        "type": "object",
        "properties": {
          "record": {
            "type": "object",
            "properties": {
              "folds": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/ResponseFold"
                },
                "description": "The folds of the cross-validation, each with its held-out points and its errors."
              }
            },
            "required": [
              "folds"
            ]
          },
          "measure": {
            "type": "string"
          }
        },
        "required": [
          "record",
          "measure"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ResponseHeldOutError"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "heldOutErrorAt",
      "path": [
        "statistics",
        "heldOutErrorAt"
      ],
      "description": "This function gives the held-out error of a chosen set of points, on the scale of the model. It uses the stored predictions of the option `outOfFold`. Thus a reader can get the error of one cell. The result has the fields of `heldOutError`, and the set of all the points gives the same values to the rounding of the sums.",
      "params": [
        "record",
        "measure",
        "ids"
      ],
      "input": {
        "type": "object",
        "properties": {
          "record": {
            "$ref": "#/$defs/ResponseRecord"
          },
          "measure": {
            "type": "string"
          },
          "ids": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "record",
          "measure",
          "ids"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ResponseHeldOutError"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "histogramOf",
      "path": [
        "statistics",
        "histogramOf"
      ],
      "description": "This function gives the histogram of the values of a list or another iterable.",
      "params": [
        "values",
        "relativeError"
      ],
      "input": {
        "type": "object",
        "properties": {
          "values": {
            "type": "array",
            "items": {
              "type": "number"
            },
            "x-procedures-codec": "iterable"
          },
          "relativeError": {
            "type": "number"
          }
        },
        "required": [
          "values"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Histogram"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "histogramQuantile",
      "path": [
        "statistics",
        "histogramQuantile"
      ],
      "description": "This function gives the quantile `p` of the values, by the nearest-rank rule of `quantile`, within the relative error. It throws a RangeError for the empty histogram, and for a `p` that is not from 0 to 1.",
      "params": [
        "h",
        "p"
      ],
      "input": {
        "type": "object",
        "properties": {
          "h": {
            "$ref": "#/$defs/Histogram"
          },
          "p": {
            "type": "number"
          }
        },
        "required": [
          "h",
          "p"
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
      "name": "holm",
      "path": [
        "statistics",
        "holm"
      ],
      "description": "The Holm step-down correction of a family of tests (Holm, 1979). It keeps the chance of one false claim or more in the family at most `level`. It has no condition on how the tests depend on each other. The result is in the order of the input.",
      "params": [
        "pValues",
        "level"
      ],
      "input": {
        "type": "object",
        "properties": {
          "pValues": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "level": {
            "type": "number"
          }
        },
        "required": [
          "pValues"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Corrected"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "informationGain",
      "path": [
        "statistics",
        "informationGain"
      ],
      "description": "The expected information gain of an observation about a discrete variable, in bits. It is the mutual information `I(H; X)` of the variable `H` and the observation `X` (Lindley, 1956).",
      "params": [
        "prior",
        "likelihood"
      ],
      "input": {
        "type": "object",
        "properties": {
          "prior": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "likelihood": {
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
          "prior",
          "likelihood"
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
      "name": "kaplanMeier",
      "path": [
        "statistics",
        "kaplanMeier"
      ],
      "description": "This function gives the Kaplan-Meier estimate of the survival curve of the observations.",
      "params": [
        "observations"
      ],
      "input": {
        "type": "object",
        "properties": {
          "observations": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/TimeToEvent"
            },
            "description": "The observed times. The order is free"
          }
        },
        "required": [
          "observations"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/SurvivalCurve"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "kendallTau",
      "path": [
        "statistics",
        "kendallTau"
      ],
      "description": "The Kendall tau-b of two lists (Kendall, 1938). The value is from -1 to 1. A pair with a tie in both lists does not count. When the lists have fewer than 2 values, or no pair counts, the value is 1. Above `KENDALL_EXACT` values, a seeded sample of 200 000 pairs gives an estimate. It is equal to the copy in highways.",
      "params": [
        "a",
        "b",
        "seed"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "b": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "seed": {
            "anyOf": [
              {
                "type": "string"
              },
              {
                "type": "number"
              }
            ]
          }
        },
        "required": [
          "a",
          "b"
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
      "name": "ksCritical",
      "path": [
        "statistics",
        "ksCritical"
      ],
      "description": "This function gives the critical value of the Kolmogorov-Smirnov distance D of `n` values at the significance level `level`. It uses the scaled forms of Stephens (1974). A distance above this value refuses the law at that level. The form for a fitted law holds only for a normal or a log-normal fit, not for other laws. The function throws a RangeError for an `n` that is not a whole number of 1 or more. It also throws for a level that is not in the table.",
      "params": [
        "n",
        "level",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "n": {
            "type": "number"
          },
          "level": {
            "enum": [
              0.01,
              0.025,
              0.05,
              0.1,
              0.15
            ]
          },
          "options": {
            "$ref": "#/$defs/KsCriticalOptions"
          }
        },
        "required": [
          "n"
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
      "name": "ksDistance",
      "path": [
        "statistics",
        "ksDistance"
      ],
      "description": "This function gives the Kolmogorov-Smirnov distance D of the values from a law. D is the largest gap between two shares at one point. One share is of the values at or below the point. The other is `cdf` of the law. D is from 0 to 1. The function throws a RangeError for an empty list or for a value that is not a number. It also throws for a `cdf` result outside the range from 0 to 1.",
      "params": [
        "values",
        "cdf"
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
          "cdf": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (x: number) => number. It reads each parameter as {\"$ref\": \"<name>\"}: x.",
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
                "x"
              ],
              "inputs": [
                {
                  "type": "number"
                }
              ],
              "output": {
                "type": "number"
              }
            }
          }
        },
        "required": [
          "values",
          "cdf"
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
      "name": "leastSquares",
      "path": [
        "statistics",
        "leastSquares"
      ],
      "description": "The ordinary least-squares fit of `y` on the rows of `x`, with `k` coefficients. Each row has the same number of predictors. The fit solves the problem with a Householder QR decomposition. When the design does not have full rank, or when `n <= k`, the coefficients, `residualSd` and `r2` are NaN. When the total sum of squares is 0, `r2` is NaN.",
      "params": [
        "x",
        "y",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "x": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {
                "type": "number"
              }
            }
          },
          "y": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "options": {
            "$ref": "#/$defs/LeastSquaresOptions"
          }
        },
        "required": [
          "x",
          "y"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LeastSquaresFit"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "leaveOneOutResiduals",
      "path": [
        "statistics",
        "leaveOneOutResiduals"
      ],
      "description": "The held-out residual of each row of a least-squares fit: `y[i]` minus the value at row `i` of the fit of the other rows. The sum of their squares is the PRESS statistic. The function fits all the rows one time. Then the residual of row `i` is `e / (1 - h)`. Here `e` is the residual of row `i` in the fit of all the rows. `h` is the hat value of row `i`: entry `i` of the diagonal of the hat matrix. This value is equal to the residual from a new fit of the other rows, to the rounding.",
      "params": [
        "x",
        "y",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "x": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {
                "type": "number"
              }
            }
          },
          "y": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "options": {
            "$ref": "#/$defs/LeastSquaresOptions"
          }
        },
        "required": [
          "x",
          "y"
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
    },
    {
      "name": "linearHistogram",
      "path": [
        "statistics",
        "linearHistogram"
      ],
      "description": "This function gives the linear histogram of the values of a list or another iterable. It throws a RangeError for a bad range or a bad count of parts. It also throws a RangeError for a value that is not a finite number.",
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
            },
            "x-procedures-codec": "iterable"
          },
          "options": {
            "$ref": "#/$defs/LinearHistogramOptions"
          }
        },
        "required": [
          "values",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LinearHistogram"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "logLoss",
      "path": [
        "statistics",
        "logLoss"
      ],
      "description": "The log-loss of predictions: the mean of `-ln(p)` for a hit and `-ln(1 - p)` for a miss. 0 is perfect, and `ln(2)` is a constant 0.5. Lower is better. A p of 0 for a hit gives Infinity. For an outcome of three values, give the probability of the observed outcome as `p`, with `hit` true.",
      "params": [
        "forecasts"
      ],
      "input": {
        "type": "object",
        "properties": {
          "forecasts": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Forecast"
            }
          }
        },
        "required": [
          "forecasts"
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
      "name": "logNormalCdf",
      "path": [
        "statistics",
        "logNormalCdf"
      ],
      "description": "This function gives the share of the law at or below `x`. A value of 0 or less gives 0.",
      "params": [
        "law",
        "x"
      ],
      "input": {
        "type": "object",
        "properties": {
          "law": {
            "$ref": "#/$defs/LogNormalLaw"
          },
          "x": {
            "type": "number"
          }
        },
        "required": [
          "law",
          "x"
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
      "name": "logNormalQuantile",
      "path": [
        "statistics",
        "logNormalQuantile"
      ],
      "description": "This function gives the `p` quantile of the law. It throws a RangeError for a `p` outside the open range (0, 1).",
      "params": [
        "law",
        "p"
      ],
      "input": {
        "type": "object",
        "properties": {
          "law": {
            "$ref": "#/$defs/LogNormalLaw"
          },
          "p": {
            "type": "number"
          }
        },
        "required": [
          "law",
          "p"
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
      "name": "mean",
      "path": [
        "statistics",
        "mean"
      ],
      "params": [
        "values"
      ],
      "input": {
        "type": "object",
        "properties": {
          "values": {
            "type": "array",
            "items": {
              "type": "number"
            }
          }
        },
        "required": [
          "values"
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
      "name": "meanInterval",
      "path": [
        "statistics",
        "meanInterval"
      ],
      "description": "This function gives the two-sided interval of the mean of `values` at `level`: the mean plus or minus `t * sd / sqrt(n)`. - The t quantile is `tQuantile((1 + level) / 2, n - 1)`. Thus the level 0.9 uses the one-sided 0.95 quantile. - Equal values give a half width of 0. - The function needs 2 finite values or more, and a level above 0 and below 1.",
      "params": [
        "values",
        "level"
      ],
      "input": {
        "type": "object",
        "properties": {
          "values": {
            "type": "array",
            "items": {
              "type": "number"
            },
            "description": "The values, 2 or more."
          },
          "level": {
            "type": "number",
            "description": "The two-sided level. The default is 0.95."
          }
        },
        "required": [
          "values"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/MeanInterval"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "median",
      "path": [
        "statistics",
        "median"
      ],
      "description": "The median: the middle value, or the midpoint `(a + b) / 2` of the two middle values. The midpoint is correctly rounded. `quantile(values, 0.5)` computes `a + 0.5 * (b - a)`, which can differ from it in the last bit.",
      "params": [
        "values"
      ],
      "input": {
        "type": "object",
        "properties": {
          "values": {
            "type": "array",
            "items": {
              "type": "number"
            }
          }
        },
        "required": [
          "values"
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
      "name": "medianInterval",
      "path": [
        "statistics",
        "medianInterval"
      ],
      "description": "The distribution-free interval of the median of a sample. It needs no assumption about the shape of the distribution. It is x_(k) to x_(n + 1 - k), for the largest k whose two tails each hold (1 - level) / 2 or less. For 11 values at the level 0.95, it is x_(2) to x_(10), with the coverage 0.988.",
      "params": [
        "values",
        "level"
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
          "level": {
            "type": "number"
          }
        },
        "required": [
          "values"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/MedianInterval"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "mergeHistograms",
      "path": [
        "statistics",
        "mergeHistograms"
      ],
      "description": "This function gives the histogram of the values of two histograms. Thus parallel jobs can each count a part. It throws a RangeError when the relative errors differ, because their buckets do not align.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/Histogram"
          },
          "b": {
            "$ref": "#/$defs/Histogram"
          }
        },
        "required": [
          "a",
          "b"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Histogram"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "mergeRunning",
      "path": [
        "statistics",
        "mergeRunning"
      ],
      "description": "This function gives the summary of the values of two summaries (Chan, Golub and LeVeque, 1979). Thus parallel jobs can each summarize a part. The sum of the merge adds the two sums, so it can differ from the fold in the last bits.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/RunningSummary"
          },
          "b": {
            "$ref": "#/$defs/RunningSummary"
          }
        },
        "required": [
          "a",
          "b"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RunningSummary"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "minimumInterval",
      "path": [
        "statistics",
        "minimumInterval"
      ],
      "description": "The interval of the minimum of some statistics, from the intervals of the statistics. Since 0.2.42.",
      "params": [
        "terms"
      ],
      "input": {
        "type": "object",
        "properties": {
          "terms": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/MinimumTerm"
            },
            "description": "The interval of each term, with its wide high end"
          }
        },
        "required": [
          "terms"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "low": {
            "type": "number",
            "description": "The low end of the interval of the minimum."
          },
          "high": {
            "type": "number",
            "description": "The high end of the interval of the minimum."
          }
        },
        "required": [
          "low",
          "high"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "modeCount",
      "path": [
        "statistics",
        "modeCount"
      ],
      "description": "This function counts the modes of a sample. A mode counts when it holds `minShare` of the mass. The default counts the modes that hold 10 percent, and a caller who needs all modes passes a smaller value. The result is at least 1. The result is the same for `x` and `-x`.",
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
            "$ref": "#/$defs/ModeOptions"
          }
        },
        "required": [
          "values"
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
      "name": "modifiedZ",
      "path": [
        "statistics",
        "modifiedZ"
      ],
      "description": "This function gives the robust z-score of each value: `0.6745 * (value - median) / MAD`. - A value with a score above the cut on its side is an outlier. - When the MAD is 0, the score uses the mean absolute deviation: `(value - median) / (1.253314 * meanAD)`. - When each value is equal, each score is 0, and no value is an outlier. - The function refuses an empty list, a value that is not finite and a cut that is not a finite number above 0.",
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
            "$ref": "#/$defs/ModifiedZOptions"
          }
        },
        "required": [
          "values"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ModifiedZ"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "negativeBinomialInterval",
      "path": [
        "statistics",
        "negativeBinomialInterval"
      ],
      "description": "The central interval of a negative binomial count. X is the count of failures before `successes` successes, and `p` is the chance of a success at each try. `low` is the smallest k with P(X <= k) > (1 - level) / 2. `high` is the smallest k with P(X <= k) >= 1 - (1 - level) / 2.",
      "params": [
        "successes",
        "p",
        "level"
      ],
      "input": {
        "type": "object",
        "properties": {
          "successes": {
            "type": "number"
          },
          "p": {
            "type": "number"
          },
          "level": {
            "type": "number"
          }
        },
        "required": [
          "successes",
          "p"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/CountInterval"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "noiseFloor",
      "path": [
        "statistics",
        "noiseFloor"
      ],
      "description": "The noise floor of a measure: k sample standard deviations of its value over independent seeds or folds. When the margin of practical effect is larger, the floor is the margin. A difference smaller than the floor is not a result.",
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
            "$ref": "#/$defs/NoiseOptions"
          }
        },
        "required": [
          "values"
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
      "name": "noiseVerdict",
      "path": [
        "statistics",
        "noiseVerdict"
      ],
      "description": "The noise rule of a difference (candidate minus baseline) over independent seeds or folds: the mean against max(k standard deviations, margin). With `better: \"lower\"`, a negative mean is the gain. When each value is equal, the state is \"no-spread\" and not a result, also when the mean is beyond the margin. Find out why the seeds do not change the value before you read the difference.",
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
            "type": "object",
            "properties": {
              "k": {
                "type": "number",
                "description": "The number of standard deviations. The default is 2."
              },
              "minimum": {
                "type": "number",
                "description": "The fewest values (seeds or folds) that give a floor. The default is 5, the 5-seed rule."
              },
              "margin": {
                "type": "number",
                "description": "The margin of practical effect, in the units of the values. A difference that is real but smaller than the margin is too small to matter, so it is not a result. Give the reason of the margin from the problem of the user. The default is 0: no margin."
              },
              "better": {
                "enum": [
                  "higher",
                  "lower"
                ]
              }
            }
          }
        },
        "required": [
          "values"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/NoiseVerdict"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "normalCdf",
      "path": [
        "statistics",
        "normalCdf"
      ],
      "description": "This function gives the standard normal cumulative distribution, `P(Z <= x)`. Below 0.75 in size, `x` uses the series of `0.5 + phi(x) * (x + x^3/3 + x^5/15 + ...)`. The tails use the continued fraction of the Mills ratio, so a lower tail has no cancellation. On 2026-11-09 the error was at most 4.4 ulps from -38 to 9, against `mpmath`. `normalCdf(-37)` is approximately 5.7e-300, not 0.",
      "params": [
        "x"
      ],
      "input": {
        "type": "object",
        "properties": {
          "x": {
            "type": "number",
            "description": "A number. `-Infinity` gives 0 and `Infinity` gives 1. `NaN` throws a `RangeError`."
          }
        },
        "required": [
          "x"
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
      "name": "normalQuantile",
      "path": [
        "statistics",
        "normalQuantile"
      ],
      "description": "This function gives the quantile of the standard normal law: the `x` with `normalCdf(x) = p`. It uses PPND16 of Wichura (algorithm AS 241). Below 0.075, one step of Halley with `normalCdf` follows. Above 0.5, `p` uses the lower tail at `1 - p`. This subtraction is exact. On 2026-11-09 the error was at most 1.2 ulps in the tails and 5.5 ulps from 0.075 to 0.925, against `mpmath`.",
      "params": [
        "p"
      ],
      "input": {
        "type": "object",
        "properties": {
          "p": {
            "type": "number",
            "description": "The share of the law below the result, from 0 to 1. A `p` of 0 gives `-Infinity` and 1 gives `Infinity`."
          }
        },
        "required": [
          "p"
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
      "name": "optionFloor",
      "path": [
        "statistics",
        "optionFloor"
      ],
      "description": "This function gives the smallest count of values for each of two options. With it, one test finds a difference of `delta` with the stated power. The form is `n = 2 ((t(1 - alpha / (2 tests), df) + t(power, df)) sigma / delta)^2`, with `df = 2 n - 2`. The count is on both sides of that form, so the function takes the first count that meets it.",
      "params": [
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "$ref": "#/$defs/OptionFloorOptions",
            "description": "The spread, the difference, the family and the targets."
          }
        },
        "required": [
          "options"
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
      "name": "pairInformation",
      "path": [
        "statistics",
        "pairInformation"
      ],
      "description": "The expected information of a pick between two items: `p * (1 - p) * (ua^2 + ub^2)`. Here `p` is `eloExpected` of the two ratings, and `ua` and `ub` are the uncertainties. The value is high when the result is not sure (a `p` near 0.5) and the two ratings are not sure.",
      "params": [
        "a",
        "b",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/RatedItem"
          },
          "b": {
            "$ref": "#/$defs/RatedItem"
          },
          "options": {
            "$ref": "#/$defs/RatingScale"
          }
        },
        "required": [
          "a",
          "b"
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
      "name": "pairProbabilities",
      "path": [
        "statistics",
        "pairProbabilities"
      ],
      "description": "The probabilities of a pair under the Bradley-Terry model with Davidson (1970) ties. The inputs are the log-strengths of the two items and the tie parameter `tie` of `bradleyTerry`. With `tie` 0, the probability that the first item wins is `1 / (1 + exp(sb - sa))`. A constant added to the two strengths changes no probability.",
      "params": [
        "sa",
        "sb",
        "tie"
      ],
      "input": {
        "type": "object",
        "properties": {
          "sa": {
            "type": "number"
          },
          "sb": {
            "type": "number"
          },
          "tie": {
            "type": "number"
          }
        },
        "required": [
          "sa",
          "sb"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PairProbabilities"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "pairedPermutation",
      "path": [
        "statistics",
        "pairedPermutation"
      ],
      "description": "The paired permutation test (a random sign flip of each difference). It needs no normal distribution and uses the size of each difference, which the sign test does not. A pair with a difference of 0 adds nothing.",
      "params": [
        "candidate",
        "baseline",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "candidate": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "baseline": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "options": {
            "$ref": "#/$defs/PermutationOptions"
          }
        },
        "required": [
          "candidate",
          "baseline"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PermutationResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseResponseRecord",
      "path": [
        "statistics",
        "parseResponseRecord"
      ],
      "description": "This function examines unknown data, for example the result of `JSON.parse`, against `response-records/1`. It gives `{ ok: true, record }`, with the same object as the record, or `{ ok: false, faults }`. Each fault has the path of the bad field and a message. The function does not throw. Data that the checks cannot read, for example an object with a loop, gives one fault.",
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
        "$ref": "#/$defs/ParsedResponseRecord"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "partialConjunction",
      "path": [
        "statistics",
        "partialConjunction"
      ],
      "description": "The p of the claim \"at least `need` of these tests have a real effect\" (Benjamini and Heller, 2008). The value is `(m - need + 1)` times the `need`-th smallest p, at most 1. It has no condition on how the tests depend on each other. With 2 tests and `need` 2, the value is the larger p.",
      "params": [
        "pValues",
        "need"
      ],
      "input": {
        "type": "object",
        "properties": {
          "pValues": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "need": {
            "type": "number"
          }
        },
        "required": [
          "pValues",
          "need"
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
      "name": "pearson",
      "path": [
        "statistics",
        "pearson"
      ],
      "description": "The Pearson correlation of two lists: the covariance over the product of the standard deviations. The value is from -1 to 1. When one list has no spread, the value is 0. Each value is a finite number.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "b": {
            "type": "array",
            "items": {
              "type": "number"
            }
          }
        },
        "required": [
          "a",
          "b"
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
      "name": "poissonBinomial",
      "path": [
        "statistics",
        "poissonBinomial"
      ],
      "description": "This function gives the chance of each count of successes of independent trials. The trial `i` has the chance `ps[i]` of a success. This law is the Poisson binomial law. When each chance is `p`, it is the law Binomial(n, p).",
      "params": [
        "ps"
      ],
      "input": {
        "type": "object",
        "properties": {
          "ps": {
            "type": "array",
            "items": {
              "type": "number"
            },
            "description": "The chance of a success of each trial, from 0 to 1."
          }
        },
        "required": [
          "ps"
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
    },
    {
      "name": "poissonBinomialTest",
      "path": [
        "statistics",
        "poissonBinomialTest"
      ],
      "description": "This function gives the p of the exact one-sided test of `k` successes of independent trials. The trial `i` has the chance `ps[i]` of a success. The side `\"less\"` gives `P(X <= k)`, and the side `\"greater\"` gives `P(X >= k)`. When each chance is `p`, the result is equal to `binomialTest(k, ps.length, p, side)`. The law comes from `poissonBinomial`.",
      "params": [
        "k",
        "ps",
        "side"
      ],
      "input": {
        "type": "object",
        "properties": {
          "k": {
            "type": "number",
            "description": "The count of successes, a whole number from 0 to the length of `ps`."
          },
          "ps": {
            "type": "array",
            "items": {
              "type": "number"
            },
            "description": "The chance of a success of each trial, from 0 to 1."
          },
          "side": {
            "$ref": "#/$defs/BinomialSide",
            "description": "The side of the tail."
          }
        },
        "required": [
          "k",
          "ps",
          "side"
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
      "name": "poissonInterval",
      "path": [
        "statistics",
        "poissonInterval"
      ],
      "description": "This function gives the exact interval of a Poisson rate (Garwood, 1936): `k` events in an exposure of `exposure` units. Let X ~ Poisson(m). The high end of m is the m with P(X <= k) = (1 - level) / 2. The low end is the m with P(X >= k) = (1 - level) / 2. The function divides each end by `exposure`.",
      "params": [
        "k",
        "exposure",
        "level"
      ],
      "input": {
        "type": "object",
        "properties": {
          "k": {
            "type": "number",
            "description": "The count of events, a whole number of 0 or more."
          },
          "exposure": {
            "type": "number",
            "description": "The exposure of the count, for example a count of years, a finite number more than 0."
          },
          "level": {
            "type": "number",
            "description": "The level of the interval, more than 0 and less than 1."
          }
        },
        "required": [
          "k"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RateInterval"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "polyaLogLikelihood",
      "path": [
        "statistics",
        "polyaLogLikelihood"
      ],
      "description": "This function gives the natural logarithm of the probability of the observations of one unit, in their order. The order does not change the result, because the law is exchangeable. No observation gives 0.",
      "params": [
        "observations",
        "base",
        "concentration"
      ],
      "input": {
        "type": "object",
        "properties": {
          "observations": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "base": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "number"
            }
          },
          "concentration": {
            "type": "number"
          }
        },
        "required": [
          "observations",
          "base",
          "concentration"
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
      "name": "polyaPredictive",
      "path": [
        "statistics",
        "polyaPredictive"
      ],
      "description": "This function gives the probability that the next observation of a unit has a value: `(a * base + same) / (a + earlier)`.",
      "params": [
        "base",
        "concentration",
        "same",
        "earlier"
      ],
      "input": {
        "type": "object",
        "properties": {
          "base": {
            "type": "number"
          },
          "concentration": {
            "type": "number"
          },
          "same": {
            "type": "number"
          },
          "earlier": {
            "type": "number"
          }
        },
        "required": [
          "base",
          "concentration",
          "same",
          "earlier"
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
      "name": "pooledRate",
      "path": [
        "statistics",
        "pooledRate"
      ],
      "description": "This function gives the pooled rate of a unit: the mean of its rate after its count, `(count + shape) / (exposure + shape / mean)`. The value is between `count / exposure` and the mean of the law. The shape `Infinity` gives the mean, and the mean 0 gives 0.",
      "params": [
        "unit",
        "law"
      ],
      "input": {
        "type": "object",
        "properties": {
          "unit": {
            "$ref": "#/$defs/RateUnit"
          },
          "law": {
            "$ref": "#/$defs/GammaRates"
          }
        },
        "required": [
          "unit",
          "law"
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
      "name": "pooledRateUpper",
      "path": [
        "statistics",
        "pooledRateUpper"
      ],
      "description": "This function gives an upper bound of the rate of a unit: the quantile `level` of the gamma law of its rate after its count.",
      "params": [
        "unit",
        "law",
        "level"
      ],
      "input": {
        "type": "object",
        "properties": {
          "unit": {
            "$ref": "#/$defs/RateUnit"
          },
          "law": {
            "$ref": "#/$defs/GammaRates"
          },
          "level": {
            "type": "number"
          }
        },
        "required": [
          "unit",
          "law"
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
      "name": "predictResponse",
      "path": [
        "statistics",
        "predictResponse"
      ],
      "description": "This function gives the value of a model at `inputs`, on the scale of the measure. The inputs have a value for each dimension that the model reads. An absent conditional dimension has `null`. A table model gives its `fallback` for a combination with no cell.",
      "params": [
        "model",
        "inputs"
      ],
      "input": {
        "type": "object",
        "properties": {
          "model": {
            "$ref": "#/$defs/ResponseModel"
          },
          "inputs": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/ResponseInputValue"
            }
          }
        },
        "required": [
          "model",
          "inputs"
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
      "name": "predictionInterval",
      "path": [
        "statistics",
        "predictionInterval"
      ],
      "description": "The distribution-free interval of one new value of the population of a sample. The values and the new value must be exchangeable. The interval is x_(k) to x_(n + 1 - k), for the largest k whose coverage (n + 1 - 2k) / (n + 1) is the level or more. For 39 values at the level 0.95, it is x_(1) to x_(39), with the coverage 0.95.",
      "params": [
        "values",
        "level"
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
          "level": {
            "type": "number"
          }
        },
        "required": [
          "values"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PredictionInterval"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "proportionMean",
      "path": [
        "statistics",
        "proportionMean"
      ],
      "description": "The posterior mean of a proportion after `k` successes in `n` trials, under a Beta prior. Jeffreys gives (k + 1/2) / (n + 1), and Laplace (the rule of succession) gives (k + 1) / (n + 2). Unlike k / n, it is not 0 or 1 at k = 0 or k = n. Unlike the low end of an interval, it does not fall when a record is short. Use it for a point value, and an interval for a bound. For n = 0 it is 1/2.",
      "params": [
        "k",
        "n",
        "prior"
      ],
      "input": {
        "type": "object",
        "properties": {
          "k": {
            "type": "number",
            "description": "The count of successes, a whole number from 0 to `n`."
          },
          "n": {
            "type": "number",
            "description": "The count of trials, a whole number of 0 or more."
          },
          "prior": {
            "enum": [
              "jeffreys",
              "laplace"
            ],
            "description": "The prior, `jeffreys` (the default) or `laplace`."
          }
        },
        "required": [
          "k",
          "n"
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
      "name": "quantile",
      "path": [
        "statistics",
        "quantile"
      ],
      "description": "The `p` quantile of a list. A NaN in the list throws a RangeError, or the option `nan` gives its policy. An empty list and a `p` outside 0 to 1 throw with each policy.",
      "params": [
        "values",
        "p",
        "method",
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
          "p": {
            "type": "number"
          },
          "method": {
            "enum": [
              "higher",
              "linear",
              "nearest-rank"
            ]
          },
          "options": {
            "$ref": "#/$defs/QuantileOptions"
          }
        },
        "required": [
          "values",
          "p"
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
      "name": "quantileInterval",
      "path": [
        "statistics",
        "quantileInterval"
      ],
      "description": "This function gives the distribution-free interval of the quantile `p` of a sample. Each tail outside the interval holds (1 - level) / 2 or less. Let X ~ Binomial(n, p). The lower rank is the largest l with P(X <= l - 1) in the tail. The upper rank is the smallest u with P(X >= u) in the tail. The values must be independent draws, or the coverage is false.",
      "params": [
        "values",
        "p",
        "level"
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
          "p": {
            "type": "number"
          },
          "level": {
            "type": "number"
          }
        },
        "required": [
          "values",
          "p"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/QuantileInterval"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "quantileSamples",
      "path": [
        "statistics",
        "quantileSamples"
      ],
      "description": "This function gives the fewest independent values that give the quantile `p` an upper bound at `level`: the smallest n with p^n <= (1 - level) / 2. With that n, the upper bound is the largest value. At the level 0.95, p95 needs 72 values, p99 needs 368 values and p99.9 needs 3,688 values.",
      "params": [
        "p",
        "level"
      ],
      "input": {
        "type": "object",
        "properties": {
          "p": {
            "type": "number"
          },
          "level": {
            "type": "number"
          }
        },
        "required": [
          "p"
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
      "name": "quantileSorted",
      "path": [
        "statistics",
        "quantileSorted"
      ],
      "description": "The `p` quantile of a list that is already sorted. Use it when you take several quantiles of one list. The linear method gives the same numbers as the copies in highways, packing and layout-contract. The nearest-rank method gives the same numbers as the copies in lag, lag-hud and the backtest of highways. The higher method gives the upper median of the copies in highways with `p = 0.5`.",
      "params": [
        "sortedValues",
        "p",
        "method"
      ],
      "input": {
        "type": "object",
        "properties": {
          "sortedValues": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "p": {
            "type": "number"
          },
          "method": {
            "enum": [
              "higher",
              "linear",
              "nearest-rank"
            ]
          }
        },
        "required": [
          "sortedValues",
          "p"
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
      "name": "quantileSummary",
      "path": [
        "statistics",
        "quantileSummary"
      ],
      "description": "This function gives the quantile summary of a list: min, p25, median, p75, p90 and max. The default method is the nearest rank, so each number is a value of the list, and a count stays a whole number. With this method the median of a list of an even length is the lower of the two middle values. Use `method: \"linear\"` for the numbers of `summarize`. The function throws a RangeError for an empty list.",
      "params": [
        "values",
        "method"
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
          "method": {
            "enum": [
              "higher",
              "linear",
              "nearest-rank"
            ]
          }
        },
        "required": [
          "values"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/QuantileSummary"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "rankQuestions",
      "path": [
        "statistics",
        "rankQuestions"
      ],
      "description": "This function gives the questions from the largest expected value of their answers. The first question is the next question to ask.",
      "params": [
        "candidates",
        "outcomes",
        "loss"
      ],
      "input": {
        "type": "object",
        "properties": {
          "candidates": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Question"
            }
          },
          "outcomes": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "loss": {
            "$ref": "#/$defs/Loss"
          }
        },
        "required": [
          "candidates",
          "outcomes",
          "loss"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/QuestionValue"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "ranks",
      "path": [
        "statistics",
        "ranks"
      ],
      "description": "The ranks of the values, from 1. Equal values get the mean of their ranks.",
      "params": [
        "values"
      ],
      "input": {
        "type": "object",
        "properties": {
          "values": {
            "type": "array",
            "items": {
              "type": "number"
            }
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
          "type": "number"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "ratchet",
      "path": [
        "statistics",
        "ratchet"
      ],
      "description": "This function gives the ratchet of a record of readings of one measure, from the oldest reading. The comment of the module tells the level, the noise, the band and the value. The time grows as `n` times `n log n` in the worst case, because each candidate step reads the noise of its readings. It is approximately 0.15 s for 1,000 readings.",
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
            "$ref": "#/$defs/RatchetOptions"
          }
        },
        "required": [
          "values"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Ratchet"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "ratingToStrength",
      "path": [
        "statistics",
        "ratingToStrength"
      ],
      "description": "The log-strength of a rating. It is the inverse of `strengthToRating` with the same options.",
      "params": [
        "rating",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rating": {
            "type": "number"
          },
          "options": {
            "$ref": "#/$defs/RatingScale"
          }
        },
        "required": [
          "rating"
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
      "name": "ratingUncertainty",
      "path": [
        "statistics",
        "ratingUncertainty"
      ],
      "description": "The uncertainty of a rating, in rating points: its standard error, or `RATING_START_UNCERTAINTY / sqrt(1 + picks)`.",
      "params": [
        "item"
      ],
      "input": {
        "type": "object",
        "properties": {
          "item": {
            "type": "object",
            "properties": {
              "se": {
                "type": "number",
                "description": "The standard error of the rating, in rating points, or `undefined` when the model gives none."
              },
              "picks": {
                "type": "number",
                "description": "The number of picks of the item."
              }
            },
            "required": [
              "picks"
            ]
          }
        },
        "required": [
          "item"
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
      "name": "reliability",
      "path": [
        "statistics",
        "reliability"
      ],
      "description": "This function puts the predictions in `bins` bins of equal width from 0 to 1, and gives the hit rate of each bin. The bin of a p is `min(bins - 1, floor(p * bins))`, so a p of 1 is in the last bin. The result has only the bins with predictions, from the lowest bin. It throws a `RangeError` for an empty list, a p outside 0 to 1 or a bad `bins`.",
      "params": [
        "forecasts",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "forecasts": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Forecast"
            }
          },
          "options": {
            "$ref": "#/$defs/ReliabilityOptions"
          }
        },
        "required": [
          "forecasts"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/ReliabilityBin"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "reliabilityTest",
      "path": [
        "statistics",
        "reliabilityTest"
      ],
      "description": "This function gives the bins of `reliability`, each with a test of its calibration. The test of a bin is the exact two-sided test of `totalCalibration` on its predictions. Only a bin with `minCount` or more predictions gets a test. The Holm correction over these bins keeps the chance of one false rejection or more at most `level`. The tests have no condition on how the bins depend on each other.",
      "params": [
        "forecasts",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "forecasts": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Forecast"
            }
          },
          "options": {
            "$ref": "#/$defs/ReliabilityTestOptions"
          }
        },
        "required": [
          "forecasts"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/TestedBin"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "responseCells",
      "path": [
        "statistics",
        "responseCells"
      ],
      "description": "This function gives the number of fitted places of a view before the view starts: the product of the lengths of its axes. A level axis counts its levels, and a continuous axis counts `steps`. The field `nearest` reads each point at each place, so the reads of a view are this count times the number of points. The default of `steps` is the default of a view. The function throws a RangeError for an unknown dimension, for one dimension named two times, and for a bad `steps`.",
      "params": [
        "record",
        "vary",
        "steps"
      ],
      "input": {
        "type": "object",
        "properties": {
          "record": {
            "type": "object",
            "properties": {
              "dimensions": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/ResponseDimension"
                },
                "description": "The dimensions that the points vary."
              }
            },
            "required": [
              "dimensions"
            ]
          },
          "vary": {
            "anyOf": [
              {
                "type": "string"
              },
              {
                "type": "array",
                "prefixItems": [
                  {
                    "type": "string"
                  },
                  {
                    "type": "string"
                  }
                ],
                "minItems": 2,
                "maxItems": 2
              }
            ]
          },
          "steps": {
            "type": "number"
          }
        },
        "required": [
          "record",
          "vary"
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
      "name": "ridgeSolve",
      "path": [
        "statistics",
        "ridgeSolve"
      ],
      "description": "This function gives the coefficients `beta` that solve `(gram + lambda * P) beta = moment`. - `gram` is the symmetric matrix `X'X` of size `k`, in row order. The function reads only its lower triangle. - `moment` is the vector `X'y` of length `k`. - With `lambda` 0, the result is the ordinary least-squares fit.",
      "params": [
        "gram",
        "moment",
        "lambda",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "gram": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "moment": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "lambda": {
            "type": "number"
          },
          "options": {
            "$ref": "#/$defs/RidgeOptions"
          }
        },
        "required": [
          "gram",
          "moment",
          "lambda"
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
    },
    {
      "name": "robustScale",
      "path": [
        "statistics",
        "robustScale"
      ],
      "description": "The robust standard deviation of a sample: the MAD divided by 0.6745. When the MAD is 0, it is 1.253314 times the mean absolute deviation from the median. For a normal law, the two estimate the standard deviation. One value far out does not move the MAD much. Equal values give 0. The function refuses an empty list and a value that is not finite.",
      "params": [
        "values"
      ],
      "input": {
        "type": "object",
        "properties": {
          "values": {
            "type": "array",
            "items": {
              "type": "number"
            }
          }
        },
        "required": [
          "values"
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
      "name": "rooflineAt",
      "path": [
        "statistics",
        "rooflineAt"
      ],
      "description": "This function gives the value of a roofline fit: the smaller of `a × x` and `b × u`.",
      "params": [
        "fit",
        "x",
        "u"
      ],
      "input": {
        "type": "object",
        "properties": {
          "fit": {
            "type": "object",
            "properties": {
              "a": {
                "type": "number",
                "description": "The factor of the first limit. It is `Infinity` when no row is bound by `x`."
              },
              "b": {
                "type": "number",
                "description": "The factor of the second limit. It is `Infinity` when no row is bound by `u`."
              }
            },
            "required": [
              "a",
              "b"
            ]
          },
          "x": {
            "type": "number"
          },
          "u": {
            "type": "number"
          }
        },
        "required": [
          "fit",
          "x",
          "u"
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
      "name": "runningMean",
      "path": [
        "statistics",
        "runningMean"
      ],
      "description": "This function gives the mean of the values: `sum / n`. It throws a RangeError for the empty summary.",
      "params": [
        "s"
      ],
      "input": {
        "type": "object",
        "properties": {
          "s": {
            "$ref": "#/$defs/RunningSummary"
          }
        },
        "required": [
          "s"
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
      "name": "runningOf",
      "path": [
        "statistics",
        "runningOf"
      ],
      "description": "This function gives the summary of the values of a list or another iterable, in their order.",
      "params": [
        "values"
      ],
      "input": {
        "type": "object",
        "properties": {
          "values": {
            "type": "array",
            "items": {
              "type": "number"
            },
            "x-procedures-codec": "iterable"
          }
        },
        "required": [
          "values"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RunningSummary"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "runningSd",
      "path": [
        "statistics",
        "runningSd"
      ],
      "description": "This function gives the sample standard deviation of the values (the divisor is n - 1). It needs 2 values or more. Equal values give exactly 0, as `sd` gives. A rounding error cannot make the result NaN.",
      "params": [
        "s"
      ],
      "input": {
        "type": "object",
        "properties": {
          "s": {
            "$ref": "#/$defs/RunningSummary"
          }
        },
        "required": [
          "s"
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
      "name": "saltelliIndices",
      "path": [
        "statistics",
        "saltelliIndices"
      ],
      "description": "This function gives the first-order and the total Sobol index of each factor from the outputs of a Saltelli design. It uses the same estimators as `sobolIndices`, but it needs no model: the caller gives the outputs.",
      "params": [
        "rows"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rows": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/SaltelliRow"
            },
            "description": "The outputs of each row, all finite. There is one row or more, and each row has the same number of factors."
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
          "$ref": "#/$defs/SaltelliIndex"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "sampleTotalInterval",
      "path": [
        "statistics",
        "sampleTotalInterval"
      ],
      "description": "A bootstrap interval of the total of a population from a uniform sample of `m` of its `n` items, drawn without replacement. The estimate is `scale * sum(values)`. Each run draws `m` values with replacement, as `bootstrap` does. The deviation of each run from the sum of the sample gets the factor `scale * sqrt(1 - m / n)`, the finite population correction. When `m` is `n`, the interval is the estimate.",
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
            "$ref": "#/$defs/SampleTotalOptions"
          }
        },
        "required": [
          "values",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Interval"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "scaledProbabilities",
      "path": [
        "statistics",
        "scaledProbabilities"
      ],
      "description": "This function gives the probabilities of a forecast after the map `scaling`. A probability of 0 stays 0. The function throws a RangeError when the lists do not have the same length, and when no probability is over 0. It also throws for a bad probability and for a parameter that is not finite.",
      "params": [
        "probabilities",
        "scaling"
      ],
      "input": {
        "type": "object",
        "properties": {
          "probabilities": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "scaling": {
            "$ref": "#/$defs/VectorScaling"
          }
        },
        "required": [
          "probabilities",
          "scaling"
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
    },
    {
      "name": "sd",
      "path": [
        "statistics",
        "sd"
      ],
      "description": "The sample standard deviation (the divisor is n - 1). It needs 2 values or more. Equal values give exactly 0. The rounding of the mean gives a small number that is not 0 for some equal values, so the function examines them first.",
      "params": [
        "values"
      ],
      "input": {
        "type": "object",
        "properties": {
          "values": {
            "type": "array",
            "items": {
              "type": "number"
            }
          }
        },
        "required": [
          "values"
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
      "name": "selectRatingModel",
      "path": [
        "statistics",
        "selectRatingModel"
      ],
      "description": "The choice of a rating model by the log-loss on held-out picks. Each model learns from the first picks of the log and forecasts the last `holdout` part. All models use the tie parameter of the Bradley-Terry fit of the first picks. Thus the strengths are the only difference. Two equal scores keep the order of `models`. Each pick has the weight 1.",
      "params": [
        "items",
        "comparisons",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "items": {
            "type": "number"
          },
          "comparisons": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PairComparison"
            }
          },
          "options": {
            "$ref": "#/$defs/RatingModelOptions"
          }
        },
        "required": [
          "items",
          "comparisons"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RatingModelChoice"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "setsReliability",
      "path": [
        "statistics",
        "setsReliability"
      ],
      "description": "This function gives the chance that at least `atLeast` of the sets work. A set works when each of its parts works. Each part works or fails alone, with its chance in `chances`. Two sets can share parts, so they can fail together.",
      "params": [
        "sets",
        "chances",
        "ring",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "sets": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {
                "type": "number"
              }
            },
            "description": "The indices of the parts of each set, in any order."
          },
          "chances": {
            "type": "array",
            "items": {},
            "description": "The chance that each part works, from zero to one of the ring."
          },
          "ring": {
            "$ref": "#/$defs/SetsReliabilityRing_N",
            "description": "The arithmetic of the chances."
          },
          "options": {
            "$ref": "#/$defs/SetsReliabilityOptions",
            "description": "The count of the sets and the budget."
          }
        },
        "required": [
          "sets",
          "chances",
          "ring"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_SetsReliability_N_SetsReliabilityOverBudget_N"
      },
      "generics": [
        "N"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "signFlipTest",
      "path": [
        "statistics",
        "signFlipTest"
      ],
      "description": "The sign-flip test of a sum of terms. Under the null, each term has the sign + or - with equal chance. The statistic is the absolute value of the sum. A weighted mean of paired differences is such a sum: give the terms `w[i] * d[i]`.",
      "params": [
        "terms",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "terms": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "options": {
            "$ref": "#/$defs/SignFlipOptions"
          }
        },
        "required": [
          "terms"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/SignFlipResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "signTest",
      "path": [
        "statistics",
        "signTest"
      ],
      "description": "The sign test of paired results: `better` inputs where the candidate wins and `worse` where it loses. The ties do not count. One-sided (the default), it is the p of `better` wins or more if the two are equal. Two-sided, it is two times the tail of the larger count, at most 1. The one-sided p is equal to `signTestP` of packing.",
      "params": [
        "better",
        "worse",
        "sides"
      ],
      "input": {
        "type": "object",
        "properties": {
          "better": {
            "type": "number"
          },
          "worse": {
            "type": "number"
          },
          "sides": {
            "enum": [
              1,
              2
            ]
          }
        },
        "required": [
          "better",
          "worse"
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
      "name": "signTestPower",
      "path": [
        "statistics",
        "signTestPower"
      ],
      "description": "The smallest number of wins out of `n` that the sign test calls significant at `level`. It is undefined when even n wins out of n are not enough. Use it before a run, to know how many inputs a claim needs.",
      "params": [
        "n",
        "level",
        "sides"
      ],
      "input": {
        "type": "object",
        "properties": {
          "n": {
            "type": "number"
          },
          "level": {
            "type": "number"
          },
          "sides": {
            "enum": [
              1,
              2
            ]
          }
        },
        "required": [
          "n"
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
      "name": "sliceResponse",
      "path": [
        "statistics",
        "sliceResponse"
      ],
      "description": "This function gives a view of a measure over one dimension of a parsed record: - `curve`: the fitted value at each level, or at `steps` values of a continuous dimension, with its band. - `points`: the measured points that match the held values. This list is empty when no point matches them. - `absent`: the points that match the held values and have no value of the measure, each with its reason. A chart can draw each reason apart. - `held`: the value of each other dimension. - `error`: the held-out error.",
      "params": [
        "record",
        "measure",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "record": {
            "$ref": "#/$defs/ResponseRecord"
          },
          "measure": {
            "type": "string"
          },
          "options": {
            "$ref": "#/$defs/ResponseSliceOptions"
          }
        },
        "required": [
          "record",
          "measure",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ResponseSlice"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "smoothLawScores",
      "path": [
        "statistics",
        "smoothLawScores"
      ],
      "description": "This function gives the mean log density of the values under each smooth law, at the closed-form fit of that law. Each law has 2 fitted numbers, so the function adds no penalty. The uniform, the shifted exponential and the Pareto law take the smallest value as their lower limit. This fitted end helps them at small sizes. All values are exact maximum likelihoods. The function throws a RangeError for an empty list, for a value that is not positive and finite, or for equal values.",
      "params": [
        "values"
      ],
      "input": {
        "type": "object",
        "properties": {
          "values": {
            "type": "array",
            "items": {
              "type": "number"
            }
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
          "$ref": "#/$defs/SmoothLawScore"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "sobolIndices",
      "path": [
        "statistics",
        "sobolIndices"
      ],
      "description": "This function gives the first-order and the total Sobol index of each dimension of a record, for the model of `measure`. The indices are of the prediction of the model, not of the measured points.",
      "params": [
        "record",
        "measure",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "record": {
            "type": "object",
            "properties": {
              "dimensions": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/ResponseDimension"
                },
                "description": "The dimensions that the points vary."
              },
              "models": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/ResponseModel"
                },
                "description": "The fitted models, one for each measure."
              }
            },
            "required": [
              "dimensions",
              "models"
            ]
          },
          "measure": {
            "type": "string"
          },
          "options": {
            "$ref": "#/$defs/SobolOptions"
          }
        },
        "required": [
          "record",
          "measure"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/SobolIndices"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "sorted",
      "path": [
        "statistics",
        "sorted"
      ],
      "description": "A new list with the values from the smallest to the largest.",
      "params": [
        "values"
      ],
      "input": {
        "type": "object",
        "properties": {
          "values": {
            "type": "array",
            "items": {
              "type": "number"
            }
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
          "type": "number"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "spearman",
      "path": [
        "statistics",
        "spearman"
      ],
      "description": "The Spearman rank correlation: the Pearson correlation of the ranks, with mean ranks for ties. The value is from -1 to 1. When one list has no spread, the value is 0. It is equal to `pearson` of the ranks, and to the copy in the backtest of highways.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "b": {
            "type": "array",
            "items": {
              "type": "number"
            }
          }
        },
        "required": [
          "a",
          "b"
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
      "name": "splitAtSteps",
      "path": [
        "statistics",
        "splitAtSteps"
      ],
      "description": "This function sorts a copy of the values and starts a new cluster at each step that is larger than `step`. A step is the next value divided by the value before it, minus 1. Thus 0.1 is a step of 10 %. A step equal to `step` is in the cluster.",
      "params": [
        "values",
        "step"
      ],
      "input": {
        "type": "object",
        "properties": {
          "values": {
            "type": "array",
            "items": {
              "type": "number"
            },
            "description": "The values, each a finite number more than 0. The order is free"
          },
          "step": {
            "type": "number",
            "description": "The largest step in a cluster, a finite number of 0 or more"
          }
        },
        "required": [
          "values",
          "step"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "items": {
            "type": "number"
          }
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "splitHoldout",
      "path": [
        "statistics",
        "splitHoldout"
      ],
      "description": "This function gives a holdout of some methods of rates on a split that the caller gives.",
      "params": [
        "fit",
        "score",
        "methods"
      ],
      "input": {
        "type": "object",
        "properties": {
          "fit": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/RateUnit"
            },
            "description": "The fit part of each unit"
          },
          "score": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/RateUnit"
            },
            "description": "The score part of each unit, in the order of `fit`"
          },
          "methods": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "object",
              "description": "One call of a pure procedure, as data, for the function (fit: readonly U[]) => readonly number[]. It reads each parameter as {\"$ref\": \"<name>\"}: fit.",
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
                  "fit"
                ],
                "inputs": [
                  {
                    "type": "array",
                    "items": {
                      "$ref": "#/$defs/RateUnit"
                    }
                  }
                ],
                "output": {
                  "type": "array",
                  "items": {
                    "type": "number"
                  }
                }
              }
            },
            "description": "The methods by their names. Each method gives a rate of 0 or more for each unit of the fit part, in the order of the units."
          }
        },
        "required": [
          "fit",
          "score",
          "methods"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/SplitHoldout"
      },
      "generics": [
        "U"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "stratifiedRecall",
      "path": [
        "statistics",
        "stratifiedRecall"
      ],
      "description": "This function gives the recall of a population from a labeled sample with strata, and its interval. Use it when each stratum has its own rate of labels. An example is many labels near the threshold and few labels far below it.",
      "params": [
        "strata",
        "z"
      ],
      "input": {
        "type": "object",
        "properties": {
          "strata": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/RecallStratum"
            },
            "description": "The strata. They do not overlap, and together they hold each item of the population that can be positive."
          },
          "z": {
            "type": "number",
            "description": "The z of the interval. The default is `Z95`."
          }
        },
        "required": [
          "strata"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/StratifiedRecall"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "strengthToRating",
      "path": [
        "statistics",
        "strengthToRating"
      ],
      "description": "The rating of a log-strength: `center + scale * strength / ln(base)`. The defaults give `1500 + 400 * log10(e) * strength`. Thus `eloExpected` of two ratings is the Bradley-Terry win probability.",
      "params": [
        "strength",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "strength": {
            "type": "number"
          },
          "options": {
            "$ref": "#/$defs/RatingScale"
          }
        },
        "required": [
          "strength"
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
      "name": "summarize",
      "path": [
        "statistics",
        "summarize"
      ],
      "params": [
        "values"
      ],
      "input": {
        "type": "object",
        "properties": {
          "values": {
            "type": "array",
            "items": {
              "type": "number"
            }
          }
        },
        "required": [
          "values"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Summary"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "surfaceResponse",
      "path": [
        "statistics",
        "surfaceResponse"
      ],
      "description": "This function gives the view of `sliceResponse` over two dimensions. The fields `x` and `y` are the two axes, and `cells` has one row for each value of `y`. The rules of the held values, of the matching points and of the band are the rules of `sliceResponse`. The function also throws a RangeError when the two varied dimensions are one dimension. It throws when a conditional dimension varies with its parent, and when two varied dimensions need no common level.",
      "params": [
        "record",
        "measure",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "record": {
            "$ref": "#/$defs/ResponseRecord"
          },
          "measure": {
            "type": "string"
          },
          "options": {
            "$ref": "#/$defs/ResponseSurfaceOptions"
          }
        },
        "required": [
          "record",
          "measure",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ResponseSurface"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "survivalAt",
      "path": [
        "statistics",
        "survivalAt"
      ],
      "description": "This function gives the chance that the time to the event is more than `time`. After the last observed time, the chance is 0 if the curve got to 0. Else the function gives `undefined`: no read.",
      "params": [
        "curve",
        "time"
      ],
      "input": {
        "type": "object",
        "properties": {
          "curve": {
            "$ref": "#/$defs/SurvivalCurve"
          },
          "time": {
            "type": "number"
          }
        },
        "required": [
          "curve",
          "time"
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
      "name": "survivalBand",
      "path": [
        "statistics",
        "survivalBand"
      ],
      "description": "This function gives the pointwise interval of the chance of a curve at `time`, from the Greenwood standard error.",
      "params": [
        "curve",
        "time",
        "z"
      ],
      "input": {
        "type": "object",
        "properties": {
          "curve": {
            "$ref": "#/$defs/SurvivalCurve",
            "description": "The curve, for example of `kaplanMeier`"
          },
          "time": {
            "type": "number",
            "description": "The time, a finite number of 0 or more"
          },
          "z": {
            "type": "number",
            "description": "The normal quantile of the level. The default `Z95` gives a 95% interval"
          }
        },
        "required": [
          "curve",
          "time"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/SurvivalBand"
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
      "name": "survivalBootstrap",
      "path": [
        "statistics",
        "survivalBootstrap"
      ],
      "description": "This function gives the percentile bootstrap interval of a statistic of some Kaplan-Meier curves, from their Greenwood reads.",
      "params": [
        "curves",
        "statistic",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "curves": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/GreenwoodRead"
              }
            },
            "description": "The reads of each curve, each list in the order of time"
          },
          "statistic": {
            "type": "object",
            "description": "The statistic of the chances of each curve, in the order of the curves and of their reads One call of a pure procedure, as data, for the function (chances: readonly (readonly number[])[]) => number. It reads each parameter as {\"$ref\": \"<name>\"}: chances.",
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
                "chances"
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
              "output": {
                "type": "number"
              }
            }
          },
          "options": {
            "$ref": "#/$defs/BootstrapOptions",
            "description": "The runs, the level, the seed and the quantile method, as for `bootstrap`"
          }
        },
        "required": [
          "curves",
          "statistic"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Interval"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "survivalBootstrapMany",
      "path": [
        "statistics",
        "survivalBootstrapMany"
      ],
      "description": "This function gives the percentile bootstrap intervals of some statistics of some Kaplan-Meier curves, from the same runs.",
      "params": [
        "curves",
        "statistics",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "curves": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/GreenwoodRead"
              }
            },
            "description": "The reads of each curve, each list in the order of time"
          },
          "statistics": {
            "type": "object",
            "description": "The statistics of the chances of each curve, in the order of the curves and of their reads One call of a pure procedure, as data, for the function (chances: readonly (readonly number[])[]) => readonly number[]. It reads each parameter as {\"$ref\": \"<name>\"}: chances.",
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
                "chances"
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
              "output": {
                "type": "array",
                "items": {
                  "type": "number"
                }
              }
            }
          },
          "options": {
            "$ref": "#/$defs/BootstrapOptions",
            "description": "The runs, the level, the seed and the quantile method, as for `bootstrap`"
          }
        },
        "required": [
          "curves",
          "statistics"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Interval"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "survivalCombination",
      "path": [
        "statistics",
        "survivalCombination"
      ],
      "description": "This function gives a weighted sum of the chances of one curve at some times, with its Greenwood standard error. The caller needs only the reads of `greenwoodRead`, not the full curve.",
      "params": [
        "terms",
        "z"
      ],
      "input": {
        "type": "object",
        "properties": {
          "terms": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/SurvivalTerm"
            },
            "description": "The reads and their weights"
          },
          "z": {
            "type": "number",
            "description": "The normal quantile of the level. The default `Z95` gives a 95% interval"
          }
        },
        "required": [
          "terms"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/SurvivalCombination"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "survivalDifference",
      "path": [
        "statistics",
        "survivalDifference"
      ],
      "description": "This function gives the change of the chance of a curve from `from` to `to`, with its Greenwood standard error and interval.",
      "params": [
        "curve",
        "from",
        "to",
        "z"
      ],
      "input": {
        "type": "object",
        "properties": {
          "curve": {
            "$ref": "#/$defs/SurvivalCurve",
            "description": "The curve, for example of `kaplanMeier`"
          },
          "from": {
            "type": "number",
            "description": "The first time, a finite number of 0 or more"
          },
          "to": {
            "type": "number",
            "description": "The second time, a finite number of 0 or more. It can be before `from`"
          },
          "z": {
            "type": "number",
            "description": "The normal quantile of the level. The default `Z95` gives a 95% interval"
          }
        },
        "required": [
          "curve",
          "from",
          "to"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/SurvivalDifference"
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
      "name": "survivalDifferenceOf",
      "path": [
        "statistics",
        "survivalDifferenceOf"
      ],
      "description": "This function gives the result of `survivalDifference` from two reads of `greenwoodRead`, with no curve. The two reads must come from one curve. The rules of the difference, its error and its interval are the rules of `survivalDifference`.",
      "params": [
        "from",
        "to",
        "z"
      ],
      "input": {
        "type": "object",
        "properties": {
          "from": {
            "$ref": "#/$defs/GreenwoodRead",
            "description": "The read at the first time"
          },
          "to": {
            "$ref": "#/$defs/GreenwoodRead",
            "description": "The read at the second time. Its time can be before the time of `from`"
          },
          "z": {
            "type": "number",
            "description": "The normal quantile of the level. The default `Z95` gives a 95% interval"
          }
        },
        "required": [
          "from",
          "to"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/SurvivalDifference"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "survivalQuantile",
      "path": [
        "statistics",
        "survivalQuantile"
      ],
      "description": "This function gives the quantile of a curve at the chance `p`: the earliest time at which the chance is `p` or less. Thus the median of the times is the chance 0.5, and the p90 of the times is the chance 0.1. The comparison has a tolerance of `1e-12`, so that a float error of a product does not move the quantile. The median is the quantile 0.5. When the curve does not get to `p`, the function gives `undefined`: no read.",
      "params": [
        "curve",
        "p"
      ],
      "input": {
        "type": "object",
        "properties": {
          "curve": {
            "$ref": "#/$defs/SurvivalCurve"
          },
          "p": {
            "type": "number"
          }
        },
        "required": [
          "curve",
          "p"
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
      "name": "survivalQuantileInterval",
      "path": [
        "statistics",
        "survivalQuantileInterval"
      ],
      "description": "This function gives the interval of the `p` quantile of a curve, the set of Brookmeyer and Crowley (1982). The set has each time at which the interval of the chance (`survivalBand`) holds `p`.",
      "params": [
        "curve",
        "p",
        "z"
      ],
      "input": {
        "type": "object",
        "properties": {
          "curve": {
            "$ref": "#/$defs/SurvivalCurve",
            "description": "The curve, for example of `kaplanMeier`"
          },
          "p": {
            "type": "number",
            "description": "The chance, more than 0 and less than 1. The median is 0.5"
          },
          "z": {
            "type": "number",
            "description": "The normal quantile of the level. The default `Z95` gives a 95% interval"
          }
        },
        "required": [
          "curve",
          "p"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/SurvivalQuantileInterval"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "tQuantile",
      "path": [
        "statistics",
        "tQuantile"
      ],
      "description": "This function gives the quantile of the Student t law. - Below `T_SERIES_DF` degrees of freedom, it is a bisection of the shares of the law (`betaShares`). - From `T_SERIES_DF`, it is the Cornish-Fisher series of the quantile.",
      "params": [
        "p",
        "df"
      ],
      "input": {
        "type": "object",
        "properties": {
          "p": {
            "type": "number",
            "description": "The share of the law below the result, above 0 and below 1."
          },
          "df": {
            "type": "number",
            "description": "The degrees of freedom, above 0."
          }
        },
        "required": [
          "p",
          "df"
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
      "name": "thinUnits",
      "path": [
        "statistics",
        "thinUnits"
      ],
      "description": "This function splits the count of each unit into two halves: each event goes to the fit half when `draw` gives `true`. Each half keeps the other fields of its unit, also the exposure. The draws go in the order of the units, and then in the order of the events.",
      "params": [
        "units",
        "draw"
      ],
      "input": {
        "type": "object",
        "properties": {
          "units": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/RateUnit"
            },
            "description": "The units"
          },
          "draw": {
            "type": "object",
            "description": "This function gives `true` for an event of the fit half, for example `() => random(seed).chance(0.5)` with one stream One call of a pure procedure, as data, for the function () => boolean.",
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
                "type": "boolean"
              }
            }
          }
        },
        "required": [
          "units",
          "draw"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "prefixItems": [
          {
            "type": "array",
            "items": {
              "$ref": "#/$defs/RateUnit"
            }
          },
          {
            "type": "array",
            "items": {
              "$ref": "#/$defs/RateUnit"
            }
          }
        ],
        "minItems": 2,
        "maxItems": 2
      },
      "generics": [
        "U"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "thinningHoldout",
      "path": [
        "statistics",
        "thinningHoldout"
      ],
      "description": "This function gives a holdout of some methods of rates by the thinning of the counts (`thinUnits`).",
      "params": [
        "units",
        "methods",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "units": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/RateUnit"
            },
            "description": "The units"
          },
          "methods": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "object",
              "description": "One call of a pure procedure, as data, for the function (fit: readonly U[]) => readonly number[]. It reads each parameter as {\"$ref\": \"<name>\"}: fit.",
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
                  "fit"
                ],
                "inputs": [
                  {
                    "type": "array",
                    "items": {
                      "$ref": "#/$defs/RateUnit"
                    }
                  }
                ],
                "output": {
                  "type": "array",
                  "items": {
                    "type": "number"
                  }
                }
              }
            },
            "description": "The methods by their names. Each method gives a rate of 0 or more for each unit of the fit half, in the order of the units."
          },
          "options": {
            "$ref": "#/$defs/ThinningHoldoutOptions",
            "description": "The draw of each event and the number of splits"
          }
        },
        "required": [
          "units",
          "methods",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ThinningHoldout"
      },
      "generics": [
        "U"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "timeWeightedMean",
      "path": [
        "statistics",
        "timeWeightedMean"
      ],
      "description": "This function gives the mean over time of a level from its readings, for example a gauge of memory. The level goes on a straight line between two readings. Thus each reading has the weight of the time around it. Many readings in a short time do not pull the mean. A missing reading does not move the mean of a steady level.",
      "params": [
        "times",
        "values"
      ],
      "input": {
        "type": "object",
        "properties": {
          "times": {
            "type": "array",
            "items": {
              "type": "number"
            },
            "description": "The time of each reading, in time order."
          },
          "values": {
            "type": "array",
            "items": {
              "type": "number"
            },
            "description": "The value of each reading, in the same order."
          }
        },
        "required": [
          "times",
          "values"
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
      "name": "totalCalibration",
      "path": [
        "statistics",
        "totalCalibration"
      ],
      "description": "This function compares the count of hits of independent predictions with the sum of their stated chances. The value `z` comes from the normal approximation. The three p values come from the exact Poisson binomial law (`poissonBinomial`), so they are also correct for few predictions. The time grows as the square of the count of predictions. The function throws a `RangeError` for an empty list and for a chance outside 0 to 1.",
      "params": [
        "forecasts"
      ],
      "input": {
        "type": "object",
        "properties": {
          "forecasts": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Forecast"
            }
          }
        },
        "required": [
          "forecasts"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/TotalCalibration"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "twoModesTest",
      "path": [
        "statistics",
        "twoModesTest"
      ],
      "description": "This function tells if a sample has two modes or one wide law. The values come in groups, for example the jobs of a gate.",
      "params": [
        "groups",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "groups": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {
                "type": "number"
              }
            },
            "description": "The values of each group: 3 groups or more, with 4 values or more outside each group"
          },
          "options": {
            "$ref": "#/$defs/TwoModesOptions"
          }
        },
        "required": [
          "groups"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/TwoModesTest"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "twoNormals",
      "path": [
        "statistics",
        "twoNormals"
      ],
      "description": "This function fits two normal laws to a sample by the highest likelihood (the EM algorithm). It starts from five splits of the sorted values and gives the best end, so it uses no random numbers. The fit always gives two modes: `twoModesTest` tells if they are real.",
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
            },
            "description": "The values, 4 or more, that are not all equal"
          },
          "options": {
            "$ref": "#/$defs/TwoNormalsOptions"
          }
        },
        "required": [
          "values"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/TwoNormals"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "twoSamplePermutation",
      "path": [
        "statistics",
        "twoSamplePermutation"
      ],
      "description": "The two-sample permutation test (a split of the pooled values). It needs no normal distribution and no pairs, so it compares groups of different sizes. The p holds only if the values of the two groups can change places under the null.",
      "params": [
        "a",
        "b",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "b": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "options": {
            "$ref": "#/$defs/TwoSamplePermutationOptions"
          }
        },
        "required": [
          "a",
          "b"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/TwoSamplePermutationResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "uStatisticInterval",
      "path": [
        "statistics",
        "uStatisticInterval"
      ],
      "description": "This function gives the interval of a total over all the sets of `r` units of a population. The data is a uniform sample of `m` of the `n` units, without replacement. An example is the count of crossings between all pairs of routes. The input is the total of each sampled unit: the sum of the kernel over the sets of `r` sampled units that hold the unit. Thus the sum of the totals is `r * S`, with `S` the total of the sample. The kernel is symmetric.",
      "params": [
        "totals",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "totals": {
            "type": "array",
            "items": {
              "type": "number"
            },
            "description": "The total of each unit of the sample. The sample has more units than `r`."
          },
          "options": {
            "$ref": "#/$defs/UStatisticOptions",
            "description": "The order, the population, the method, the level and the range of the kernel."
          }
        },
        "required": [
          "totals",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/UStatisticInterval"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "vectorScaling",
      "path": [
        "statistics",
        "vectorScaling"
      ],
      "description": "This function fits the map of vector scaling to `forecasts` of `classes` classes, by the maximum of the posterior.",
      "params": [
        "classes",
        "forecasts",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "classes": {
            "type": "number"
          },
          "forecasts": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ClassForecast"
            }
          },
          "options": {
            "$ref": "#/$defs/VectorScalingOptions"
          }
        },
        "required": [
          "classes",
          "forecasts"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/VectorScalingFit"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "weightedBernoulliTest",
      "path": [
        "statistics",
        "weightedBernoulliTest"
      ],
      "description": "This function gives the bounds of `P(S >= threshold)`, with S the sum of the weights of the successes of independent trials. The trial `i` has the chance `ps[i]` of a success and the weight `weights[i]`.",
      "params": [
        "threshold",
        "ps",
        "weights",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "threshold": {
            "type": "number",
            "description": "The value of the sum, a finite number. A threshold of 0 or less gives 1."
          },
          "ps": {
            "type": "array",
            "items": {
              "type": "number"
            },
            "description": "The chance of a success of each trial, from 0 to 1."
          },
          "weights": {
            "type": "array",
            "items": {
              "type": "number"
            },
            "description": "The weight of each trial, a finite number of 0 or more. The list has the length of `ps`."
          },
          "options": {
            "$ref": "#/$defs/WeightedTailOptions",
            "description": "The count of grid steps."
          }
        },
        "required": [
          "threshold",
          "ps",
          "weights"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/WeightedTail"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "whenHolds",
      "path": [
        "statistics",
        "whenHolds"
      ],
      "description": "This function gives true when a place has the condition of a dimension. A dimension with no condition is present.",
      "params": [
        "dimension",
        "values"
      ],
      "input": {
        "type": "object",
        "properties": {
          "dimension": {
            "$ref": "#/$defs/ResponseDimension"
          },
          "values": {
            "type": "object",
            "properties": {},
            "additionalProperties": {}
          }
        },
        "required": [
          "dimension",
          "values"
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
      "name": "wilson",
      "path": [
        "statistics",
        "wilson"
      ],
      "description": "The Wilson score interval of `k` successes in `n` trials (Wilson, 1927). It keeps its level for a small n and for a proportion near 0 or 1, where the normal interval does not. For n = 0 the interval is 0 to 1.",
      "params": [
        "k",
        "n",
        "z"
      ],
      "input": {
        "type": "object",
        "properties": {
          "k": {
            "type": "number"
          },
          "n": {
            "type": "number"
          },
          "z": {
            "type": "number"
          }
        },
        "required": [
          "k",
          "n"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Proportion"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "wilsonSampleSize",
      "path": [
        "statistics",
        "wilsonSampleSize"
      ],
      "description": "The smallest number of trials `n` at which the Wilson lower end reaches `target`, when the true proportion is `expected`. Each `n` takes `round(expected × n)` successes. The function gives `undefined` when `expected` is not above `target`, or when no `n` up to `max` reaches it. An audit of an agreement uses it to fix its size.",
      "params": [
        "target",
        "expected",
        "z",
        "max"
      ],
      "input": {
        "type": "object",
        "properties": {
          "target": {
            "type": "number"
          },
          "expected": {
            "type": "number"
          },
          "z": {
            "type": "number"
          },
          "max": {
            "type": "number"
          }
        },
        "required": [
          "target",
          "expected"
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
    }
  ],
  "exempt": [
    {
      "name": "bootstrapSeparable",
      "reason": "input-not-json",
      "detail": "model: an object with the method design"
    },
    {
      "name": "crossedEffects",
      "reason": "output-not-json",
      "detail": "predict: a function"
    },
    {
      "name": "fitSeparable",
      "reason": "input-not-json",
      "detail": "model: an object with the method design"
    },
    {
      "name": "heldOutSeparable",
      "reason": "input-not-json",
      "detail": "model: an object with the method design"
    },
    {
      "name": "rankSeparable",
      "reason": "input-not-json",
      "detail": "models: an object with the method design"
    },
    {
      "name": "survivalDraw",
      "reason": "input-not-json",
      "detail": "r: an object with the method next"
    }
  ],
  "others": {
    "classes": [],
    "values": 32,
    "types": 223
  }
};
