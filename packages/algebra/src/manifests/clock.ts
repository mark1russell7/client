// The manifest of @mark1russell7/algebra 0.9.23, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/algebra",
  "version": "0.9.23",
  "entry": "./clock",
  "namespace": [
    "algebra",
    "clock"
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
    "DayTextOptions": {
      "type": "object",
      "properties": {
        "zone": {
          "type": "string",
          "description": "The IANA name of the zone of the reader, for example `America/New_York`. The function does not read the zone of the host."
        },
        "year": {
          "type": "boolean",
          "description": "True adds the year: `Dec 3, 2026`."
        },
        "weekday": {
          "type": "boolean",
          "description": "True adds the day of the week before the date: `Thu, Dec 3`."
        },
        "clock": {
          "type": "boolean",
          "description": "True adds the time on a clock of 12 hours: `Dec 3, 2:05 PM`."
        },
        "seconds": {
          "type": "boolean",
          "description": "True adds the seconds to the time: `Dec 3, 2:05:09 PM`. It needs `clock: true`. With no clock, it changes nothing."
        },
        "date": {
          "type": "boolean",
          "description": "False leaves out the day, with its year and its day of the week, so the text is only the time: `2:05 PM`. It needs `clock: true`. When it is absent, the text has the date."
        },
        "locale": {
          "type": "string",
          "description": "The BCP 47 tag of the language of the reader, for example `de-DE`. When it is absent, the text is en-US. Each other language gives its own order of the parts, its own names and its own clock: `Do., 3. Dez., 20:05`."
        }
      },
      "required": [
        "zone"
      ]
    },
    "LocalMonth": {
      "type": "object",
      "properties": {
        "start": {
          "type": "number",
          "description": "The first instant of the 1st of the month at 00:00. When 00:00 is in a gap, it is the end of the gap."
        },
        "end": {
          "type": "number",
          "description": "The `start` of the next month."
        }
      },
      "required": [
        "start",
        "end"
      ]
    },
    "LocalTime": {
      "type": "object",
      "properties": {
        "year": {
          "type": "number"
        },
        "month": {
          "type": "number",
          "description": "The month, from 1 (January) to 12."
        },
        "day": {
          "type": "number",
          "description": "The day of the month, from 1."
        },
        "hour": {
          "type": "number",
          "description": "The hour, from 0 to 23."
        },
        "minute": {
          "type": "number"
        },
        "second": {
          "type": "number"
        },
        "weekday": {
          "type": "number",
          "description": "The day of the week, from 0 (Sunday) to 6 (Saturday)."
        },
        "offset": {
          "type": "number",
          "description": "The offset of the zone from UTC at the instant, in minutes. It is positive east of Greenwich."
        }
      },
      "required": [
        "year",
        "month",
        "day",
        "hour",
        "minute",
        "second",
        "weekday",
        "offset"
      ]
    },
    "OpenSpan": {
      "type": "object",
      "properties": {
        "from": {
          "type": "number"
        },
        "to": {
          "type": "number"
        }
      },
      "required": [
        "from",
        "to"
      ]
    },
    "Recurrence": {
      "type": "object",
      "properties": {
        "start": {
          "type": "string"
        },
        "every": {
          "type": "number",
          "description": "The step, a whole number of 1 or more."
        },
        "unit": {
          "enum": [
            "day",
            "month",
            "week",
            "year"
          ]
        },
        "until": {
          "type": "string"
        },
        "count": {
          "type": "number"
        }
      },
      "required": [
        "start",
        "every",
        "unit"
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
    },
    "TimeWindow": {
      "type": "object",
      "properties": {
        "zone": {
          "type": "string",
          "description": "The IANA name of the time zone, for example `Europe/Berlin`."
        },
        "start": {
          "type": "string",
          "description": "The start, a local time `HH:MM` from `00:00` to `23:59`."
        },
        "end": {
          "type": "string",
          "description": "The end, a local time `HH:MM` from `00:00` to `23:59`."
        },
        "days": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The days of the week on which the window starts, from 0 (Sunday) to 6. When it is absent, the window starts on each day. A window across midnight continues into the next day."
        }
      },
      "required": [
        "zone",
        "start",
        "end"
      ]
    },
    "WindowBoundary": {
      "type": "object",
      "properties": {
        "at": {
          "type": "number"
        },
        "opens": {
          "type": "boolean",
          "description": "True: the window opens at `at`. False: it closes."
        }
      },
      "required": [
        "at",
        "opens"
      ]
    }
  },
  "procedures": [
    {
      "name": "addDays",
      "path": [
        "algebra",
        "clock",
        "addDays"
      ],
      "description": "This function adds whole days to a date. A negative count goes back. A bad date or count gives `undefined`.",
      "params": [
        "date",
        "days"
      ],
      "input": {
        "type": "object",
        "properties": {
          "date": {
            "type": "string"
          },
          "days": {
            "type": "number"
          }
        },
        "required": [
          "date",
          "days"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "string"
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
      "name": "addMonths",
      "path": [
        "algebra",
        "clock",
        "addMonths"
      ],
      "description": "This function adds whole months to a date. A day past the end of the new month goes to its last day. Thus `2027-01-31` plus 1 month is `2027-02-28`. A bad date or count gives `undefined`.",
      "params": [
        "date",
        "months"
      ],
      "input": {
        "type": "object",
        "properties": {
          "date": {
            "type": "string"
          },
          "months": {
            "type": "number"
          }
        },
        "required": [
          "date",
          "months"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "string"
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
      "name": "dateOf",
      "path": [
        "algebra",
        "clock",
        "dateOf"
      ],
      "description": "This function gives the calendar date of `instant` on the wall clock of `zone`. A bad zone or instant gives `undefined`.",
      "params": [
        "instant",
        "zone"
      ],
      "input": {
        "type": "object",
        "properties": {
          "instant": {
            "type": "number"
          },
          "zone": {
            "type": "string"
          }
        },
        "required": [
          "instant",
          "zone"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "string"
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
      "name": "dateOfDay",
      "path": [
        "algebra",
        "clock",
        "dateOfDay"
      ],
      "description": "This function gives the date of a day number from 1970-01-01. A day that is not whole, or not in the years 1 to 9999, gives `undefined`.",
      "params": [
        "day"
      ],
      "input": {
        "type": "object",
        "properties": {
          "day": {
            "type": "number"
          }
        },
        "required": [
          "day"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "string"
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
      "name": "dayNumber",
      "path": [
        "algebra",
        "clock",
        "dayNumber"
      ],
      "description": "This function gives the count of days from 1970-01-01 to `date`. A text that is not a real date gives `undefined`.",
      "params": [
        "date"
      ],
      "input": {
        "type": "object",
        "properties": {
          "date": {
            "type": "string"
          }
        },
        "required": [
          "date"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "number"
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
      "name": "dayText",
      "path": [
        "algebra",
        "clock",
        "dayText"
      ],
      "description": "This function gives the text of the day of `instant` on the wall clock of `options.zone`, for example `Dec 3`. The options add the day of the week, the year and the time: `Thu, Dec 3, 2026, 2:05 PM`. With `clock: true` and `date: false`, the text is only the time: `2:05 PM`. With `clock: true` and `seconds: true`, the time has its seconds: `2:05:09 PM`. The function drops the milliseconds.",
      "params": [
        "instant",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "instant": {
            "type": "number"
          },
          "options": {
            "$ref": "#/$defs/DayTextOptions"
          }
        },
        "required": [
          "instant",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "string"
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
      "name": "daysBetween",
      "path": [
        "algebra",
        "clock",
        "daysBetween"
      ],
      "description": "This function gives the days from `from` to `to`. The count is negative when `to` is before `from`. A bad date gives `undefined`.",
      "params": [
        "from",
        "to"
      ],
      "input": {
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
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "number"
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
      "name": "firstInstantOf",
      "path": [
        "algebra",
        "clock",
        "firstInstantOf"
      ],
      "description": "This function gives the first instant at which the wall clock of `zone` shows `wall` or a later wall-clock time. The wall-clock time is in milliseconds with the arithmetic of UTC, as for `instantsOf`. Thus a time on the wall, for example the start of a day, always has an instant.",
      "params": [
        "wall",
        "zone"
      ],
      "input": {
        "type": "object",
        "properties": {
          "wall": {
            "type": "number"
          },
          "zone": {
            "type": "string"
          }
        },
        "required": [
          "wall",
          "zone"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "number"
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
      "name": "inSchedule",
      "path": [
        "algebra",
        "clock",
        "inSchedule"
      ],
      "description": "This function tells if the schedule is open at `instant`. It gives `undefined` for a bad schedule or a bad instant.",
      "params": [
        "instant",
        "schedule",
        "calendars"
      ],
      "input": {
        "type": "object",
        "properties": {
          "instant": {
            "type": "number"
          },
          "schedule": {
            "$ref": "#/$defs/Schedule"
          },
          "calendars": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          }
        },
        "required": [
          "instant",
          "schedule"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "boolean"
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
      "name": "inWindow",
      "path": [
        "algebra",
        "clock",
        "inWindow"
      ],
      "description": "This function tells if `instant` is in the window. It does not throw. A bad window or a bad instant gives `false`, and `windowProblems` finds the bad window.",
      "params": [
        "instant",
        "window"
      ],
      "input": {
        "type": "object",
        "properties": {
          "instant": {
            "type": "number"
          },
          "window": {
            "$ref": "#/$defs/TimeWindow"
          }
        },
        "required": [
          "instant",
          "window"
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
      "name": "instantNanos",
      "path": [
        "algebra",
        "clock",
        "instantNanos"
      ],
      "description": "This function gives the instant of an RFC 3339 text in nanoseconds from 1970-01-01T00:00:00Z, for example `2026-12-03T10:04:05.000000001-05:00`. Two instants compare exactly as bigints, also in different offsets. These texts give `undefined`:",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          }
        },
        "required": [
          "text"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "string",
            "pattern": "^-?(0|[1-9][0-9]*)$",
            "x-procedures-codec": "bigint"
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
      "name": "instantText",
      "path": [
        "algebra",
        "clock",
        "instantText"
      ],
      "description": "This function gives the RFC 3339 text of an instant in nanoseconds from 1970-01-01T00:00:00Z, on the clock of an offset of `offsetMinutes` from UTC. It is the inverse of `instantNanos`: `instantNanos(instantText(n, m))` is `n`.",
      "params": [
        "nanos",
        "offsetMinutes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "nanos": {
            "type": "string",
            "pattern": "^-?(0|[1-9][0-9]*)$",
            "x-procedures-codec": "bigint"
          },
          "offsetMinutes": {
            "type": "number"
          }
        },
        "required": [
          "nanos"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "string"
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
      "name": "instantsOf",
      "path": [
        "algebra",
        "clock",
        "instantsOf"
      ],
      "description": "This function gives the instants at which the wall clock of `zone` shows `wall`, in order. It is the inverse of `localTime`. The wall-clock time is in milliseconds with the arithmetic of UTC: the UTC fields of `new Date(wall)` are the fields of the wall clock.",
      "params": [
        "wall",
        "zone"
      ],
      "input": {
        "type": "object",
        "properties": {
          "wall": {
            "type": "number"
          },
          "zone": {
            "type": "string"
          }
        },
        "required": [
          "wall",
          "zone"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "array",
            "items": {
              "type": "number"
            }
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
      "name": "localTime",
      "path": [
        "algebra",
        "clock",
        "localTime"
      ],
      "description": "This function gives the wall-clock time of `instant` in `zone`. It gives `undefined` for a name that is not a time zone, and for an instant that is not a date.",
      "params": [
        "instant",
        "zone"
      ],
      "input": {
        "type": "object",
        "properties": {
          "instant": {
            "type": "number"
          },
          "zone": {
            "type": "string"
          }
        },
        "required": [
          "instant",
          "zone"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/LocalTime"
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
      "name": "monthOf",
      "path": [
        "algebra",
        "clock",
        "monthOf"
      ],
      "description": "This function gives the calendar month of `at` on the wall clock of `zone`. `firstInstantOf` gives each bound from 00:00 on the 1st. A month with a change of the offset is shorter or longer than its days. A name that is not a time zone, or an instant that is not a date, gives `undefined`.",
      "params": [
        "at",
        "zone"
      ],
      "input": {
        "type": "object",
        "properties": {
          "at": {
            "type": "number"
          },
          "zone": {
            "type": "string"
          }
        },
        "required": [
          "at",
          "zone"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/LocalMonth"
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
      "name": "nextBoundary",
      "path": [
        "algebra",
        "clock",
        "nextBoundary"
      ],
      "description": "This function gives the next change of the window after `instant`: the first later instant at which the window opens or closes. A timer can wait for it in closed form. It gives `undefined` for a bad window, and when the window does not change in the 9 days after `instant`. A window with no day and a full-day window on each day do not change.",
      "params": [
        "instant",
        "window"
      ],
      "input": {
        "type": "object",
        "properties": {
          "instant": {
            "type": "number"
          },
          "window": {
            "$ref": "#/$defs/TimeWindow"
          }
        },
        "required": [
          "instant",
          "window"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/WindowBoundary"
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
      "name": "nextOccurrence",
      "path": [
        "algebra",
        "clock",
        "nextOccurrence"
      ],
      "description": "This function gives the first date of the rule on or after `date`. It gives `undefined` when the rule has no such date.",
      "params": [
        "rule",
        "date"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rule": {
            "$ref": "#/$defs/Recurrence"
          },
          "date": {
            "type": "string"
          }
        },
        "required": [
          "rule",
          "date"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "string"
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
      "name": "nextScheduleBoundary",
      "path": [
        "algebra",
        "clock",
        "nextScheduleBoundary"
      ],
      "description": "This function gives the next change of the schedule after `instant`: the first later instant at which it opens or closes. It looks ahead `days` days (366 when it is absent, `SCHEDULE_DAYS_MAX` at most). It gives `undefined` for a bad schedule, and when the schedule does not change in that time.",
      "params": [
        "instant",
        "schedule",
        "calendars",
        "days"
      ],
      "input": {
        "type": "object",
        "properties": {
          "instant": {
            "type": "number"
          },
          "schedule": {
            "$ref": "#/$defs/Schedule"
          },
          "calendars": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "days": {
            "type": "number"
          }
        },
        "required": [
          "instant",
          "schedule"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/WindowBoundary"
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
      "name": "occurrence",
      "path": [
        "algebra",
        "clock",
        "occurrence"
      ],
      "description": "This function gives the date of occurrence `n` of the rule, from 0. Past `until` or `count`, and for a bad rule, it gives `undefined`.",
      "params": [
        "rule",
        "n"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rule": {
            "$ref": "#/$defs/Recurrence"
          },
          "n": {
            "type": "number"
          }
        },
        "required": [
          "rule",
          "n"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "string"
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
      "name": "occurrencesBetween",
      "path": [
        "algebra",
        "clock",
        "occurrencesBetween"
      ],
      "description": "This function gives the dates of the rule from `from` to `to`, with the two ends, in order. It gives at most `limit` dates (1,000 when it is absent). A bad rule or date gives no date.",
      "params": [
        "rule",
        "from",
        "to",
        "limit"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rule": {
            "$ref": "#/$defs/Recurrence"
          },
          "from": {
            "type": "string"
          },
          "to": {
            "type": "string"
          },
          "limit": {
            "type": "number"
          }
        },
        "required": [
          "rule",
          "from",
          "to"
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
      "name": "offsetChanges",
      "path": [
        "algebra",
        "clock",
        "offsetChanges"
      ],
      "description": "This function gives the instants in `(from, to]` at which the offset of `zone` changes, in order and exact to the millisecond. At each instant, the new offset starts. The search reads the offset each 6 hours of the range, thus a long range costs more reads. No zone changes its offset two times in 6 hours. A name that is not a time zone, or a bound that is not a date, gives `undefined`.",
      "params": [
        "from",
        "to",
        "zone"
      ],
      "input": {
        "type": "object",
        "properties": {
          "from": {
            "type": "number"
          },
          "to": {
            "type": "number"
          },
          "zone": {
            "type": "string"
          }
        },
        "required": [
          "from",
          "to",
          "zone"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "array",
            "items": {
              "type": "number"
            }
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
      "name": "recurrenceProblems",
      "path": [
        "algebra",
        "clock",
        "recurrenceProblems"
      ],
      "description": "This function gives the problems of a rule. With a problem, each function of the rule gives `undefined` or no date.",
      "params": [
        "rule"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rule": {
            "$ref": "#/$defs/Recurrence"
          }
        },
        "required": [
          "rule"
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
      "name": "scheduleProblems",
      "path": [
        "algebra",
        "clock",
        "scheduleProblems"
      ],
      "description": "This function gives the problems of a schedule. With a problem, each function of the schedule gives `undefined`.",
      "params": [
        "schedule"
      ],
      "input": {
        "type": "object",
        "properties": {
          "schedule": {
            "$ref": "#/$defs/Schedule"
          }
        },
        "required": [
          "schedule"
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
      "name": "scheduleSpans",
      "path": [
        "algebra",
        "clock",
        "scheduleSpans"
      ],
      "description": "This function gives the open spans of the schedule from `from` to `to`, in order, with no overlap and no two spans that touch. The spans are cut at `from` and `to`. It gives `undefined` for a bad schedule, a bad instant, and a range longer than `SCHEDULE_DAYS_MAX` days.",
      "params": [
        "from",
        "to",
        "schedule",
        "calendars"
      ],
      "input": {
        "type": "object",
        "properties": {
          "from": {
            "type": "number"
          },
          "to": {
            "type": "number"
          },
          "schedule": {
            "$ref": "#/$defs/Schedule"
          },
          "calendars": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          }
        },
        "required": [
          "from",
          "to",
          "schedule"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "array",
            "items": {
              "$ref": "#/$defs/OpenSpan"
            }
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
      "name": "utcText",
      "path": [
        "algebra",
        "clock",
        "utcText"
      ],
      "description": "This function gives the text of `instant` in UTC, in the form `form` (`rfc3339` when it is absent). The text goes down to the start of its second or millisecond. These instants give `undefined`:",
      "params": [
        "instant",
        "form"
      ],
      "input": {
        "type": "object",
        "properties": {
          "instant": {
            "type": "number"
          },
          "form": {
            "enum": [
              "rfc3339",
              "rfc3339-ms",
              "rfc5322"
            ]
          }
        },
        "required": [
          "instant"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "string"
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
      "name": "wallInstant",
      "path": [
        "algebra",
        "clock",
        "wallInstant"
      ],
      "description": "This function gives the instant of a wall-clock text of `zone`, for example `2026-12-03 10:04`. The text can have the seconds, with at most 3 digits of their fraction. A `T` can replace the space, as in an input of the type `datetime-local`. It is the inverse of `wallText`. The rule of `firstInstantOf` applies:",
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
        "anyOf": [
          {
            "type": "number"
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
      "name": "wallText",
      "path": [
        "algebra",
        "clock",
        "wallText"
      ],
      "description": "This function gives the text of `instant` on the wall clock of `zone`: `2026-12-03 10:04:05`. The parts are in the order of ISO 8601, with a space before the time. `wallInstant` reads the text back.",
      "params": [
        "instant",
        "zone",
        "precision"
      ],
      "input": {
        "type": "object",
        "properties": {
          "instant": {
            "type": "number"
          },
          "zone": {
            "type": "string"
          },
          "precision": {
            "enum": [
              "minute",
              "ms",
              "second"
            ]
          }
        },
        "required": [
          "instant",
          "zone"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "string"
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
      "name": "weekdayOfDate",
      "path": [
        "algebra",
        "clock",
        "weekdayOfDate"
      ],
      "description": "This function gives the day of the week of a date, from 0 (Sunday) to 6. A bad date gives `undefined`.",
      "params": [
        "date"
      ],
      "input": {
        "type": "object",
        "properties": {
          "date": {
            "type": "string"
          }
        },
        "required": [
          "date"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "number"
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
      "name": "windowProblems",
      "path": [
        "algebra",
        "clock",
        "windowProblems"
      ],
      "description": "This function gives the problems of a window. With a problem, `inWindow` gives `false` and `nextBoundary` gives `undefined`.",
      "params": [
        "window"
      ],
      "input": {
        "type": "object",
        "properties": {
          "window": {
            "$ref": "#/$defs/TimeWindow"
          }
        },
        "required": [
          "window"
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
      "name": "delay",
      "reason": "input-not-json",
      "detail": "clock: an object with the method after"
    },
    {
      "name": "fakeClock",
      "reason": "output-not-json",
      "detail": "an object with the method tick"
    },
    {
      "name": "fakeWallClock",
      "reason": "output-not-json",
      "detail": "an object with the method advance"
    },
    {
      "name": "frameClock",
      "reason": "input-not-json",
      "detail": "monotonic: an object with the method now"
    },
    {
      "name": "isFrameClock",
      "reason": "overlay",
      "detail": "Its input is a clock, an object with methods. A clock that went through JSON has no method, so the result is always false."
    },
    {
      "name": "platformClock",
      "reason": "output-not-json",
      "detail": "an object with the method now"
    },
    {
      "name": "unrefClock",
      "reason": "overload",
      "detail": "2 signatures"
    },
    {
      "name": "wallClock",
      "reason": "output-not-json",
      "detail": "an object with the method now"
    }
  ],
  "others": {
    "classes": [],
    "values": 3,
    "types": 24
  }
};
