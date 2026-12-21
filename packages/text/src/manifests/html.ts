// The manifest of @mark1russell7/text 0.0.36, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/text",
  "version": "0.0.36",
  "entry": "./html",
  "namespace": [
    "text",
    "html"
  ],
  "$defs": {
    "HtmlElement": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The name of the element, in lower case."
        },
        "attributes": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The attributes of the start tag. Each name is in lower case. A value has no quotes, and its character references stay as in the HTML. An attribute with no value has an empty value. When a tag has a name two times, the first value counts."
        },
        "start": {
          "type": "number",
          "description": "The index of the \"<\" of the start tag in the HTML, in UTF-16 code units."
        }
      },
      "required": [
        "name",
        "attributes",
        "start"
      ]
    },
    "HtmlScan": {
      "type": "object",
      "properties": {
        "text": {
          "type": "string",
          "description": "The text of the HTML outside the tags, the comments and the skipped elements. Each tag, comment and skipped element gives one space, so two words in two elements stay two words. The white space and the character references stay as in the HTML. The function `decodeReferences` of the entry `./references` decodes the character references."
        },
        "elements": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/HtmlElement"
          },
          "description": "The start tags outside the comments and the skipped elements, in the order of the HTML. The start tag of a skipped element is in the list."
        }
      },
      "required": [
        "text",
        "elements"
      ]
    },
    "HtmlScanOptions": {
      "type": "object",
      "properties": {
        "skip": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names of the elements whose content gives no text and no element. The default is `HTML_SKIP`."
        }
      }
    }
  },
  "procedures": [
    {
      "name": "scanHtml",
      "path": [
        "text",
        "html",
        "scanHtml"
      ],
      "description": "This function scans HTML for its text and its start tags, from the left to the right, in one pass.",
      "params": [
        "html",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "html": {
            "type": "string",
            "description": "The HTML, a document or a part of one."
          },
          "options": {
            "$ref": "#/$defs/HtmlScanOptions",
            "description": "The elements to skip. The default is `HTML_SKIP`."
          }
        },
        "required": [
          "html"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/HtmlScan"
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
