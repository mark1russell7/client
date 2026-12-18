// The manifest of @mark1russell7/text 0.0.36, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/text",
  "version": "0.0.36",
  "entry": "./redact",
  "namespace": [
    "text",
    "redact"
  ],
  "$defs": {
    "RedactOptions": {
      "type": "object",
      "properties": {
        "mark": {
          "type": "string",
          "description": "The text in place of each secret. The default is `[secret]`."
        }
      }
    },
    "Secret": {
      "anyOf": [
        {
          "type": "string"
        },
        {
          "type": "object",
          "properties": {
            "user": {
              "type": "string"
            },
            "password": {
              "type": "string"
            }
          },
          "required": [
            "user",
            "password"
          ]
        }
      ]
    }
  },
  "procedures": [
    {
      "name": "isSecretName",
      "path": [
        "text",
        "redact",
        "isSecretName"
      ],
      "description": "This function tells if a name is the name of a secret, by the rule of `CONTEXT_SHAPES`. Use it on the key of a field of a document or on the name of a variable. Then you can redact the value of each field with such a name.",
      "params": [
        "name"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string",
            "description": "The name, for example `GITHUB_TOKEN` or `client_secret`."
          }
        },
        "required": [
          "name"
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
      "name": "redactSecrets",
      "path": [
        "text",
        "redact",
        "redactSecrets"
      ],
      "description": "This function removes each secret from a text, and puts a mark in its place. It removes these forms of each secret:",
      "params": [
        "text",
        "secrets",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string",
            "description": "The text, for example an error message."
          },
          "secrets": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Secret"
            },
            "description": "The secrets to remove."
          },
          "options": {
            "$ref": "#/$defs/RedactOptions",
            "description": "The mark in place of each secret."
          }
        },
        "required": [
          "text",
          "secrets"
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
  "exempt": [
    {
      "name": "findSecretShapes",
      "reason": "input-not-json",
      "detail": "shapes.pattern: RegExp"
    },
    {
      "name": "findSecretShapesInValue",
      "reason": "input-not-json",
      "detail": "shapes.pattern: RegExp"
    },
    {
      "name": "redactSecretShapes",
      "reason": "input-not-json",
      "detail": "options.shapes.pattern: RegExp"
    }
  ],
  "others": {
    "classes": [],
    "values": 2,
    "types": 6
  }
};
