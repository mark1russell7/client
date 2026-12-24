// The manifest of @mark1russell7/text 0.0.49, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/text",
  "version": "0.0.49",
  "entry": "./template",
  "namespace": [
    "text",
    "template"
  ],
  "$defs": {
    "TemplateValues": {
      "anyOf": [
        {
          "type": "object",
          "description": "One call of a pure procedure, as data, for the function (variable: TemplateVariable) => string | undefined. It reads each parameter as {\"$ref\": \"<name>\"}: variable.",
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
              "variable"
            ],
            "inputs": [
              {
                "$ref": "#/$defs/TemplateVariable"
              }
            ],
            "output": {
              "type": "string"
            },
            "undefinedForNull": true
          }
        },
        {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          }
        }
      ]
    },
    "TemplateVariable": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The name of the variable: a letter or `_`, then letters, digits, `_`, `.` and `-`."
        },
        "format": {
          "type": "string",
          "description": "The text after the first `:`, or undefined when the variable has no format."
        },
        "text": {
          "type": "string",
          "description": "The whole text of the variable, from `$` to `}`."
        },
        "start": {
          "type": "number",
          "description": "The index of `$` in the template."
        },
        "end": {
          "type": "number",
          "description": "The index after `}` in the template."
        }
      },
      "required": [
        "name",
        "text",
        "start",
        "end"
      ]
    }
  },
  "procedures": [
    {
      "name": "fillTemplate",
      "path": [
        "text",
        "template",
        "fillTemplate"
      ],
      "description": "This function fills the variables of a template in one pass, from the start to the end.",
      "params": [
        "template",
        "values"
      ],
      "input": {
        "type": "object",
        "properties": {
          "template": {
            "type": "string",
            "description": "The template."
          },
          "values": {
            "$ref": "#/$defs/TemplateValues",
            "description": "The values of the names, or a function that gives the text of each variable."
          }
        },
        "required": [
          "template",
          "values"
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
      "name": "templateVariables",
      "path": [
        "text",
        "template",
        "templateVariables"
      ],
      "description": "This function gives the variables of a template, in their order. The texts `${1}`, `${}` and `$name` are not variables. Use it to examine the names of a template before the fill.",
      "params": [
        "template"
      ],
      "input": {
        "type": "object",
        "properties": {
          "template": {
            "type": "string",
            "description": "The template."
          }
        },
        "required": [
          "template"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/TemplateVariable"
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
    "types": 2
  }
};
