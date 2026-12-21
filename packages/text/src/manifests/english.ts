// The manifest of @mark1russell7/text 0.0.36, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/text",
  "version": "0.0.36",
  "entry": "./english",
  "namespace": [
    "text",
    "english"
  ],
  "$defs": {
    "ListOptions": {
      "type": "object",
      "properties": {
        "conjunction": {
          "type": "string",
          "description": "The word before the last part. The default is \"and\"."
        },
        "serialComma": {
          "type": "boolean",
          "description": "With true, a comma also goes before the conjunction in a list of three parts or more. The default is false."
        }
      }
    }
  },
  "procedures": [
    {
      "name": "agoOf",
      "path": [
        "text",
        "english",
        "agoOf"
      ],
      "description": "This function gives the age of a time in words, for example \"just now\", \"5 min ago\", \"3 h ago\" or \"2 days ago\". It counts whole minutes. An age of less than 1 minute is \"just now\", and an age of less than 1 hour is a count of minutes. An age of up to 47 hours is a count of hours, and a longer age is a count of days. A time after `now` is \"just now\", because a clock of a different computer can be early. A time that is not a finite number gives an empty text.",
      "params": [
        "then",
        "now"
      ],
      "input": {
        "type": "object",
        "properties": {
          "then": {
            "type": "number",
            "description": "The time, in milliseconds since 1970."
          },
          "now": {
            "type": "number",
            "description": "The time of the reader, in milliseconds since 1970."
          }
        },
        "required": [
          "then",
          "now"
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
      "name": "durationOf",
      "path": [
        "text",
        "english",
        "durationOf"
      ],
      "description": "This function gives a duration in words, for example \"45 s\", \"3 min 12 s\", \"2 h 5 min\" or \"3 days 4 h\". It counts whole seconds. It gives the largest unit and the next unit, and it drops the next unit when its count is 0. A duration of up to 47 hours is a count of hours, as in `agoOf`, and a longer duration is a count of days. A duration of less than 1 second is \"0 s\", and a negative duration is \"0 s\" too. A duration that is not a finite number gives an empty text.",
      "params": [
        "ms"
      ],
      "input": {
        "type": "object",
        "properties": {
          "ms": {
            "type": "number",
            "description": "The duration, in milliseconds."
          }
        },
        "required": [
          "ms"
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
      "name": "listOf",
      "path": [
        "text",
        "english",
        "listOf"
      ],
      "description": "This function joins the parts into an English list, for example \"a\", \"a and b\" or \"a, b and c\". A comma and a space go between the parts, and the conjunction goes before the last part. No part gives an empty text. The parts do not change.",
      "params": [
        "parts",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "parts": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "description": "The parts of the list, in their order."
          },
          "options": {
            "$ref": "#/$defs/ListOptions",
            "description": "The conjunction and the serial comma."
          }
        },
        "required": [
          "parts"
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
      "name": "countOf",
      "reason": "overlay",
      "detail": "The root entry exports the same function, and the procedure text.countOf covers it."
    }
  ],
  "others": {
    "classes": [],
    "values": 0,
    "types": 1
  }
};
