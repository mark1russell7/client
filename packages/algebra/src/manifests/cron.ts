// The manifest of @mark1russell7/algebra 0.9.24, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/algebra",
  "version": "0.9.24",
  "entry": "./cron",
  "namespace": [
    "algebra",
    "cron"
  ],
  "$defs": {
    "Cron": {
      "type": "object",
      "properties": {
        "minutes": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The minutes, from 0 to 59."
        },
        "hours": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The hours, from 0 to 23."
        },
        "days": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The days of the month, from 1 to 31."
        },
        "months": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The months, from 1 (January) to 12."
        },
        "weekdays": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The days of the week, from 0 (Sunday) to 6 (Saturday)."
        },
        "stars": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/CronFieldName"
          },
          "description": "The fields that start with `*` in the text, in the order of the fields. A `*` with a step is also a star, as in Vixie cron. Thus a step of 2 days with the weekday 1 matches only a Monday with an odd day of the month."
        }
      },
      "required": [
        "minutes",
        "hours",
        "days",
        "months",
        "weekdays",
        "stars"
      ]
    },
    "CronFieldName": {
      "enum": [
        "day",
        "hour",
        "minute",
        "month",
        "weekday"
      ]
    },
    "CronOptions": {
      "type": "object",
      "properties": {
        "zone": {
          "type": "string",
          "description": "The IANA name of the time zone of the schedule, for example `America/New_York`. The fields are then the time on the wall of that zone. Without a zone, the fields are in UTC."
        }
      }
    },
    "CronParsed": {
      "type": "object",
      "properties": {
        "ok": {
          "const": true
        },
        "cron": {
          "$ref": "#/$defs/Cron"
        }
      },
      "required": [
        "ok",
        "cron"
      ]
    },
    "CronRefused": {
      "type": "object",
      "properties": {
        "ok": {
          "const": false
        },
        "why": {
          "type": "string",
          "description": "The reason, as a sentence for a person."
        },
        "at": {
          "type": "number",
          "description": "The index in the text of the first character of the bad part. It is absent when no part is bad by itself."
        }
      },
      "required": [
        "ok",
        "why"
      ]
    },
    "CronResult": {
      "anyOf": [
        {
          "$ref": "#/$defs/CronParsed"
        },
        {
          "$ref": "#/$defs/CronRefused"
        }
      ]
    },
    "CronSchedule": {
      "type": "object",
      "properties": {
        "cron": {
          "$ref": "#/$defs/Cron"
        },
        "zone": {
          "type": "string",
          "description": "The IANA name of the time zone of the schedule, for example `America/New_York`. The fields are then the time on the wall of that zone. Without a zone, the fields are in UTC."
        }
      },
      "required": [
        "cron"
      ]
    },
    "DueFire": {
      "type": "object",
      "properties": {
        "missed": {
          "type": "number",
          "description": "The count of the older fire times after `since`. When it is the limit, the count is a lower bound."
        },
        "at": {
          "type": "number",
          "description": "The instant, in milliseconds from 1970-01-01T00:00:00Z."
        },
        "index": {
          "type": "number",
          "description": "The index in the list of the first schedule that fires at the instant."
        }
      },
      "required": [
        "missed",
        "at",
        "index"
      ]
    },
    "DueFireOptions": {
      "type": "object",
      "properties": {
        "limit": {
          "type": "number",
          "description": "The maximum count of missed fire times: a whole number of 0 or more. The default is 1,000."
        }
      }
    },
    "FireOf": {
      "type": "object",
      "properties": {
        "at": {
          "type": "number",
          "description": "The instant, in milliseconds from 1970-01-01T00:00:00Z."
        },
        "index": {
          "type": "number",
          "description": "The index in the list of the first schedule that fires at the instant."
        }
      },
      "required": [
        "at",
        "index"
      ]
    },
    "FireTimesOptions": {
      "type": "object",
      "properties": {
        "limit": {
          "type": "number",
          "description": "The maximum count of fire times: a whole number of 0 or more. The default is 1,000."
        },
        "zone": {
          "type": "string",
          "description": "The IANA name of the time zone of the schedule, for example `America/New_York`. The fields are then the time on the wall of that zone. Without a zone, the fields are in UTC."
        }
      }
    }
  },
  "procedures": [
    {
      "name": "dueFire",
      "path": [
        "algebra",
        "cron",
        "dueFire"
      ],
      "description": "This function gives the fire time that is due at `now`, for work that last started at `since`. It is the newest fire time of the schedules after `since` and at or before `now`. It gives `undefined` when no fire time passed.",
      "params": [
        "schedules",
        "since",
        "now",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "schedules": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/CronSchedule"
            }
          },
          "since": {
            "type": "number"
          },
          "now": {
            "type": "number"
          },
          "options": {
            "$ref": "#/$defs/DueFireOptions"
          }
        },
        "required": [
          "schedules",
          "since",
          "now"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/DueFire"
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
      "name": "fireTimes",
      "path": [
        "algebra",
        "cron",
        "fireTimes"
      ],
      "description": "This function gives the fire times of the schedule from `from` to `until`, in order. `from` is in the range, and `until` is not. The rules of `nextFire` apply.",
      "params": [
        "cron",
        "from",
        "until",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "cron": {
            "$ref": "#/$defs/Cron"
          },
          "from": {
            "type": "number"
          },
          "until": {
            "type": "number"
          },
          "options": {
            "$ref": "#/$defs/FireTimesOptions"
          }
        },
        "required": [
          "cron",
          "from",
          "until"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "number"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "firstFire",
      "path": [
        "algebra",
        "cron",
        "firstFire"
      ],
      "description": "This function gives the first fire time of the schedules after `after`, or `undefined` when they have none.",
      "params": [
        "schedules",
        "after"
      ],
      "input": {
        "type": "object",
        "properties": {
          "schedules": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/CronSchedule"
            }
          },
          "after": {
            "type": "number"
          }
        },
        "required": [
          "schedules",
          "after"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/FireOf"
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
      "name": "lastFire",
      "path": [
        "algebra",
        "cron",
        "lastFire"
      ],
      "description": "This function gives the last fire time of the schedule at or before `at`. The rules of `nextFire` apply. Thus the two functions agree: `lastFire(cron, nextFire(cron, t))` is `nextFire(cron, t)`.",
      "params": [
        "cron",
        "at",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "cron": {
            "$ref": "#/$defs/Cron"
          },
          "at": {
            "type": "number"
          },
          "options": {
            "$ref": "#/$defs/CronOptions"
          }
        },
        "required": [
          "cron",
          "at"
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
      "name": "nextFire",
      "path": [
        "algebra",
        "cron",
        "nextFire"
      ],
      "description": "This function gives the first fire time of the schedule after `after`. An instant is in milliseconds from 1970-01-01T00:00:00Z, as `Date.now()` gives. A fire time is the start of a minute that matches the schedule. Without `zone`, the fields of the schedule are in UTC.",
      "params": [
        "cron",
        "after",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "cron": {
            "$ref": "#/$defs/Cron"
          },
          "after": {
            "type": "number"
          },
          "options": {
            "$ref": "#/$defs/CronOptions"
          }
        },
        "required": [
          "cron",
          "after"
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
      "name": "parseCron",
      "path": [
        "algebra",
        "cron",
        "parseCron"
      ],
      "description": "This function reads a cron expression of 5 fields, or a macro, into a schedule. It does not throw. A text that is not such an expression gives `{ ok: false, why, at }`, with the reason and the index of the bad part.",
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
        "$ref": "#/$defs/CronResult"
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
    "types": 11
  }
};
