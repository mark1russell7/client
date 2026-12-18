// The manifest of @mark1russell7/text 0.0.36, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/text",
  "version": "0.0.36",
  "entry": "./passage",
  "namespace": [
    "text",
    "passage"
  ],
  "$defs": {
    "PassageSpan": {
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
    "SplitOptions": {
      "type": "object",
      "properties": {
        "maxWords": {
          "type": "number",
          "description": "The most words of one passage: a whole number of 1 or more. The default is 120."
        },
        "overlapWords": {
          "type": "number",
          "description": "The words that a cut of a long paragraph repeats from the passage before it: a whole number from 0 to `maxWords` - 1. The default is 0."
        }
      }
    },
    "TextPassage": {
      "type": "object",
      "properties": {
        "index": {
          "type": "number"
        },
        "start": {
          "type": "number",
          "description": "The code unit of the start of the first word."
        },
        "end": {
          "type": "number",
          "description": "The code unit after the end of the last word."
        },
        "text": {
          "type": "string",
          "description": "The text from `start` to `end`, as it is in the text."
        },
        "words": {
          "type": "number"
        }
      },
      "required": [
        "index",
        "start",
        "end",
        "text",
        "words"
      ]
    }
  },
  "procedures": [
    {
      "name": "findPassage",
      "path": [
        "text",
        "passage",
        "findPassage"
      ],
      "description": "This function finds a passage in a text, for example a quote in the text of its source. It has no I/O.",
      "params": [
        "text",
        "passage"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string",
            "description": "The text to search, for example the text of a source."
          },
          "passage": {
            "type": "string",
            "description": "The passage, for example a quote."
          }
        },
        "required": [
          "text",
          "passage"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/PassageSpan"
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
      "name": "passageKey",
      "path": [
        "text",
        "passage",
        "passageKey"
      ],
      "description": "This function gives the key of a text for a passage search. `findPassage` compares the keys of two texts. The function does these steps on each grapheme of the text:",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string",
            "description": "The plain text."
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
      "name": "splitPassages",
      "path": [
        "text",
        "passage",
        "splitPassages"
      ],
      "description": "This function divides a text into passages of at most `maxWords` words, for example the parts of a source for a search. It has no I/O.",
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
            "$ref": "#/$defs/SplitOptions",
            "description": "The most words of a passage, and the overlap of the windows of a long paragraph."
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
          "$ref": "#/$defs/TextPassage"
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
    "values": 0,
    "types": 3
  }
};
