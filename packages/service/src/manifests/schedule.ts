// The manifest of @mark1russell7/service 0.15.2, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/service",
  "version": "0.15.2",
  "entry": "./schedule",
  "namespace": [
    "service",
    "schedule"
  ],
  "$defs": {
    "CronTime": {
      "type": "object",
      "properties": {
        "cron": {
          "type": "string",
          "description": "This text has five fields: the minute, the hour, the day of the month, the month and the day of the week."
        },
        "zone": {
          "type": "string",
          "description": "This name is the IANA name of a time zone, for example `Europe/Zurich`. The default is UTC."
        }
      },
      "required": [
        "cron"
      ]
    }
  },
  "procedures": [
    {
      "name": "cronProblems",
      "path": [
        "service",
        "schedule",
        "cronProblems"
      ],
      "description": "This function gives the problems of a cron time: an expression that is not correct, and a zone that does not exist.",
      "params": [
        "time"
      ],
      "input": {
        "type": "object",
        "properties": {
          "time": {
            "$ref": "#/$defs/CronTime"
          }
        },
        "required": [
          "time"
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
    }
  ],
  "exempt": [
    {
      "name": "cronCalendar",
      "reason": "output-not-json",
      "detail": "an object with the method wall"
    },
    {
      "name": "cronSchedule",
      "reason": "output-not-json",
      "detail": "calendar: an object with the method wall"
    }
  ],
  "others": {
    "classes": [],
    "values": 0,
    "types": 3
  }
};
