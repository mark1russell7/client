// The manifest of @mark1russell7/collections 0.13.6, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/collections",
  "version": "0.13.6",
  "entry": ".",
  "namespace": [
    "collections"
  ],
  "$defs": {
    "ArrayDequeOptions_T": {
      "type": "object",
      "properties": {
        "initialCapacity": {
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
          "description": "Initial capacity of the underlying array. This value must be a power of 2 for efficient modulo operations."
        },
        "eq": {
          "type": "object",
          "description": "Equality function for comparing elements.",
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
              "type": "boolean"
            }
          }
        }
      }
    },
    "ArrayListOptions_T": {
      "type": "object",
      "properties": {
        "initialCapacity": {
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
          "description": "Initial capacity of the underlying array."
        },
        "eq": {
          "type": "object",
          "description": "Equality function for comparing elements.",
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
              "type": "boolean"
            }
          }
        }
      }
    },
    "AsyncQueueOptions": {
      "type": "object",
      "properties": {
        "capacity": {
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
          "description": "The maximum number of elements: a whole number of 0 or more, or `Infinity` for no bound. Any other value gives a `RangeError`."
        },
        "timeout": {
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
          "description": "Timeout for put/take operations in milliseconds."
        }
      }
    },
    "Collector_T_A1_R1": {
      "type": "object",
      "properties": {
        "supplier": {
          "type": "object",
          "description": "This value makes the initial accumulator.",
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
        "accumulator": {
          "type": "object",
          "description": "This value incorporates an element into the accumulator and gives the next accumulator. A mutable accumulator (a list, a map) gives itself. An immutable one (a count, a sum) gives the new value. (Before, the result was ignored, so every immutable collector - counting, summing, minBy, maxBy, reducing, first, last - given its seed: BUGS-2026-07 C12.)",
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
              "acc",
              "element"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {}
          }
        },
        "combiner": {
          "type": "object",
          "description": "This value combines two accumulators (for parallel streams).",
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
              "acc1",
              "acc2"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {}
          }
        },
        "finisher": {
          "type": "object",
          "description": "This value transforms the accumulator into the final result.",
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
              "acc"
            ],
            "inputs": [
              {}
            ],
            "output": {}
          }
        }
      },
      "required": [
        "supplier",
        "accumulator",
        "finisher"
      ]
    },
    "HashMapOptions_K_V": {
      "type": "object",
      "properties": {
        "initialCapacity": {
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
          "description": "Initial capacity (number of buckets). This value must be a power of 2."
        },
        "loadFactor": {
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
          "description": "This option is the load factor threshold for a resize, from 0 to 1. When size > capacity * loadFactor, the map resizes."
        },
        "eq": {
          "type": "object",
          "description": "Equality function for keys.",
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
              "type": "boolean"
            }
          }
        },
        "hash": {
          "type": "object",
          "description": "Hash function for keys.",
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
              "value"
            ],
            "inputs": [
              {}
            ],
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
            }
          }
        },
        "keyEq": {
          "type": "object",
          "description": "This option is the old name of `eq`. When both are given, `eq` wins.",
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
              "type": "boolean"
            }
          }
        },
        "keyHash": {
          "type": "object",
          "description": "This option is the old name of `hash`. When both are given, `hash` wins.",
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
              "value"
            ],
            "inputs": [
              {}
            ],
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
            }
          }
        },
        "valueEq": {
          "type": "object",
          "description": "Equality function for values (used in containsValue).",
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
              "type": "boolean"
            }
          }
        }
      }
    },
    "HashSetOptions_T": {
      "type": "object",
      "properties": {
        "initialCapacity": {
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
          "description": "Initial capacity."
        },
        "loadFactor": {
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
          "description": "This option is the load factor threshold for a resize."
        },
        "eq": {
          "type": "object",
          "description": "Equality function for elements.",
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
              "type": "boolean"
            }
          }
        },
        "hash": {
          "type": "object",
          "description": "Hash function for elements.",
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
              "value"
            ],
            "inputs": [
              {}
            ],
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
            }
          }
        }
      }
    },
    "IntegerRange": {
      "type": "object",
      "properties": {
        "start": {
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
        "end": {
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
        "start",
        "end"
      ]
    },
    "KeyCheckOptions": {
      "type": "object",
      "properties": {
        "maxLength": {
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
          "description": "The longest key that the check accepts. The default is 1024 characters."
        }
      }
    },
    "KeyedItem": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "key": {
          "type": "string"
        }
      },
      "required": [
        "id",
        "key"
      ]
    },
    "LRUSizeBound_K_V": {
      "type": "object",
      "properties": {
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
          "description": "The maximum sum of the sizes of the entries, a positive whole number in the unit of `of`."
        },
        "of": {
          "type": "object",
          "description": "This function gives the size of an entry, a whole number of 0 or more. The cache calls it one time for each `set` and keeps the result, so a later change of the value does not change the sum.",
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
              "value",
              "key"
            ],
            "inputs": [
              {},
              {}
            ],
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
            }
          }
        }
      },
      "required": [
        "max",
        "of"
      ]
    },
    "LinkedHashMapOptions_K_V": {
      "type": "object",
      "properties": {
        "initialCapacity": {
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
          "description": "Initial capacity of the hash table."
        },
        "loadFactor": {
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
          "description": "This option is the load factor before a resize."
        },
        "eq": {
          "type": "object",
          "description": "Equality function for keys.",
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
              "type": "boolean"
            }
          }
        },
        "hash": {
          "type": "object",
          "description": "Hash function for keys.",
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
              "value"
            ],
            "inputs": [
              {}
            ],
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
            }
          }
        },
        "valueEq": {
          "type": "object",
          "description": "Equality function for values.",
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
              "type": "boolean"
            }
          }
        },
        "accessOrder": {
          "type": "boolean",
          "description": "If true, maintain access order instead of insertion order. Useful for LRU caches."
        }
      }
    },
    "LinkedListOptions_T": {
      "type": "object",
      "properties": {
        "eq": {
          "type": "object",
          "description": "Equality function for comparing elements.",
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
              "type": "boolean"
            }
          }
        }
      }
    },
    "PartsLimit_T": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "count": {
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
            "count"
          ]
        },
        {
          "type": "object",
          "properties": {
            "count": {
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
            "bytes": {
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
            "bytesOf": {
              "type": "object",
              "description": "One call of a pure procedure, as data, for the function (value: T) => number. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
                  "value"
                ],
                "inputs": [
                  {}
                ],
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
                }
              }
            }
          },
          "required": [
            "bytes",
            "bytesOf"
          ]
        }
      ]
    },
    "Point": {
      "type": "object",
      "properties": {
        "x": {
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
        "y": {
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
        "x",
        "y"
      ]
    },
    "PriorityQueueOptions_T": {
      "type": "object",
      "properties": {
        "initialCapacity": {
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
          "description": "Initial capacity of the heap."
        },
        "compare": {
          "type": "object",
          "description": "Comparator for ordering elements. Lower values have higher priority (min heap).",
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
        "eq": {
          "type": "object",
          "description": "Equality function for elements.",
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
              "type": "boolean"
            }
          }
        }
      }
    },
    "ReadonlyOptions": {
      "type": "object",
      "properties": {
        "errorMessage": {
          "type": "string",
          "description": "Custom error message to throw on mutation tries."
        }
      }
    },
    "TreeMapOptions_K_V": {
      "type": "object",
      "properties": {
        "compare": {
          "type": "object",
          "description": "Comparison function for keys.",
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
        "eq": {
          "type": "object",
          "description": "Equality function for keys.",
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
              "type": "boolean"
            }
          }
        },
        "valueEq": {
          "type": "object",
          "description": "Equality function for values.",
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
              "type": "boolean"
            }
          }
        }
      }
    },
    "TreeSetOptions_T": {
      "type": "object",
      "properties": {
        "compare": {
          "type": "object",
          "description": "Comparison function for elements.",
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
        "eq": {
          "type": "object",
          "description": "Equality function for elements.",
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
              "type": "boolean"
            }
          }
        }
      }
    },
    "UniqueKeysOptions": {
      "type": "object",
      "properties": {
        "separator": {
          "type": "string"
        },
        "first": {
          "type": "object",
          "description": "One call of a pure procedure, as data, for the function (index: number, copy: number) => number. It reads each parameter as {\"$ref\": \"<name>\"}: index, copy.",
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
              "index",
              "copy"
            ],
            "inputs": [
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
      }
    }
  },
  "procedures": [
    {
      "name": "addRange",
      "path": [
        "collections",
        "addRange"
      ],
      "description": "This function adds one range to a set, and gives the normal form.",
      "params": [
        "set",
        "range"
      ],
      "input": {
        "type": "object",
        "properties": {
          "set": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/IntegerRange"
            }
          },
          "range": {
            "$ref": "#/$defs/IntegerRange"
          }
        },
        "required": [
          "set",
          "range"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/IntegerRange"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "arrayDeque",
      "path": [
        "collections",
        "arrayDeque"
      ],
      "description": "Factory function to make an ArrayDeque.",
      "params": [
        "optionsOrElements"
      ],
      "input": {
        "type": "object",
        "properties": {
          "optionsOrElements": {
            "anyOf": [
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              },
              {
                "$ref": "#/$defs/ArrayDequeOptions_T"
              }
            ]
          }
        },
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#ArrayDeque. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#ArrayDeque"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "arrayList",
      "path": [
        "collections",
        "arrayList"
      ],
      "description": "Factory function to make an ArrayList.",
      "params": [
        "optionsOrElements"
      ],
      "input": {
        "type": "object",
        "properties": {
          "optionsOrElements": {
            "anyOf": [
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              },
              {
                "$ref": "#/$defs/ArrayListOptions_T"
              }
            ]
          }
        },
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#ArrayList. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#ArrayList"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "asyncQueue",
      "path": [
        "collections",
        "asyncQueue"
      ],
      "description": "Factory function to make an AsyncQueue.",
      "params": [
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "$ref": "#/$defs/AsyncQueueOptions"
          }
        },
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#AsyncQueue. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#AsyncQueue"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "average",
      "path": [
        "collections",
        "average"
      ],
      "description": "This function gives the mean of the numbers, or `undefined` for no number. It folds with `runningOf` of `@mark1russell7/rigor-statistics`, so a NaN throws a `RangeError`.",
      "params": [
        "iterable"
      ],
      "input": {
        "type": "object",
        "properties": {
          "iterable": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#ArrayList. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": "@mark1russell7/collections#ArrayList"
              },
              {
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
                "x-procedures-codec": "iterable"
              }
            ]
          }
        },
        "required": [
          "iterable"
        ],
        "additionalProperties": false
      },
      "output": {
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
            "type": "null"
          }
        ]
      },
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "averagingNumber",
      "path": [
        "collections",
        "averagingNumber"
      ],
      "description": "This function gives a collector of the mean of the numbers of the elements. No element gives 0. The collector folds with `addToRunning` of `@mark1russell7/rigor-statistics`, so a NaN throws a `RangeError`.",
      "params": [
        "mapper"
      ],
      "input": {
        "type": "object",
        "properties": {
          "mapper": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (element: T) => number. It reads each parameter as {\"$ref\": \"<name>\"}: element.",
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
                "element"
              ],
              "inputs": [
                {}
              ],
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
              }
            }
          }
        },
        "required": [
          "mapper"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#Collector. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#Collector"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "booleanCompare",
      "path": [
        "collections",
        "booleanCompare"
      ],
      "description": "Boolean comparison (false < true).",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "type": "boolean"
          },
          "b": {
            "type": "boolean"
          }
        },
        "required": [
          "a",
          "b"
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
      "name": "chunk",
      "path": [
        "collections",
        "chunk"
      ],
      "description": "Chunks elements into arrays of specified size.",
      "params": [
        "iterable",
        "size"
      ],
      "input": {
        "type": "object",
        "properties": {
          "iterable": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#ArrayDeque or a @mark1russell7/collections#ArrayList or a @mark1russell7/collections#HashMap or a @mark1russell7/collections#HashSet or a @mark1russell7/collections#LinkedHashMap or a @mark1russell7/collections#LinkedList or a @mark1russell7/collections#PriorityQueue$1 or a @mark1russell7/collections#TreeMap or a @mark1russell7/collections#TreeSet. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": [
                  "@mark1russell7/collections#ArrayDeque",
                  "@mark1russell7/collections#ArrayList",
                  "@mark1russell7/collections#HashMap",
                  "@mark1russell7/collections#HashSet",
                  "@mark1russell7/collections#LinkedHashMap",
                  "@mark1russell7/collections#LinkedList",
                  "@mark1russell7/collections#PriorityQueue$1",
                  "@mark1russell7/collections#TreeMap",
                  "@mark1russell7/collections#TreeSet"
                ]
              },
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            ]
          },
          "size": {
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
          "iterable",
          "size"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "items": {}
        },
        "maxItems": 100000,
        "x-procedures-codec": "iterated"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "collect",
      "path": [
        "collections",
        "collect"
      ],
      "description": "This function collects elements using a collector.",
      "params": [
        "iterable",
        "collector"
      ],
      "input": {
        "type": "object",
        "properties": {
          "iterable": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#ArrayDeque or a @mark1russell7/collections#ArrayList or a @mark1russell7/collections#HashMap or a @mark1russell7/collections#HashSet or a @mark1russell7/collections#LinkedHashMap or a @mark1russell7/collections#LinkedList or a @mark1russell7/collections#PriorityQueue$1 or a @mark1russell7/collections#TreeMap or a @mark1russell7/collections#TreeSet. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": [
                  "@mark1russell7/collections#ArrayDeque",
                  "@mark1russell7/collections#ArrayList",
                  "@mark1russell7/collections#HashMap",
                  "@mark1russell7/collections#HashSet",
                  "@mark1russell7/collections#LinkedHashMap",
                  "@mark1russell7/collections#LinkedList",
                  "@mark1russell7/collections#PriorityQueue$1",
                  "@mark1russell7/collections#TreeMap",
                  "@mark1russell7/collections#TreeSet"
                ]
              },
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            ]
          },
          "collector": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#Collector. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": "@mark1russell7/collections#Collector"
              },
              {
                "$ref": "#/$defs/Collector_T_A1_R1"
              }
            ]
          }
        },
        "required": [
          "iterable",
          "collector"
        ],
        "additionalProperties": false
      },
      "output": {},
      "generics": [
        "T",
        "A",
        "R"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "collectToArray",
      "path": [
        "collections",
        "collectToArray"
      ],
      "description": "This function collects elements into a native Array.",
      "params": [],
      "input": {
        "type": "object",
        "properties": {},
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#Collector. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#Collector"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "collectToList",
      "path": [
        "collections",
        "collectToList"
      ],
      "description": "This function collects elements into an ArrayList.",
      "params": [],
      "input": {
        "type": "object",
        "properties": {},
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#Collector. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#Collector"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "collectToMap",
      "path": [
        "collections",
        "collectToMap"
      ],
      "description": "This function collects elements into a HashMap using key and value extractors.",
      "params": [
        "keyExtractor",
        "valueExtractor"
      ],
      "input": {
        "type": "object",
        "properties": {
          "keyExtractor": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (element: T) => K. It reads each parameter as {\"$ref\": \"<name>\"}: element.",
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
                "element"
              ],
              "inputs": [
                {}
              ],
              "output": {}
            }
          },
          "valueExtractor": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (element: T) => V. It reads each parameter as {\"$ref\": \"<name>\"}: element.",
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
                "element"
              ],
              "inputs": [
                {}
              ],
              "output": {}
            }
          }
        },
        "required": [
          "keyExtractor",
          "valueExtractor"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#Collector. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#Collector"
      },
      "generics": [
        "T",
        "K",
        "V"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "collectToSet",
      "path": [
        "collections",
        "collectToSet"
      ],
      "description": "This function collects elements into a HashSet.",
      "params": [],
      "input": {
        "type": "object",
        "properties": {},
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#Collector. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#Collector"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "combineHashes",
      "path": [
        "collections",
        "combineHashes"
      ],
      "description": "This function combines hash values into one hash. Useful for hashing objects with multiple fields.",
      "params": [],
      "rest": "hashes",
      "input": {
        "type": "object",
        "properties": {
          "hashes": {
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
      "name": "compareKeys",
      "path": [
        "collections",
        "compareKeys"
      ],
      "description": "The order of two keys: the code units of the strings, as the keys need (not `localeCompare`).",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "type": "string"
          },
          "b": {
            "type": "string"
          }
        },
        "required": [
          "a",
          "b"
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
      "name": "comparing",
      "path": [
        "collections",
        "comparing"
      ],
      "description": "This function makes a comparator that compares by a specific property or function. The procedure calls the function that it gives with the inputs a, b, and gives the result.",
      "params": [
        "keyOrFn",
        "compare"
      ],
      "secondCall": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "keyOrFn": {
            "type": "object",
            "description": "The procedure does not take the members of the type that are not JSON: K.",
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
                "value"
              ],
              "inputs": [
                {}
              ],
              "output": {}
            }
          },
          "compare": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function Compare<any>. It reads each parameter as {\"$ref\": \"<name>\"}: a, b.",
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
          "a": {},
          "b": {}
        },
        "required": [
          "keyOrFn",
          "a",
          "b"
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
      "generics": [
        "T",
        "K"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "comparingKey",
      "path": [
        "collections",
        "comparingKey"
      ],
      "description": "This function makes a comparator from a key extraction function. Elements are compared by their extracted keys. The procedure calls the function that it gives with the inputs a, b, and gives the result.",
      "params": [
        "keyExtractor",
        "keyCompare"
      ],
      "secondCall": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "keyExtractor": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (value: T) => K. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
                "value"
              ],
              "inputs": [
                {}
              ],
              "output": {}
            }
          },
          "keyCompare": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function Compare<K>. It reads each parameter as {\"$ref\": \"<name>\"}: a, b.",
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
          "a": {},
          "b": {}
        },
        "required": [
          "keyExtractor",
          "a",
          "b"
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
      "generics": [
        "T",
        "K"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "concat",
      "path": [
        "collections",
        "concat"
      ],
      "description": "Concatenates multiple iterables.",
      "params": [],
      "rest": "iterables",
      "input": {
        "type": "object",
        "properties": {
          "iterables": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {},
              "x-procedures-codec": "iterable"
            }
          }
        },
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {},
        "maxItems": 100000,
        "x-procedures-codec": "iterated"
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
      "name": "count",
      "path": [
        "collections",
        "count"
      ],
      "description": "This function counts elements (optionally matching a predicate).",
      "params": [
        "iterable",
        "predicate"
      ],
      "input": {
        "type": "object",
        "properties": {
          "iterable": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#ArrayDeque or a @mark1russell7/collections#ArrayList or a @mark1russell7/collections#HashMap or a @mark1russell7/collections#HashSet or a @mark1russell7/collections#LinkedHashMap or a @mark1russell7/collections#LinkedList or a @mark1russell7/collections#PriorityQueue$1 or a @mark1russell7/collections#TreeMap or a @mark1russell7/collections#TreeSet. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": [
                  "@mark1russell7/collections#ArrayDeque",
                  "@mark1russell7/collections#ArrayList",
                  "@mark1russell7/collections#HashMap",
                  "@mark1russell7/collections#HashSet",
                  "@mark1russell7/collections#LinkedHashMap",
                  "@mark1russell7/collections#LinkedList",
                  "@mark1russell7/collections#PriorityQueue$1",
                  "@mark1russell7/collections#TreeMap",
                  "@mark1russell7/collections#TreeSet"
                ]
              },
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            ]
          },
          "predicate": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (value: T) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
                "value"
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
          "iterable"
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
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "counting",
      "path": [
        "collections",
        "counting"
      ],
      "description": "This function counts the number of elements.",
      "params": [],
      "input": {
        "type": "object",
        "properties": {},
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#Collector. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#Collector"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "createEmitter",
      "path": [
        "collections",
        "createEmitter"
      ],
      "description": "This function makes an event emitter for an event map.",
      "params": [],
      "input": {
        "type": "object",
        "properties": {},
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#Emitter. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#Emitter"
      },
      "generics": [
        "E"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "dateCompare",
      "path": [
        "collections",
        "dateCompare"
      ],
      "description": "This comparator gives the order of dates by time, with `numberCompare`. An invalid date has the time `NaN`, so it comes first, and two invalid dates give 0.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "type": "string",
            "format": "date-time",
            "x-procedures-codec": "date"
          },
          "b": {
            "type": "string",
            "format": "date-time",
            "x-procedures-codec": "date"
          }
        },
        "required": [
          "a",
          "b"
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
      "name": "deepEq",
      "path": [
        "collections",
        "deepEq"
      ],
      "description": "Deep structural equality. This relation is an equivalence: it is reflexive, symmetric and transitive, for each value.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {},
          "b": {}
        },
        "required": [
          "a",
          "b"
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
      "name": "defaultCompare",
      "path": [
        "collections",
        "defaultCompare"
      ],
      "description": "This comparator gives a total order of all values: first by type, then by value. - The types come in this order: `null`, `undefined`, booleans, numbers, bigints, strings, dates, symbols, and then the other values. - Numbers and dates compare as `numberCompare` and `dateCompare` compare them. - Strings compare by `localeCompare`, and `false` comes before `true`. - Two different symbols, objects or functions compare by their text, with `String`. Two of them with the same text keep the order of their first comparison.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {},
          "b": {}
        },
        "required": [
          "a",
          "b"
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
      "name": "defaultEq",
      "path": [
        "collections",
        "defaultEq"
      ],
      "description": "The default equality of each collection: SameValueZero, the equality of a native `Map` and `Set`.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {},
          "b": {}
        },
        "required": [
          "a",
          "b"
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
      "name": "defaultHash",
      "path": [
        "collections",
        "defaultHash"
      ],
      "description": "This function is the default hash of a key. It agrees with `deepEq`: when `deepEq(a, b)` is true, `defaultHash(a)` equals `defaultHash(b)`. So a hash map with `deepEq` finds an equal key.",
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
      "name": "delegate",
      "path": [
        "collections",
        "delegate"
      ],
      "description": "Helper to delegate method calls to a target while maintaining correct context. Useful when wrapping collections.",
      "params": [
        "target",
        "wrapper"
      ],
      "input": {
        "type": "object",
        "properties": {
          "target": {
            "type": "object"
          },
          "wrapper": {
            "type": [
              "boolean",
              "number",
              "string",
              "array",
              "object"
            ]
          }
        },
        "required": [
          "target",
          "wrapper"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object"
      },
      "generics": [
        "C",
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "distinct",
      "path": [
        "collections",
        "distinct"
      ],
      "description": "This function removes duplicate elements (by reference or key function).",
      "params": [
        "iterable",
        "keyFn"
      ],
      "input": {
        "type": "object",
        "properties": {
          "iterable": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#ArrayDeque or a @mark1russell7/collections#ArrayList or a @mark1russell7/collections#HashMap or a @mark1russell7/collections#HashSet or a @mark1russell7/collections#LinkedHashMap or a @mark1russell7/collections#LinkedList or a @mark1russell7/collections#PriorityQueue$1 or a @mark1russell7/collections#TreeMap or a @mark1russell7/collections#TreeSet. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": [
                  "@mark1russell7/collections#ArrayDeque",
                  "@mark1russell7/collections#ArrayList",
                  "@mark1russell7/collections#HashMap",
                  "@mark1russell7/collections#HashSet",
                  "@mark1russell7/collections#LinkedHashMap",
                  "@mark1russell7/collections#LinkedList",
                  "@mark1russell7/collections#PriorityQueue$1",
                  "@mark1russell7/collections#TreeMap",
                  "@mark1russell7/collections#TreeSet"
                ]
              },
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            ]
          },
          "keyFn": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (value: T) => K. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
                "value"
              ],
              "inputs": [
                {}
              ],
              "output": {}
            }
          }
        },
        "required": [
          "iterable"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {},
        "maxItems": 100000,
        "x-procedures-codec": "iterated"
      },
      "generics": [
        "T",
        "K"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "distinctConsecutive",
      "path": [
        "collections",
        "distinctConsecutive"
      ],
      "description": "This function removes consecutive duplicates.",
      "params": [
        "iterable",
        "keyFn"
      ],
      "input": {
        "type": "object",
        "properties": {
          "iterable": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#ArrayDeque or a @mark1russell7/collections#ArrayList or a @mark1russell7/collections#HashMap or a @mark1russell7/collections#HashSet or a @mark1russell7/collections#LinkedHashMap or a @mark1russell7/collections#LinkedList or a @mark1russell7/collections#PriorityQueue$1 or a @mark1russell7/collections#TreeMap or a @mark1russell7/collections#TreeSet. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": [
                  "@mark1russell7/collections#ArrayDeque",
                  "@mark1russell7/collections#ArrayList",
                  "@mark1russell7/collections#HashMap",
                  "@mark1russell7/collections#HashSet",
                  "@mark1russell7/collections#LinkedHashMap",
                  "@mark1russell7/collections#LinkedList",
                  "@mark1russell7/collections#PriorityQueue$1",
                  "@mark1russell7/collections#TreeMap",
                  "@mark1russell7/collections#TreeSet"
                ]
              },
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            ]
          },
          "keyFn": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (value: T) => K. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
                "value"
              ],
              "inputs": [
                {}
              ],
              "output": {}
            }
          }
        },
        "required": [
          "iterable"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {},
        "maxItems": 100000,
        "x-procedures-codec": "iterated"
      },
      "generics": [
        "T",
        "K"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "dropIndex",
      "path": [
        "collections",
        "dropIndex"
      ],
      "description": "This function gives the index at which a point goes among the items of a list on the screen. The reading order is the rows from top to bottom, and each row from left to right. The index is that of the first item whose center comes after the point, from 0 to the number of items. A center within `rowTolerance` of the point on the vertical axis is in the row of the point.",
      "params": [
        "point",
        "centers",
        "rowTolerance"
      ],
      "input": {
        "type": "object",
        "properties": {
          "point": {
            "$ref": "#/$defs/Point"
          },
          "centers": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Point"
            }
          },
          "rowTolerance": {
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
          "point",
          "centers"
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
      "name": "enumerate",
      "path": [
        "collections",
        "enumerate"
      ],
      "description": "Zips with index.",
      "params": [
        "iterable"
      ],
      "input": {
        "type": "object",
        "properties": {
          "iterable": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#ArrayDeque or a @mark1russell7/collections#ArrayList or a @mark1russell7/collections#HashMap or a @mark1russell7/collections#HashSet or a @mark1russell7/collections#LinkedHashMap or a @mark1russell7/collections#LinkedList or a @mark1russell7/collections#PriorityQueue$1 or a @mark1russell7/collections#TreeMap or a @mark1russell7/collections#TreeSet. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": [
                  "@mark1russell7/collections#ArrayDeque",
                  "@mark1russell7/collections#ArrayList",
                  "@mark1russell7/collections#HashMap",
                  "@mark1russell7/collections#HashSet",
                  "@mark1russell7/collections#LinkedHashMap",
                  "@mark1russell7/collections#LinkedList",
                  "@mark1russell7/collections#PriorityQueue$1",
                  "@mark1russell7/collections#TreeMap",
                  "@mark1russell7/collections#TreeSet"
                ]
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
          "iterable"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "prefixItems": [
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
            {}
          ],
          "minItems": 2,
          "maxItems": 2
        },
        "maxItems": 100000,
        "x-procedures-codec": "iterated"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "eqBy",
      "path": [
        "collections",
        "eqBy"
      ],
      "description": "Equality by one property or one function of the values. The results compare with `defaultEq`. The procedure calls the function that it gives with the inputs a, b, and gives the result.",
      "params": [
        "keyOrFn"
      ],
      "secondCall": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "keyOrFn": {
            "type": "object",
            "description": "The procedure does not take the members of the type that are not JSON: K.",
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
                "value"
              ],
              "inputs": [
                {}
              ],
              "output": {}
            }
          },
          "a": {},
          "b": {}
        },
        "required": [
          "keyOrFn",
          "a",
          "b"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "boolean"
      },
      "generics": [
        "T",
        "K"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "every",
      "path": [
        "collections",
        "every"
      ],
      "description": "This function gives true if all elements match the predicate.",
      "params": [
        "iterable",
        "predicate"
      ],
      "input": {
        "type": "object",
        "properties": {
          "iterable": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#ArrayDeque or a @mark1russell7/collections#ArrayList or a @mark1russell7/collections#HashMap or a @mark1russell7/collections#HashSet or a @mark1russell7/collections#LinkedHashMap or a @mark1russell7/collections#LinkedList or a @mark1russell7/collections#PriorityQueue$1 or a @mark1russell7/collections#TreeMap or a @mark1russell7/collections#TreeSet. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": [
                  "@mark1russell7/collections#ArrayDeque",
                  "@mark1russell7/collections#ArrayList",
                  "@mark1russell7/collections#HashMap",
                  "@mark1russell7/collections#HashSet",
                  "@mark1russell7/collections#LinkedHashMap",
                  "@mark1russell7/collections#LinkedList",
                  "@mark1russell7/collections#PriorityQueue$1",
                  "@mark1russell7/collections#TreeMap",
                  "@mark1russell7/collections#TreeSet"
                ]
              },
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            ]
          },
          "predicate": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (value: T) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
                "value"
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
          "iterable",
          "predicate"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "boolean"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "filter",
      "path": [
        "collections",
        "filter"
      ],
      "description": "This function filters elements based on a predicate.",
      "params": [
        "iterable",
        "predicate"
      ],
      "input": {
        "type": "object",
        "properties": {
          "iterable": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#ArrayDeque or a @mark1russell7/collections#ArrayList or a @mark1russell7/collections#HashMap or a @mark1russell7/collections#HashSet or a @mark1russell7/collections#LinkedHashMap or a @mark1russell7/collections#LinkedList or a @mark1russell7/collections#PriorityQueue$1 or a @mark1russell7/collections#TreeMap or a @mark1russell7/collections#TreeSet. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": [
                  "@mark1russell7/collections#ArrayDeque",
                  "@mark1russell7/collections#ArrayList",
                  "@mark1russell7/collections#HashMap",
                  "@mark1russell7/collections#HashSet",
                  "@mark1russell7/collections#LinkedHashMap",
                  "@mark1russell7/collections#LinkedList",
                  "@mark1russell7/collections#PriorityQueue$1",
                  "@mark1russell7/collections#TreeMap",
                  "@mark1russell7/collections#TreeSet"
                ]
              },
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            ]
          },
          "predicate": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (value: T, index: number) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: value, index.",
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
                "value",
                "index"
              ],
              "inputs": [
                {},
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
                "type": "boolean"
              }
            }
          }
        },
        "required": [
          "iterable",
          "predicate"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {},
        "maxItems": 100000,
        "x-procedures-codec": "iterated"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "filtering",
      "path": [
        "collections",
        "filtering"
      ],
      "description": "This function filters elements before collecting.",
      "params": [
        "predicate",
        "downstream"
      ],
      "input": {
        "type": "object",
        "properties": {
          "predicate": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (element: T) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: element.",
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
                "element"
              ],
              "inputs": [
                {}
              ],
              "output": {
                "type": "boolean"
              }
            }
          },
          "downstream": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#Collector. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": "@mark1russell7/collections#Collector"
              },
              {
                "$ref": "#/$defs/Collector_T_A1_R1"
              }
            ]
          }
        },
        "required": [
          "predicate",
          "downstream"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#Collector. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#Collector"
      },
      "generics": [
        "T",
        "A",
        "R"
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
      "name": "find",
      "path": [
        "collections",
        "find"
      ],
      "description": "This function finds the first element matching the predicate.",
      "params": [
        "iterable",
        "predicate"
      ],
      "input": {
        "type": "object",
        "properties": {
          "iterable": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#ArrayDeque or a @mark1russell7/collections#ArrayList or a @mark1russell7/collections#HashMap or a @mark1russell7/collections#HashSet or a @mark1russell7/collections#LinkedHashMap or a @mark1russell7/collections#LinkedList or a @mark1russell7/collections#PriorityQueue$1 or a @mark1russell7/collections#TreeMap or a @mark1russell7/collections#TreeSet. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": [
                  "@mark1russell7/collections#ArrayDeque",
                  "@mark1russell7/collections#ArrayList",
                  "@mark1russell7/collections#HashMap",
                  "@mark1russell7/collections#HashSet",
                  "@mark1russell7/collections#LinkedHashMap",
                  "@mark1russell7/collections#LinkedList",
                  "@mark1russell7/collections#PriorityQueue$1",
                  "@mark1russell7/collections#TreeMap",
                  "@mark1russell7/collections#TreeSet"
                ]
              },
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            ]
          },
          "predicate": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (value: T) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
                "value"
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
          "iterable",
          "predicate"
        ],
        "additionalProperties": false
      },
      "output": {},
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "first",
      "path": [
        "collections",
        "first"
      ],
      "description": "This function collects the first element.",
      "params": [],
      "input": {
        "type": "object",
        "properties": {},
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#Collector. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#Collector"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "flatMap",
      "path": [
        "collections",
        "flatMap"
      ],
      "description": "This function flatMaps each element to an iterable and flattens.",
      "params": [
        "iterable",
        "fn"
      ],
      "input": {
        "type": "object",
        "properties": {
          "iterable": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#ArrayDeque or a @mark1russell7/collections#ArrayList or a @mark1russell7/collections#HashMap or a @mark1russell7/collections#HashSet or a @mark1russell7/collections#LinkedHashMap or a @mark1russell7/collections#LinkedList or a @mark1russell7/collections#PriorityQueue$1 or a @mark1russell7/collections#TreeMap or a @mark1russell7/collections#TreeSet. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": [
                  "@mark1russell7/collections#ArrayDeque",
                  "@mark1russell7/collections#ArrayList",
                  "@mark1russell7/collections#HashMap",
                  "@mark1russell7/collections#HashSet",
                  "@mark1russell7/collections#LinkedHashMap",
                  "@mark1russell7/collections#LinkedList",
                  "@mark1russell7/collections#PriorityQueue$1",
                  "@mark1russell7/collections#TreeMap",
                  "@mark1russell7/collections#TreeSet"
                ]
              },
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            ]
          },
          "fn": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (value: T, index: number) => Iterable<U>. It reads each parameter as {\"$ref\": \"<name>\"}: value, index.",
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
                "value",
                "index"
              ],
              "inputs": [
                {},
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
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            }
          }
        },
        "required": [
          "iterable",
          "fn"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {},
        "maxItems": 100000,
        "x-procedures-codec": "iterated"
      },
      "generics": [
        "T",
        "U"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "flatMapping",
      "path": [
        "collections",
        "flatMapping"
      ],
      "description": "FlatMaps elements before collecting.",
      "params": [
        "mapper",
        "downstream"
      ],
      "input": {
        "type": "object",
        "properties": {
          "mapper": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (element: T) => Iterable<U>. It reads each parameter as {\"$ref\": \"<name>\"}: element.",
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
                "element"
              ],
              "inputs": [
                {}
              ],
              "output": {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            }
          },
          "downstream": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#Collector. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": "@mark1russell7/collections#Collector"
              },
              {
                "$ref": "#/$defs/Collector_T_A1_R1"
              }
            ]
          }
        },
        "required": [
          "mapper",
          "downstream"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#Collector. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#Collector"
      },
      "generics": [
        "T",
        "U",
        "A",
        "R"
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
      "name": "flatten",
      "path": [
        "collections",
        "flatten"
      ],
      "description": "This function flattens a nested iterable.",
      "params": [
        "iterable"
      ],
      "input": {
        "type": "object",
        "properties": {
          "iterable": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#ArrayDeque or a @mark1russell7/collections#ArrayList or a @mark1russell7/collections#HashMap or a @mark1russell7/collections#HashSet or a @mark1russell7/collections#LinkedHashMap or a @mark1russell7/collections#LinkedList or a @mark1russell7/collections#PriorityQueue$1 or a @mark1russell7/collections#TreeMap or a @mark1russell7/collections#TreeSet. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": [
                  "@mark1russell7/collections#ArrayDeque",
                  "@mark1russell7/collections#ArrayList",
                  "@mark1russell7/collections#HashMap",
                  "@mark1russell7/collections#HashSet",
                  "@mark1russell7/collections#LinkedHashMap",
                  "@mark1russell7/collections#LinkedList",
                  "@mark1russell7/collections#PriorityQueue$1",
                  "@mark1russell7/collections#TreeMap",
                  "@mark1russell7/collections#TreeSet"
                ]
              },
              {
                "type": "array",
                "items": {
                  "type": "array",
                  "items": {},
                  "x-procedures-codec": "iterable"
                },
                "x-procedures-codec": "iterable"
              }
            ]
          }
        },
        "required": [
          "iterable"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {},
        "maxItems": 100000,
        "x-procedures-codec": "iterated"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "groupBy",
      "path": [
        "collections",
        "groupBy"
      ],
      "description": "This function groups elements by a key extractor function.",
      "params": [
        "iterable",
        "keyExtractor"
      ],
      "input": {
        "type": "object",
        "properties": {
          "iterable": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#ArrayDeque or a @mark1russell7/collections#ArrayList or a @mark1russell7/collections#HashMap or a @mark1russell7/collections#HashSet or a @mark1russell7/collections#LinkedHashMap or a @mark1russell7/collections#LinkedList or a @mark1russell7/collections#PriorityQueue$1 or a @mark1russell7/collections#TreeMap or a @mark1russell7/collections#TreeSet. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": [
                  "@mark1russell7/collections#ArrayDeque",
                  "@mark1russell7/collections#ArrayList",
                  "@mark1russell7/collections#HashMap",
                  "@mark1russell7/collections#HashSet",
                  "@mark1russell7/collections#LinkedHashMap",
                  "@mark1russell7/collections#LinkedList",
                  "@mark1russell7/collections#PriorityQueue$1",
                  "@mark1russell7/collections#TreeMap",
                  "@mark1russell7/collections#TreeSet"
                ]
              },
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            ]
          },
          "keyExtractor": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (value: T) => K. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
                "value"
              ],
              "inputs": [
                {}
              ],
              "output": {}
            }
          }
        },
        "required": [
          "iterable",
          "keyExtractor"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#HashMap. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#HashMap"
      },
      "generics": [
        "T",
        "K"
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
      "name": "groupingBy",
      "path": [
        "collections",
        "groupingBy"
      ],
      "description": "This function groups elements by a classifier function.",
      "params": [
        "classifier"
      ],
      "input": {
        "type": "object",
        "properties": {
          "classifier": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (element: T) => K. It reads each parameter as {\"$ref\": \"<name>\"}: element.",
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
                "element"
              ],
              "inputs": [
                {}
              ],
              "output": {}
            }
          }
        },
        "required": [
          "classifier"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#Collector. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#Collector"
      },
      "generics": [
        "T",
        "K"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "groupingByWith",
      "path": [
        "collections",
        "groupingByWith"
      ],
      "description": "This function groups the elements and transforms each group with a downstream collector.",
      "params": [
        "classifier",
        "downstream"
      ],
      "input": {
        "type": "object",
        "properties": {
          "classifier": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (element: T) => K. It reads each parameter as {\"$ref\": \"<name>\"}: element.",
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
                "element"
              ],
              "inputs": [
                {}
              ],
              "output": {}
            }
          },
          "downstream": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#Collector. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": "@mark1russell7/collections#Collector"
              },
              {
                "$ref": "#/$defs/Collector_T_A1_R1"
              }
            ]
          }
        },
        "required": [
          "classifier",
          "downstream"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#Collector. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#Collector"
      },
      "generics": [
        "T",
        "K",
        "A",
        "D"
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
      "name": "hasCapability",
      "path": [
        "collections",
        "hasCapability"
      ],
      "description": "This function tells if a collection has a member. A layer proxy can add the member in its `get` trap only, so the function also reads the member through the layer (C41).",
      "params": [
        "collection",
        "capability"
      ],
      "input": {
        "type": "object",
        "properties": {
          "collection": {
            "type": "object",
            "description": "A handle of a @mark1russell7/collections#ArrayDeque or a @mark1russell7/collections#ArrayList or a @mark1russell7/collections#HashSet or a @mark1russell7/collections#LinkedList or a @mark1russell7/collections#PriorityQueue$1 or a @mark1russell7/collections#TreeSet. The procedure that opens it gives it, and handle.close closes it.",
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
            "x-procedures-handle": [
              "@mark1russell7/collections#ArrayDeque",
              "@mark1russell7/collections#ArrayList",
              "@mark1russell7/collections#HashSet",
              "@mark1russell7/collections#LinkedList",
              "@mark1russell7/collections#PriorityQueue$1",
              "@mark1russell7/collections#TreeSet"
            ]
          },
          "capability": {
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
            "description": "The procedure does not take the members of the type that are not JSON: symbol."
          }
        },
        "required": [
          "collection",
          "capability"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "boolean"
      },
      "generics": [
        "C",
        "K"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "hashBy",
      "path": [
        "collections",
        "hashBy"
      ],
      "description": "This function makes a hash function that hashes by a property. The procedure calls the function that it gives with the inputs value, and gives the result.",
      "params": [
        "accessor"
      ],
      "secondCall": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "accessor": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (value: T) => any. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
                "value"
              ],
              "inputs": [
                {}
              ],
              "output": {}
            }
          },
          "value": {}
        },
        "required": [
          "accessor",
          "value"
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
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "hashMap",
      "path": [
        "collections",
        "hashMap"
      ],
      "description": "Factory function to make a HashMap.",
      "params": [
        "optionsOrEntries"
      ],
      "input": {
        "type": "object",
        "properties": {
          "optionsOrEntries": {
            "anyOf": [
              {
                "type": "array",
                "items": {
                  "type": "array",
                  "prefixItems": [
                    {},
                    {}
                  ],
                  "minItems": 2,
                  "maxItems": 2
                },
                "x-procedures-codec": "iterable"
              },
              {
                "$ref": "#/$defs/HashMapOptions_K_V"
              }
            ]
          }
        },
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#HashMap. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#HashMap"
      },
      "generics": [
        "K",
        "V"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "hashNumber",
      "path": [
        "collections",
        "hashNumber"
      ],
      "description": "Hash function for numbers.",
      "params": [
        "num"
      ],
      "input": {
        "type": "object",
        "properties": {
          "num": {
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
          "num"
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
      "name": "hashSet",
      "path": [
        "collections",
        "hashSet"
      ],
      "description": "Factory function to make a HashSet.",
      "params": [
        "optionsOrElements"
      ],
      "input": {
        "type": "object",
        "properties": {
          "optionsOrElements": {
            "anyOf": [
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              },
              {
                "$ref": "#/$defs/HashSetOptions_T"
              }
            ]
          }
        },
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#HashSet. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#HashSet"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "hashString",
      "path": [
        "collections",
        "hashString"
      ],
      "description": "Hash function for strings using djb2 algorithm.",
      "params": [
        "str"
      ],
      "input": {
        "type": "object",
        "properties": {
          "str": {
            "type": "string"
          }
        },
        "required": [
          "str"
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
      "name": "intersectRanges",
      "path": [
        "collections",
        "intersectRanges"
      ],
      "description": "This function gives each integer that is in the two sets, in the normal form.",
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
              "$ref": "#/$defs/IntegerRange"
            }
          },
          "b": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/IntegerRange"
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
        "type": "array",
        "items": {
          "$ref": "#/$defs/IntegerRange"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "isIntegerRange",
      "path": [
        "collections",
        "isIntegerRange"
      ],
      "description": "This function tells if a value is a range with two safe integers and `start <= end`.",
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
        "type": "boolean"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "isValidKey",
      "path": [
        "collections",
        "isValidKey"
      ],
      "description": "This function tells if a value is a valid key, for example a key that a client writes. A key that is longer than `maxLength` is not valid.",
      "params": [
        "key",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "key": {},
          "options": {
            "$ref": "#/$defs/KeyCheckOptions"
          }
        },
        "required": [
          "key"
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
      "name": "iterToMap",
      "path": [
        "collections",
        "iterToMap"
      ],
      "description": "This function collects elements into a Map.",
      "params": [
        "iterable",
        "keyFn",
        "valueFn"
      ],
      "input": {
        "type": "object",
        "properties": {
          "iterable": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#ArrayDeque or a @mark1russell7/collections#ArrayList or a @mark1russell7/collections#HashMap or a @mark1russell7/collections#HashSet or a @mark1russell7/collections#LinkedHashMap or a @mark1russell7/collections#LinkedList or a @mark1russell7/collections#PriorityQueue$1 or a @mark1russell7/collections#TreeMap or a @mark1russell7/collections#TreeSet. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": [
                  "@mark1russell7/collections#ArrayDeque",
                  "@mark1russell7/collections#ArrayList",
                  "@mark1russell7/collections#HashMap",
                  "@mark1russell7/collections#HashSet",
                  "@mark1russell7/collections#LinkedHashMap",
                  "@mark1russell7/collections#LinkedList",
                  "@mark1russell7/collections#PriorityQueue$1",
                  "@mark1russell7/collections#TreeMap",
                  "@mark1russell7/collections#TreeSet"
                ]
              },
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            ]
          },
          "keyFn": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (value: T) => K. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
                "value"
              ],
              "inputs": [
                {}
              ],
              "output": {}
            }
          },
          "valueFn": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (value: T) => V. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
                "value"
              ],
              "inputs": [
                {}
              ],
              "output": {}
            }
          }
        },
        "required": [
          "iterable",
          "keyFn",
          "valueFn"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "prefixItems": [
            {},
            {}
          ],
          "minItems": 2,
          "maxItems": 2
        },
        "x-procedures-codec": "map"
      },
      "generics": [
        "T",
        "K",
        "V"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "joining",
      "path": [
        "collections",
        "joining"
      ],
      "description": "Joins elements into a string.",
      "params": [
        "delimiter",
        "prefix",
        "suffix"
      ],
      "input": {
        "type": "object",
        "properties": {
          "delimiter": {
            "type": "string"
          },
          "prefix": {
            "type": "string"
          },
          "suffix": {
            "type": "string"
          }
        },
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#Collector. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#Collector"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "keyBetween",
      "path": [
        "collections",
        "keyBetween"
      ],
      "description": "This function gives a key strictly between two keys. Without `prev`, the key comes before `next`. Without `next`, it comes after `prev`. Without both, it gives the first key of a list (\"a0\").",
      "params": [
        "prev",
        "next"
      ],
      "input": {
        "type": "object",
        "properties": {
          "prev": {
            "anyOf": [
              {
                "type": "null"
              },
              {
                "type": "string"
              }
            ]
          },
          "next": {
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
          "prev",
          "next"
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
      "name": "keysBetween",
      "path": [
        "collections",
        "keysBetween"
      ],
      "description": "This function gives `count` keys in ascending order, strictly between two keys. Use it to put several items at one place, or to give keys to a new list.",
      "params": [
        "prev",
        "next",
        "count"
      ],
      "input": {
        "type": "object",
        "properties": {
          "prev": {
            "anyOf": [
              {
                "type": "null"
              },
              {
                "type": "string"
              }
            ]
          },
          "next": {
            "anyOf": [
              {
                "type": "null"
              },
              {
                "type": "string"
              }
            ]
          },
          "count": {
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
          "prev",
          "next",
          "count"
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
      "name": "keysForDrop",
      "path": [
        "collections",
        "keysForDrop"
      ],
      "description": "This function gives the writes of a move: the new key of the item that moves, and new keys for the neighbors that need them. Give the other items of the list in order (by key, then by id), without the item that moves. Also give the index of the drop, from 0 to their number (`dropIndex`).",
      "params": [
        "items",
        "index",
        "movingId"
      ],
      "input": {
        "type": "object",
        "properties": {
          "items": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/KeyedItem"
            }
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
            ]
          },
          "movingId": {
            "type": "string"
          }
        },
        "required": [
          "items",
          "index",
          "movingId"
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
            "key": {
              "type": "string"
            }
          },
          "required": [
            "id",
            "key"
          ]
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "last",
      "path": [
        "collections",
        "last"
      ],
      "description": "This function collects the last element.",
      "params": [],
      "input": {
        "type": "object",
        "properties": {},
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#Collector. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#Collector"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "linkedHashMap",
      "path": [
        "collections",
        "linkedHashMap"
      ],
      "description": "Factory function to make a LinkedHashMap.",
      "params": [
        "optionsOrEntries"
      ],
      "input": {
        "type": "object",
        "properties": {
          "optionsOrEntries": {
            "anyOf": [
              {
                "type": "array",
                "items": {
                  "type": "array",
                  "prefixItems": [
                    {},
                    {}
                  ],
                  "minItems": 2,
                  "maxItems": 2
                },
                "x-procedures-codec": "iterable"
              },
              {
                "$ref": "#/$defs/LinkedHashMapOptions_K_V"
              }
            ]
          }
        },
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#LinkedHashMap. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#LinkedHashMap"
      },
      "generics": [
        "K",
        "V"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "linkedList",
      "path": [
        "collections",
        "linkedList"
      ],
      "description": "Factory function to make a LinkedList.",
      "params": [
        "optionsOrElements"
      ],
      "input": {
        "type": "object",
        "properties": {
          "optionsOrElements": {
            "anyOf": [
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              },
              {
                "$ref": "#/$defs/LinkedListOptions_T"
              }
            ]
          }
        },
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#LinkedList. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#LinkedList"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "listOf",
      "path": [
        "collections",
        "listOf"
      ],
      "description": "This function makes a new ArrayList from the given elements.",
      "params": [],
      "rest": "elements",
      "input": {
        "type": "object",
        "properties": {
          "elements": {
            "type": "array",
            "items": {}
          }
        },
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#ArrayList. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#ArrayList"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "lruCache",
      "path": [
        "collections",
        "lruCache"
      ],
      "description": "This function makes an LRU cache.",
      "params": [
        "capacity",
        "onEvict"
      ],
      "input": {
        "type": "object",
        "properties": {
          "capacity": {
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
              },
              {
                "type": "object",
                "properties": {
                  "capacity": {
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
                    "description": "The maximum number of entries, a positive whole number. With no `capacity`, only `size` bounds the cache."
                  },
                  "size": {
                    "$ref": "#/$defs/LRUSizeBound_K_V",
                    "description": "The bound on the sum of the sizes of the entries."
                  }
                },
                "additionalProperties": false
              }
            ],
            "description": "The maximum number of entries, or the options: a capacity, a bound on the sum of the sizes, or the two. The procedure does not take LRUCacheOptions.onEvict: it is not JSON."
          }
        },
        "required": [
          "capacity"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#LRUCache. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#LRUCache"
      },
      "generics": [
        "K",
        "V"
      ],
      "omitted": [
        "capacity.onEvict",
        "onEvict"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "map",
      "path": [
        "collections",
        "map"
      ],
      "description": "This function maps each element through a function.",
      "params": [
        "iterable",
        "fn"
      ],
      "input": {
        "type": "object",
        "properties": {
          "iterable": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#ArrayDeque or a @mark1russell7/collections#ArrayList or a @mark1russell7/collections#HashMap or a @mark1russell7/collections#HashSet or a @mark1russell7/collections#LinkedHashMap or a @mark1russell7/collections#LinkedList or a @mark1russell7/collections#PriorityQueue$1 or a @mark1russell7/collections#TreeMap or a @mark1russell7/collections#TreeSet. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": [
                  "@mark1russell7/collections#ArrayDeque",
                  "@mark1russell7/collections#ArrayList",
                  "@mark1russell7/collections#HashMap",
                  "@mark1russell7/collections#HashSet",
                  "@mark1russell7/collections#LinkedHashMap",
                  "@mark1russell7/collections#LinkedList",
                  "@mark1russell7/collections#PriorityQueue$1",
                  "@mark1russell7/collections#TreeMap",
                  "@mark1russell7/collections#TreeSet"
                ]
              },
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            ]
          },
          "fn": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (value: T, index: number) => U. It reads each parameter as {\"$ref\": \"<name>\"}: value, index.",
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
                "value",
                "index"
              ],
              "inputs": [
                {},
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
              "output": {}
            }
          }
        },
        "required": [
          "iterable",
          "fn"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {},
        "maxItems": 100000,
        "x-procedures-codec": "iterated"
      },
      "generics": [
        "T",
        "U"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "mapOf",
      "path": [
        "collections",
        "mapOf"
      ],
      "description": "This function makes a new HashMap from the given key-value pairs.",
      "params": [],
      "rest": "entries",
      "input": {
        "type": "object",
        "properties": {
          "entries": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {},
                {}
              ],
              "minItems": 2,
              "maxItems": 2
            }
          }
        },
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#HashMap. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#HashMap"
      },
      "generics": [
        "K",
        "V"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "mapping",
      "path": [
        "collections",
        "mapping"
      ],
      "description": "This function applies a mapping function before collecting.",
      "params": [
        "mapper",
        "downstream"
      ],
      "input": {
        "type": "object",
        "properties": {
          "mapper": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (element: T) => U. It reads each parameter as {\"$ref\": \"<name>\"}: element.",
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
                "element"
              ],
              "inputs": [
                {}
              ],
              "output": {}
            }
          },
          "downstream": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#Collector. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": "@mark1russell7/collections#Collector"
              },
              {
                "$ref": "#/$defs/Collector_T_A1_R1"
              }
            ]
          }
        },
        "required": [
          "mapper",
          "downstream"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#Collector. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#Collector"
      },
      "generics": [
        "T",
        "U",
        "A",
        "R"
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
      "name": "max",
      "path": [
        "collections",
        "max"
      ],
      "description": "This function gives the maximum element.",
      "params": [
        "iterable",
        "compare"
      ],
      "input": {
        "type": "object",
        "properties": {
          "iterable": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#ArrayDeque or a @mark1russell7/collections#ArrayList or a @mark1russell7/collections#HashMap or a @mark1russell7/collections#HashSet or a @mark1russell7/collections#LinkedHashMap or a @mark1russell7/collections#LinkedList or a @mark1russell7/collections#PriorityQueue$1 or a @mark1russell7/collections#TreeMap or a @mark1russell7/collections#TreeSet. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": [
                  "@mark1russell7/collections#ArrayDeque",
                  "@mark1russell7/collections#ArrayList",
                  "@mark1russell7/collections#HashMap",
                  "@mark1russell7/collections#HashSet",
                  "@mark1russell7/collections#LinkedHashMap",
                  "@mark1russell7/collections#LinkedList",
                  "@mark1russell7/collections#PriorityQueue$1",
                  "@mark1russell7/collections#TreeMap",
                  "@mark1russell7/collections#TreeSet"
                ]
              },
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            ]
          },
          "compare": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (a: T, b: T) => number. It reads each parameter as {\"$ref\": \"<name>\"}: a, b.",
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
        "required": [
          "iterable"
        ],
        "additionalProperties": false
      },
      "output": {},
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "maxBy",
      "path": [
        "collections",
        "maxBy"
      ],
      "description": "This function finds the maximum element.",
      "params": [
        "comparator"
      ],
      "input": {
        "type": "object",
        "properties": {
          "comparator": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (a: T, b: T) => number. It reads each parameter as {\"$ref\": \"<name>\"}: a, b.",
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
        "required": [
          "comparator"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#Collector. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#Collector"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "min",
      "path": [
        "collections",
        "min"
      ],
      "description": "This function gives the minimum element.",
      "params": [
        "iterable",
        "compare"
      ],
      "input": {
        "type": "object",
        "properties": {
          "iterable": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#ArrayDeque or a @mark1russell7/collections#ArrayList or a @mark1russell7/collections#HashMap or a @mark1russell7/collections#HashSet or a @mark1russell7/collections#LinkedHashMap or a @mark1russell7/collections#LinkedList or a @mark1russell7/collections#PriorityQueue$1 or a @mark1russell7/collections#TreeMap or a @mark1russell7/collections#TreeSet. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": [
                  "@mark1russell7/collections#ArrayDeque",
                  "@mark1russell7/collections#ArrayList",
                  "@mark1russell7/collections#HashMap",
                  "@mark1russell7/collections#HashSet",
                  "@mark1russell7/collections#LinkedHashMap",
                  "@mark1russell7/collections#LinkedList",
                  "@mark1russell7/collections#PriorityQueue$1",
                  "@mark1russell7/collections#TreeMap",
                  "@mark1russell7/collections#TreeSet"
                ]
              },
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            ]
          },
          "compare": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (a: T, b: T) => number. It reads each parameter as {\"$ref\": \"<name>\"}: a, b.",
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
        "required": [
          "iterable"
        ],
        "additionalProperties": false
      },
      "output": {},
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "minBy",
      "path": [
        "collections",
        "minBy"
      ],
      "description": "This function finds the minimum element.",
      "params": [
        "comparator"
      ],
      "input": {
        "type": "object",
        "properties": {
          "comparator": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (a: T, b: T) => number. It reads each parameter as {\"$ref\": \"<name>\"}: a, b.",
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
        "required": [
          "comparator"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#Collector. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#Collector"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "missingRanges",
      "path": [
        "collections",
        "missingRanges"
      ],
      "description": "This function gives the ranges of `span` that are not in the set. A range outside `span` changes nothing.",
      "params": [
        "span",
        "set"
      ],
      "input": {
        "type": "object",
        "properties": {
          "span": {
            "$ref": "#/$defs/IntegerRange"
          },
          "set": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/IntegerRange"
            }
          }
        },
        "required": [
          "span",
          "set"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/IntegerRange"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "none",
      "path": [
        "collections",
        "none"
      ],
      "description": "This function gives true if no elements match the predicate.",
      "params": [
        "iterable",
        "predicate"
      ],
      "input": {
        "type": "object",
        "properties": {
          "iterable": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#ArrayDeque or a @mark1russell7/collections#ArrayList or a @mark1russell7/collections#HashMap or a @mark1russell7/collections#HashSet or a @mark1russell7/collections#LinkedHashMap or a @mark1russell7/collections#LinkedList or a @mark1russell7/collections#PriorityQueue$1 or a @mark1russell7/collections#TreeMap or a @mark1russell7/collections#TreeSet. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": [
                  "@mark1russell7/collections#ArrayDeque",
                  "@mark1russell7/collections#ArrayList",
                  "@mark1russell7/collections#HashMap",
                  "@mark1russell7/collections#HashSet",
                  "@mark1russell7/collections#LinkedHashMap",
                  "@mark1russell7/collections#LinkedList",
                  "@mark1russell7/collections#PriorityQueue$1",
                  "@mark1russell7/collections#TreeMap",
                  "@mark1russell7/collections#TreeSet"
                ]
              },
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            ]
          },
          "predicate": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (value: T) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
                "value"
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
          "iterable",
          "predicate"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "boolean"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "normalizeRanges",
      "path": [
        "collections",
        "normalizeRanges"
      ],
      "description": "This function gives the normal form of a list of ranges. The ranges that touch or overlap become one range.",
      "params": [
        "ranges"
      ],
      "input": {
        "type": "object",
        "properties": {
          "ranges": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/IntegerRange"
            }
          }
        },
        "required": [
          "ranges"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/IntegerRange"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "nullsFirst",
      "path": [
        "collections",
        "nullsFirst"
      ],
      "description": "This function makes a comparator that treats null/undefined as less than all other values. The procedure calls the function that it gives with the inputs a, b, and gives the result.",
      "params": [
        "compare"
      ],
      "secondCall": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "compare": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function Compare<T>. It reads each parameter as {\"$ref\": \"<name>\"}: a, b.",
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
          "a": {},
          "b": {}
        },
        "required": [
          "compare",
          "a",
          "b"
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
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "nullsLast",
      "path": [
        "collections",
        "nullsLast"
      ],
      "description": "This function makes a comparator that treats null/undefined as greater than all other values. The procedure calls the function that it gives with the inputs a, b, and gives the result.",
      "params": [
        "compare"
      ],
      "secondCall": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "compare": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function Compare<T>. It reads each parameter as {\"$ref\": \"<name>\"}: a, b.",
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
          "a": {},
          "b": {}
        },
        "required": [
          "compare",
          "a",
          "b"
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
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "numberCompare",
      "path": [
        "collections",
        "numberCompare"
      ],
      "description": "This comparator gives the order of numbers by value. It gives -1, 0 or 1. - `NaN` comes first, and two `NaN` values give 0. - Two equal infinities give 0, and 0 equals -0.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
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
          "b": {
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
          "a",
          "b"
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
      "name": "partition",
      "path": [
        "collections",
        "partition"
      ],
      "description": "Partitions elements into two arrays based on predicate.",
      "params": [
        "iterable",
        "predicate"
      ],
      "input": {
        "type": "object",
        "properties": {
          "iterable": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#ArrayDeque or a @mark1russell7/collections#ArrayList or a @mark1russell7/collections#HashMap or a @mark1russell7/collections#HashSet or a @mark1russell7/collections#LinkedHashMap or a @mark1russell7/collections#LinkedList or a @mark1russell7/collections#PriorityQueue$1 or a @mark1russell7/collections#TreeMap or a @mark1russell7/collections#TreeSet. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": [
                  "@mark1russell7/collections#ArrayDeque",
                  "@mark1russell7/collections#ArrayList",
                  "@mark1russell7/collections#HashMap",
                  "@mark1russell7/collections#HashSet",
                  "@mark1russell7/collections#LinkedHashMap",
                  "@mark1russell7/collections#LinkedList",
                  "@mark1russell7/collections#PriorityQueue$1",
                  "@mark1russell7/collections#TreeMap",
                  "@mark1russell7/collections#TreeSet"
                ]
              },
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            ]
          },
          "predicate": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (value: T) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
                "value"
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
          "iterable",
          "predicate"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "prefixItems": [
          {
            "type": "array",
            "items": {}
          },
          {
            "type": "array",
            "items": {}
          }
        ],
        "minItems": 2,
        "maxItems": 2
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "partitioningBy",
      "path": [
        "collections",
        "partitioningBy"
      ],
      "description": "Partitions elements into two groups based on a predicate.",
      "params": [
        "predicate"
      ],
      "input": {
        "type": "object",
        "properties": {
          "predicate": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (element: T) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: element.",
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
                "element"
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
          "predicate"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#Collector. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#Collector"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "partsOf",
      "path": [
        "collections",
        "partsOf"
      ],
      "description": "This function splits a list into parts, each under a limit of values or bytes. A sender with a limit for each request sends one part in each request.",
      "params": [
        "values",
        "limit"
      ],
      "input": {
        "type": "object",
        "properties": {
          "values": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#ArrayDeque or a @mark1russell7/collections#ArrayList or a @mark1russell7/collections#HashMap or a @mark1russell7/collections#HashSet or a @mark1russell7/collections#LinkedHashMap or a @mark1russell7/collections#LinkedList or a @mark1russell7/collections#PriorityQueue$1 or a @mark1russell7/collections#TreeMap or a @mark1russell7/collections#TreeSet. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": [
                  "@mark1russell7/collections#ArrayDeque",
                  "@mark1russell7/collections#ArrayList",
                  "@mark1russell7/collections#HashMap",
                  "@mark1russell7/collections#HashSet",
                  "@mark1russell7/collections#LinkedHashMap",
                  "@mark1russell7/collections#LinkedList",
                  "@mark1russell7/collections#PriorityQueue$1",
                  "@mark1russell7/collections#TreeMap",
                  "@mark1russell7/collections#TreeSet"
                ]
              },
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            ]
          },
          "limit": {
            "$ref": "#/$defs/PartsLimit_T"
          }
        },
        "required": [
          "values",
          "limit"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "items": {}
        }
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "pipe",
      "path": [
        "collections",
        "pipe"
      ],
      "description": "This function pipes a value through a series of transformations.",
      "params": [
        "value"
      ],
      "rest": "fns",
      "input": {
        "type": "object",
        "properties": {
          "value": {},
          "fns": {
            "type": "array",
            "items": {
              "type": "object",
              "description": "One call of a pure procedure, as data, for the function (value: any) => any. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
                  "value"
                ],
                "inputs": [
                  {}
                ],
                "output": {}
              }
            }
          }
        },
        "required": [
          "value"
        ],
        "additionalProperties": false
      },
      "output": {},
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "planChunks",
      "path": [
        "collections",
        "planChunks"
      ],
      "description": "This function gives the chunks that fill the missing ranges of `span`. Each chunk is in one cell of a grid of `chunkSize` that starts at 0. Thus a chunk after a cut has the same bounds as before the cut, and each chunk has `chunkSize` integers or fewer.",
      "params": [
        "span",
        "chunkSize",
        "received"
      ],
      "input": {
        "type": "object",
        "properties": {
          "span": {
            "$ref": "#/$defs/IntegerRange"
          },
          "chunkSize": {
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
          "received": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/IntegerRange"
            }
          }
        },
        "required": [
          "span",
          "chunkSize"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/IntegerRange"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "priorityQueue",
      "path": [
        "collections",
        "priorityQueue"
      ],
      "description": "Factory function to make a PriorityQueue.",
      "params": [
        "optionsOrElementsOrComparator"
      ],
      "input": {
        "type": "object",
        "properties": {
          "optionsOrElementsOrComparator": {
            "anyOf": [
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              },
              {
                "type": "object",
                "description": "One call of a pure procedure, as data, for the function Compare<T>. It reads each parameter as {\"$ref\": \"<name>\"}: a, b.",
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
              {
                "$ref": "#/$defs/PriorityQueueOptions_T"
              }
            ]
          }
        },
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#PriorityQueue$1. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#PriorityQueue$1"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "queueOf",
      "path": [
        "collections",
        "queueOf"
      ],
      "description": "This function makes a new ArrayDeque from the given elements.",
      "params": [],
      "rest": "elements",
      "input": {
        "type": "object",
        "properties": {
          "elements": {
            "type": "array",
            "items": {}
          }
        },
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#ArrayDeque. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#ArrayDeque"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "range",
      "path": [
        "collections",
        "range"
      ],
      "description": "This function makes a list of the numbers `start + i * step` from `start` (inclusive) up to `end` (exclusive). Each number comes from `start` and its index, so the error of a fraction does not grow along the list. A negative `step` counts down to `end`. It throws a `RangeError` when `start`, `end` or `step` is not finite, when `step` is 0, or when the list is longer than an array.",
      "params": [
        "start",
        "end",
        "step"
      ],
      "input": {
        "type": "object",
        "properties": {
          "start": {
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
          "end": {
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
            ]
          }
        },
        "required": [
          "start",
          "end"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#ArrayList. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#ArrayList"
      },
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "rangeLength",
      "path": [
        "collections",
        "rangeLength"
      ],
      "description": "This function gives the count of the integers in a set. An overlap counts once.",
      "params": [
        "set"
      ],
      "input": {
        "type": "object",
        "properties": {
          "set": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/IntegerRange"
            }
          }
        },
        "required": [
          "set"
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
      "name": "rangeTo",
      "path": [
        "collections",
        "rangeTo"
      ],
      "description": "This function makes a list containing integers from 0 to n (exclusive).",
      "params": [
        "n"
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
            ]
          }
        },
        "required": [
          "n"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#ArrayList. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#ArrayList"
      },
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "readWriteLock",
      "path": [
        "collections",
        "readWriteLock"
      ],
      "description": "Read-write lock implementation for collections. The procedure calls the function that it gives with the inputs next, and gives the result.",
      "params": [],
      "secondCall": [
        "next"
      ],
      "input": {
        "type": "object",
        "properties": {
          "next": {
            "type": "object"
          }
        },
        "required": [
          "next"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object"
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
      "name": "readonly",
      "path": [
        "collections",
        "readonly"
      ],
      "description": "Generic readonly middleware. Alias for readonlyCollection. The procedure calls the function that it gives with the inputs next, and gives the result.",
      "params": [
        "options"
      ],
      "secondCall": [
        "next"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "$ref": "#/$defs/ReadonlyOptions"
          },
          "next": {
            "type": "object"
          }
        },
        "required": [
          "next"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object"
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
      "name": "reduce",
      "path": [
        "collections",
        "reduce"
      ],
      "description": "This function reduces iterable to a single value.",
      "params": [
        "iterable",
        "fn",
        "initial"
      ],
      "input": {
        "type": "object",
        "properties": {
          "iterable": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#ArrayDeque or a @mark1russell7/collections#ArrayList or a @mark1russell7/collections#HashMap or a @mark1russell7/collections#HashSet or a @mark1russell7/collections#LinkedHashMap or a @mark1russell7/collections#LinkedList or a @mark1russell7/collections#PriorityQueue$1 or a @mark1russell7/collections#TreeMap or a @mark1russell7/collections#TreeSet. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": [
                  "@mark1russell7/collections#ArrayDeque",
                  "@mark1russell7/collections#ArrayList",
                  "@mark1russell7/collections#HashMap",
                  "@mark1russell7/collections#HashSet",
                  "@mark1russell7/collections#LinkedHashMap",
                  "@mark1russell7/collections#LinkedList",
                  "@mark1russell7/collections#PriorityQueue$1",
                  "@mark1russell7/collections#TreeMap",
                  "@mark1russell7/collections#TreeSet"
                ]
              },
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            ]
          },
          "fn": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (acc: U, value: T, index: number) => U. It reads each parameter as {\"$ref\": \"<name>\"}: acc, value, index.",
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
                "acc",
                "value",
                "index"
              ],
              "inputs": [
                {},
                {},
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
              "output": {}
            }
          },
          "initial": {}
        },
        "required": [
          "iterable",
          "fn",
          "initial"
        ],
        "additionalProperties": false
      },
      "output": {},
      "generics": [
        "T",
        "U"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "reducing",
      "path": [
        "collections",
        "reducing"
      ],
      "description": "General reduction collector.",
      "params": [
        "identity",
        "reducer"
      ],
      "input": {
        "type": "object",
        "properties": {
          "identity": {},
          "reducer": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (acc: T, element: T) => T. It reads each parameter as {\"$ref\": \"<name>\"}: acc, element.",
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
                "acc",
                "element"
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
          "identity",
          "reducer"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#Collector. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#Collector"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "reducingWith",
      "path": [
        "collections",
        "reducingWith"
      ],
      "description": "Reducing with mapper.",
      "params": [
        "identity",
        "mapper",
        "reducer"
      ],
      "input": {
        "type": "object",
        "properties": {
          "identity": {},
          "mapper": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (element: T) => U. It reads each parameter as {\"$ref\": \"<name>\"}: element.",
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
                "element"
              ],
              "inputs": [
                {}
              ],
              "output": {}
            }
          },
          "reducer": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (acc: U, mapped: U) => U. It reads each parameter as {\"$ref\": \"<name>\"}: acc, mapped.",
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
                "acc",
                "mapped"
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
          "identity",
          "mapper",
          "reducer"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#Collector. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#Collector"
      },
      "generics": [
        "T",
        "U"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "removeRange",
      "path": [
        "collections",
        "removeRange"
      ],
      "description": "This function removes one range from a set, and gives the normal form.",
      "params": [
        "set",
        "range"
      ],
      "input": {
        "type": "object",
        "properties": {
          "set": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/IntegerRange"
            }
          },
          "range": {
            "$ref": "#/$defs/IntegerRange"
          }
        },
        "required": [
          "set",
          "range"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/IntegerRange"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "reportListenerError",
      "path": [
        "collections",
        "reportListenerError"
      ],
      "description": "The default handler of the error of a listener. It throws the error again in a microtask, as an `EventTarget` reports the error of a listener. Thus the error is not lost, and the write that sent the event does not fail.",
      "params": [
        "error"
      ],
      "input": {
        "type": "object",
        "properties": {
          "error": {}
        },
        "required": [
          "error"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "null"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "reverse",
      "path": [
        "collections",
        "reverse"
      ],
      "description": "Reverses elements (materializes the iterable).",
      "params": [
        "iterable"
      ],
      "input": {
        "type": "object",
        "properties": {
          "iterable": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#ArrayDeque or a @mark1russell7/collections#ArrayList or a @mark1russell7/collections#HashMap or a @mark1russell7/collections#HashSet or a @mark1russell7/collections#LinkedHashMap or a @mark1russell7/collections#LinkedList or a @mark1russell7/collections#PriorityQueue$1 or a @mark1russell7/collections#TreeMap or a @mark1russell7/collections#TreeSet. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": [
                  "@mark1russell7/collections#ArrayDeque",
                  "@mark1russell7/collections#ArrayList",
                  "@mark1russell7/collections#HashMap",
                  "@mark1russell7/collections#HashSet",
                  "@mark1russell7/collections#LinkedHashMap",
                  "@mark1russell7/collections#LinkedList",
                  "@mark1russell7/collections#PriorityQueue$1",
                  "@mark1russell7/collections#TreeMap",
                  "@mark1russell7/collections#TreeSet"
                ]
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
          "iterable"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {},
        "maxItems": 100000,
        "x-procedures-codec": "iterated"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "reversed",
      "path": [
        "collections",
        "reversed"
      ],
      "description": "This function reverses a comparator. The procedure calls the function that it gives with the inputs a, b, and gives the result.",
      "params": [
        "compare"
      ],
      "secondCall": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "compare": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function Compare<T>. It reads each parameter as {\"$ref\": \"<name>\"}: a, b.",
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
          "a": {},
          "b": {}
        },
        "required": [
          "compare",
          "a",
          "b"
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
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "scan",
      "path": [
        "collections",
        "scan"
      ],
      "description": "Scans (like reduce but emits intermediate results).",
      "params": [
        "iterable",
        "fn",
        "initial"
      ],
      "input": {
        "type": "object",
        "properties": {
          "iterable": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#ArrayDeque or a @mark1russell7/collections#ArrayList or a @mark1russell7/collections#HashMap or a @mark1russell7/collections#HashSet or a @mark1russell7/collections#LinkedHashMap or a @mark1russell7/collections#LinkedList or a @mark1russell7/collections#PriorityQueue$1 or a @mark1russell7/collections#TreeMap or a @mark1russell7/collections#TreeSet. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": [
                  "@mark1russell7/collections#ArrayDeque",
                  "@mark1russell7/collections#ArrayList",
                  "@mark1russell7/collections#HashMap",
                  "@mark1russell7/collections#HashSet",
                  "@mark1russell7/collections#LinkedHashMap",
                  "@mark1russell7/collections#LinkedList",
                  "@mark1russell7/collections#PriorityQueue$1",
                  "@mark1russell7/collections#TreeMap",
                  "@mark1russell7/collections#TreeSet"
                ]
              },
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            ]
          },
          "fn": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (acc: U, value: T) => U. It reads each parameter as {\"$ref\": \"<name>\"}: acc, value.",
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
                "acc",
                "value"
              ],
              "inputs": [
                {},
                {}
              ],
              "output": {}
            }
          },
          "initial": {}
        },
        "required": [
          "iterable",
          "fn",
          "initial"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {},
        "maxItems": 100000,
        "x-procedures-codec": "iterated"
      },
      "generics": [
        "T",
        "U"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "shallowEq",
      "path": [
        "collections",
        "shallowEq"
      ],
      "description": "Structural equality for objects (shallow comparison of properties). This function compares own enumerable properties with `defaultEq`.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {},
          "b": {}
        },
        "required": [
          "a",
          "b"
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
      "name": "skip",
      "path": [
        "collections",
        "skip"
      ],
      "description": "This function skips the first n elements.",
      "params": [
        "iterable",
        "n"
      ],
      "input": {
        "type": "object",
        "properties": {
          "iterable": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#ArrayDeque or a @mark1russell7/collections#ArrayList or a @mark1russell7/collections#HashMap or a @mark1russell7/collections#HashSet or a @mark1russell7/collections#LinkedHashMap or a @mark1russell7/collections#LinkedList or a @mark1russell7/collections#PriorityQueue$1 or a @mark1russell7/collections#TreeMap or a @mark1russell7/collections#TreeSet. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": [
                  "@mark1russell7/collections#ArrayDeque",
                  "@mark1russell7/collections#ArrayList",
                  "@mark1russell7/collections#HashMap",
                  "@mark1russell7/collections#HashSet",
                  "@mark1russell7/collections#LinkedHashMap",
                  "@mark1russell7/collections#LinkedList",
                  "@mark1russell7/collections#PriorityQueue$1",
                  "@mark1russell7/collections#TreeMap",
                  "@mark1russell7/collections#TreeSet"
                ]
              },
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            ]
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
            ]
          }
        },
        "required": [
          "iterable",
          "n"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {},
        "maxItems": 100000,
        "x-procedures-codec": "iterated"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "skipWhile",
      "path": [
        "collections",
        "skipWhile"
      ],
      "description": "This function skips elements while predicate is true.",
      "params": [
        "iterable",
        "predicate"
      ],
      "input": {
        "type": "object",
        "properties": {
          "iterable": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#ArrayDeque or a @mark1russell7/collections#ArrayList or a @mark1russell7/collections#HashMap or a @mark1russell7/collections#HashSet or a @mark1russell7/collections#LinkedHashMap or a @mark1russell7/collections#LinkedList or a @mark1russell7/collections#PriorityQueue$1 or a @mark1russell7/collections#TreeMap or a @mark1russell7/collections#TreeSet. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": [
                  "@mark1russell7/collections#ArrayDeque",
                  "@mark1russell7/collections#ArrayList",
                  "@mark1russell7/collections#HashMap",
                  "@mark1russell7/collections#HashSet",
                  "@mark1russell7/collections#LinkedHashMap",
                  "@mark1russell7/collections#LinkedList",
                  "@mark1russell7/collections#PriorityQueue$1",
                  "@mark1russell7/collections#TreeMap",
                  "@mark1russell7/collections#TreeSet"
                ]
              },
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            ]
          },
          "predicate": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (value: T) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
                "value"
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
          "iterable",
          "predicate"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {},
        "maxItems": 100000,
        "x-procedures-codec": "iterated"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "some",
      "path": [
        "collections",
        "some"
      ],
      "description": "This function gives true if any element matches the predicate.",
      "params": [
        "iterable",
        "predicate"
      ],
      "input": {
        "type": "object",
        "properties": {
          "iterable": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#ArrayDeque or a @mark1russell7/collections#ArrayList or a @mark1russell7/collections#HashMap or a @mark1russell7/collections#HashSet or a @mark1russell7/collections#LinkedHashMap or a @mark1russell7/collections#LinkedList or a @mark1russell7/collections#PriorityQueue$1 or a @mark1russell7/collections#TreeMap or a @mark1russell7/collections#TreeSet. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": [
                  "@mark1russell7/collections#ArrayDeque",
                  "@mark1russell7/collections#ArrayList",
                  "@mark1russell7/collections#HashMap",
                  "@mark1russell7/collections#HashSet",
                  "@mark1russell7/collections#LinkedHashMap",
                  "@mark1russell7/collections#LinkedList",
                  "@mark1russell7/collections#PriorityQueue$1",
                  "@mark1russell7/collections#TreeMap",
                  "@mark1russell7/collections#TreeSet"
                ]
              },
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            ]
          },
          "predicate": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (value: T) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
                "value"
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
          "iterable",
          "predicate"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "boolean"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "sort",
      "path": [
        "collections",
        "sort"
      ],
      "description": "This function sorts elements (materializes the iterable).",
      "params": [
        "iterable",
        "compare"
      ],
      "input": {
        "type": "object",
        "properties": {
          "iterable": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#ArrayDeque or a @mark1russell7/collections#ArrayList or a @mark1russell7/collections#HashMap or a @mark1russell7/collections#HashSet or a @mark1russell7/collections#LinkedHashMap or a @mark1russell7/collections#LinkedList or a @mark1russell7/collections#PriorityQueue$1 or a @mark1russell7/collections#TreeMap or a @mark1russell7/collections#TreeSet. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": [
                  "@mark1russell7/collections#ArrayDeque",
                  "@mark1russell7/collections#ArrayList",
                  "@mark1russell7/collections#HashMap",
                  "@mark1russell7/collections#HashSet",
                  "@mark1russell7/collections#LinkedHashMap",
                  "@mark1russell7/collections#LinkedList",
                  "@mark1russell7/collections#PriorityQueue$1",
                  "@mark1russell7/collections#TreeMap",
                  "@mark1russell7/collections#TreeSet"
                ]
              },
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            ]
          },
          "compare": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (a: T, b: T) => number. It reads each parameter as {\"$ref\": \"<name>\"}: a, b.",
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
        "required": [
          "iterable"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {},
        "maxItems": 100000,
        "x-procedures-codec": "iterated"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "stringCompare",
      "path": [
        "collections",
        "stringCompare"
      ],
      "description": "String comparison using locale-aware sorting.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "type": "string"
          },
          "b": {
            "type": "string"
          }
        },
        "required": [
          "a",
          "b"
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
      "name": "stringCompareIgnoreCase",
      "path": [
        "collections",
        "stringCompareIgnoreCase"
      ],
      "description": "Case-insensitive string comparison.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "type": "string"
          },
          "b": {
            "type": "string"
          }
        },
        "required": [
          "a",
          "b"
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
      "name": "subtractRanges",
      "path": [
        "collections",
        "subtractRanges"
      ],
      "description": "This function gives each integer of `a` that is not in `b`, in the normal form.",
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
              "$ref": "#/$defs/IntegerRange"
            }
          },
          "b": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/IntegerRange"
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
        "type": "array",
        "items": {
          "$ref": "#/$defs/IntegerRange"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "sum",
      "path": [
        "collections",
        "sum"
      ],
      "description": "This function gives the sum of elements.",
      "params": [
        "iterable"
      ],
      "input": {
        "type": "object",
        "properties": {
          "iterable": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#ArrayList. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": "@mark1russell7/collections#ArrayList"
              },
              {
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
                "x-procedures-codec": "iterable"
              }
            ]
          }
        },
        "required": [
          "iterable"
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
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "summarizingNumber",
      "path": [
        "collections",
        "summarizingNumber"
      ],
      "description": "This function gives a collector of the count, the sum, the extremes and the mean of the numbers of the elements. No element gives the count 0, the extremes `Infinity` and `-Infinity`, and the mean 0. The collector folds with `addToRunning` of `@mark1russell7/rigor-statistics`, so a NaN throws a `RangeError`.",
      "params": [
        "mapper"
      ],
      "input": {
        "type": "object",
        "properties": {
          "mapper": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (element: T) => number. It reads each parameter as {\"$ref\": \"<name>\"}: element.",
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
                "element"
              ],
              "inputs": [
                {}
              ],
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
              }
            }
          }
        },
        "required": [
          "mapper"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#Collector. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#Collector"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "summingNumber",
      "path": [
        "collections",
        "summingNumber"
      ],
      "description": "Sums numeric elements.",
      "params": [
        "mapper"
      ],
      "input": {
        "type": "object",
        "properties": {
          "mapper": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (element: T) => number. It reads each parameter as {\"$ref\": \"<name>\"}: element.",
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
                "element"
              ],
              "inputs": [
                {}
              ],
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
              }
            }
          }
        },
        "required": [
          "mapper"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#Collector. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#Collector"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "synchronized",
      "path": [
        "collections",
        "synchronized"
      ],
      "description": "This function makes a synchronized middleware that locks all method calls. The procedure calls the function that it gives with the inputs next, and gives the result.",
      "params": [],
      "secondCall": [
        "next"
      ],
      "input": {
        "type": "object",
        "properties": {
          "next": {
            "type": "object"
          }
        },
        "required": [
          "next"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object"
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
      "name": "synchronizedCollection",
      "path": [
        "collections",
        "synchronizedCollection"
      ],
      "description": "Alias for Java compatibility: synchronizedCollection The procedure calls the function that it gives with the inputs next, and gives the result.",
      "params": [],
      "secondCall": [
        "next"
      ],
      "input": {
        "type": "object",
        "properties": {
          "next": {
            "type": "object"
          }
        },
        "required": [
          "next"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object"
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
      "name": "synchronizedList",
      "path": [
        "collections",
        "synchronizedList"
      ],
      "description": "Alias for Java compatibility: synchronizedList The procedure calls the function that it gives with the inputs next, and gives the result.",
      "params": [],
      "secondCall": [
        "next"
      ],
      "input": {
        "type": "object",
        "properties": {
          "next": {
            "type": "object"
          }
        },
        "required": [
          "next"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object"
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
      "name": "synchronizedMap",
      "path": [
        "collections",
        "synchronizedMap"
      ],
      "description": "Alias for Java compatibility: synchronizedMap The procedure calls the function that it gives with the inputs next, and gives the result.",
      "params": [],
      "secondCall": [
        "next"
      ],
      "input": {
        "type": "object",
        "properties": {
          "next": {
            "type": "object"
          }
        },
        "required": [
          "next"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object"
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
      "name": "synchronizedSet",
      "path": [
        "collections",
        "synchronizedSet"
      ],
      "description": "Alias for Java compatibility: synchronizedSet The procedure calls the function that it gives with the inputs next, and gives the result.",
      "params": [],
      "secondCall": [
        "next"
      ],
      "input": {
        "type": "object",
        "properties": {
          "next": {
            "type": "object"
          }
        },
        "required": [
          "next"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object"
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
      "name": "take",
      "path": [
        "collections",
        "take"
      ],
      "description": "This function takes the first n elements. It reads no element after the n-th one, and it reads nothing when n is 0.",
      "params": [
        "iterable",
        "n"
      ],
      "input": {
        "type": "object",
        "properties": {
          "iterable": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#ArrayDeque or a @mark1russell7/collections#ArrayList or a @mark1russell7/collections#HashMap or a @mark1russell7/collections#HashSet or a @mark1russell7/collections#LinkedHashMap or a @mark1russell7/collections#LinkedList or a @mark1russell7/collections#PriorityQueue$1 or a @mark1russell7/collections#TreeMap or a @mark1russell7/collections#TreeSet. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": [
                  "@mark1russell7/collections#ArrayDeque",
                  "@mark1russell7/collections#ArrayList",
                  "@mark1russell7/collections#HashMap",
                  "@mark1russell7/collections#HashSet",
                  "@mark1russell7/collections#LinkedHashMap",
                  "@mark1russell7/collections#LinkedList",
                  "@mark1russell7/collections#PriorityQueue$1",
                  "@mark1russell7/collections#TreeMap",
                  "@mark1russell7/collections#TreeSet"
                ]
              },
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            ]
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
            ]
          }
        },
        "required": [
          "iterable",
          "n"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {},
        "maxItems": 100000,
        "x-procedures-codec": "iterated"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "takeWhile",
      "path": [
        "collections",
        "takeWhile"
      ],
      "description": "This function takes elements while predicate is true.",
      "params": [
        "iterable",
        "predicate"
      ],
      "input": {
        "type": "object",
        "properties": {
          "iterable": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#ArrayDeque or a @mark1russell7/collections#ArrayList or a @mark1russell7/collections#HashMap or a @mark1russell7/collections#HashSet or a @mark1russell7/collections#LinkedHashMap or a @mark1russell7/collections#LinkedList or a @mark1russell7/collections#PriorityQueue$1 or a @mark1russell7/collections#TreeMap or a @mark1russell7/collections#TreeSet. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": [
                  "@mark1russell7/collections#ArrayDeque",
                  "@mark1russell7/collections#ArrayList",
                  "@mark1russell7/collections#HashMap",
                  "@mark1russell7/collections#HashSet",
                  "@mark1russell7/collections#LinkedHashMap",
                  "@mark1russell7/collections#LinkedList",
                  "@mark1russell7/collections#PriorityQueue$1",
                  "@mark1russell7/collections#TreeMap",
                  "@mark1russell7/collections#TreeSet"
                ]
              },
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            ]
          },
          "predicate": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (value: T) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
                "value"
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
          "iterable",
          "predicate"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {},
        "maxItems": 100000,
        "x-procedures-codec": "iterated"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "teeing",
      "path": [
        "collections",
        "teeing"
      ],
      "description": "This function collects with two collectors and combines results.",
      "params": [
        "collector1",
        "collector2",
        "combiner"
      ],
      "input": {
        "type": "object",
        "properties": {
          "collector1": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#Collector. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": "@mark1russell7/collections#Collector"
              },
              {
                "$ref": "#/$defs/Collector_T_A1_R1"
              }
            ]
          },
          "collector2": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#Collector. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": "@mark1russell7/collections#Collector"
              },
              {
                "$ref": "#/$defs/Collector_T_A1_R1"
              }
            ]
          },
          "combiner": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (r1: R1, r2: R2) => R. It reads each parameter as {\"$ref\": \"<name>\"}: r1, r2.",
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
                "r1",
                "r2"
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
          "collector1",
          "collector2",
          "combiner"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#Collector. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#Collector"
      },
      "generics": [
        "T",
        "A1",
        "A2",
        "R1",
        "R2",
        "R"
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
      "name": "thenComparing",
      "path": [
        "collections",
        "thenComparing"
      ],
      "description": "Chains comparators. If the first comparator gives 0 (equal), tries the next comparator, and so on. The procedure calls the function that it gives with the inputs a, b, and gives the result.",
      "params": [],
      "rest": "comparators",
      "secondCall": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "comparators": {
            "type": "array",
            "items": {
              "type": "object",
              "description": "One call of a pure procedure, as data, for the function Compare<T>. It reads each parameter as {\"$ref\": \"<name>\"}: a, b.",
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
          "a": {},
          "b": {}
        },
        "required": [
          "a",
          "b"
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
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "toArray",
      "path": [
        "collections",
        "toArray"
      ],
      "description": "This function collects elements into an array.",
      "params": [
        "iterable"
      ],
      "input": {
        "type": "object",
        "properties": {
          "iterable": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#ArrayDeque or a @mark1russell7/collections#ArrayList or a @mark1russell7/collections#HashMap or a @mark1russell7/collections#HashSet or a @mark1russell7/collections#LinkedHashMap or a @mark1russell7/collections#LinkedList or a @mark1russell7/collections#PriorityQueue$1 or a @mark1russell7/collections#TreeMap or a @mark1russell7/collections#TreeSet. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": [
                  "@mark1russell7/collections#ArrayDeque",
                  "@mark1russell7/collections#ArrayList",
                  "@mark1russell7/collections#HashMap",
                  "@mark1russell7/collections#HashSet",
                  "@mark1russell7/collections#LinkedHashMap",
                  "@mark1russell7/collections#LinkedList",
                  "@mark1russell7/collections#PriorityQueue$1",
                  "@mark1russell7/collections#TreeMap",
                  "@mark1russell7/collections#TreeSet"
                ]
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
          "iterable"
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
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "toList",
      "path": [
        "collections",
        "toList"
      ],
      "description": "This function collects elements into an ArrayList.",
      "params": [],
      "input": {
        "type": "object",
        "properties": {},
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#Collector. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#Collector"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "toMap",
      "path": [
        "collections",
        "toMap"
      ],
      "description": "This function converts an iterable to a HashMap using a key extractor function.",
      "params": [
        "iterable",
        "keyExtractor",
        "valueExtractor"
      ],
      "input": {
        "type": "object",
        "properties": {
          "iterable": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#ArrayDeque or a @mark1russell7/collections#ArrayList or a @mark1russell7/collections#HashMap or a @mark1russell7/collections#HashSet or a @mark1russell7/collections#LinkedHashMap or a @mark1russell7/collections#LinkedList or a @mark1russell7/collections#PriorityQueue$1 or a @mark1russell7/collections#TreeMap or a @mark1russell7/collections#TreeSet. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": [
                  "@mark1russell7/collections#ArrayDeque",
                  "@mark1russell7/collections#ArrayList",
                  "@mark1russell7/collections#HashMap",
                  "@mark1russell7/collections#HashSet",
                  "@mark1russell7/collections#LinkedHashMap",
                  "@mark1russell7/collections#LinkedList",
                  "@mark1russell7/collections#PriorityQueue$1",
                  "@mark1russell7/collections#TreeMap",
                  "@mark1russell7/collections#TreeSet"
                ]
              },
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            ]
          },
          "keyExtractor": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (value: T) => K. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
                "value"
              ],
              "inputs": [
                {}
              ],
              "output": {}
            }
          },
          "valueExtractor": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (value: T) => V. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
                "value"
              ],
              "inputs": [
                {}
              ],
              "output": {}
            }
          }
        },
        "required": [
          "iterable",
          "keyExtractor",
          "valueExtractor"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#HashMap. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#HashMap"
      },
      "generics": [
        "T",
        "K",
        "V"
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
      "name": "toSet",
      "path": [
        "collections",
        "toSet"
      ],
      "description": "This function collects elements into a Set.",
      "params": [
        "iterable"
      ],
      "input": {
        "type": "object",
        "properties": {
          "iterable": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#ArrayDeque or a @mark1russell7/collections#ArrayList or a @mark1russell7/collections#HashMap or a @mark1russell7/collections#HashSet or a @mark1russell7/collections#LinkedHashMap or a @mark1russell7/collections#LinkedList or a @mark1russell7/collections#PriorityQueue$1 or a @mark1russell7/collections#TreeMap or a @mark1russell7/collections#TreeSet. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": [
                  "@mark1russell7/collections#ArrayDeque",
                  "@mark1russell7/collections#ArrayList",
                  "@mark1russell7/collections#HashMap",
                  "@mark1russell7/collections#HashSet",
                  "@mark1russell7/collections#LinkedHashMap",
                  "@mark1russell7/collections#LinkedList",
                  "@mark1russell7/collections#PriorityQueue$1",
                  "@mark1russell7/collections#TreeMap",
                  "@mark1russell7/collections#TreeSet"
                ]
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
          "iterable"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {},
        "x-procedures-codec": "set"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "treeMap",
      "path": [
        "collections",
        "treeMap"
      ],
      "description": "Factory function to make a TreeMap.",
      "params": [
        "optionsOrEntries"
      ],
      "input": {
        "type": "object",
        "properties": {
          "optionsOrEntries": {
            "anyOf": [
              {
                "type": "array",
                "items": {
                  "type": "array",
                  "prefixItems": [
                    {},
                    {}
                  ],
                  "minItems": 2,
                  "maxItems": 2
                },
                "x-procedures-codec": "iterable"
              },
              {
                "$ref": "#/$defs/TreeMapOptions_K_V"
              }
            ]
          }
        },
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#TreeMap. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#TreeMap"
      },
      "generics": [
        "K",
        "V"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "treeSet",
      "path": [
        "collections",
        "treeSet"
      ],
      "description": "Factory function to make a TreeSet.",
      "params": [
        "optionsOrElements"
      ],
      "input": {
        "type": "object",
        "properties": {
          "optionsOrElements": {
            "anyOf": [
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              },
              {
                "$ref": "#/$defs/TreeSetOptions_T"
              }
            ]
          }
        },
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#TreeSet. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#TreeSet"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "ttlCache",
      "path": [
        "collections",
        "ttlCache"
      ],
      "description": "Factory function to make a TTL cache.",
      "params": [
        "ttl",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "ttl": {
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
          "options": {
            "type": "object",
            "properties": {
              "checkInterval": {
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
            "additionalProperties": false,
            "description": "The procedure does not take options.onExpire, options.clock: they are not JSON."
          }
        },
        "required": [
          "ttl"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/collections#TTLCache. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "@mark1russell7/collections#TTLCache"
      },
      "generics": [
        "K",
        "V"
      ],
      "omitted": [
        "options.onExpire",
        "options.clock"
      ],
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "unionRanges",
      "path": [
        "collections",
        "unionRanges"
      ],
      "description": "This function gives each integer that is in one of the two sets, in the normal form.",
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
              "$ref": "#/$defs/IntegerRange"
            }
          },
          "b": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/IntegerRange"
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
        "type": "array",
        "items": {
          "$ref": "#/$defs/IntegerRange"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "uniqueKeys",
      "path": [
        "collections",
        "uniqueKeys"
      ],
      "description": "This function makes the keys of a list unique. A renderer that keys the children of a list needs one key for each child.",
      "params": [
        "keys",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "keys": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "x-procedures-codec": "iterable"
          },
          "options": {
            "$ref": "#/$defs/UniqueKeysOptions"
          }
        },
        "required": [
          "keys"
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
      "name": "window",
      "path": [
        "collections",
        "window"
      ],
      "description": "This function makes a sliding window of specified size.",
      "params": [
        "iterable",
        "size"
      ],
      "input": {
        "type": "object",
        "properties": {
          "iterable": {
            "anyOf": [
              {
                "type": "object",
                "description": "A handle of a @mark1russell7/collections#ArrayDeque or a @mark1russell7/collections#ArrayList or a @mark1russell7/collections#HashMap or a @mark1russell7/collections#HashSet or a @mark1russell7/collections#LinkedHashMap or a @mark1russell7/collections#LinkedList or a @mark1russell7/collections#PriorityQueue$1 or a @mark1russell7/collections#TreeMap or a @mark1russell7/collections#TreeSet. The procedure that opens it gives it, and handle.close closes it.",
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
                "x-procedures-handle": [
                  "@mark1russell7/collections#ArrayDeque",
                  "@mark1russell7/collections#ArrayList",
                  "@mark1russell7/collections#HashMap",
                  "@mark1russell7/collections#HashSet",
                  "@mark1russell7/collections#LinkedHashMap",
                  "@mark1russell7/collections#LinkedList",
                  "@mark1russell7/collections#PriorityQueue$1",
                  "@mark1russell7/collections#TreeMap",
                  "@mark1russell7/collections#TreeSet"
                ]
              },
              {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            ]
          },
          "size": {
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
          "iterable",
          "size"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "items": {}
        },
        "maxItems": 100000,
        "x-procedures-codec": "iterated"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "zip",
      "path": [
        "collections",
        "zip"
      ],
      "description": "Zips multiple iterables together.",
      "params": [],
      "rest": "iterables",
      "input": {
        "type": "object",
        "properties": {
          "iterables": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {},
              "x-procedures-codec": "iterable"
            }
          }
        },
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "items": {}
        },
        "maxItems": 100000,
        "x-procedures-codec": "iterated"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "asSettled",
      "reason": "input-not-json",
      "detail": "promises: Promise"
    },
    {
      "name": "blockMethods",
      "reason": "input-not-json",
      "detail": "mutatingMethods: symbol"
    },
    {
      "name": "bounded",
      "reason": "output-not-json",
      "detail": "the result of the function that it gives: an object with the method add"
    },
    {
      "name": "boundedDeque",
      "reason": "output-not-json",
      "detail": "the function that it gives: next: an object with the method addFirst"
    },
    {
      "name": "boundedList",
      "reason": "output-not-json",
      "detail": "the function that it gives: next: an object with the method set"
    },
    {
      "name": "boundedMap",
      "reason": "input-not-json",
      "detail": "options.clock: an object with the method now"
    },
    {
      "name": "boundedQueue",
      "reason": "output-not-json",
      "detail": "the function that it gives: next: an object with the method offer"
    },
    {
      "name": "buildList",
      "reason": "function-parameter",
      "detail": "builder: (list: ArrayList<T>) => void"
    },
    {
      "name": "buildMap",
      "reason": "function-parameter",
      "detail": "builder: (map: HashMap<K, V>) => void"
    },
    {
      "name": "bundle",
      "reason": "input-not-json",
      "detail": "layers: an object with the method toString"
    },
    {
      "name": "compose",
      "reason": "input-not-json",
      "detail": "layers: an object with the method toString"
    },
    {
      "name": "emptyList",
      "reason": "output-not-json",
      "detail": "an object with the method set"
    },
    {
      "name": "emptyMap",
      "reason": "output-not-json",
      "detail": "an object with the method set"
    },
    {
      "name": "emptyQueue",
      "reason": "output-not-json",
      "detail": "an object with the method offer"
    },
    {
      "name": "enhanceMethod",
      "reason": "function-parameter",
      "detail": "enhancer: (original: C[K] extends (...args: infer Args) => infer R ? (...args: Args) => R : never, args: C[K] extends (...args: infer Args) => any ? Args : never) => C[K] extends (...args: any[]) => infer R ? R : never"
    },
    {
      "name": "evented",
      "reason": "output-not-json",
      "detail": "the function that it gives: next: an object with the method add"
    },
    {
      "name": "eventedDeque",
      "reason": "output-not-json",
      "detail": "the function that it gives: next: an object with the method addFirst"
    },
    {
      "name": "eventedList",
      "reason": "output-not-json",
      "detail": "the function that it gives: next: an object with the method set"
    },
    {
      "name": "eventedMap",
      "reason": "output-not-json",
      "detail": "the function that it gives: next: an object with the method set"
    },
    {
      "name": "eventedQueue",
      "reason": "output-not-json",
      "detail": "the function that it gives: next: an object with the method offer"
    },
    {
      "name": "immutableListOf",
      "reason": "output-not-json",
      "detail": "an object with the method set"
    },
    {
      "name": "immutableMapOf",
      "reason": "output-not-json",
      "detail": "an object with the method set"
    },
    {
      "name": "interceptMethods",
      "reason": "function-parameter",
      "detail": "interceptor: (target: C, method: keyof C, args: unknown[]) => unknown"
    },
    {
      "name": "lruMap",
      "reason": "output-not-json",
      "detail": "the function that it gives: next: an object with the method set"
    },
    {
      "name": "lruMemo",
      "reason": "output-not-json",
      "detail": "LruMemo<K, V>"
    },
    {
      "name": "nCopies",
      "reason": "output-not-json",
      "detail": "an object with the method set"
    },
    {
      "name": "readonlyCollection",
      "reason": "output-not-json",
      "detail": "the function that it gives: next: an object with the method contains"
    },
    {
      "name": "readonlyList",
      "reason": "output-not-json",
      "detail": "the function that it gives: next: an object with the method get"
    },
    {
      "name": "readonlyMap",
      "reason": "output-not-json",
      "detail": "the function that it gives: next: an object with the method has"
    },
    {
      "name": "readonlyQueue",
      "reason": "output-not-json",
      "detail": "the function that it gives: next: an object with the method peek"
    },
    {
      "name": "removalSource",
      "reason": "output-not-json",
      "detail": "channel: an object with the method on"
    },
    {
      "name": "removalsOf",
      "reason": "output-not-json",
      "detail": "an object with the method on"
    },
    {
      "name": "rwLock",
      "reason": "output-not-json",
      "detail": "an object with the method acquire"
    },
    {
      "name": "safeDeque",
      "reason": "output-not-json",
      "detail": "the function that it gives: next: an object with the method addFirst"
    },
    {
      "name": "safeList",
      "reason": "output-not-json",
      "detail": "the function that it gives: next: an object with the method set"
    },
    {
      "name": "safeMap",
      "reason": "output-not-json",
      "detail": "the function that it gives: next: an object with the method set"
    },
    {
      "name": "safeQueue",
      "reason": "output-not-json",
      "detail": "the function that it gives: next: an object with the method offer"
    },
    {
      "name": "semaphore",
      "reason": "output-not-json",
      "detail": "an object with the method acquire"
    },
    {
      "name": "singletonList",
      "reason": "output-not-json",
      "detail": "an object with the method set"
    },
    {
      "name": "singletonMap",
      "reason": "output-not-json",
      "detail": "an object with the method set"
    },
    {
      "name": "summaryTree",
      "reason": "overlay",
      "detail": "The entry ./summary-tree wraps the summary tree: collections.summaryTree.of makes a tree, and the procedures of that namespace take it."
    },
    {
      "name": "tap",
      "reason": "function-parameter",
      "detail": "fn: (value: T, index: number) => void"
    },
    {
      "name": "ttlCollection",
      "reason": "input-not-json",
      "detail": "options.clock: an object with the method now"
    },
    {
      "name": "ttlMap",
      "reason": "output-not-json",
      "detail": "the function that it gives: next: an object with the method set"
    }
  ],
  "others": {
    "classes": [
      "ArrayDeque",
      "ArrayList",
      "AsyncQueue",
      "Emitter",
      "HashMap",
      "HashSet",
      "LRUCache",
      "LinkedHashMap",
      "LinkedList",
      "PriorityQueue",
      "StorageListeners",
      "SummaryTree",
      "TTLCache",
      "TreeMap",
      "TreeSet"
    ],
    "values": 1,
    "types": 87
  }
};
