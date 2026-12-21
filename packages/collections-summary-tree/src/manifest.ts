// The manifest of @mark1russell7/collections 0.12.6, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/collections",
  "version": "0.12.6",
  "entry": "./summary-tree",
  "namespace": [
    "collections",
    "summaryTree"
  ],
  "$defs": {
    "SummaryLocation_Leaf": {
      "type": "object",
      "properties": {
        "index": {
          "type": "number",
          "description": "The index of the leaf."
        },
        "leaf": {},
        "offset": {
          "type": "number",
          "description": "The position in the leaf: the target minus the key of the leaves before the leaf."
        }
      },
      "required": [
        "index",
        "offset"
      ]
    },
    "SummaryMonoid_Summary": {
      "type": "object",
      "properties": {
        "empty": {
          "description": "The summary of a sequence with no leaf. `combine(empty, s)` and `combine(s, empty)` are equal to `s`."
        },
        "combine": {
          "type": "object",
          "description": "This function gives the summary of a sequence from the summaries of its two parts, left first.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {}
          }
        }
      },
      "required": [
        "combine"
      ]
    },
    "SummaryMonoid_Summary_10": {
      "type": "object",
      "properties": {
        "empty": {
          "description": "The summary of a sequence with no leaf. `combine(empty, s)` and `combine(s, empty)` are equal to `s`."
        },
        "combine": {
          "type": "object",
          "description": "This function gives the summary of a sequence from the summaries of its two parts, left first.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {}
          }
        }
      },
      "required": [
        "combine"
      ]
    },
    "SummaryMonoid_Summary_11": {
      "type": "object",
      "properties": {
        "empty": {
          "description": "The summary of a sequence with no leaf. `combine(empty, s)` and `combine(s, empty)` are equal to `s`."
        },
        "combine": {
          "type": "object",
          "description": "This function gives the summary of a sequence from the summaries of its two parts, left first.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {}
          }
        }
      },
      "required": [
        "combine"
      ]
    },
    "SummaryMonoid_Summary_12": {
      "type": "object",
      "properties": {
        "empty": {
          "description": "The summary of a sequence with no leaf. `combine(empty, s)` and `combine(s, empty)` are equal to `s`."
        },
        "combine": {
          "type": "object",
          "description": "This function gives the summary of a sequence from the summaries of its two parts, left first.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {}
          }
        }
      },
      "required": [
        "combine"
      ]
    },
    "SummaryMonoid_Summary_13": {
      "type": "object",
      "properties": {
        "empty": {
          "description": "The summary of a sequence with no leaf. `combine(empty, s)` and `combine(s, empty)` are equal to `s`."
        },
        "combine": {
          "type": "object",
          "description": "This function gives the summary of a sequence from the summaries of its two parts, left first.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {}
          }
        }
      },
      "required": [
        "combine"
      ]
    },
    "SummaryMonoid_Summary_14": {
      "type": "object",
      "properties": {
        "empty": {
          "description": "The summary of a sequence with no leaf. `combine(empty, s)` and `combine(s, empty)` are equal to `s`."
        },
        "combine": {
          "type": "object",
          "description": "This function gives the summary of a sequence from the summaries of its two parts, left first.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {}
          }
        }
      },
      "required": [
        "combine"
      ]
    },
    "SummaryMonoid_Summary_15": {
      "type": "object",
      "properties": {
        "empty": {
          "description": "The summary of a sequence with no leaf. `combine(empty, s)` and `combine(s, empty)` are equal to `s`."
        },
        "combine": {
          "type": "object",
          "description": "This function gives the summary of a sequence from the summaries of its two parts, left first.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {}
          }
        }
      },
      "required": [
        "combine"
      ]
    },
    "SummaryMonoid_Summary_16": {
      "type": "object",
      "properties": {
        "empty": {
          "description": "The summary of a sequence with no leaf. `combine(empty, s)` and `combine(s, empty)` are equal to `s`."
        },
        "combine": {
          "type": "object",
          "description": "This function gives the summary of a sequence from the summaries of its two parts, left first.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {}
          }
        }
      },
      "required": [
        "combine"
      ]
    },
    "SummaryMonoid_Summary_19": {
      "type": "object",
      "properties": {
        "empty": {
          "description": "The summary of a sequence with no leaf. `combine(empty, s)` and `combine(s, empty)` are equal to `s`."
        },
        "combine": {
          "type": "object",
          "description": "This function gives the summary of a sequence from the summaries of its two parts, left first.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {}
          }
        }
      },
      "required": [
        "combine"
      ]
    },
    "SummaryMonoid_Summary_2": {
      "type": "object",
      "properties": {
        "empty": {
          "description": "The summary of a sequence with no leaf. `combine(empty, s)` and `combine(s, empty)` are equal to `s`."
        },
        "combine": {
          "type": "object",
          "description": "This function gives the summary of a sequence from the summaries of its two parts, left first.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {}
          }
        }
      },
      "required": [
        "combine"
      ]
    },
    "SummaryMonoid_Summary_20": {
      "type": "object",
      "properties": {
        "empty": {
          "description": "The summary of a sequence with no leaf. `combine(empty, s)` and `combine(s, empty)` are equal to `s`."
        },
        "combine": {
          "type": "object",
          "description": "This function gives the summary of a sequence from the summaries of its two parts, left first.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {}
          }
        }
      },
      "required": [
        "combine"
      ]
    },
    "SummaryMonoid_Summary_21": {
      "type": "object",
      "properties": {
        "empty": {
          "description": "The summary of a sequence with no leaf. `combine(empty, s)` and `combine(s, empty)` are equal to `s`."
        },
        "combine": {
          "type": "object",
          "description": "This function gives the summary of a sequence from the summaries of its two parts, left first.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {}
          }
        }
      },
      "required": [
        "combine"
      ]
    },
    "SummaryMonoid_Summary_3": {
      "type": "object",
      "properties": {
        "empty": {
          "description": "The summary of a sequence with no leaf. `combine(empty, s)` and `combine(s, empty)` are equal to `s`."
        },
        "combine": {
          "type": "object",
          "description": "This function gives the summary of a sequence from the summaries of its two parts, left first.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {}
          }
        }
      },
      "required": [
        "combine"
      ]
    },
    "SummaryMonoid_Summary_4": {
      "type": "object",
      "properties": {
        "empty": {
          "description": "The summary of a sequence with no leaf. `combine(empty, s)` and `combine(s, empty)` are equal to `s`."
        },
        "combine": {
          "type": "object",
          "description": "This function gives the summary of a sequence from the summaries of its two parts, left first.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {}
          }
        }
      },
      "required": [
        "combine"
      ]
    },
    "SummaryMonoid_Summary_5": {
      "type": "object",
      "properties": {
        "empty": {
          "description": "The summary of a sequence with no leaf. `combine(empty, s)` and `combine(s, empty)` are equal to `s`."
        },
        "combine": {
          "type": "object",
          "description": "This function gives the summary of a sequence from the summaries of its two parts, left first.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {}
          }
        }
      },
      "required": [
        "combine"
      ]
    },
    "SummaryMonoid_Summary_6": {
      "type": "object",
      "properties": {
        "empty": {
          "description": "The summary of a sequence with no leaf. `combine(empty, s)` and `combine(s, empty)` are equal to `s`."
        },
        "combine": {
          "type": "object",
          "description": "This function gives the summary of a sequence from the summaries of its two parts, left first.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {}
          }
        }
      },
      "required": [
        "combine"
      ]
    },
    "SummaryMonoid_Summary_8": {
      "type": "object",
      "properties": {
        "empty": {
          "description": "The summary of a sequence with no leaf. `combine(empty, s)` and `combine(s, empty)` are equal to `s`."
        },
        "combine": {
          "type": "object",
          "description": "This function gives the summary of a sequence from the summaries of its two parts, left first.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {}
          }
        }
      },
      "required": [
        "combine"
      ]
    },
    "SummaryMonoid_Summary_9": {
      "type": "object",
      "properties": {
        "empty": {
          "description": "The summary of a sequence with no leaf. `combine(empty, s)` and `combine(s, empty)` are equal to `s`."
        },
        "combine": {
          "type": "object",
          "description": "This function gives the summary of a sequence from the summaries of its two parts, left first.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {}
          }
        }
      },
      "required": [
        "combine"
      ]
    },
    "SummaryNode_Leaf_Summary": {
      "type": "object",
      "properties": {
        "left": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary"
            }
          ]
        },
        "leaf": {},
        "own": {
          "description": "The summary of the leaf of this node only."
        },
        "inner": {
          "description": "The summary of the leaves of the left subtree and the leaf of this node. A copy with the same left subtree and leaf keeps it."
        },
        "right": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary"
            }
          ]
        },
        "height": {
          "type": "number"
        },
        "size": {
          "type": "number"
        },
        "summary": {
          "description": "The summary of all the leaves of this subtree."
        }
      },
      "required": [
        "left",
        "right",
        "height",
        "size"
      ]
    },
    "SummaryNode_Leaf_Summary_10": {
      "type": "object",
      "properties": {
        "left": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_10"
            }
          ]
        },
        "leaf": {},
        "own": {
          "description": "The summary of the leaf of this node only."
        },
        "inner": {
          "description": "The summary of the leaves of the left subtree and the leaf of this node. A copy with the same left subtree and leaf keeps it."
        },
        "right": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_10"
            }
          ]
        },
        "height": {
          "type": "number"
        },
        "size": {
          "type": "number"
        },
        "summary": {
          "description": "The summary of all the leaves of this subtree."
        }
      },
      "required": [
        "left",
        "right",
        "height",
        "size"
      ]
    },
    "SummaryNode_Leaf_Summary_11": {
      "type": "object",
      "properties": {
        "left": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_11"
            }
          ]
        },
        "leaf": {},
        "own": {
          "description": "The summary of the leaf of this node only."
        },
        "inner": {
          "description": "The summary of the leaves of the left subtree and the leaf of this node. A copy with the same left subtree and leaf keeps it."
        },
        "right": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_11"
            }
          ]
        },
        "height": {
          "type": "number"
        },
        "size": {
          "type": "number"
        },
        "summary": {
          "description": "The summary of all the leaves of this subtree."
        }
      },
      "required": [
        "left",
        "right",
        "height",
        "size"
      ]
    },
    "SummaryNode_Leaf_Summary_12": {
      "type": "object",
      "properties": {
        "left": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_12"
            }
          ]
        },
        "leaf": {},
        "own": {
          "description": "The summary of the leaf of this node only."
        },
        "inner": {
          "description": "The summary of the leaves of the left subtree and the leaf of this node. A copy with the same left subtree and leaf keeps it."
        },
        "right": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_12"
            }
          ]
        },
        "height": {
          "type": "number"
        },
        "size": {
          "type": "number"
        },
        "summary": {
          "description": "The summary of all the leaves of this subtree."
        }
      },
      "required": [
        "left",
        "right",
        "height",
        "size"
      ]
    },
    "SummaryNode_Leaf_Summary_13": {
      "type": "object",
      "properties": {
        "left": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_13"
            }
          ]
        },
        "leaf": {},
        "own": {
          "description": "The summary of the leaf of this node only."
        },
        "inner": {
          "description": "The summary of the leaves of the left subtree and the leaf of this node. A copy with the same left subtree and leaf keeps it."
        },
        "right": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_13"
            }
          ]
        },
        "height": {
          "type": "number"
        },
        "size": {
          "type": "number"
        },
        "summary": {
          "description": "The summary of all the leaves of this subtree."
        }
      },
      "required": [
        "left",
        "right",
        "height",
        "size"
      ]
    },
    "SummaryNode_Leaf_Summary_14": {
      "type": "object",
      "properties": {
        "left": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_14"
            }
          ]
        },
        "leaf": {},
        "own": {
          "description": "The summary of the leaf of this node only."
        },
        "inner": {
          "description": "The summary of the leaves of the left subtree and the leaf of this node. A copy with the same left subtree and leaf keeps it."
        },
        "right": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_14"
            }
          ]
        },
        "height": {
          "type": "number"
        },
        "size": {
          "type": "number"
        },
        "summary": {
          "description": "The summary of all the leaves of this subtree."
        }
      },
      "required": [
        "left",
        "right",
        "height",
        "size"
      ]
    },
    "SummaryNode_Leaf_Summary_15": {
      "type": "object",
      "properties": {
        "left": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_15"
            }
          ]
        },
        "leaf": {},
        "own": {
          "description": "The summary of the leaf of this node only."
        },
        "inner": {
          "description": "The summary of the leaves of the left subtree and the leaf of this node. A copy with the same left subtree and leaf keeps it."
        },
        "right": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_15"
            }
          ]
        },
        "height": {
          "type": "number"
        },
        "size": {
          "type": "number"
        },
        "summary": {
          "description": "The summary of all the leaves of this subtree."
        }
      },
      "required": [
        "left",
        "right",
        "height",
        "size"
      ]
    },
    "SummaryNode_Leaf_Summary_18": {
      "type": "object",
      "properties": {
        "left": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_18"
            }
          ]
        },
        "leaf": {},
        "own": {
          "description": "The summary of the leaf of this node only."
        },
        "inner": {
          "description": "The summary of the leaves of the left subtree and the leaf of this node. A copy with the same left subtree and leaf keeps it."
        },
        "right": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_18"
            }
          ]
        },
        "height": {
          "type": "number"
        },
        "size": {
          "type": "number"
        },
        "summary": {
          "description": "The summary of all the leaves of this subtree."
        }
      },
      "required": [
        "left",
        "right",
        "height",
        "size"
      ]
    },
    "SummaryNode_Leaf_Summary_19": {
      "type": "object",
      "properties": {
        "left": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_19"
            }
          ]
        },
        "leaf": {},
        "own": {
          "description": "The summary of the leaf of this node only."
        },
        "inner": {
          "description": "The summary of the leaves of the left subtree and the leaf of this node. A copy with the same left subtree and leaf keeps it."
        },
        "right": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_19"
            }
          ]
        },
        "height": {
          "type": "number"
        },
        "size": {
          "type": "number"
        },
        "summary": {
          "description": "The summary of all the leaves of this subtree."
        }
      },
      "required": [
        "left",
        "right",
        "height",
        "size"
      ]
    },
    "SummaryNode_Leaf_Summary_2": {
      "type": "object",
      "properties": {
        "left": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_2"
            }
          ]
        },
        "leaf": {},
        "own": {
          "description": "The summary of the leaf of this node only."
        },
        "inner": {
          "description": "The summary of the leaves of the left subtree and the leaf of this node. A copy with the same left subtree and leaf keeps it."
        },
        "right": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_2"
            }
          ]
        },
        "height": {
          "type": "number"
        },
        "size": {
          "type": "number"
        },
        "summary": {
          "description": "The summary of all the leaves of this subtree."
        }
      },
      "required": [
        "left",
        "right",
        "height",
        "size"
      ]
    },
    "SummaryNode_Leaf_Summary_20": {
      "type": "object",
      "properties": {
        "left": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_20"
            }
          ]
        },
        "leaf": {},
        "own": {
          "description": "The summary of the leaf of this node only."
        },
        "inner": {
          "description": "The summary of the leaves of the left subtree and the leaf of this node. A copy with the same left subtree and leaf keeps it."
        },
        "right": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_20"
            }
          ]
        },
        "height": {
          "type": "number"
        },
        "size": {
          "type": "number"
        },
        "summary": {
          "description": "The summary of all the leaves of this subtree."
        }
      },
      "required": [
        "left",
        "right",
        "height",
        "size"
      ]
    },
    "SummaryNode_Leaf_Summary_3": {
      "type": "object",
      "properties": {
        "left": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_3"
            }
          ]
        },
        "leaf": {},
        "own": {
          "description": "The summary of the leaf of this node only."
        },
        "inner": {
          "description": "The summary of the leaves of the left subtree and the leaf of this node. A copy with the same left subtree and leaf keeps it."
        },
        "right": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_3"
            }
          ]
        },
        "height": {
          "type": "number"
        },
        "size": {
          "type": "number"
        },
        "summary": {
          "description": "The summary of all the leaves of this subtree."
        }
      },
      "required": [
        "left",
        "right",
        "height",
        "size"
      ]
    },
    "SummaryNode_Leaf_Summary_4": {
      "type": "object",
      "properties": {
        "left": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_4"
            }
          ]
        },
        "leaf": {},
        "own": {
          "description": "The summary of the leaf of this node only."
        },
        "inner": {
          "description": "The summary of the leaves of the left subtree and the leaf of this node. A copy with the same left subtree and leaf keeps it."
        },
        "right": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_4"
            }
          ]
        },
        "height": {
          "type": "number"
        },
        "size": {
          "type": "number"
        },
        "summary": {
          "description": "The summary of all the leaves of this subtree."
        }
      },
      "required": [
        "left",
        "right",
        "height",
        "size"
      ]
    },
    "SummaryNode_Leaf_Summary_5": {
      "type": "object",
      "properties": {
        "left": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_5"
            }
          ]
        },
        "leaf": {},
        "own": {
          "description": "The summary of the leaf of this node only."
        },
        "inner": {
          "description": "The summary of the leaves of the left subtree and the leaf of this node. A copy with the same left subtree and leaf keeps it."
        },
        "right": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_5"
            }
          ]
        },
        "height": {
          "type": "number"
        },
        "size": {
          "type": "number"
        },
        "summary": {
          "description": "The summary of all the leaves of this subtree."
        }
      },
      "required": [
        "left",
        "right",
        "height",
        "size"
      ]
    },
    "SummaryNode_Leaf_Summary_6": {
      "type": "object",
      "properties": {
        "left": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_6"
            }
          ]
        },
        "leaf": {},
        "own": {
          "description": "The summary of the leaf of this node only."
        },
        "inner": {
          "description": "The summary of the leaves of the left subtree and the leaf of this node. A copy with the same left subtree and leaf keeps it."
        },
        "right": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_6"
            }
          ]
        },
        "height": {
          "type": "number"
        },
        "size": {
          "type": "number"
        },
        "summary": {
          "description": "The summary of all the leaves of this subtree."
        }
      },
      "required": [
        "left",
        "right",
        "height",
        "size"
      ]
    },
    "SummaryNode_Leaf_Summary_8": {
      "type": "object",
      "properties": {
        "left": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_8"
            }
          ]
        },
        "leaf": {},
        "own": {
          "description": "The summary of the leaf of this node only."
        },
        "inner": {
          "description": "The summary of the leaves of the left subtree and the leaf of this node. A copy with the same left subtree and leaf keeps it."
        },
        "right": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_8"
            }
          ]
        },
        "height": {
          "type": "number"
        },
        "size": {
          "type": "number"
        },
        "summary": {
          "description": "The summary of all the leaves of this subtree."
        }
      },
      "required": [
        "left",
        "right",
        "height",
        "size"
      ]
    },
    "SummaryNode_Leaf_Summary_9": {
      "type": "object",
      "properties": {
        "left": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_9"
            }
          ]
        },
        "leaf": {},
        "own": {
          "description": "The summary of the leaf of this node only."
        },
        "inner": {
          "description": "The summary of the leaves of the left subtree and the leaf of this node. A copy with the same left subtree and leaf keeps it."
        },
        "right": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_9"
            }
          ]
        },
        "height": {
          "type": "number"
        },
        "size": {
          "type": "number"
        },
        "summary": {
          "description": "The summary of all the leaves of this subtree."
        }
      },
      "required": [
        "left",
        "right",
        "height",
        "size"
      ]
    },
    "SummarySearch_Leaf_Summary": {
      "type": "object",
      "properties": {
        "index": {
          "type": "number",
          "description": "The index of the leaf."
        },
        "leaf": {},
        "before": {
          "description": "The summary of the leaves before the leaf."
        },
        "through": {
          "description": "The summary of the leaves before the leaf, and of the leaf."
        }
      },
      "required": [
        "index"
      ]
    },
    "SummarySpec_Leaf_Summary": {
      "type": "object",
      "properties": {
        "monoid": {
          "$ref": "#/$defs/SummaryMonoid_Summary"
        },
        "measure": {
          "type": "object",
          "description": "This function gives the summary of one leaf.",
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
              "leaf"
            ],
            "inputs": [
              {}
            ],
            "output": {}
          }
        },
        "merge": {
          "type": "object",
          "description": "This optional function joins two neighbor leaves at a seam into one leaf, or gives `undefined` to keep both. A seam is the place where `concat`, `append`, `prepend`, `splice`, `insert` or `remove` puts two leaves next to each other. The tree calls it once at each seam, and not between the leaves that one call inserts. `set` does not call it.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {},
            "undefinedForNull": true
          }
        }
      },
      "required": [
        "monoid",
        "measure"
      ]
    },
    "SummarySpec_Leaf_Summary_10": {
      "type": "object",
      "properties": {
        "monoid": {
          "$ref": "#/$defs/SummaryMonoid_Summary_10"
        },
        "measure": {
          "type": "object",
          "description": "This function gives the summary of one leaf.",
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
              "leaf"
            ],
            "inputs": [
              {}
            ],
            "output": {}
          }
        },
        "merge": {
          "type": "object",
          "description": "This optional function joins two neighbor leaves at a seam into one leaf, or gives `undefined` to keep both. A seam is the place where `concat`, `append`, `prepend`, `splice`, `insert` or `remove` puts two leaves next to each other. The tree calls it once at each seam, and not between the leaves that one call inserts. `set` does not call it.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {},
            "undefinedForNull": true
          }
        }
      },
      "required": [
        "monoid",
        "measure"
      ]
    },
    "SummarySpec_Leaf_Summary_11": {
      "type": "object",
      "properties": {
        "monoid": {
          "$ref": "#/$defs/SummaryMonoid_Summary_11"
        },
        "measure": {
          "type": "object",
          "description": "This function gives the summary of one leaf.",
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
              "leaf"
            ],
            "inputs": [
              {}
            ],
            "output": {}
          }
        },
        "merge": {
          "type": "object",
          "description": "This optional function joins two neighbor leaves at a seam into one leaf, or gives `undefined` to keep both. A seam is the place where `concat`, `append`, `prepend`, `splice`, `insert` or `remove` puts two leaves next to each other. The tree calls it once at each seam, and not between the leaves that one call inserts. `set` does not call it.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {},
            "undefinedForNull": true
          }
        }
      },
      "required": [
        "monoid",
        "measure"
      ]
    },
    "SummarySpec_Leaf_Summary_12": {
      "type": "object",
      "properties": {
        "monoid": {
          "$ref": "#/$defs/SummaryMonoid_Summary_12"
        },
        "measure": {
          "type": "object",
          "description": "This function gives the summary of one leaf.",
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
              "leaf"
            ],
            "inputs": [
              {}
            ],
            "output": {}
          }
        },
        "merge": {
          "type": "object",
          "description": "This optional function joins two neighbor leaves at a seam into one leaf, or gives `undefined` to keep both. A seam is the place where `concat`, `append`, `prepend`, `splice`, `insert` or `remove` puts two leaves next to each other. The tree calls it once at each seam, and not between the leaves that one call inserts. `set` does not call it.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {},
            "undefinedForNull": true
          }
        }
      },
      "required": [
        "monoid",
        "measure"
      ]
    },
    "SummarySpec_Leaf_Summary_13": {
      "type": "object",
      "properties": {
        "monoid": {
          "$ref": "#/$defs/SummaryMonoid_Summary_13"
        },
        "measure": {
          "type": "object",
          "description": "This function gives the summary of one leaf.",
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
              "leaf"
            ],
            "inputs": [
              {}
            ],
            "output": {}
          }
        },
        "merge": {
          "type": "object",
          "description": "This optional function joins two neighbor leaves at a seam into one leaf, or gives `undefined` to keep both. A seam is the place where `concat`, `append`, `prepend`, `splice`, `insert` or `remove` puts two leaves next to each other. The tree calls it once at each seam, and not between the leaves that one call inserts. `set` does not call it.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {},
            "undefinedForNull": true
          }
        }
      },
      "required": [
        "monoid",
        "measure"
      ]
    },
    "SummarySpec_Leaf_Summary_14": {
      "type": "object",
      "properties": {
        "monoid": {
          "$ref": "#/$defs/SummaryMonoid_Summary_14"
        },
        "measure": {
          "type": "object",
          "description": "This function gives the summary of one leaf.",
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
              "leaf"
            ],
            "inputs": [
              {}
            ],
            "output": {}
          }
        },
        "merge": {
          "type": "object",
          "description": "This optional function joins two neighbor leaves at a seam into one leaf, or gives `undefined` to keep both. A seam is the place where `concat`, `append`, `prepend`, `splice`, `insert` or `remove` puts two leaves next to each other. The tree calls it once at each seam, and not between the leaves that one call inserts. `set` does not call it.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {},
            "undefinedForNull": true
          }
        }
      },
      "required": [
        "monoid",
        "measure"
      ]
    },
    "SummarySpec_Leaf_Summary_15": {
      "type": "object",
      "properties": {
        "monoid": {
          "$ref": "#/$defs/SummaryMonoid_Summary_15"
        },
        "measure": {
          "type": "object",
          "description": "This function gives the summary of one leaf.",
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
              "leaf"
            ],
            "inputs": [
              {}
            ],
            "output": {}
          }
        },
        "merge": {
          "type": "object",
          "description": "This optional function joins two neighbor leaves at a seam into one leaf, or gives `undefined` to keep both. A seam is the place where `concat`, `append`, `prepend`, `splice`, `insert` or `remove` puts two leaves next to each other. The tree calls it once at each seam, and not between the leaves that one call inserts. `set` does not call it.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {},
            "undefinedForNull": true
          }
        }
      },
      "required": [
        "monoid",
        "measure"
      ]
    },
    "SummarySpec_Leaf_Summary_16": {
      "type": "object",
      "properties": {
        "monoid": {
          "$ref": "#/$defs/SummaryMonoid_Summary_16"
        },
        "measure": {
          "type": "object",
          "description": "This function gives the summary of one leaf.",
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
              "leaf"
            ],
            "inputs": [
              {}
            ],
            "output": {}
          }
        },
        "merge": {
          "type": "object",
          "description": "This optional function joins two neighbor leaves at a seam into one leaf, or gives `undefined` to keep both. A seam is the place where `concat`, `append`, `prepend`, `splice`, `insert` or `remove` puts two leaves next to each other. The tree calls it once at each seam, and not between the leaves that one call inserts. `set` does not call it.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {},
            "undefinedForNull": true
          }
        }
      },
      "required": [
        "monoid",
        "measure"
      ]
    },
    "SummarySpec_Leaf_Summary_19": {
      "type": "object",
      "properties": {
        "monoid": {
          "$ref": "#/$defs/SummaryMonoid_Summary_19"
        },
        "measure": {
          "type": "object",
          "description": "This function gives the summary of one leaf.",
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
              "leaf"
            ],
            "inputs": [
              {}
            ],
            "output": {}
          }
        },
        "merge": {
          "type": "object",
          "description": "This optional function joins two neighbor leaves at a seam into one leaf, or gives `undefined` to keep both. A seam is the place where `concat`, `append`, `prepend`, `splice`, `insert` or `remove` puts two leaves next to each other. The tree calls it once at each seam, and not between the leaves that one call inserts. `set` does not call it.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {},
            "undefinedForNull": true
          }
        }
      },
      "required": [
        "monoid",
        "measure"
      ]
    },
    "SummarySpec_Leaf_Summary_2": {
      "type": "object",
      "properties": {
        "monoid": {
          "$ref": "#/$defs/SummaryMonoid_Summary_2"
        },
        "measure": {
          "type": "object",
          "description": "This function gives the summary of one leaf.",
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
              "leaf"
            ],
            "inputs": [
              {}
            ],
            "output": {}
          }
        },
        "merge": {
          "type": "object",
          "description": "This optional function joins two neighbor leaves at a seam into one leaf, or gives `undefined` to keep both. A seam is the place where `concat`, `append`, `prepend`, `splice`, `insert` or `remove` puts two leaves next to each other. The tree calls it once at each seam, and not between the leaves that one call inserts. `set` does not call it.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {},
            "undefinedForNull": true
          }
        }
      },
      "required": [
        "monoid",
        "measure"
      ]
    },
    "SummarySpec_Leaf_Summary_20": {
      "type": "object",
      "properties": {
        "monoid": {
          "$ref": "#/$defs/SummaryMonoid_Summary_20"
        },
        "measure": {
          "type": "object",
          "description": "This function gives the summary of one leaf.",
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
              "leaf"
            ],
            "inputs": [
              {}
            ],
            "output": {}
          }
        },
        "merge": {
          "type": "object",
          "description": "This optional function joins two neighbor leaves at a seam into one leaf, or gives `undefined` to keep both. A seam is the place where `concat`, `append`, `prepend`, `splice`, `insert` or `remove` puts two leaves next to each other. The tree calls it once at each seam, and not between the leaves that one call inserts. `set` does not call it.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {},
            "undefinedForNull": true
          }
        }
      },
      "required": [
        "monoid",
        "measure"
      ]
    },
    "SummarySpec_Leaf_Summary_21": {
      "type": "object",
      "properties": {
        "monoid": {
          "$ref": "#/$defs/SummaryMonoid_Summary_21"
        },
        "measure": {
          "type": "object",
          "description": "This function gives the summary of one leaf.",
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
              "leaf"
            ],
            "inputs": [
              {}
            ],
            "output": {}
          }
        },
        "merge": {
          "type": "object",
          "description": "This optional function joins two neighbor leaves at a seam into one leaf, or gives `undefined` to keep both. A seam is the place where `concat`, `append`, `prepend`, `splice`, `insert` or `remove` puts two leaves next to each other. The tree calls it once at each seam, and not between the leaves that one call inserts. `set` does not call it.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {},
            "undefinedForNull": true
          }
        }
      },
      "required": [
        "monoid",
        "measure"
      ]
    },
    "SummarySpec_Leaf_Summary_3": {
      "type": "object",
      "properties": {
        "monoid": {
          "$ref": "#/$defs/SummaryMonoid_Summary_3"
        },
        "measure": {
          "type": "object",
          "description": "This function gives the summary of one leaf.",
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
              "leaf"
            ],
            "inputs": [
              {}
            ],
            "output": {}
          }
        },
        "merge": {
          "type": "object",
          "description": "This optional function joins two neighbor leaves at a seam into one leaf, or gives `undefined` to keep both. A seam is the place where `concat`, `append`, `prepend`, `splice`, `insert` or `remove` puts two leaves next to each other. The tree calls it once at each seam, and not between the leaves that one call inserts. `set` does not call it.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {},
            "undefinedForNull": true
          }
        }
      },
      "required": [
        "monoid",
        "measure"
      ]
    },
    "SummarySpec_Leaf_Summary_4": {
      "type": "object",
      "properties": {
        "monoid": {
          "$ref": "#/$defs/SummaryMonoid_Summary_4"
        },
        "measure": {
          "type": "object",
          "description": "This function gives the summary of one leaf.",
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
              "leaf"
            ],
            "inputs": [
              {}
            ],
            "output": {}
          }
        },
        "merge": {
          "type": "object",
          "description": "This optional function joins two neighbor leaves at a seam into one leaf, or gives `undefined` to keep both. A seam is the place where `concat`, `append`, `prepend`, `splice`, `insert` or `remove` puts two leaves next to each other. The tree calls it once at each seam, and not between the leaves that one call inserts. `set` does not call it.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {},
            "undefinedForNull": true
          }
        }
      },
      "required": [
        "monoid",
        "measure"
      ]
    },
    "SummarySpec_Leaf_Summary_5": {
      "type": "object",
      "properties": {
        "monoid": {
          "$ref": "#/$defs/SummaryMonoid_Summary_5"
        },
        "measure": {
          "type": "object",
          "description": "This function gives the summary of one leaf.",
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
              "leaf"
            ],
            "inputs": [
              {}
            ],
            "output": {}
          }
        },
        "merge": {
          "type": "object",
          "description": "This optional function joins two neighbor leaves at a seam into one leaf, or gives `undefined` to keep both. A seam is the place where `concat`, `append`, `prepend`, `splice`, `insert` or `remove` puts two leaves next to each other. The tree calls it once at each seam, and not between the leaves that one call inserts. `set` does not call it.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {},
            "undefinedForNull": true
          }
        }
      },
      "required": [
        "monoid",
        "measure"
      ]
    },
    "SummarySpec_Leaf_Summary_6": {
      "type": "object",
      "properties": {
        "monoid": {
          "$ref": "#/$defs/SummaryMonoid_Summary_6"
        },
        "measure": {
          "type": "object",
          "description": "This function gives the summary of one leaf.",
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
              "leaf"
            ],
            "inputs": [
              {}
            ],
            "output": {}
          }
        },
        "merge": {
          "type": "object",
          "description": "This optional function joins two neighbor leaves at a seam into one leaf, or gives `undefined` to keep both. A seam is the place where `concat`, `append`, `prepend`, `splice`, `insert` or `remove` puts two leaves next to each other. The tree calls it once at each seam, and not between the leaves that one call inserts. `set` does not call it.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {},
            "undefinedForNull": true
          }
        }
      },
      "required": [
        "monoid",
        "measure"
      ]
    },
    "SummarySpec_Leaf_Summary_8": {
      "type": "object",
      "properties": {
        "monoid": {
          "$ref": "#/$defs/SummaryMonoid_Summary_8"
        },
        "measure": {
          "type": "object",
          "description": "This function gives the summary of one leaf.",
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
              "leaf"
            ],
            "inputs": [
              {}
            ],
            "output": {}
          }
        },
        "merge": {
          "type": "object",
          "description": "This optional function joins two neighbor leaves at a seam into one leaf, or gives `undefined` to keep both. A seam is the place where `concat`, `append`, `prepend`, `splice`, `insert` or `remove` puts two leaves next to each other. The tree calls it once at each seam, and not between the leaves that one call inserts. `set` does not call it.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {},
            "undefinedForNull": true
          }
        }
      },
      "required": [
        "monoid",
        "measure"
      ]
    },
    "SummarySpec_Leaf_Summary_9": {
      "type": "object",
      "properties": {
        "monoid": {
          "$ref": "#/$defs/SummaryMonoid_Summary_9"
        },
        "measure": {
          "type": "object",
          "description": "This function gives the summary of one leaf.",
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
              "leaf"
            ],
            "inputs": [
              {}
            ],
            "output": {}
          }
        },
        "merge": {
          "type": "object",
          "description": "This optional function joins two neighbor leaves at a seam into one leaf, or gives `undefined` to keep both. A seam is the place where `concat`, `append`, `prepend`, `splice`, `insert` or `remove` puts two leaves next to each other. The tree calls it once at each seam, and not between the leaves that one call inserts. `set` does not call it.",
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
              "left",
              "right"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {},
            "undefinedForNull": true
          }
        }
      },
      "required": [
        "monoid",
        "measure"
      ]
    },
    "SummaryTreeRecord_Leaf_Summary": {
      "type": "object",
      "properties": {
        "spec": {
          "$ref": "#/$defs/SummarySpec_Leaf_Summary"
        },
        "root": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary"
            }
          ],
          "description": "The root node, or `null` for a tree with no leaf."
        }
      },
      "required": [
        "spec",
        "root"
      ]
    },
    "SummaryTreeRecord_Leaf_Summary_10": {
      "type": "object",
      "properties": {
        "spec": {
          "$ref": "#/$defs/SummarySpec_Leaf_Summary_11"
        },
        "root": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_10"
            }
          ],
          "description": "The root node, or `null` for a tree with no leaf."
        }
      },
      "required": [
        "spec",
        "root"
      ]
    },
    "SummaryTreeRecord_Leaf_Summary_11": {
      "type": "object",
      "properties": {
        "spec": {
          "$ref": "#/$defs/SummarySpec_Leaf_Summary_12"
        },
        "root": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_11"
            }
          ],
          "description": "The root node, or `null` for a tree with no leaf."
        }
      },
      "required": [
        "spec",
        "root"
      ]
    },
    "SummaryTreeRecord_Leaf_Summary_12": {
      "type": "object",
      "properties": {
        "spec": {
          "$ref": "#/$defs/SummarySpec_Leaf_Summary_13"
        },
        "root": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_12"
            }
          ],
          "description": "The root node, or `null` for a tree with no leaf."
        }
      },
      "required": [
        "spec",
        "root"
      ]
    },
    "SummaryTreeRecord_Leaf_Summary_13": {
      "type": "object",
      "properties": {
        "spec": {
          "$ref": "#/$defs/SummarySpec_Leaf_Summary_14"
        },
        "root": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_13"
            }
          ],
          "description": "The root node, or `null` for a tree with no leaf."
        }
      },
      "required": [
        "spec",
        "root"
      ]
    },
    "SummaryTreeRecord_Leaf_Summary_14": {
      "type": "object",
      "properties": {
        "spec": {
          "$ref": "#/$defs/SummarySpec_Leaf_Summary_15"
        },
        "root": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_14"
            }
          ],
          "description": "The root node, or `null` for a tree with no leaf."
        }
      },
      "required": [
        "spec",
        "root"
      ]
    },
    "SummaryTreeRecord_Leaf_Summary_15": {
      "type": "object",
      "properties": {
        "spec": {
          "$ref": "#/$defs/SummarySpec_Leaf_Summary_16"
        },
        "root": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_15"
            }
          ],
          "description": "The root node, or `null` for a tree with no leaf."
        }
      },
      "required": [
        "spec",
        "root"
      ]
    },
    "SummaryTreeRecord_Leaf_Summary_18": {
      "type": "object",
      "properties": {
        "spec": {
          "$ref": "#/$defs/SummarySpec_Leaf_Summary_19"
        },
        "root": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_18"
            }
          ],
          "description": "The root node, or `null` for a tree with no leaf."
        }
      },
      "required": [
        "spec",
        "root"
      ]
    },
    "SummaryTreeRecord_Leaf_Summary_19": {
      "type": "object",
      "properties": {
        "spec": {
          "$ref": "#/$defs/SummarySpec_Leaf_Summary_20"
        },
        "root": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_19"
            }
          ],
          "description": "The root node, or `null` for a tree with no leaf."
        }
      },
      "required": [
        "spec",
        "root"
      ]
    },
    "SummaryTreeRecord_Leaf_Summary_2": {
      "type": "object",
      "properties": {
        "spec": {
          "$ref": "#/$defs/SummarySpec_Leaf_Summary_2"
        },
        "root": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_2"
            }
          ],
          "description": "The root node, or `null` for a tree with no leaf."
        }
      },
      "required": [
        "spec",
        "root"
      ]
    },
    "SummaryTreeRecord_Leaf_Summary_20": {
      "type": "object",
      "properties": {
        "spec": {
          "$ref": "#/$defs/SummarySpec_Leaf_Summary_21"
        },
        "root": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_20"
            }
          ],
          "description": "The root node, or `null` for a tree with no leaf."
        }
      },
      "required": [
        "spec",
        "root"
      ]
    },
    "SummaryTreeRecord_Leaf_Summary_3": {
      "type": "object",
      "properties": {
        "spec": {
          "$ref": "#/$defs/SummarySpec_Leaf_Summary_3"
        },
        "root": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_3"
            }
          ],
          "description": "The root node, or `null` for a tree with no leaf."
        }
      },
      "required": [
        "spec",
        "root"
      ]
    },
    "SummaryTreeRecord_Leaf_Summary_4": {
      "type": "object",
      "properties": {
        "spec": {
          "$ref": "#/$defs/SummarySpec_Leaf_Summary_4"
        },
        "root": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_4"
            }
          ],
          "description": "The root node, or `null` for a tree with no leaf."
        }
      },
      "required": [
        "spec",
        "root"
      ]
    },
    "SummaryTreeRecord_Leaf_Summary_5": {
      "type": "object",
      "properties": {
        "spec": {
          "$ref": "#/$defs/SummarySpec_Leaf_Summary_5"
        },
        "root": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_5"
            }
          ],
          "description": "The root node, or `null` for a tree with no leaf."
        }
      },
      "required": [
        "spec",
        "root"
      ]
    },
    "SummaryTreeRecord_Leaf_Summary_6": {
      "type": "object",
      "properties": {
        "spec": {
          "$ref": "#/$defs/SummarySpec_Leaf_Summary_6"
        },
        "root": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_6"
            }
          ],
          "description": "The root node, or `null` for a tree with no leaf."
        }
      },
      "required": [
        "spec",
        "root"
      ]
    },
    "SummaryTreeRecord_Leaf_Summary_8": {
      "type": "object",
      "properties": {
        "spec": {
          "$ref": "#/$defs/SummarySpec_Leaf_Summary_8"
        },
        "root": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_8"
            }
          ],
          "description": "The root node, or `null` for a tree with no leaf."
        }
      },
      "required": [
        "spec",
        "root"
      ]
    },
    "SummaryTreeRecord_Leaf_Summary_9": {
      "type": "object",
      "properties": {
        "spec": {
          "$ref": "#/$defs/SummarySpec_Leaf_Summary_10"
        },
        "root": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/SummaryNode_Leaf_Summary_9"
            }
          ],
          "description": "The root node, or `null` for a tree with no leaf."
        }
      },
      "required": [
        "spec",
        "root"
      ]
    }
  },
  "procedures": [
    {
      "name": "append",
      "path": [
        "collections",
        "summaryTree",
        "append"
      ],
      "description": "This function adds leaves after the last leaf.",
      "params": [
        "tree"
      ],
      "rest": "leaves",
      "input": {
        "type": "object",
        "properties": {
          "tree": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#SummaryTreeRecord. The procedure that opens it gives it, and handle.close closes it.",
                "properties": {
                  "handle": {
                    "type": "string",
                    "minLength": 1,
                    "description": "The id of the handle. The procedure that opens the object gives it."
                  }
                },
                "required": [
                  "handle"
                ],
                "additionalProperties": false,
                "x-procedures-handle": "@mark1russell7/collections#SummaryTreeRecord"
              },
              {
                "$ref": "#/$defs/SummaryTreeRecord_Leaf_Summary"
              }
            ]
          },
          "leaves": {
            "type": "array",
            "items": {}
          }
        },
        "required": [
          "tree"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#SummaryTreeRecord. The procedure that opens it gives it, and handle.close closes it.",
        "properties": {
          "handle": {
            "type": "string",
            "minLength": 1,
            "description": "The id of the handle. The procedure that opens the object gives it."
          }
        },
        "required": [
          "handle"
        ],
        "additionalProperties": false,
        "x-procedures-handle": "@mark1russell7/collections#SummaryTreeRecord"
      },
      "generics": [
        "Leaf",
        "Summary"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "at",
      "path": [
        "collections",
        "summaryTree",
        "at"
      ],
      "description": "This function gives the leaf at an index, or `undefined` when the index is not in the tree. A negative index counts from the end, as `Array.prototype.at` does.",
      "params": [
        "tree",
        "index"
      ],
      "input": {
        "type": "object",
        "properties": {
          "tree": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#SummaryTreeRecord. The procedure that opens it gives it, and handle.close closes it.",
                "properties": {
                  "handle": {
                    "type": "string",
                    "minLength": 1,
                    "description": "The id of the handle. The procedure that opens the object gives it."
                  }
                },
                "required": [
                  "handle"
                ],
                "additionalProperties": false,
                "x-procedures-handle": "@mark1russell7/collections#SummaryTreeRecord"
              },
              {
                "$ref": "#/$defs/SummaryTreeRecord_Leaf_Summary_2"
              }
            ]
          },
          "index": {
            "type": "number"
          }
        },
        "required": [
          "tree",
          "index"
        ],
        "additionalProperties": false
      },
      "output": {},
      "generics": [
        "Leaf",
        "Summary"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "concat",
      "path": [
        "collections",
        "summaryTree",
        "concat"
      ],
      "description": "This function gives the tree of the leaves of `tree`, then the leaves of `other`. Two records must have the same spec.",
      "params": [
        "tree",
        "other"
      ],
      "input": {
        "type": "object",
        "properties": {
          "tree": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#SummaryTreeRecord. The procedure that opens it gives it, and handle.close closes it.",
                "properties": {
                  "handle": {
                    "type": "string",
                    "minLength": 1,
                    "description": "The id of the handle. The procedure that opens the object gives it."
                  }
                },
                "required": [
                  "handle"
                ],
                "additionalProperties": false,
                "x-procedures-handle": "@mark1russell7/collections#SummaryTreeRecord"
              },
              {
                "$ref": "#/$defs/SummaryTreeRecord_Leaf_Summary_3"
              }
            ]
          },
          "other": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#SummaryTreeRecord. The procedure that opens it gives it, and handle.close closes it.",
                "properties": {
                  "handle": {
                    "type": "string",
                    "minLength": 1,
                    "description": "The id of the handle. The procedure that opens the object gives it."
                  }
                },
                "required": [
                  "handle"
                ],
                "additionalProperties": false,
                "x-procedures-handle": "@mark1russell7/collections#SummaryTreeRecord"
              },
              {
                "$ref": "#/$defs/SummaryTreeRecord_Leaf_Summary_3"
              },
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            ]
          }
        },
        "required": [
          "tree",
          "other"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#SummaryTreeRecord. The procedure that opens it gives it, and handle.close closes it.",
        "properties": {
          "handle": {
            "type": "string",
            "minLength": 1,
            "description": "The id of the handle. The procedure that opens the object gives it."
          }
        },
        "required": [
          "handle"
        ],
        "additionalProperties": false,
        "x-procedures-handle": "@mark1russell7/collections#SummaryTreeRecord"
      },
      "generics": [
        "Leaf",
        "Summary"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "height",
      "path": [
        "collections",
        "summaryTree",
        "height"
      ],
      "description": "This function gives the height of the tree: 0 for an empty tree. The height is at most 1.45 log2(size + 2).",
      "params": [
        "tree"
      ],
      "input": {
        "type": "object",
        "properties": {
          "tree": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#SummaryTreeRecord. The procedure that opens it gives it, and handle.close closes it.",
                "properties": {
                  "handle": {
                    "type": "string",
                    "minLength": 1,
                    "description": "The id of the handle. The procedure that opens the object gives it."
                  }
                },
                "required": [
                  "handle"
                ],
                "additionalProperties": false,
                "x-procedures-handle": "@mark1russell7/collections#SummaryTreeRecord"
              },
              {
                "$ref": "#/$defs/SummaryTreeRecord_Leaf_Summary_4"
              }
            ]
          }
        },
        "required": [
          "tree"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "number"
      },
      "generics": [
        "Leaf",
        "Summary"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "insert",
      "path": [
        "collections",
        "summaryTree",
        "insert"
      ],
      "description": "This function puts the leaves of `inserted` before the leaf at `index`.",
      "params": [
        "tree",
        "index",
        "inserted"
      ],
      "input": {
        "type": "object",
        "properties": {
          "tree": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#SummaryTreeRecord. The procedure that opens it gives it, and handle.close closes it.",
                "properties": {
                  "handle": {
                    "type": "string",
                    "minLength": 1,
                    "description": "The id of the handle. The procedure that opens the object gives it."
                  }
                },
                "required": [
                  "handle"
                ],
                "additionalProperties": false,
                "x-procedures-handle": "@mark1russell7/collections#SummaryTreeRecord"
              },
              {
                "$ref": "#/$defs/SummaryTreeRecord_Leaf_Summary_5"
              }
            ]
          },
          "index": {
            "type": "number"
          },
          "inserted": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#SummaryTreeRecord. The procedure that opens it gives it, and handle.close closes it.",
                "properties": {
                  "handle": {
                    "type": "string",
                    "minLength": 1,
                    "description": "The id of the handle. The procedure that opens the object gives it."
                  }
                },
                "required": [
                  "handle"
                ],
                "additionalProperties": false,
                "x-procedures-handle": "@mark1russell7/collections#SummaryTreeRecord"
              },
              {
                "$ref": "#/$defs/SummaryTreeRecord_Leaf_Summary_5"
              },
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            ]
          }
        },
        "required": [
          "tree",
          "index",
          "inserted"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#SummaryTreeRecord. The procedure that opens it gives it, and handle.close closes it.",
        "properties": {
          "handle": {
            "type": "string",
            "minLength": 1,
            "description": "The id of the handle. The procedure that opens the object gives it."
          }
        },
        "required": [
          "handle"
        ],
        "additionalProperties": false,
        "x-procedures-handle": "@mark1russell7/collections#SummaryTreeRecord"
      },
      "generics": [
        "Leaf",
        "Summary"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "isEmpty",
      "path": [
        "collections",
        "summaryTree",
        "isEmpty"
      ],
      "description": "This function tells if the tree has no leaf.",
      "params": [
        "tree"
      ],
      "input": {
        "type": "object",
        "properties": {
          "tree": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#SummaryTreeRecord. The procedure that opens it gives it, and handle.close closes it.",
                "properties": {
                  "handle": {
                    "type": "string",
                    "minLength": 1,
                    "description": "The id of the handle. The procedure that opens the object gives it."
                  }
                },
                "required": [
                  "handle"
                ],
                "additionalProperties": false,
                "x-procedures-handle": "@mark1russell7/collections#SummaryTreeRecord"
              },
              {
                "$ref": "#/$defs/SummaryTreeRecord_Leaf_Summary_6"
              }
            ]
          }
        },
        "required": [
          "tree"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "boolean"
      },
      "generics": [
        "Leaf",
        "Summary"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "locate",
      "path": [
        "collections",
        "summaryTree",
        "locate"
      ],
      "description": "This function finds the leaf that holds a position of an additive key, and it calls no `combine`. The key must be additive and not negative: `key(combine(a, b))` is `key(a) + key(b)`. The function descends by the key of each left subtree and of each leaf, and subtracts it from the target. It gives the first leaf whose prefix key is more than the target, or `undefined` when the target is not in `[0, key(summary))`.",
      "params": [
        "tree",
        "key",
        "target"
      ],
      "input": {
        "type": "object",
        "properties": {
          "tree": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#SummaryTreeRecord. The procedure that opens it gives it, and handle.close closes it.",
                "properties": {
                  "handle": {
                    "type": "string",
                    "minLength": 1,
                    "description": "The id of the handle. The procedure that opens the object gives it."
                  }
                },
                "required": [
                  "handle"
                ],
                "additionalProperties": false,
                "x-procedures-handle": "@mark1russell7/collections#SummaryTreeRecord"
              },
              {
                "$ref": "#/$defs/SummaryTreeRecord_Leaf_Summary_8"
              }
            ]
          },
          "key": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (summary: Summary) => number. It reads each parameter as {\"$ref\": \"<name>\"}: summary.",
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
                "summary"
              ],
              "inputs": [
                {}
              ],
              "output": {
                "type": "number"
              }
            }
          },
          "target": {
            "type": "number"
          }
        },
        "required": [
          "tree",
          "key",
          "target"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/SummaryLocation_Leaf"
          },
          {
            "type": "null"
          }
        ]
      },
      "generics": [
        "Leaf",
        "Summary"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "of",
      "path": [
        "collections",
        "summaryTree",
        "of"
      ],
      "description": "This function makes a persistent tree of leaves with a summary of each part. Use the same `spec` object for each tree that `concat` or `splice` joins.",
      "params": [
        "spec",
        "leaves"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "$ref": "#/$defs/SummarySpec_Leaf_Summary_9"
          },
          "leaves": {
            "type": "array",
            "items": {},
            "x-procedures-codec": "iterable"
          }
        },
        "required": [
          "spec"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#SummaryTreeRecord. The procedure that opens it gives it, and handle.close closes it.",
        "properties": {
          "handle": {
            "type": "string",
            "minLength": 1,
            "description": "The id of the handle. The procedure that opens the object gives it."
          }
        },
        "required": [
          "handle"
        ],
        "additionalProperties": false,
        "x-procedures-handle": "@mark1russell7/collections#SummaryTreeRecord"
      },
      "generics": [
        "Leaf",
        "Summary"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "prepend",
      "path": [
        "collections",
        "summaryTree",
        "prepend"
      ],
      "description": "This function adds leaves before the first leaf.",
      "params": [
        "tree"
      ],
      "rest": "leaves",
      "input": {
        "type": "object",
        "properties": {
          "tree": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#SummaryTreeRecord. The procedure that opens it gives it, and handle.close closes it.",
                "properties": {
                  "handle": {
                    "type": "string",
                    "minLength": 1,
                    "description": "The id of the handle. The procedure that opens the object gives it."
                  }
                },
                "required": [
                  "handle"
                ],
                "additionalProperties": false,
                "x-procedures-handle": "@mark1russell7/collections#SummaryTreeRecord"
              },
              {
                "$ref": "#/$defs/SummaryTreeRecord_Leaf_Summary_9"
              }
            ]
          },
          "leaves": {
            "type": "array",
            "items": {}
          }
        },
        "required": [
          "tree"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#SummaryTreeRecord. The procedure that opens it gives it, and handle.close closes it.",
        "properties": {
          "handle": {
            "type": "string",
            "minLength": 1,
            "description": "The id of the handle. The procedure that opens the object gives it."
          }
        },
        "required": [
          "handle"
        ],
        "additionalProperties": false,
        "x-procedures-handle": "@mark1russell7/collections#SummaryTreeRecord"
      },
      "generics": [
        "Leaf",
        "Summary"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "remove",
      "path": [
        "collections",
        "summaryTree",
        "remove"
      ],
      "description": "This function removes the leaves from `start` to `end`, with `end` not included.",
      "params": [
        "tree",
        "start",
        "end"
      ],
      "input": {
        "type": "object",
        "properties": {
          "tree": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#SummaryTreeRecord. The procedure that opens it gives it, and handle.close closes it.",
                "properties": {
                  "handle": {
                    "type": "string",
                    "minLength": 1,
                    "description": "The id of the handle. The procedure that opens the object gives it."
                  }
                },
                "required": [
                  "handle"
                ],
                "additionalProperties": false,
                "x-procedures-handle": "@mark1russell7/collections#SummaryTreeRecord"
              },
              {
                "$ref": "#/$defs/SummaryTreeRecord_Leaf_Summary_10"
              }
            ]
          },
          "start": {
            "type": "number"
          },
          "end": {
            "type": "number"
          }
        },
        "required": [
          "tree",
          "start"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#SummaryTreeRecord. The procedure that opens it gives it, and handle.close closes it.",
        "properties": {
          "handle": {
            "type": "string",
            "minLength": 1,
            "description": "The id of the handle. The procedure that opens the object gives it."
          }
        },
        "required": [
          "handle"
        ],
        "additionalProperties": false,
        "x-procedures-handle": "@mark1russell7/collections#SummaryTreeRecord"
      },
      "generics": [
        "Leaf",
        "Summary"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "search",
      "path": [
        "collections",
        "summaryTree",
        "search"
      ],
      "description": "This function finds the first leaf whose prefix summary satisfies a monotone predicate, as `split` does. It changes nothing. It gives `undefined` when no prefix satisfies the predicate.",
      "params": [
        "tree",
        "predicate"
      ],
      "input": {
        "type": "object",
        "properties": {
          "tree": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#SummaryTreeRecord. The procedure that opens it gives it, and handle.close closes it.",
                "properties": {
                  "handle": {
                    "type": "string",
                    "minLength": 1,
                    "description": "The id of the handle. The procedure that opens the object gives it."
                  }
                },
                "required": [
                  "handle"
                ],
                "additionalProperties": false,
                "x-procedures-handle": "@mark1russell7/collections#SummaryTreeRecord"
              },
              {
                "$ref": "#/$defs/SummaryTreeRecord_Leaf_Summary_11"
              }
            ]
          },
          "predicate": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (prefix: Summary) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: prefix.",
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
                "prefix"
              ],
              "inputs": [
                {}
              ],
              "output": {
                "type": "boolean"
              }
            }
          }
        },
        "required": [
          "tree",
          "predicate"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/SummarySearch_Leaf_Summary"
          },
          {
            "type": "null"
          }
        ]
      },
      "generics": [
        "Leaf",
        "Summary"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "set",
      "path": [
        "collections",
        "summaryTree",
        "set"
      ],
      "description": "This function replaces the leaf at an index. A negative index counts from the end, as `Array.prototype.with` does. An index that is not in the tree changes nothing. It copies only the path to the leaf, and it does not call `spec.merge`.",
      "params": [
        "tree",
        "index",
        "leaf"
      ],
      "input": {
        "type": "object",
        "properties": {
          "tree": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#SummaryTreeRecord. The procedure that opens it gives it, and handle.close closes it.",
                "properties": {
                  "handle": {
                    "type": "string",
                    "minLength": 1,
                    "description": "The id of the handle. The procedure that opens the object gives it."
                  }
                },
                "required": [
                  "handle"
                ],
                "additionalProperties": false,
                "x-procedures-handle": "@mark1russell7/collections#SummaryTreeRecord"
              },
              {
                "$ref": "#/$defs/SummaryTreeRecord_Leaf_Summary_12"
              }
            ]
          },
          "index": {
            "type": "number"
          },
          "leaf": {}
        },
        "required": [
          "tree",
          "index",
          "leaf"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#SummaryTreeRecord. The procedure that opens it gives it, and handle.close closes it.",
        "properties": {
          "handle": {
            "type": "string",
            "minLength": 1,
            "description": "The id of the handle. The procedure that opens the object gives it."
          }
        },
        "required": [
          "handle"
        ],
        "additionalProperties": false,
        "x-procedures-handle": "@mark1russell7/collections#SummaryTreeRecord"
      },
      "generics": [
        "Leaf",
        "Summary"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "size",
      "path": [
        "collections",
        "summaryTree",
        "size"
      ],
      "description": "This function gives the number of leaves.",
      "params": [
        "tree"
      ],
      "input": {
        "type": "object",
        "properties": {
          "tree": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#SummaryTreeRecord. The procedure that opens it gives it, and handle.close closes it.",
                "properties": {
                  "handle": {
                    "type": "string",
                    "minLength": 1,
                    "description": "The id of the handle. The procedure that opens the object gives it."
                  }
                },
                "required": [
                  "handle"
                ],
                "additionalProperties": false,
                "x-procedures-handle": "@mark1russell7/collections#SummaryTreeRecord"
              },
              {
                "$ref": "#/$defs/SummaryTreeRecord_Leaf_Summary_13"
              }
            ]
          }
        },
        "required": [
          "tree"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "number"
      },
      "generics": [
        "Leaf",
        "Summary"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "slice",
      "path": [
        "collections",
        "summaryTree",
        "slice"
      ],
      "description": "This function gives the tree of the leaves from `start` to `end`, with `end` not included. A negative index counts from the end.",
      "params": [
        "tree",
        "start",
        "end"
      ],
      "input": {
        "type": "object",
        "properties": {
          "tree": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#SummaryTreeRecord. The procedure that opens it gives it, and handle.close closes it.",
                "properties": {
                  "handle": {
                    "type": "string",
                    "minLength": 1,
                    "description": "The id of the handle. The procedure that opens the object gives it."
                  }
                },
                "required": [
                  "handle"
                ],
                "additionalProperties": false,
                "x-procedures-handle": "@mark1russell7/collections#SummaryTreeRecord"
              },
              {
                "$ref": "#/$defs/SummaryTreeRecord_Leaf_Summary_14"
              }
            ]
          },
          "start": {
            "type": "number"
          },
          "end": {
            "type": "number"
          }
        },
        "required": [
          "tree"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#SummaryTreeRecord. The procedure that opens it gives it, and handle.close closes it.",
        "properties": {
          "handle": {
            "type": "string",
            "minLength": 1,
            "description": "The id of the handle. The procedure that opens the object gives it."
          }
        },
        "required": [
          "handle"
        ],
        "additionalProperties": false,
        "x-procedures-handle": "@mark1russell7/collections#SummaryTreeRecord"
      },
      "generics": [
        "Leaf",
        "Summary"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "splice",
      "path": [
        "collections",
        "summaryTree",
        "splice"
      ],
      "description": "This function removes `deleteCount` leaves at `start` and puts the leaves of `inserted` there, as `Array.prototype.splice` does. It gives the new tree, not the removed leaves.",
      "params": [
        "tree",
        "start",
        "deleteCount",
        "inserted"
      ],
      "input": {
        "type": "object",
        "properties": {
          "tree": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#SummaryTreeRecord. The procedure that opens it gives it, and handle.close closes it.",
                "properties": {
                  "handle": {
                    "type": "string",
                    "minLength": 1,
                    "description": "The id of the handle. The procedure that opens the object gives it."
                  }
                },
                "required": [
                  "handle"
                ],
                "additionalProperties": false,
                "x-procedures-handle": "@mark1russell7/collections#SummaryTreeRecord"
              },
              {
                "$ref": "#/$defs/SummaryTreeRecord_Leaf_Summary_15"
              }
            ]
          },
          "start": {
            "type": "number"
          },
          "deleteCount": {
            "type": "number"
          },
          "inserted": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#SummaryTreeRecord. The procedure that opens it gives it, and handle.close closes it.",
                "properties": {
                  "handle": {
                    "type": "string",
                    "minLength": 1,
                    "description": "The id of the handle. The procedure that opens the object gives it."
                  }
                },
                "required": [
                  "handle"
                ],
                "additionalProperties": false,
                "x-procedures-handle": "@mark1russell7/collections#SummaryTreeRecord"
              },
              {
                "$ref": "#/$defs/SummaryTreeRecord_Leaf_Summary_15"
              },
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            ]
          }
        },
        "required": [
          "tree",
          "start"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#SummaryTreeRecord. The procedure that opens it gives it, and handle.close closes it.",
        "properties": {
          "handle": {
            "type": "string",
            "minLength": 1,
            "description": "The id of the handle. The procedure that opens the object gives it."
          }
        },
        "required": [
          "handle"
        ],
        "additionalProperties": false,
        "x-procedures-handle": "@mark1russell7/collections#SummaryTreeRecord"
      },
      "generics": [
        "Leaf",
        "Summary"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "summary",
      "path": [
        "collections",
        "summaryTree",
        "summary"
      ],
      "description": "This function gives the summary of all the leaves, in their order. An empty tree has the summary `monoid.empty`.",
      "params": [
        "tree"
      ],
      "input": {
        "type": "object",
        "properties": {
          "tree": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#SummaryTreeRecord. The procedure that opens it gives it, and handle.close closes it.",
                "properties": {
                  "handle": {
                    "type": "string",
                    "minLength": 1,
                    "description": "The id of the handle. The procedure that opens the object gives it."
                  }
                },
                "required": [
                  "handle"
                ],
                "additionalProperties": false,
                "x-procedures-handle": "@mark1russell7/collections#SummaryTreeRecord"
              },
              {
                "$ref": "#/$defs/SummaryTreeRecord_Leaf_Summary_18"
              }
            ]
          }
        },
        "required": [
          "tree"
        ],
        "additionalProperties": false
      },
      "output": {},
      "generics": [
        "Leaf",
        "Summary"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "summaryOf",
      "path": [
        "collections",
        "summaryTree",
        "summaryOf"
      ],
      "description": "This function gives the summary of the leaves from `start` to `end`, with `end` not included.",
      "params": [
        "tree",
        "start",
        "end"
      ],
      "input": {
        "type": "object",
        "properties": {
          "tree": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#SummaryTreeRecord. The procedure that opens it gives it, and handle.close closes it.",
                "properties": {
                  "handle": {
                    "type": "string",
                    "minLength": 1,
                    "description": "The id of the handle. The procedure that opens the object gives it."
                  }
                },
                "required": [
                  "handle"
                ],
                "additionalProperties": false,
                "x-procedures-handle": "@mark1russell7/collections#SummaryTreeRecord"
              },
              {
                "$ref": "#/$defs/SummaryTreeRecord_Leaf_Summary_19"
              }
            ]
          },
          "start": {
            "type": "number"
          },
          "end": {
            "type": "number"
          }
        },
        "required": [
          "tree"
        ],
        "additionalProperties": false
      },
      "output": {},
      "generics": [
        "Leaf",
        "Summary"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "toArray",
      "path": [
        "collections",
        "summaryTree",
        "toArray"
      ],
      "description": "This function gives the leaves in an array.",
      "params": [
        "tree"
      ],
      "input": {
        "type": "object",
        "properties": {
          "tree": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#SummaryTreeRecord. The procedure that opens it gives it, and handle.close closes it.",
                "properties": {
                  "handle": {
                    "type": "string",
                    "minLength": 1,
                    "description": "The id of the handle. The procedure that opens the object gives it."
                  }
                },
                "required": [
                  "handle"
                ],
                "additionalProperties": false,
                "x-procedures-handle": "@mark1russell7/collections#SummaryTreeRecord"
              },
              {
                "$ref": "#/$defs/SummaryTreeRecord_Leaf_Summary_20"
              }
            ]
          }
        },
        "required": [
          "tree"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {}
      },
      "generics": [
        "Leaf",
        "Summary"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "leaves",
      "reason": "output-not-json",
      "detail": "Generator"
    },
    {
      "name": "split",
      "reason": "output-not-json",
      "detail": "spec.monoid.combine: a function"
    },
    {
      "name": "splitAt",
      "reason": "output-not-json",
      "detail": "spec.monoid.combine: a function"
    }
  ],
  "others": {
    "classes": [],
    "values": 0,
    "types": 6
  }
};
