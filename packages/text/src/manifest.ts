// The manifest of @mark1russell7/text 0.0.36, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/text",
  "version": "0.0.36",
  "entry": ".",
  "namespace": [
    "text"
  ],
  "$defs": {},
  "procedures": [
    {
      "name": "countOf",
      "path": [
        "text",
        "countOf"
      ],
      "description": "This function gives a count with a noun, for example \"1 site\" or \"1,024 sites\". Only the count 1 takes the singular noun. Each other count takes the plural noun, also 0 and -1. The count has the digit groups of English and at most three decimal places.",
      "params": [
        "count",
        "noun",
        "plural"
      ],
      "input": {
        "type": "object",
        "properties": {
          "count": {
            "type": "number",
            "description": "The number of things."
          },
          "noun": {
            "type": "string",
            "description": "The singular noun."
          },
          "plural": {
            "type": "string",
            "description": "The plural noun. The default is the singular noun with the letter \"s\" at the end."
          }
        },
        "required": [
          "count",
          "noun"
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
      "name": "errorMessage",
      "path": [
        "text",
        "errorMessage"
      ],
      "description": "This function gives the text of a thrown value, for a log line or a message on a screen. It does not throw.",
      "params": [
        "error"
      ],
      "input": {
        "type": "object",
        "properties": {
          "error": {
            "description": "The thrown value. It can be any value."
          }
        },
        "required": [
          "error"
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
      "name": "escapeAttribute",
      "path": [
        "text",
        "escapeAttribute"
      ],
      "description": "This function escapes a text for an HTML attribute value in double quotes or in single quotes. It changes `&`, `<`, `>`, `\"` and `'`. The result is also correct in element content.",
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
      "name": "escapeHtml",
      "path": [
        "text",
        "escapeHtml"
      ],
      "description": "This function escapes a text for the content of an HTML element. It changes `&`, `<` and `>` to named character references. The quotes stay, because they have no meaning in element content.",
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
      "name": "escapeMarkdown",
      "path": [
        "text",
        "escapeMarkdown"
      ],
      "description": "This function escapes a text for one line of CommonMark or GitHub Markdown: a paragraph, a heading or a table cell. It puts a backslash before each ASCII punctuation character, and changes each line end to a space.",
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
      "name": "escapeRegExp",
      "path": [
        "text",
        "escapeRegExp"
      ],
      "description": "This function escapes a text for the pattern of a regular expression, outside a character class. It puts a backslash before each syntax character of ECMAScript: `^ $ \\ . * + ? ( ) [ ] { } |`. The pattern matches only the text, with the flag `u`, with the flag `v` and with no flag.",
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
      "name": "escapeWorkflowData",
      "path": [
        "text",
        "escapeWorkflowData"
      ],
      "description": "This function escapes a text for the data of a GitHub Actions workflow command, the part after `::`. It changes `%`, the carriage return and the line feed to `%25`, `%0D` and `%0A`, so the command stays on one line.",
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
      "name": "escapeWorkflowProperty",
      "path": [
        "text",
        "escapeWorkflowProperty"
      ],
      "description": "This function escapes a text for a property value of a GitHub Actions workflow command, for example `title=`. It changes the characters of `escapeWorkflowData`, and also `:` and `,` to `%3A` and `%2C`.",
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
      "name": "searchKey",
      "path": [
        "text",
        "searchKey"
      ],
      "description": "This function gives the search key of a text. `wordSearch` compares the keys of texts. The function does these steps:",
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
      "name": "wordSearch",
      "path": [
        "text",
        "wordSearch"
      ],
      "description": "This function gives the test of a search. The function makes the key of the search with `searchKey`. Then it splits the key into words at each run of white space, the class `\\s` of a regular expression. The procedure calls the function that it gives with the inputs text, and gives the result.",
      "params": [
        "query"
      ],
      "secondCall": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "query": {
            "type": "string",
            "description": "The search, as a person types it."
          },
          "text": {
            "type": "string"
          }
        },
        "required": [
          "query",
          "text"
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
    }
  ],
  "exempt": [],
  "others": {
    "classes": [],
    "values": 0,
    "types": 0
  }
};
