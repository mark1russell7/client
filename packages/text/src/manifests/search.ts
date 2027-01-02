// The manifest of @mark1russell7/text 0.0.49, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/text",
  "version": "0.0.49",
  "entry": "./search",
  "namespace": [
    "text",
    "search"
  ],
  "$defs": {
    "DocumentScore": {
      "type": "object",
      "properties": {
        "index": {
          "type": "number",
          "description": "The position of the document in the corpus."
        },
        "score": {
          "type": "number",
          "description": "The cosine similarity of the TF-IDF vectors of the document and of the query."
        }
      },
      "required": [
        "index",
        "score"
      ]
    },
    "WordOptions": {
      "type": "object",
      "properties": {
        "stop": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "x-procedures-codec": "set",
          "description": "The words that do not go in, as search keys."
        },
        "keep": {
          "type": "object",
          "description": "The test of a word after the stop words. A word goes in only when the test gives true. One call of a pure procedure, as data, for the function (word: string) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: word.",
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
              "word"
            ],
            "inputs": [
              {
                "type": "string"
              }
            ],
            "output": {
              "type": "boolean"
            }
          }
        },
        "stem": {
          "type": "object",
          "description": "The change of a word that goes in, for example a cut of a plural ending. One call of a pure procedure, as data, for the function (word: string) => string. It reads each parameter as {\"$ref\": \"<name>\"}: word.",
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
              "word"
            ],
            "inputs": [
              {
                "type": "string"
              }
            ],
            "output": {
              "type": "string"
            }
          }
        }
      }
    }
  },
  "procedures": [
    {
      "name": "cosineSimilarity",
      "path": [
        "text",
        "search",
        "cosineSimilarity"
      ],
      "description": "This function gives the cosine similarity of two vectors with a length of 1, from `termVector`. The similarity is the sum of the products of the weights of each term in the two vectors. It is 0 when the vectors have no term in common. The function clamps the sum to 0 to 1. Thus a vector with itself gives exactly 1, and not 1 plus a rounding error.",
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
              "type": "array",
              "prefixItems": [
                {
                  "type": "string"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            "x-procedures-codec": "map",
            "description": "The first vector."
          },
          "b": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "string"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            "x-procedures-codec": "map",
            "description": "The second vector."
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
      "name": "inverseDocumentFrequency",
      "path": [
        "text",
        "search",
        "inverseDocumentFrequency"
      ],
      "description": "This function gives the inverse document frequency of each term of a corpus. A document is a list of words, for example from `searchWords`. A term counts one time in each document that has it.",
      "params": [
        "documents",
        "form"
      ],
      "input": {
        "type": "object",
        "properties": {
          "documents": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "description": "The corpus."
          },
          "form": {
            "enum": [
              "plain",
              "smooth"
            ],
            "description": "The form of the IDF. The default is `plain`."
          }
        },
        "required": [
          "documents"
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
              "type": "number"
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
      "name": "matchKey",
      "path": [
        "text",
        "search",
        "matchKey"
      ],
      "description": "This function gives the match key of a name, for example the name of an organization. Two spellings of one name give one key. The function does these steps:",
      "params": [
        "text",
        "separator"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string",
            "description": "The name."
          },
          "separator": {
            "type": "string",
            "description": "The text between two words of the key."
          }
        },
        "required": [
          "text"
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
      "name": "rankDocuments",
      "path": [
        "text",
        "search",
        "rankDocuments"
      ],
      "description": "This function ranks the documents of a corpus for a query with TF-IDF and the cosine similarity. It has no I/O.",
      "params": [
        "corpus",
        "query",
        "form"
      ],
      "input": {
        "type": "object",
        "properties": {
          "corpus": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "description": "The documents, each as a list of words."
          },
          "query": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "description": "The words of the query."
          },
          "form": {
            "enum": [
              "plain",
              "smooth"
            ],
            "description": "The form of the IDF. The default is `plain`."
          }
        },
        "required": [
          "corpus",
          "query"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/DocumentScore"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "rankerOf",
      "path": [
        "text",
        "search",
        "rankerOf"
      ],
      "description": "This function makes a ranker for one corpus. It computes the IDF and the vector of each document one time. It has no I/O. The procedure calls the function that it gives with the inputs query, and gives the result.",
      "params": [
        "corpus",
        "form"
      ],
      "secondCall": [
        "query"
      ],
      "input": {
        "type": "object",
        "properties": {
          "corpus": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "description": "The documents, each as a list of words."
          },
          "form": {
            "enum": [
              "plain",
              "smooth"
            ],
            "description": "The form of the IDF. The default is `plain`."
          },
          "query": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "corpus",
          "query"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/DocumentScore"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "searchWords",
      "path": [
        "text",
        "search",
        "searchWords"
      ],
      "description": "This function gives the words of a text, in their order, for a ranked search. The function does these steps:",
      "params": [
        "text",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string",
            "description": "The plain text."
          },
          "options": {
            "$ref": "#/$defs/WordOptions",
            "description": "The rules of the caller. With no options, each word goes in with no change."
          }
        },
        "required": [
          "text"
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
      "name": "termVector",
      "path": [
        "text",
        "search",
        "termVector"
      ],
      "description": "This function gives the TF-IDF vector of a list of words, with a length of 1.",
      "params": [
        "words",
        "idf"
      ],
      "input": {
        "type": "object",
        "properties": {
          "words": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "description": "The words of a document or of a query."
          },
          "idf": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "string"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            "x-procedures-codec": "map",
            "description": "The IDF of each term, from `inverseDocumentFrequency`."
          }
        },
        "required": [
          "words",
          "idf"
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
              "type": "number"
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
    }
  ],
  "exempt": [
    {
      "name": "searchKey",
      "reason": "overlay",
      "detail": "The root entry exports the same function, and the procedure text.searchKey covers it."
    },
    {
      "name": "wordSearch",
      "reason": "overlay",
      "detail": "The root entry exports the same function, and the procedure text.wordSearch covers it."
    }
  ],
  "others": {
    "classes": [],
    "values": 0,
    "types": 3
  }
};
