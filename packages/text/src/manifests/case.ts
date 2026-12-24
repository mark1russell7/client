// The manifest of @mark1russell7/text 0.0.49, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/text",
  "version": "0.0.49",
  "entry": "./case",
  "namespace": [
    "text",
    "case"
  ],
  "$defs": {},
  "procedures": [
    {
      "name": "camelCase",
      "path": [
        "text",
        "case",
        "camelCase"
      ],
      "description": "This function gives a name in camel case, for example `htmlParser` for `HTML parser`. It is the Pascal case with a first word in small letters.",
      "params": [
        "name"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string",
            "description": "The name, in any case."
          }
        },
        "required": [
          "name"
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
      "name": "caseWords",
      "path": [
        "text",
        "case",
        "caseWords"
      ],
      "description": "This function gives the words of a name, for example `HTML`, `Parser` and `v2` for `HTMLParser_v2`. A word is a run of letters, marks and digits. Each other character is a separator. A new word also starts at a capital letter after a small letter or a digit. In a run of capital letters before a small letter, the last capital letter starts a new word. The case of each word does not change.",
      "params": [
        "name"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string",
            "description": "The name, in any case."
          }
        },
        "required": [
          "name"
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
      "name": "kebabCase",
      "path": [
        "text",
        "case",
        "kebabCase"
      ],
      "description": "This function gives a name in kebab case, for example `html-parser` for `HTMLParser`.",
      "params": [
        "name"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string",
            "description": "The name, in any case."
          }
        },
        "required": [
          "name"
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
      "name": "lowerFirst",
      "path": [
        "text",
        "case",
        "lowerFirst"
      ],
      "description": "This function gives a text with a small first letter, for example `outlets` for `Outlets`. A text that starts with two capital letters does not change, because it starts with an acronym, for example `HTML text`.",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string",
            "description": "The text."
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
      "name": "pascalCase",
      "path": [
        "text",
        "case",
        "pascalCase"
      ],
      "description": "This function gives a name in Pascal case, for example `HtmlParser` for `HTML parser`. Each word gets a capital first letter, and its other letters become small.",
      "params": [
        "name"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string",
            "description": "The name, in any case."
          }
        },
        "required": [
          "name"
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
      "name": "sentenceCase",
      "path": [
        "text",
        "case",
        "sentenceCase"
      ],
      "description": "This function gives a name in sentence case, for example `Getting started` for `getting-started`. The first word gets a capital first letter, and each other word gets a small first letter. A word that starts with two capital letters does not change, so an acronym stays: `userID` gives `User ID`.",
      "params": [
        "name"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string",
            "description": "The name, in any case."
          }
        },
        "required": [
          "name"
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
      "name": "snakeCase",
      "path": [
        "text",
        "case",
        "snakeCase"
      ],
      "description": "This function gives a name in snake case, for example `html_parser` for `HTMLParser`.",
      "params": [
        "name"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string",
            "description": "The name, in any case."
          }
        },
        "required": [
          "name"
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
      "name": "titleCase",
      "path": [
        "text",
        "case",
        "titleCase"
      ],
      "description": "This function gives a name in title case, for example `Release Notes` for `release-notes`. Each word gets a capital first letter, also a short word, for example \"of\". The other letters do not change, so an acronym stays: `userID` gives `User ID`.",
      "params": [
        "name"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string",
            "description": "The name, in any case."
          }
        },
        "required": [
          "name"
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
      "name": "upperFirst",
      "path": [
        "text",
        "case",
        "upperFirst"
      ],
      "description": "This function gives a text with a capital first letter, for example `Outlets` for `outlets`. The rest of the text does not change. The first letter is a code point, so a letter above U+FFFF also gets its capital form.",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string",
            "description": "The text."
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
    }
  ],
  "exempt": [],
  "others": {
    "classes": [],
    "values": 0,
    "types": 0
  }
};
