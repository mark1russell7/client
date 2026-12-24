// The manifest of @mark1russell7/algebra 0.9.6, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/algebra",
  "version": "0.9.6",
  "entry": "./clock",
  "namespace": [
    "algebra",
    "clock"
  ],
  "$defs": {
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
      "detail": "an object with the method advance"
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
    "values": 2,
    "types": 11
  }
};
