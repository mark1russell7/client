// The manifest of @mark1russell7/text 0.0.49, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/text",
  "version": "0.0.49",
  "entry": "./word-index",
  "namespace": [
    "text",
    "wordIndex"
  ],
  "$defs": {
    "Snippet": {
      "type": "object",
      "properties": {
        "text": {
          "type": "string"
        },
        "marks": {
          "type": "array",
          "items": {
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
            "maxItems": 2
          }
        }
      },
      "required": [
        "text",
        "marks"
      ]
    },
    "SnippetOptions": {
      "type": "object",
      "properties": {
        "max": {
          "type": "number",
          "description": "The most characters of the snippet, with its two ellipses: 3 or more. The default is `SNIPPET_MAX`."
        },
        "lead": {
          "type": "number",
          "description": "The characters before the first mark, when the field has more: 0 or more. The default is `SNIPPET_LEAD`."
        }
      }
    },
    "WeightedText": {
      "type": "object",
      "properties": {
        "text": {
          "type": "string"
        },
        "weight": {
          "type": "number"
        }
      },
      "required": [
        "text",
        "weight"
      ]
    }
  },
  "procedures": [
    {
      "name": "markRanges",
      "path": [
        "text",
        "wordIndex",
        "markRanges"
      ],
      "description": "This function gives the ranges of the words of a text that agree with a word of a search (`wordAgrees`), in their order.",
      "params": [
        "text",
        "terms"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          },
          "terms": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "text",
          "terms"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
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
          "maxItems": 2
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "searchTerms",
      "path": [
        "text",
        "wordIndex",
        "searchTerms"
      ],
      "description": "This function gives the words of a search, each one time, in their order. It reads at most `max` characters.",
      "params": [
        "query",
        "max"
      ],
      "input": {
        "type": "object",
        "properties": {
          "query": {
            "type": "string"
          },
          "max": {
            "type": "number"
          }
        },
        "required": [
          "query",
          "max"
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
      "name": "snippetOf",
      "path": [
        "text",
        "wordIndex",
        "snippetOf"
      ],
      "description": "This function cuts a field around its first mark, at a white space, and gives the snippet with its marks. A snippet has at most `max` characters. Each white space of the snippet becomes one space.",
      "params": [
        "field",
        "terms",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "field": {
            "type": "string"
          },
          "terms": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "options": {
            "$ref": "#/$defs/SnippetOptions"
          }
        },
        "required": [
          "field",
          "terms"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Snippet"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "termsIn",
      "path": [
        "text",
        "wordIndex",
        "termsIn"
      ],
      "description": "This function counts the words of a search that a text has (`wordAgrees`).",
      "params": [
        "text",
        "terms"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          },
          "terms": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "text",
          "terms"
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
      "name": "textWords",
      "path": [
        "text",
        "wordIndex",
        "textWords"
      ],
      "description": "This function gives the words of a text, as search keys, in their order.",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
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
      "name": "wordAgrees",
      "path": [
        "text",
        "wordIndex",
        "wordAgrees"
      ],
      "description": "This function tells if a word of a text agrees with a word of a search. It agrees when it is the same word or starts with it.",
      "params": [
        "word",
        "term"
      ],
      "input": {
        "type": "object",
        "properties": {
          "word": {
            "type": "string"
          },
          "term": {
            "type": "string"
          }
        },
        "required": [
          "word",
          "term"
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
      "name": "wordCounts",
      "path": [
        "text",
        "wordIndex",
        "wordCounts"
      ],
      "description": "This function gives the count of each word of some texts, with their weights.",
      "params": [
        "texts"
      ],
      "input": {
        "type": "object",
        "properties": {
          "texts": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/WeightedText"
            },
            "x-procedures-codec": "iterable"
          }
        },
        "required": [
          "texts"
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
  "exempt": [],
  "others": {
    "classes": [
      "WordIndex"
    ],
    "values": 2,
    "types": 6
  }
};
