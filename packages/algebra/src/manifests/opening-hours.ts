// The manifest of @mark1russell7/algebra 0.9.23, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/algebra",
  "version": "0.9.23",
  "entry": "./opening-hours",
  "namespace": [
    "algebra",
    "openingHours"
  ],
  "$defs": {
    "DateRange": {
      "type": "object",
      "properties": {
        "from": {
          "type": "string"
        },
        "to": {
          "type": "string"
        }
      },
      "required": [
        "from",
        "to"
      ]
    },
    "OpeningHoursResult": {
      "type": "object",
      "properties": {
        "schedule": {
          "$ref": "#/$defs/Schedule"
        },
        "problems": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "Each problem names a rule and the reason that the parser skipped it. With a problem, the schedule can be open at other times than the text says. Thus a caller shows the text with the schedule."
        }
      },
      "required": [
        "schedule",
        "problems"
      ]
    },
    "Schedule": {
      "type": "object",
      "properties": {
        "zone": {
          "type": "string",
          "description": "The IANA name of the time zone, for example `America/New_York`."
        },
        "rules": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ScheduleRule"
          }
        }
      },
      "required": [
        "zone",
        "rules"
      ]
    },
    "ScheduleRule": {
      "type": "object",
      "properties": {
        "dates": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/DateRange"
          }
        },
        "days": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The days of the week, from 0 (Sunday) to 6."
        },
        "holidays": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names of calendars, for example `PH`. A date in one of them is selected as a day of `days` is."
        },
        "during": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "times": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/TimeSpan"
          },
          "description": "The open spans of each selected date. When `times` and `off` are absent, the rule opens the full day."
        },
        "off": {
          "type": "boolean",
          "description": "True: the rule closes. With `times`, it closes only these spans. Without `times`, it closes the full date."
        },
        "add": {
          "type": "boolean",
          "description": "True: the rule adds its spans to the spans of the earlier rules. False or absent: it replaces them on each date that it selects."
        },
        "comment": {
          "type": "string",
          "description": "A text for a person, for example \"by appointment\". It has no effect on the spans."
        }
      }
    },
    "TimeSpan": {
      "type": "object",
      "properties": {
        "start": {
          "type": "string"
        },
        "end": {
          "type": "string"
        }
      },
      "required": [
        "start",
        "end"
      ]
    }
  },
  "procedures": [
    {
      "name": "parseOpeningHours",
      "path": [
        "algebra",
        "openingHours",
        "parseOpeningHours"
      ],
      "description": "This function reads an `opening_hours` text of OpenStreetMap into a schedule in the time zone `zone`. It does not throw. The schedule has each rule that the parser could read, in order. Each rule that it skipped, and a bad zone, is a problem. Public holidays and school holidays are the calendars `PH` and `SH`: the caller gives their dates to `inSchedule` and `nextScheduleBoundary`.",
      "params": [
        "text",
        "zone"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          },
          "zone": {
            "type": "string"
          }
        },
        "required": [
          "text",
          "zone"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/OpeningHoursResult"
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
    "types": 1
  }
};
