// The manifest of @mark1russell7/text 0.0.36, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/text",
  "version": "0.0.36",
  "entry": "./bm25",
  "namespace": [
    "text",
    "bm25"
  ],
  "$defs": {
    "Bm25Index": {
      "type": "object",
      "properties": {
        "format": {
          "const": "bm25/1"
        },
        "k1": {
          "type": "number"
        },
        "b": {
          "type": "number"
        },
        "lengths": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The count of the words of each document, in the order of the corpus."
        },
        "average": {
          "type": "number",
          "description": "The mean count of the words of a document."
        },
        "postings": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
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
          "description": "For each term, the position of each document that has it and the count of the term in that document, by position."
        }
      },
      "required": [
        "format",
        "k1",
        "b",
        "lengths",
        "average",
        "postings"
      ]
    },
    "Bm25Options": {
      "type": "object",
      "properties": {
        "k1": {
          "type": "number",
          "description": "The saturation of the count of a term: 0 or more. The default is 1.2. A count above approximately `k1` adds little."
        },
        "b": {
          "type": "number",
          "description": "The effect of the length of a document: 0 to 1. The default is 0.75. With 0, the length has no effect."
        }
      }
    },
    "Bm25Score": {
      "type": "object",
      "properties": {
        "index": {
          "type": "number",
          "description": "The position of the document in the corpus."
        },
        "score": {
          "type": "number",
          "description": "The BM25 score: 0 or more, and 0 when the document has no term of the query."
        }
      },
      "required": [
        "index",
        "score"
      ]
    }
  },
  "procedures": [
    {
      "name": "bm25Index",
      "path": [
        "text",
        "bm25",
        "bm25Index"
      ],
      "description": "This function makes the BM25 index of a corpus.",
      "params": [
        "corpus",
        "options"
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
          "options": {
            "$ref": "#/$defs/Bm25Options",
            "description": "The parameters `k1` and `b`."
          }
        },
        "required": [
          "corpus"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Bm25Index"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "bm25Rank",
      "path": [
        "text",
        "bm25",
        "bm25Rank"
      ],
      "description": "This function ranks the documents of a BM25 index for a query.",
      "params": [
        "index",
        "query"
      ],
      "input": {
        "type": "object",
        "properties": {
          "index": {
            "$ref": "#/$defs/Bm25Index",
            "description": "The index, from `bm25Index` or from a JSON copy of it."
          },
          "query": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "description": "The words of the query."
          }
        },
        "required": [
          "index",
          "query"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Bm25Score"
        }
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
    "values": 1,
    "types": 3
  }
};
