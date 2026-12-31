// The manifest of @mark1russell7/sqlite 0.10.9, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/sqlite",
  "version": "0.10.9",
  "entry": ".",
  "namespace": [
    "sqlite"
  ],
  "$defs": {
    "Checkpointed": {
      "type": "object",
      "properties": {
        "busy": {
          "type": "boolean",
          "description": "This value is true when a different connection stopped the checkpoint before its end."
        },
        "log": {
          "type": "number",
          "description": "This value is the number of pages in the log."
        },
        "checkpointed": {
          "type": "number",
          "description": "This value is the number of pages of the log that the checkpoint copied into the database file."
        }
      },
      "required": [
        "busy",
        "log",
        "checkpointed"
      ]
    },
    "ClearOptions": {
      "type": "object",
      "properties": {
        "vacuum": {
          "type": "boolean",
          "description": "This value makes the file small again after the drop (`VACUUM`). The default is true."
        }
      }
    },
    "DatabaseFacts": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "This value is the name of the file, with no folder."
        },
        "bytes": {
          "type": "number",
          "description": "This value is the size of the file in bytes, with no WAL file."
        },
        "problem": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "This text is the problem of the file, or `null` for a file that passed its check."
        },
        "fault": {
          "enum": [
            null,
            "aborted",
            "authorization",
            "busy",
            "cannot-open",
            "constraint",
            "corrupt",
            "full",
            "internal",
            "interrupted",
            "io",
            "locked",
            "mismatch",
            "misuse",
            "no-lfs",
            "no-memory",
            "not-a-database",
            "not-found",
            "other",
            "permission",
            "protocol",
            "range",
            "read-only",
            "schema",
            "sql",
            "too-big"
          ],
          "description": "This value is the kind of the fault of SQLite, for example `corrupt`. It is `null` for a good file and for a problem that is not a fault of SQLite."
        },
        "rows": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          },
          "description": "This value has the count of rows of each table, by the name of the table. It is empty for a file with a problem."
        }
      },
      "required": [
        "name",
        "bytes",
        "problem",
        "fault",
        "rows"
      ]
    },
    "Integrity": {
      "type": "object",
      "properties": {
        "ok": {
          "type": "boolean",
          "description": "This value is `true` when the check found no problem."
        },
        "problems": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "This list has the text of each problem that the check found, up to the limit of the check. A file that is not a database gives one problem. The list is empty when `ok` is `true`."
        }
      },
      "required": [
        "ok",
        "problems"
      ]
    },
    "IntegrityOptions": {
      "type": "object",
      "properties": {
        "quick": {
          "type": "boolean",
          "description": "This value selects `PRAGMA quick_check`. It is faster, but it does not compare the indexes with their tables. The default is `false`."
        },
        "limit": {
          "type": "number",
          "description": "This value is the highest count of problems that the check gives. The default is 100."
        }
      }
    },
    "Projected": {
      "type": "object",
      "properties": {
        "rebuilt": {
          "type": "boolean",
          "description": "The value is `true` when the projection opened empty, because its version or its check was not correct."
        },
        "from": {
          "type": "number",
          "description": "The version of the projection in the file before the call. A new file has the version 0."
        }
      },
      "required": [
        "rebuilt",
        "from"
      ]
    },
    "QuarantineOptions": {
      "type": "object",
      "properties": {
        "folder": {
          "type": "string",
          "description": "This value is the folder of the quarantine folders. It must be on the volume of the file. The default is the folder of the file."
        },
        "now": {
          "type": "string",
          "format": "date-time",
          "x-procedures-codec": "date",
          "description": "This value is the time in the name of the quarantine folder. The default is the time of the call."
        }
      }
    },
    "Quarantined": {
      "type": "object",
      "properties": {
        "folder": {
          "type": "string",
          "description": "This value is the new folder that has the files."
        },
        "database": {
          "type": "string",
          "description": "This value is the new path of the database file, or `undefined` when only its WAL, SHM or journal file was there."
        },
        "files": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "This value is the new path of each file that moved."
        }
      },
      "required": [
        "folder",
        "files"
      ]
    },
    "RecoveryCause": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "fault"
            },
            "fault": {
              "$ref": "#/$defs/SqliteFault"
            }
          },
          "required": [
            "kind",
            "fault"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "integrity"
            },
            "integrity": {
              "$ref": "#/$defs/Integrity"
            }
          },
          "required": [
            "kind",
            "integrity"
          ]
        }
      ]
    },
    "RecoveryEntry": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "no-read"
            },
            "id": {
              "type": "string"
            },
            "folder": {
              "type": "string"
            },
            "problem": {
              "type": "string"
            }
          },
          "required": [
            "kind",
            "id",
            "folder",
            "problem"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "orphan-journal"
            },
            "id": {
              "type": "string"
            },
            "folder": {
              "type": "string"
            },
            "at": {
              "type": "string"
            }
          },
          "required": [
            "kind",
            "id",
            "folder",
            "at"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "recovered"
            },
            "id": {
              "type": "string"
            },
            "folder": {
              "type": "string"
            },
            "at": {
              "type": "string"
            },
            "cause": {
              "$ref": "#/$defs/RecoveryCause"
            },
            "salvage": {
              "$ref": "#/$defs/SalvageCounts"
            }
          },
          "required": [
            "kind",
            "id",
            "folder",
            "at",
            "cause",
            "salvage"
          ]
        }
      ]
    },
    "SalvageCounts": {
      "type": "object",
      "properties": {
        "kept": {
          "type": "number",
          "description": "This value is the count of events that the new log got from the broken file."
        },
        "lost": {
          "type": "number",
          "description": "This value is the count of positions of the broken log that the salvage could not read or parse."
        },
        "problems": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "This value has the text of each problem of the salvage. A file that is not readable gives a problem and no count."
        }
      },
      "required": [
        "kept",
        "lost",
        "problems"
      ]
    },
    "Snapshot": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string",
          "description": "This value is the path of the copy."
        },
        "bytes": {
          "type": "number",
          "description": "This value is the size of the copy in bytes."
        }
      },
      "required": [
        "path",
        "bytes"
      ]
    },
    "SnapshotOptions": {
      "type": "object",
      "properties": {
        "mode": {
          "type": "number",
          "description": "This value is the mode of the file of the copy, for example `0o600` for owner-only rights. The file has the mode before the first byte of the copy. The default is the mode that SQLite gives. Windows does not use the mode."
        }
      }
    },
    "SqliteFault": {
      "type": "object",
      "properties": {
        "kind": {
          "$ref": "#/$defs/SqliteFaultKind"
        },
        "action": {
          "$ref": "#/$defs/SqliteFaultAction"
        },
        "code": {
          "type": "number",
          "description": "This value is the primary result code of SQLite, for example 5 for `SQLITE_BUSY`."
        },
        "extendedCode": {
          "type": "number",
          "description": "This value is the extended result code of SQLite, for example 1555 for `SQLITE_CONSTRAINT_PRIMARYKEY`."
        },
        "message": {
          "type": "string",
          "description": "This value is the message of the error."
        },
        "error": {
          "type": "object",
          "properties": {
            "name": {
              "type": "string",
              "description": "The name of the class of the error, for example TypeError."
            },
            "message": {
              "type": "string"
            },
            "code": {
              "type": [
                "string",
                "number"
              ],
              "description": "The code of the error, for example ENOENT."
            },
            "errno": {
              "type": [
                "string",
                "number"
              ],
              "description": "The number of the error of the system."
            },
            "errcode": {
              "type": "number",
              "description": "The extended result code of SQLite."
            },
            "cause": {
              "description": "The cause: a record of the same form for an error, or a text, a number or a boolean."
            }
          },
          "required": [
            "name",
            "message"
          ],
          "x-procedures-codec": "error",
          "description": "This value is the error of SQLite. It can be the cause of the error that the caller got."
        }
      },
      "required": [
        "kind",
        "action",
        "code",
        "extendedCode",
        "message",
        "error"
      ]
    },
    "SqliteFaultAction": {
      "enum": [
        "bug",
        "operator",
        "quarantine",
        "retry"
      ]
    },
    "SqliteFaultKind": {
      "enum": [
        "aborted",
        "authorization",
        "busy",
        "cannot-open",
        "constraint",
        "corrupt",
        "full",
        "internal",
        "interrupted",
        "io",
        "locked",
        "mismatch",
        "misuse",
        "no-lfs",
        "no-memory",
        "not-a-database",
        "not-found",
        "other",
        "permission",
        "protocol",
        "range",
        "read-only",
        "schema",
        "sql",
        "too-big"
      ]
    },
    "StatementFacts": {
      "type": "object",
      "properties": {
        "operation": {
          "type": "string",
          "description": "This text is the operation, for example `SELECT`, `CREATE TABLE`, `BEGIN IMMEDIATE` or `BATCH`. It is empty for a text with no statement."
        },
        "collection": {
          "type": "string",
          "description": "This text is the table of the statement, for example `events` or `main.events`, or `undefined` when the text names none."
        },
        "summary": {
          "type": "string",
          "description": "This text is the short name of the statement: the operation and the table, for example `SELECT events`."
        },
        "batchSize": {
          "type": "number",
          "description": "This count is the number of statements of a text with more than one statement, else `undefined`."
        }
      },
      "required": [
        "operation",
        "summary"
      ]
    }
  },
  "procedures": [
    {
      "name": "addMissingColumns",
      "path": [
        "sqlite",
        "addMissingColumns"
      ],
      "description": "This function adds each column that a table does not have, and gives the names of the added columns in their order.",
      "params": [
        "db",
        "table",
        "columns"
      ],
      "input": {
        "type": "object",
        "properties": {
          "db": {
            "type": "object",
            "description": "The connection. A handle of a node:sqlite#DatabaseSync. The procedure that opens it gives it, and handle.close closes it.",
            "properties": {
              "handle": {
                "type": "string",
                "minLength": 1,
                "description": "The id of the handle. The procedure that opens the object gives it."
              }
            },
            "required": [
              "handle"
            ],
            "additionalProperties": false,
            "x-procedures-handle": "node:sqlite#DatabaseSync"
          },
          "table": {
            "type": "string",
            "description": "The name of the table. The table must exist."
          },
          "columns": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "string"
            },
            "description": "The columns that the table must have."
          }
        },
        "required": [
          "db",
          "table",
          "columns"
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
        "reads": [
          "fs",
          "handles"
        ],
        "writes": [
          "fs"
        ],
        "destructive": false,
        "idempotent": true
      },
      "fsRoot": {}
    },
    {
      "name": "checkDatabases",
      "path": [
        "sqlite",
        "checkDatabases"
      ],
      "description": "This function gives the facts of each database at the top of a folder. Use it on the computer that gets a copy. Compare the facts with the facts of `copyDatabases`.",
      "params": [
        "folder",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "folder": {
            "type": "string",
            "description": "The path of the folder."
          },
          "options": {
            "type": "object",
            "properties": {},
            "additionalProperties": false,
            "description": "The telemetry of the check. The procedure does not take options.telemetry: it is not JSON."
          }
        },
        "required": [
          "folder"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/DatabaseFacts"
        }
      },
      "omitted": [
        "options.telemetry"
      ],
      "effects": {
        "reads": [
          "fs"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "paths": [
          "folder"
        ]
      }
    },
    {
      "name": "checkIntegrity",
      "path": [
        "sqlite",
        "checkIntegrity"
      ],
      "description": "This function does the integrity check of SQLite on a connection. A file that is not a database gives a problem, not an error. A different error, for example a lock that is not free, goes to the caller.",
      "params": [
        "db",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "db": {
            "type": "object",
            "description": "The connection. A handle of a node:sqlite#DatabaseSync. The procedure that opens it gives it, and handle.close closes it.",
            "properties": {
              "handle": {
                "type": "string",
                "minLength": 1,
                "description": "The id of the handle. The procedure that opens the object gives it."
              }
            },
            "required": [
              "handle"
            ],
            "additionalProperties": false,
            "x-procedures-handle": "node:sqlite#DatabaseSync"
          },
          "options": {
            "$ref": "#/$defs/IntegrityOptions",
            "description": "The kind of check and the highest count of problems."
          }
        },
        "required": [
          "db"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Integrity"
      },
      "effects": {
        "reads": [
          "fs",
          "handles"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {}
    },
    {
      "name": "checkIntegrityInBackground",
      "path": [
        "sqlite",
        "checkIntegrityInBackground"
      ],
      "description": "This function does the integrity check of SQLite on a file in a worker thread or in a child process. The worker or the child opens its own read-only connection, and the event loop of the caller continues. The result is the result of `checkIntegrity`.",
      "params": [
        "path",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string",
            "description": "The path of the database file. A database with no file has no path for the worker."
          },
          "options": {
            "type": "object",
            "properties": {
              "isolation": {
                "enum": [
                  "process",
                  "thread"
                ],
                "description": "This value is the place of the check. The default is `thread`. With `process`, an abort stops the child at once, also in the middle of a pragma. Then the exit of the caller does not wait for the check."
              },
              "priority": {
                "type": "number",
                "description": "This value is the nice value of the child process, from -20 to 19. The default is `LOWEST_PRIORITY`. Only the isolation `process` reads it. With most schedulers of Linux, the priority of the disk reads follows the nice value."
              },
              "busyTimeoutMs": {
                "type": "number",
                "description": "This value is the time in milliseconds that the read waits for the lock of a different connection. The default is 5000."
              },
              "quick": {
                "type": "boolean",
                "description": "This value selects `PRAGMA quick_check`. It is faster, but it does not compare the indexes with their tables. The default is `false`."
              },
              "limit": {
                "type": "number",
                "description": "This value is the highest count of problems that the check gives. The default is 100."
              }
            },
            "additionalProperties": false,
            "description": "The kind of check, the limit of problems, the busy timeout, the signal, the place and the priority. The procedure does not take options.signal: it is not JSON."
          }
        },
        "required": [
          "path"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Integrity"
      },
      "async": true,
      "omitted": [
        "options.signal"
      ],
      "effects": {
        "reads": [
          "fs"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "paths": [
          "path"
        ]
      }
    },
    {
      "name": "checkpoint",
      "path": [
        "sqlite",
        "checkpoint"
      ],
      "description": "This function does a checkpoint of the write-ahead log, and gives its result.",
      "params": [
        "db",
        "mode"
      ],
      "input": {
        "type": "object",
        "properties": {
          "db": {
            "type": "object",
            "description": "The connection. A handle of a node:sqlite#DatabaseSync. The procedure that opens it gives it, and handle.close closes it.",
            "properties": {
              "handle": {
                "type": "string",
                "minLength": 1,
                "description": "The id of the handle. The procedure that opens the object gives it."
              }
            },
            "required": [
              "handle"
            ],
            "additionalProperties": false,
            "x-procedures-handle": "node:sqlite#DatabaseSync"
          },
          "mode": {
            "enum": [
              "FULL",
              "NOOP",
              "PASSIVE",
              "RESTART",
              "TRUNCATE"
            ],
            "description": "The mode of `PRAGMA wal_checkpoint`. The default is `PASSIVE`: it does not wait for other connections."
          }
        },
        "required": [
          "db"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Checkpointed"
      },
      "effects": {
        "reads": [
          "fs",
          "handles"
        ],
        "writes": [
          "fs"
        ],
        "destructive": false,
        "idempotent": true
      },
      "fsRoot": {}
    },
    {
      "name": "clearDatabase",
      "path": [
        "sqlite",
        "clearDatabase"
      ],
      "description": "This function drops each view and each table of the database, and sets `user_version` to 0. The indexes and the triggers go with their tables and views. The tables of SQLite itself (`sqlite_*`) stay. Then `migrate` makes each step again.",
      "params": [
        "db",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "db": {
            "type": "object",
            "description": "The connection. A handle of a node:sqlite#DatabaseSync. The procedure that opens it gives it, and handle.close closes it.",
            "properties": {
              "handle": {
                "type": "string",
                "minLength": 1,
                "description": "The id of the handle. The procedure that opens the object gives it."
              }
            },
            "required": [
              "handle"
            ],
            "additionalProperties": false,
            "x-procedures-handle": "node:sqlite#DatabaseSync"
          },
          "options": {
            "$ref": "#/$defs/ClearOptions",
            "description": "The vacuum after the drop."
          }
        },
        "required": [
          "db"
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
        "reads": [
          "fs",
          "handles"
        ],
        "writes": [
          "fs"
        ],
        "destructive": true,
        "idempotent": true
      },
      "fsRoot": {}
    },
    {
      "name": "copyDatabases",
      "path": [
        "sqlite",
        "copyDatabases"
      ],
      "description": "This function copies each SQLite database at the top of a folder to a different folder with `snapshot`, and gives the facts of each copy. Each copy is one consistent state, also while a program writes to the database. It has the rows of the WAL file, and it has no WAL file. The states of two databases can be from different times.",
      "params": [
        "from",
        "to",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "from": {
            "type": "string",
            "description": "The path of the folder with the databases."
          },
          "to": {
            "type": "string",
            "description": "The path of the target folder."
          },
          "options": {
            "type": "object",
            "properties": {
              "busyTimeoutMs": {
                "type": "number",
                "description": "This value is the time in milliseconds that the copy of one database waits for a lock. The default is 10000."
              }
            },
            "additionalProperties": false,
            "description": "The wait for a lock and the telemetry of the copy. The procedure does not take options.telemetry: it is not JSON."
          }
        },
        "required": [
          "from",
          "to"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/DatabaseFacts"
        }
      },
      "omitted": [
        "options.telemetry"
      ],
      "effects": {
        "reads": [
          "fs"
        ],
        "writes": [
          "fs"
        ],
        "destructive": false,
        "idempotent": false
      },
      "fsRoot": {
        "paths": [
          "from",
          "to"
        ]
      }
    },
    {
      "name": "databaseFacts",
      "path": [
        "sqlite",
        "databaseFacts"
      ],
      "description": "This function reads the facts of one database of a folder, on a read-only connection. A database that does not open or does not pass its integrity check gives a problem, not an error. A file that is not there gives an error.",
      "params": [
        "folder",
        "name"
      ],
      "input": {
        "type": "object",
        "properties": {
          "folder": {
            "type": "string",
            "description": "The path of the folder."
          },
          "name": {
            "type": "string",
            "description": "The name of the file in the folder."
          }
        },
        "required": [
          "folder",
          "name"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/DatabaseFacts"
      },
      "effects": {
        "reads": [
          "fs"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "refuse": "Its input name is joined to the folder, so a name with .. names a file that a root cannot confine."
      }
    },
    {
      "name": "databaseNames",
      "path": [
        "sqlite",
        "databaseNames"
      ],
      "description": "This function gives the names of the SQLite databases at the top of a folder, in alphabetical sequence. It reads the first bytes of each file, so the name of a file does not matter. It follows no link, and it gives no empty file.",
      "params": [
        "folder"
      ],
      "input": {
        "type": "object",
        "properties": {
          "folder": {
            "type": "string",
            "description": "The path of the folder."
          }
        },
        "required": [
          "folder"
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
        "reads": [
          "fs"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "paths": [
          "folder"
        ]
      }
    },
    {
      "name": "ensureProjection",
      "path": [
        "sqlite",
        "ensureProjection"
      ],
      "description": "This function makes the schema of a projection when the file does not have it, and gives true when the projection opened empty.",
      "params": [
        "db",
        "schema",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "db": {
            "type": "object",
            "description": "The connection. A handle of a node:sqlite#DatabaseSync. The procedure that opens it gives it, and handle.close closes it.",
            "properties": {
              "handle": {
                "type": "string",
                "minLength": 1,
                "description": "The id of the handle. The procedure that opens the object gives it."
              }
            },
            "required": [
              "handle"
            ],
            "additionalProperties": false,
            "x-procedures-handle": "node:sqlite#DatabaseSync"
          },
          "schema": {
            "type": "string",
            "description": "The schema of the projection: SQL statements, or a function that makes the tables. The procedure does not take the members of the type that are not JSON: (db: D) => void."
          },
          "options": {
            "type": "object",
            "properties": {
              "version": {
                "type": "number",
                "description": "This value is the schema version of the projection: a whole number of 1 or more. A change of the schema needs a new version."
              },
              "part": {
                "type": "string",
                "description": "This value is the name of a part of the file. The part keeps its version in the table `schema_versions`. Without a part, the projection owns the whole file and its `user_version`."
              },
              "tables": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "description": "This value lists the tables of the part. A part needs it, because a rebuild removes only these tables."
              }
            },
            "required": [
              "version"
            ],
            "additionalProperties": false,
            "description": "The version, the part and its tables, and the check of a file. The procedure does not take options.check: it is not JSON."
          }
        },
        "required": [
          "db",
          "schema",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Projected"
      },
      "generics": [
        "D"
      ],
      "omitted": [
        "options.check"
      ],
      "effects": {
        "reads": [
          "fs",
          "handles"
        ],
        "writes": [
          "fs"
        ],
        "destructive": true,
        "idempotent": true
      },
      "fsRoot": {
        "refuse": "It does the SQL text of its input, and that SQL can attach a file outside the root."
      }
    },
    {
      "name": "hasNoopCheckpoint",
      "path": [
        "sqlite",
        "hasNoopCheckpoint"
      ],
      "description": "This function tells if the SQLite of a connection has the checkpoint mode `NOOP`. Only a connection with it reads the counts of the log with no copy of pages. A version text that is not whole numbers and dots gives `false`.",
      "params": [
        "db"
      ],
      "input": {
        "type": "object",
        "properties": {
          "db": {
            "type": "object",
            "description": "The connection. A handle of a node:sqlite#DatabaseSync. The procedure that opens it gives it, and handle.close closes it.",
            "properties": {
              "handle": {
                "type": "string",
                "minLength": 1,
                "description": "The id of the handle. The procedure that opens the object gives it."
              }
            },
            "required": [
              "handle"
            ],
            "additionalProperties": false,
            "x-procedures-handle": "node:sqlite#DatabaseSync"
          }
        },
        "required": [
          "db"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "boolean"
      },
      "effects": {
        "reads": [
          "fs",
          "handles"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {}
    },
    {
      "name": "listRecoveries",
      "path": [
        "sqlite",
        "listRecoveries"
      ],
      "description": "This function gives each recovery of `openCheckedEventLog` for a path, from the records in its quarantine folders. A caller can report each recovery at each start, with `id` as the id of the report. In a grow-only log, a second report of the same recovery changes nothing.",
      "params": [
        "path",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string",
            "description": "The path of the database file."
          },
          "options": {
            "type": "object",
            "properties": {
              "folder": {
                "type": "string",
                "description": "This value is the folder of the quarantine folders. It must be on the volume of the file. The default is the folder of the file."
              }
            },
            "description": "The folder of the quarantine folders, when it is not the folder of the path."
          }
        },
        "required": [
          "path"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/RecoveryEntry"
        }
      },
      "effects": {
        "reads": [
          "fs"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "refuse": "Its option folder names a folder that a root cannot confine, and it reads the records in that folder."
      }
    },
    {
      "name": "openDatabase",
      "path": [
        "sqlite",
        "openDatabase"
      ],
      "description": "This function opens a database, and makes the file when it is not there. `:memory:` gives a database with no file. With `readOnly`, the file must exist.",
      "params": [
        "path",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string",
            "description": "The path of the file, or `:memory:`."
          },
          "options": {
            "type": "object",
            "properties": {
              "wal": {
                "anyOf": [
                  {
                    "type": "boolean"
                  },
                  {
                    "const": "when-writable"
                  }
                ],
                "description": "This value turns on the write-ahead log (WAL). The default is true. Then readers do not stop a writer. A database with no file keeps its journal in memory."
              },
              "readOnly": {
                "type": "boolean",
                "description": "This value opens the file to read only. The default is false. The file must exist. The open does not change the journal mode, and each write throws. Do not give `wal: true` or `makeFolder: true` with it."
              },
              "synchronous": {
                "enum": [
                  "EXTRA",
                  "FULL",
                  "NORMAL",
                  "OFF"
                ],
                "description": "This value is the pragma `synchronous`. The default is `FULL`: a commit is on the disk when the call ends. With WAL, `NORMAL` can lose the last commits at a power cut, and the file stays good. On a connection with `NORMAL`, `syncedTransaction` gives the sync of `FULL` to one commit."
              },
              "busyTimeoutMs": {
                "type": "number",
                "description": "This value is the time in milliseconds that a statement waits for the lock of a different connection. The default is 0: then the statement fails at once with \"database is locked\"."
              },
              "autocheckpointPages": {
                "type": "number",
                "description": "This value is the pragma `wal_autocheckpoint`: the number of pages in the log that starts a checkpoint at the end of a commit. The default is the default of SQLite, 1000. The value 0 turns the automatic checkpoint off. `setAutocheckpoint` changes it later."
              },
              "makeFolder": {
                "type": "boolean",
                "description": "This value makes the folder of the file when the folder is not there. The default is false."
              },
              "folderMode": {
                "type": "number",
                "description": "This value is the mode of the folders that `makeFolder` makes, for example `0o700`."
              }
            },
            "additionalProperties": false,
            "description": "The pragmas and the folder. The procedure does not take options.trace: it is not JSON."
          }
        },
        "required": [
          "path"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a node:sqlite#DatabaseSync. The procedure that opens it gives it, and handle.close closes it.",
        "properties": {
          "handle": {
            "type": "string",
            "minLength": 1,
            "description": "The id of the handle. The procedure that opens the object gives it."
          }
        },
        "required": [
          "handle"
        ],
        "additionalProperties": false,
        "x-procedures-handle": "node:sqlite#DatabaseSync"
      },
      "omitted": [
        "options.trace"
      ],
      "effects": {
        "reads": [
          "fs"
        ],
        "writes": [
          "fs",
          "handles"
        ],
        "destructive": false,
        "idempotent": false
      },
      "fsRoot": {
        "paths": [
          "path"
        ],
        "values": [
          ":memory:"
        ]
      }
    },
    {
      "name": "quarantine",
      "path": [
        "sqlite",
        "quarantine"
      ],
      "description": "This function moves a database file and its WAL, SHM and journal files into a new folder `<name>.broken-<time>`. Then a new open of the path makes an empty file, and the broken files stay for a salvage.",
      "params": [
        "path",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string",
            "description": "The path of the database file."
          },
          "options": {
            "$ref": "#/$defs/QuarantineOptions",
            "description": "The folder of the quarantine and the time in its name."
          }
        },
        "required": [
          "path"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Quarantined"
      },
      "effects": {
        "reads": [
          "fs"
        ],
        "writes": [
          "fs"
        ],
        "destructive": true,
        "idempotent": false
      },
      "fsRoot": {
        "refuse": "Its option folder names a folder that a root cannot confine, and the files move into it."
      }
    },
    {
      "name": "schemaVersion",
      "path": [
        "sqlite",
        "schemaVersion"
      ],
      "description": "This function gives the schema version of a database. Without a part, it is the `user_version` of the file. With a part, it is the version of that part in the table `schema_versions`, and 0 when the file does not have the part.",
      "params": [
        "db",
        "part"
      ],
      "input": {
        "type": "object",
        "properties": {
          "db": {
            "type": "object",
            "description": "The connection. A handle of a node:sqlite#DatabaseSync. The procedure that opens it gives it, and handle.close closes it.",
            "properties": {
              "handle": {
                "type": "string",
                "minLength": 1,
                "description": "The id of the handle. The procedure that opens the object gives it."
              }
            },
            "required": [
              "handle"
            ],
            "additionalProperties": false,
            "x-procedures-handle": "node:sqlite#DatabaseSync"
          },
          "part": {
            "type": "string",
            "description": "The name of a part of the file."
          }
        },
        "required": [
          "db"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "number"
      },
      "effects": {
        "reads": [
          "fs",
          "handles"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {}
    },
    {
      "name": "setAutocheckpoint",
      "path": [
        "sqlite",
        "setAutocheckpoint"
      ],
      "description": "This function sets the pragma `wal_autocheckpoint` of a connection. Its value is the number of pages in the log that starts a checkpoint at the end of a commit. The default of SQLite is 1000. The value 0 turns the automatic checkpoint off.",
      "params": [
        "db",
        "pages"
      ],
      "input": {
        "type": "object",
        "properties": {
          "db": {
            "type": "object",
            "description": "The connection. A handle of a node:sqlite#DatabaseSync. The procedure that opens it gives it, and handle.close closes it.",
            "properties": {
              "handle": {
                "type": "string",
                "minLength": 1,
                "description": "The id of the handle. The procedure that opens the object gives it."
              }
            },
            "required": [
              "handle"
            ],
            "additionalProperties": false,
            "x-procedures-handle": "node:sqlite#DatabaseSync"
          },
          "pages": {
            "type": "number",
            "description": "A whole number of pages, 0 or more."
          }
        },
        "required": [
          "db",
          "pages"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "null"
      },
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": [
          "handles"
        ],
        "destructive": false,
        "idempotent": true
      },
      "fsRoot": {}
    },
    {
      "name": "snapshot",
      "path": [
        "sqlite",
        "snapshot"
      ],
      "description": "This function writes a copy of an open database to a file with `VACUUM INTO`. The copy is one consistent state, and writers can continue during the copy. The function writes a temporary file first, and then it replaces the file at the path. Thus a reader of the path sees the old copy or the new copy.",
      "params": [
        "db",
        "path",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "db": {
            "type": "object",
            "description": "The connection of the database. A handle of a node:sqlite#DatabaseSync. The procedure that opens it gives it, and handle.close closes it.",
            "properties": {
              "handle": {
                "type": "string",
                "minLength": 1,
                "description": "The id of the handle. The procedure that opens the object gives it."
              }
            },
            "required": [
              "handle"
            ],
            "additionalProperties": false,
            "x-procedures-handle": "node:sqlite#DatabaseSync"
          },
          "path": {
            "type": "string",
            "description": "The path of the copy. A file at the path gets the new copy."
          },
          "options": {
            "$ref": "#/$defs/SnapshotOptions",
            "description": "The mode of the file of the copy."
          }
        },
        "required": [
          "db",
          "path"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Snapshot"
      },
      "effects": {
        "reads": [
          "fs",
          "handles"
        ],
        "writes": [
          "fs"
        ],
        "destructive": true,
        "idempotent": true
      },
      "fsRoot": {
        "paths": [
          "path"
        ]
      }
    },
    {
      "name": "sqliteFault",
      "path": [
        "sqlite",
        "sqliteFault"
      ],
      "description": "This function gives the fault of SQLite in an error, or `undefined` when the error has none.",
      "params": [
        "error"
      ],
      "input": {
        "type": "object",
        "properties": {
          "error": {
            "type": "object",
            "properties": {
              "name": {
                "type": "string",
                "description": "The name of the class of the error, for example TypeError."
              },
              "message": {
                "type": "string"
              },
              "code": {
                "type": [
                  "string",
                  "number"
                ],
                "description": "The code of the error, for example ENOENT."
              },
              "errno": {
                "type": [
                  "string",
                  "number"
                ],
                "description": "The number of the error of the system."
              },
              "errcode": {
                "type": "number",
                "description": "The extended result code of SQLite."
              },
              "cause": {
                "description": "The cause: a record of the same form for an error, or a text, a number or a boolean."
              }
            },
            "required": [
              "name",
              "message"
            ],
            "x-procedures-codec": "error",
            "description": "The error that the caller got."
          }
        },
        "required": [
          "error"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/SqliteFault"
          },
          {
            "type": "null"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {}
    },
    {
      "name": "statementFacts",
      "path": [
        "sqlite",
        "statementFacts"
      ],
      "description": "This function gives the facts of a SQL text: its operation, its table and its short name. A text with more than one statement is a batch. The facts do not hold a literal of the text or a parameter.",
      "params": [
        "sql"
      ],
      "input": {
        "type": "object",
        "properties": {
          "sql": {
            "type": "string",
            "description": "The SQL text."
          }
        },
        "required": [
          "sql"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/StatementFacts"
      },
      "effects": {
        "reads": [],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {}
    },
    {
      "name": "tableColumns",
      "path": [
        "sqlite",
        "tableColumns"
      ],
      "description": "This function gives the names of the columns of a table, in the order of the table. A table that does not exist gives an empty list.",
      "params": [
        "db",
        "table"
      ],
      "input": {
        "type": "object",
        "properties": {
          "db": {
            "type": "object",
            "description": "The connection. A handle of a node:sqlite#DatabaseSync. The procedure that opens it gives it, and handle.close closes it.",
            "properties": {
              "handle": {
                "type": "string",
                "minLength": 1,
                "description": "The id of the handle. The procedure that opens the object gives it."
              }
            },
            "required": [
              "handle"
            ],
            "additionalProperties": false,
            "x-procedures-handle": "node:sqlite#DatabaseSync"
          },
          "table": {
            "type": "string",
            "description": "The name of the table."
          }
        },
        "required": [
          "db",
          "table"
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
        "reads": [
          "fs",
          "handles"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {}
    },
    {
      "name": "userVersion",
      "path": [
        "sqlite",
        "userVersion"
      ],
      "description": "This function gives the pragma `user_version` of a database.",
      "params": [
        "db"
      ],
      "input": {
        "type": "object",
        "properties": {
          "db": {
            "type": "object",
            "description": "A handle of a node:sqlite#DatabaseSync. The procedure that opens it gives it, and handle.close closes it.",
            "properties": {
              "handle": {
                "type": "string",
                "minLength": 1,
                "description": "The id of the handle. The procedure that opens the object gives it."
              }
            },
            "required": [
              "handle"
            ],
            "additionalProperties": false,
            "x-procedures-handle": "node:sqlite#DatabaseSync"
          }
        },
        "required": [
          "db"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "number"
      },
      "effects": {
        "reads": [
          "fs",
          "handles"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {}
    }
  ],
  "exempt": [
    {
      "name": "checkpointRound",
      "reason": "input-not-json",
      "detail": "ports: an object with the method checkpoint"
    },
    {
      "name": "confineToFile",
      "reason": "function-parameter",
      "detail": "db.setAuthorizer: (callback: ((actionCode: number, arg1: string | null, arg2: string | null, dbName: string | null, triggerOrView: string | null) => number) | null) => void"
    },
    {
      "name": "eachStatement",
      "reason": "input-not-json",
      "detail": "db: an object with the method prepare"
    },
    {
      "name": "eventLog",
      "reason": "function-parameter",
      "detail": "options.parse.~standard.validate: (value: unknown) => StandardResult<E> | Promise<StandardResult<E>>"
    },
    {
      "name": "foldSnapshot",
      "reason": "output-not-json",
      "detail": "an object with the method read"
    },
    {
      "name": "migrate",
      "reason": "function-parameter",
      "detail": "migrations: (db: D) => void"
    },
    {
      "name": "openCheckedEventLog",
      "reason": "overload",
      "detail": "2 signatures"
    },
    {
      "name": "openEventLog",
      "reason": "output-not-json",
      "detail": "an object with the method close"
    },
    {
      "name": "openFoldSnapshot",
      "reason": "output-not-json",
      "detail": "an object with the method checkpoint"
    },
    {
      "name": "openOrQuarantine",
      "reason": "overlay",
      "detail": "openOrQuarantine takes the function that opens the database. A sub-program gives JSON, so it cannot give a connection."
    },
    {
      "name": "readTransaction",
      "reason": "overlay",
      "detail": "readTransaction takes its work as a sub-program. A sub-program calls only pure procedures and takes no handle, so it can do no work on the database."
    },
    {
      "name": "salvageEventLog",
      "reason": "function-parameter",
      "detail": "options.parse.~standard.validate: (value: unknown) => StandardResult<E> | Promise<StandardResult<E>>"
    },
    {
      "name": "sqlJsConnection",
      "reason": "input-not-json",
      "detail": "db: an object with the method exec"
    },
    {
      "name": "startCheckpointWorker",
      "reason": "function-parameter",
      "detail": "options.onNote: (note: CheckpointNote) => void"
    },
    {
      "name": "syncedTransaction",
      "reason": "overlay",
      "detail": "syncedTransaction takes its work as a sub-program. A sub-program calls only pure procedures and takes no handle, so it can do no work on the database."
    },
    {
      "name": "traceConnection",
      "reason": "input-not-json",
      "detail": "trace: an object with the method statement"
    },
    {
      "name": "transaction",
      "reason": "overlay",
      "detail": "transaction takes its work as a sub-program. A sub-program calls only pure procedures and takes no handle, so it can do no work on the database. The hand-written procedure sqlite.transaction does a list of SQL statements in one transaction."
    },
    {
      "name": "wasmConnection",
      "reason": "input-not-json",
      "detail": "sqlite3.capi: an object with the method sqlite3_get_autocommit"
    }
  ],
  "others": {
    "classes": [
      "BrokenLogError",
      "ConfineUnavailableError",
      "IntegrityError",
      "SchemaError"
    ],
    "values": 12,
    "types": 106
  }
};
