// The manifest of @mark1russell7/sqlite 0.10.9, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/sqlite",
  "version": "0.10.9",
  "entry": "./tables",
  "namespace": [
    "sqlite",
    "tableSpecs"
  ],
  "$defs": {
    "TableFieldKind": {
      "anyOf": [
        {
          "const": "count"
        },
        {
          "const": "day"
        },
        {
          "const": "order"
        },
        {
          "const": "text"
        },
        {
          "const": "time"
        },
        {
          "const": "url"
        },
        {
          "const": "value"
        },
        {
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      ]
    },
    "TableReference": {
      "type": "object",
      "properties": {
        "table": {
          "type": "string"
        },
        "field": {
          "type": "string"
        }
      },
      "required": [
        "table",
        "field"
      ]
    },
    "TableSpec": {
      "type": "object",
      "properties": {
        "key": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The fields that make the key. Each one is a field of `required`. No two rows have the same key. The order of the rows is the order of the key."
        },
        "required": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/TableFieldKind"
          }
        },
        "optional": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/TableFieldKind"
          }
        },
        "unique": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The fields whose values are different in each row that has the field. A key of one field is not in this list."
        },
        "references": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/TableReference"
          },
          "description": "The fields whose value is a value of a field of a table."
        }
      },
      "required": [
        "key",
        "required"
      ]
    }
  },
  "procedures": [
    {
      "name": "compareRows",
      "path": [
        "sqlite",
        "tableSpecs",
        "compareRows"
      ],
      "description": "This function compares two rows by the key of the table. Two numbers compare as numbers, and all other values compare as texts.",
      "params": [
        "spec",
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "$ref": "#/$defs/TableSpec"
          },
          "a": {
            "type": [
              "object",
              "array"
            ]
          },
          "b": {
            "type": [
              "object",
              "array"
            ]
          }
        },
        "required": [
          "spec",
          "a",
          "b"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "number"
      },
      "effects": {
        "reads": [],
        "writes": []
      },
      "fsRoot": {}
    },
    {
      "name": "specProblems",
      "path": [
        "sqlite",
        "tableSpecs",
        "specProblems"
      ],
      "description": "This function checks the specs themselves. It gives one text for each problem. Each key field is in `required`. Each unique field and each reference is a field of the table. A reference names a field that is unique in its table.",
      "params": [
        "specs"
      ],
      "input": {
        "type": "object",
        "properties": {
          "specs": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/TableSpec"
            }
          }
        },
        "required": [
          "specs"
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
      },
      "fsRoot": {}
    },
    {
      "name": "tableKey",
      "path": [
        "sqlite",
        "tableSpecs",
        "tableKey"
      ],
      "description": "This function gives the values of the key of a row as one text, for a message.",
      "params": [
        "spec",
        "row"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "$ref": "#/$defs/TableSpec"
          },
          "row": {
            "type": [
              "object",
              "array"
            ]
          }
        },
        "required": [
          "spec",
          "row"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "string"
      },
      "effects": {
        "reads": [],
        "writes": []
      },
      "fsRoot": {}
    },
    {
      "name": "tableProblems",
      "path": [
        "sqlite",
        "tableSpecs",
        "tableProblems"
      ],
      "description": "This function checks the rows of each table against its spec. It gives one text for each problem, and an empty list for valid tables. It checks the fields and the keys first. Only rows with valid fields and keys get the check of their references. A table that `rows` does not have is a problem, and so is a table with no spec. It throws an error for a spec that is not valid.",
      "params": [
        "specs",
        "rows"
      ],
      "input": {
        "type": "object",
        "properties": {
          "specs": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/TableSpec"
            }
          },
          "rows": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "array",
              "items": {}
            }
          }
        },
        "required": [
          "specs",
          "rows"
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
      },
      "fsRoot": {}
    },
    {
      "name": "tableSql",
      "path": [
        "sqlite",
        "tableSpecs",
        "tableSql"
      ],
      "description": "This function gives the SQL text that makes the tables, with one `STRICT` table for each spec. The checks, the keys and the references agree with `tableProblems`. SQLite checks a reference only at the end of the transaction, and only with `PRAGMA foreign_keys = ON`. Thus the rows can go in with any order of the tables.",
      "params": [
        "specs"
      ],
      "input": {
        "type": "object",
        "properties": {
          "specs": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/TableSpec"
            }
          }
        },
        "required": [
          "specs"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "string"
      },
      "effects": {
        "reads": [],
        "writes": []
      },
      "fsRoot": {}
    },
    {
      "name": "tableText",
      "path": [
        "sqlite",
        "tableSpecs",
        "tableText"
      ],
      "description": "This function gives the canonical text of a table file: a JSON list with the rows in the order of the key. The indent is two spaces, and a newline ends the text. A file in this form gives small diffs in git.",
      "params": [
        "spec",
        "rows"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "$ref": "#/$defs/TableSpec"
          },
          "rows": {
            "type": "array",
            "items": {
              "type": [
                "object",
                "array"
              ]
            }
          }
        },
        "required": [
          "spec",
          "rows"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "string"
      },
      "effects": {
        "reads": [],
        "writes": []
      },
      "fsRoot": {}
    }
  ],
  "exempt": [],
  "others": {
    "classes": [],
    "values": 0,
    "types": 4
  }
};
