// The manifest of @mark1russell7/coeval 0.43.1, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/coeval",
  "version": "0.43.1",
  "entry": "./query",
  "namespace": [
    "coeval",
    "query"
  ],
  "$defs": {
    "CheckedCypher": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": false
            },
            "problems": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/QueryTextProblem"
              }
            }
          },
          "required": [
            "ok",
            "problems"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            },
            "query": {
              "$ref": "#/$defs/NamedQuery"
            },
            "expanded": {
              "$ref": "#/$defs/QueryDocument"
            },
            "places": {
              "type": "array",
              "items": {
                "type": "array",
                "prefixItems": [
                  {
                    "type": "string"
                  },
                  {
                    "$ref": "#/$defs/TextPlace"
                  }
                ],
                "minItems": 2,
                "maxItems": 2
              },
              "x-procedures-codec": "map"
            }
          },
          "required": [
            "ok",
            "query",
            "expanded",
            "places"
          ]
        }
      ]
    },
    "CypherLabel": {
      "type": "object",
      "properties": {
        "node": {
          "type": "string"
        },
        "table": {
          "type": "string"
        },
        "place": {
          "$ref": "#/$defs/TextPlace"
        }
      },
      "required": [
        "node",
        "table",
        "place"
      ]
    },
    "IncrementalFit": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": false
            },
            "part": {
              "type": "string"
            }
          },
          "required": [
            "ok",
            "part"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            }
          },
          "required": [
            "ok"
          ]
        }
      ]
    },
    "IncrementalRowChange": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "row": {
          "$ref": "#/$defs/QueryRow"
        }
      },
      "required": [
        "id"
      ]
    },
    "LivePatch": {
      "type": "object",
      "properties": {
        "removed": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "key": {
                "type": "string"
              },
              "at": {
                "type": "number"
              }
            },
            "required": [
              "key",
              "at"
            ]
          },
          "description": "The rows that leave their place, each with its index before the change, from the first to the last."
        },
        "inserted": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "key": {
                "type": "string",
                "description": "The key of the row: the id of its table row. A join has its ids as a JSON list, and `unwind` adds the place of each element to that list. A group has the values of `by` as a JSON list, and a row of `distinct` has its cells as a JSON list."
              },
              "row": {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "anyOf": [
                    {
                      "type": "boolean"
                    },
                    {
                      "type": "null"
                    },
                    {
                      "type": "string"
                    },
                    {
                      "type": "number"
                    }
                  ]
                }
              },
              "at": {
                "type": "number"
              }
            },
            "required": [
              "key",
              "row",
              "at"
            ]
          },
          "description": "The rows that get a place, each with its index after the change, from the first to the last. A changed or moved row is in the two lists."
        }
      },
      "required": [
        "removed",
        "inserted"
      ]
    },
    "LiveRow": {
      "type": "object",
      "properties": {
        "key": {
          "type": "string",
          "description": "The key of the row: the id of its table row. A join has its ids as a JSON list, and `unwind` adds the place of each element to that list. A group has the values of `by` as a JSON list, and a row of `distinct` has its cells as a JSON list."
        },
        "row": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "anyOf": [
              {
                "type": "boolean"
              },
              {
                "type": "null"
              },
              {
                "type": "string"
              },
              {
                "type": "number"
              }
            ]
          }
        }
      },
      "required": [
        "key",
        "row"
      ]
    },
    "NamedQuery": {
      "type": "object",
      "properties": {
        "sets": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "op": {
                "enum": [
                  "except",
                  "intersect",
                  "union",
                  "union-all"
                ]
              },
              "query": {
                "$ref": "#/$defs/NamedQueryBody"
              }
            },
            "required": [
              "op",
              "query"
            ]
          }
        },
        "format": {
          "const": "query/1"
        },
        "with": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryPart"
          },
          "description": "The named parts, in their order. A part reads the parts before it."
        },
        "order": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryOrder"
          }
        },
        "limit": {
          "type": "number"
        },
        "from": {
          "$ref": "#/$defs/QueryTable"
        },
        "unwind": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryUnwind"
          }
        },
        "compute": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryCompute"
          }
        },
        "where": {
          "$ref": "#/$defs/QueryFilter"
        },
        "group": {
          "$ref": "#/$defs/QueryGroup"
        },
        "windows": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryWindow"
          }
        },
        "select": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QuerySelect"
          }
        },
        "distinct": {
          "type": "boolean",
          "description": "With true, the query gives one row for equal rows of its result."
        },
        "joins": {
          "type": "array",
          "items": {
            "anyOf": [
              {
                "$ref": "#/$defs/QueryJoin"
              },
              {
                "$ref": "#/$defs/QueryStep"
              }
            ]
          }
        }
      },
      "required": [
        "format",
        "from"
      ]
    },
    "NamedQueryBody": {
      "type": "object",
      "properties": {
        "joins": {
          "type": "array",
          "items": {
            "anyOf": [
              {
                "$ref": "#/$defs/QueryJoin"
              },
              {
                "$ref": "#/$defs/QueryStep"
              }
            ]
          }
        },
        "from": {
          "$ref": "#/$defs/QueryTable"
        },
        "unwind": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryUnwind"
          }
        },
        "compute": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryCompute"
          }
        },
        "where": {
          "$ref": "#/$defs/QueryFilter"
        },
        "group": {
          "$ref": "#/$defs/QueryGroup"
        },
        "windows": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryWindow"
          }
        },
        "select": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QuerySelect"
          }
        },
        "distinct": {
          "type": "boolean",
          "description": "With true, the query gives one row for equal rows of its result."
        }
      },
      "required": [
        "from"
      ]
    },
    "ParsedCypher": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": false
            },
            "problems": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/QueryTextProblem"
              }
            }
          },
          "required": [
            "ok",
            "problems"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            },
            "query": {
              "$ref": "#/$defs/NamedQuery"
            },
            "places": {
              "type": "array",
              "items": {
                "type": "array",
                "prefixItems": [
                  {
                    "type": "string"
                  },
                  {
                    "$ref": "#/$defs/TextPlace"
                  }
                ],
                "minItems": 2,
                "maxItems": 2
              },
              "x-procedures-codec": "map"
            },
            "labels": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/CypherLabel"
              }
            }
          },
          "required": [
            "ok",
            "query",
            "places",
            "labels"
          ]
        }
      ]
    },
    "ParsedQuery": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": false
            },
            "problems": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/QueryProblem"
              }
            }
          },
          "required": [
            "ok",
            "problems"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            },
            "query": {
              "$ref": "#/$defs/QueryDocument"
            }
          },
          "required": [
            "ok",
            "query"
          ]
        }
      ]
    },
    "ParsedQueryText": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": false
            },
            "problems": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/QueryTextProblem"
              }
            }
          },
          "required": [
            "ok",
            "problems"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            },
            "query": {
              "$ref": "#/$defs/QueryDocument"
            },
            "places": {
              "type": "array",
              "items": {
                "type": "array",
                "prefixItems": [
                  {
                    "type": "string"
                  },
                  {
                    "$ref": "#/$defs/TextPlace"
                  }
                ],
                "minItems": 2,
                "maxItems": 2
              },
              "x-procedures-codec": "map"
            }
          },
          "required": [
            "ok",
            "query",
            "places"
          ]
        }
      ]
    },
    "QueryBody": {
      "type": "object",
      "properties": {
        "from": {
          "$ref": "#/$defs/QueryTable"
        },
        "joins": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryJoin"
          }
        },
        "unwind": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryUnwind"
          }
        },
        "compute": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryCompute"
          }
        },
        "where": {
          "$ref": "#/$defs/QueryFilter"
        },
        "group": {
          "$ref": "#/$defs/QueryGroup"
        },
        "windows": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryWindow"
          }
        },
        "select": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QuerySelect"
          }
        },
        "distinct": {
          "type": "boolean",
          "description": "With true, the query gives one row for equal rows of its result."
        }
      },
      "required": [
        "from"
      ]
    },
    "QueryCatalog": {
      "type": "object",
      "properties": {
        "tables": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryCatalogTable"
          }
        },
        "columns": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryCatalogColumn"
          }
        },
        "links": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryCatalogLink"
          }
        }
      },
      "required": [
        "tables",
        "columns",
        "links"
      ]
    },
    "QueryCatalogColumn": {
      "type": "object",
      "properties": {
        "table": {
          "type": "string",
          "description": "The id of the table of the column."
        },
        "name": {
          "type": "string",
          "description": "The current name. A person can change it."
        },
        "type": {
          "type": "string",
          "description": "One of `QUERY_COLUMN_TYPES`, `QUERY_LIST_TYPE`, or the type of a column that a query cannot read."
        },
        "items": {
          "type": "string",
          "description": "The type of the elements of a list, one of `QUERY_COLUMN_TYPES`."
        },
        "order": {
          "type": "number",
          "description": "The place of the column in its table."
        },
        "link": {
          "type": "string",
          "description": "For a `ref` column: the id of its link."
        },
        "side": {
          "enum": [
            "left",
            "right"
          ],
          "description": "For a `ref` column: the side that the column points to."
        },
        "id": {
          "type": "string",
          "description": "The identity of the record. It does not change."
        },
        "dropped": {
          "type": "boolean"
        }
      },
      "required": [
        "table",
        "name",
        "type",
        "id"
      ]
    },
    "QueryCatalogLink": {
      "type": "object",
      "properties": {
        "cardinality": {
          "enum": [
            "many-to-many",
            "one-to-many",
            "one-to-one"
          ],
          "description": "`many-to-many` has a join table with a `ref` column for each side. Each other cardinality has one `ref` column in the right table."
        },
        "left": {
          "$ref": "#/$defs/QueryCatalogSide"
        },
        "right": {
          "$ref": "#/$defs/QueryCatalogSide"
        },
        "id": {
          "type": "string",
          "description": "The identity of the record. It does not change."
        },
        "dropped": {
          "type": "boolean"
        }
      },
      "required": [
        "cardinality",
        "left",
        "right",
        "id"
      ]
    },
    "QueryCatalogSide": {
      "type": "object",
      "properties": {
        "table": {
          "type": "string",
          "description": "The id of the table of this side."
        },
        "name": {
          "type": "string",
          "description": "The name that a row of this table gives to the other side. The table with the `ref` column of a link has no name here, because the column has it."
        }
      },
      "required": [
        "table"
      ]
    },
    "QueryCatalogTable": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The current name. A person can change it."
        },
        "kind": {
          "type": "string",
          "description": "The kind `join` is the join table of a link."
        },
        "link": {
          "type": "string",
          "description": "For a join table: the id of the link that owns it."
        },
        "id": {
          "type": "string",
          "description": "The identity of the record. It does not change."
        },
        "dropped": {
          "type": "boolean"
        }
      },
      "required": [
        "name",
        "id"
      ]
    },
    "QueryCell": {
      "anyOf": [
        {
          "type": "boolean"
        },
        {
          "type": "string"
        },
        {
          "type": "number"
        }
      ]
    },
    "QueryColumn": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "type": {
          "enum": [
            "date",
            "link",
            "number",
            "ref",
            "text",
            "yes-no"
          ]
        }
      },
      "required": [
        "name",
        "type"
      ]
    },
    "QueryCompute": {
      "type": "object",
      "properties": {
        "as": {
          "type": "string"
        },
        "value": {
          "$ref": "#/$defs/QueryExpression"
        }
      },
      "required": [
        "as",
        "value"
      ]
    },
    "QueryDocument": {
      "type": "object",
      "properties": {
        "format": {
          "const": "query/1"
        },
        "with": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryPart"
          },
          "description": "The named parts, in their order. A part reads the parts before it."
        },
        "sets": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QuerySet"
          },
          "description": "The queries whose rows join the rows of this one, or leave them, from left to right."
        },
        "order": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryOrder"
          }
        },
        "limit": {
          "type": "number"
        },
        "from": {
          "$ref": "#/$defs/QueryTable"
        },
        "joins": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryJoin"
          }
        },
        "unwind": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryUnwind"
          }
        },
        "compute": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryCompute"
          }
        },
        "where": {
          "$ref": "#/$defs/QueryFilter"
        },
        "group": {
          "$ref": "#/$defs/QueryGroup"
        },
        "windows": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryWindow"
          }
        },
        "select": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QuerySelect"
          }
        },
        "distinct": {
          "type": "boolean",
          "description": "With true, the query gives one row for equal rows of its result."
        }
      },
      "required": [
        "format",
        "from"
      ]
    },
    "QueryExpression": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "column": {
              "type": "string"
            }
          },
          "required": [
            "column"
          ]
        },
        {
          "type": "object",
          "properties": {
            "op": {
              "enum": [
                "add",
                "bucket",
                "concat",
                "divide",
                "multiply",
                "subtract"
              ]
            },
            "args": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/QueryExpression"
              }
            }
          },
          "required": [
            "op",
            "args"
          ]
        },
        {
          "type": "object",
          "properties": {
            "value": {
              "$ref": "#/$defs/QueryCell"
            }
          },
          "required": [
            "value"
          ]
        }
      ]
    },
    "QueryField": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "type": {
          "type": "string",
          "description": "One of `QUERY_COLUMN_TYPES`, `QUERY_LIST_TYPE`, or the type of a field that a query cannot read."
        },
        "table": {
          "type": "string",
          "description": "The id of the table whose rows a field of the type `ref`, or a list of them, links to. A join of the field with the `_id` of that table follows the link."
        },
        "items": {
          "type": "string",
          "description": "The type of the elements of a list, one of `QUERY_COLUMN_TYPES`."
        }
      },
      "required": [
        "name",
        "type"
      ]
    },
    "QueryFilter": {
      "type": "object",
      "properties": {
        "$and": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryFilter"
          }
        },
        "$or": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryFilter"
          }
        },
        "$nor": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryFilter"
          }
        }
      },
      "additionalProperties": {}
    },
    "QueryGroup": {
      "type": "object",
      "properties": {
        "by": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "totals": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryTotal"
          }
        },
        "compute": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryCompute"
          }
        },
        "having": {
          "$ref": "#/$defs/QueryFilter"
        }
      }
    },
    "QueryIndex": {
      "type": "object",
      "properties": {
        "table": {
          "type": "string",
          "description": "The id of the table."
        },
        "columns": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names of the fields, in the order of the index. `_id` is the column of the ids."
        }
      },
      "required": [
        "table",
        "columns"
      ]
    },
    "QueryJoin": {
      "type": "object",
      "properties": {
        "kind": {
          "enum": [
            "full",
            "inner",
            "left",
            "right"
          ],
          "description": "The default is `inner`."
        },
        "on": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "left": {
                "type": "string"
              },
              "right": {
                "type": "string"
              }
            },
            "required": [
              "left",
              "right"
            ]
          },
          "description": "`left` is a column of a table before this one, and `right` is a column of this table. Each pair must agree."
        },
        "table": {
          "type": "string",
          "description": "The id of a table or the name of a part. With `query`, the name of the rows of that query."
        },
        "as": {
          "type": "string",
          "description": "The short name of the table in the query. The default is the id of the table."
        },
        "query": {
          "$ref": "#/$defs/QueryBody",
          "description": "The query whose rows are the table. The query has no `as` next to it, because `table` is its name."
        }
      },
      "required": [
        "on",
        "table"
      ]
    },
    "QueryLink": {
      "type": "object",
      "properties": {
        "column": {
          "type": "string",
          "description": "The `ref` column, with the short name of its table. For example `o.part`."
        },
        "table": {
          "type": "string",
          "description": "The id of the table that the column links to."
        },
        "columns": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryColumn"
          },
          "description": "The columns of that table that a query can read. A join through the link adds them."
        }
      },
      "required": [
        "column",
        "table",
        "columns"
      ]
    },
    "QueryOrder": {
      "type": "object",
      "properties": {
        "column": {
          "type": "string"
        },
        "direction": {
          "enum": [
            "asc",
            "desc"
          ]
        }
      },
      "required": [
        "column"
      ]
    },
    "QueryPart": {
      "type": "object",
      "properties": {
        "as": {
          "type": "string"
        },
        "query": {
          "$ref": "#/$defs/QueryBody",
          "description": "The rows of the part. For a recursive part, its first rows."
        },
        "recursive": {
          "$ref": "#/$defs/QueryRecursion",
          "description": "The step that a recursive part does again and again, until it gives no new row."
        }
      },
      "required": [
        "as",
        "query"
      ]
    },
    "QueryProblem": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string"
        },
        "problem": {
          "type": "string"
        }
      },
      "required": [
        "path",
        "problem"
      ]
    },
    "QueryRead": {
      "type": "object",
      "properties": {
        "kind": {
          "enum": [
            "columns",
            "links",
            "tables"
          ],
          "description": "The list of the catalog that has the record."
        },
        "id": {
          "type": "string",
          "description": "The id of the record. A document with names has the name here."
        },
        "path": {
          "type": "array",
          "items": {
            "anyOf": [
              {
                "type": "string"
              },
              {
                "type": "number"
              }
            ]
          },
          "description": "The place of the read, from the root of the document. For a filter, the last part is the key of the column."
        }
      },
      "required": [
        "kind",
        "id",
        "path"
      ]
    },
    "QueryRecursion": {
      "type": "object",
      "properties": {
        "op": {
          "enum": [
            "union",
            "union-all"
          ]
        },
        "query": {
          "$ref": "#/$defs/QueryBody"
        }
      },
      "required": [
        "op",
        "query"
      ]
    },
    "QueryRow": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "values": {
          "type": "object",
          "properties": {},
          "additionalProperties": {}
        }
      },
      "required": [
        "id",
        "values"
      ]
    },
    "QuerySelect": {
      "type": "object",
      "properties": {
        "column": {
          "type": "string"
        },
        "as": {
          "type": "string"
        }
      },
      "required": [
        "column"
      ]
    },
    "QuerySet": {
      "type": "object",
      "properties": {
        "op": {
          "enum": [
            "except",
            "intersect",
            "union",
            "union-all"
          ]
        },
        "query": {
          "$ref": "#/$defs/QueryBody"
        }
      },
      "required": [
        "op",
        "query"
      ]
    },
    "QuerySpelling": {
      "enum": [
        "ids",
        "names"
      ]
    },
    "QueryStep": {
      "type": "object",
      "properties": {
        "of": {
          "type": "string",
          "description": "The short name of a table before this step."
        },
        "via": {
          "type": "string",
          "description": "The name that the table of `of` gives to the other side of the link. In the stored form, the id of the link."
        },
        "as": {
          "type": "string",
          "description": "The short name of the table that the step adds."
        },
        "pairs": {
          "type": "string",
          "description": "The short name of the join table of a link from many rows to many rows. With it, the query reads the data of the link."
        },
        "kind": {
          "enum": [
            "full",
            "inner",
            "left",
            "right"
          ],
          "description": "The default is `inner`."
        }
      },
      "required": [
        "of",
        "via",
        "as"
      ]
    },
    "QueryTable": {
      "type": "object",
      "properties": {
        "table": {
          "type": "string",
          "description": "The id of a table or the name of a part. With `query`, the name of the rows of that query."
        },
        "as": {
          "type": "string",
          "description": "The short name of the table in the query. The default is the id of the table."
        },
        "query": {
          "$ref": "#/$defs/QueryBody",
          "description": "The query whose rows are the table. The query has no `as` next to it, because `table` is its name."
        }
      },
      "required": [
        "table"
      ]
    },
    "QueryTextProblem": {
      "type": "object",
      "properties": {
        "kind": {
          "$ref": "#/$defs/QueryTextProblemKind"
        },
        "problem": {
          "type": "string"
        },
        "place": {
          "$ref": "#/$defs/TextPlace"
        },
        "part": {
          "type": "string",
          "description": "The name of the part that `query/1` does not have, for example `DISTINCT` or `$facet`. Only the kind `unsupported` has it."
        }
      },
      "required": [
        "kind",
        "problem",
        "place"
      ]
    },
    "QueryTextProblemKind": {
      "enum": [
        "document",
        "syntax",
        "unsupported"
      ]
    },
    "QueryTotal": {
      "type": "object",
      "properties": {
        "as": {
          "type": "string"
        },
        "fn": {
          "enum": [
            "count",
            "max",
            "mean",
            "median",
            "min",
            "percentile",
            "sum"
          ]
        },
        "column": {
          "type": "string"
        },
        "percent": {
          "type": "number",
          "description": "The place of a `percentile`, from 0 to 100. Only `percentile` has it, and it must have it."
        }
      },
      "required": [
        "as",
        "fn"
      ]
    },
    "QueryUnwind": {
      "type": "object",
      "properties": {
        "column": {
          "type": "string",
          "description": "A field of the type `list` of a table of the query."
        },
        "as": {
          "type": "string",
          "description": "The name of the column with the element."
        },
        "keep": {
          "type": "boolean",
          "description": "With true, a row with no element stays, with no value in `as`."
        }
      },
      "required": [
        "column",
        "as"
      ]
    },
    "QueryWindow": {
      "type": "object",
      "properties": {
        "as": {
          "type": "string"
        },
        "fn": {
          "enum": [
            "lag",
            "rank",
            "sum"
          ]
        },
        "column": {
          "type": "string",
          "description": "The column that `sum` adds and `lag` reads. `rank` has none."
        },
        "by": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The columns whose equal values make a partition. The default is one partition with all the rows."
        },
        "order": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryOrder"
          },
          "description": "The order of the rows in a partition. `rank` and `lag` must have it."
        }
      },
      "required": [
        "as",
        "fn"
      ]
    },
    "RespelledProgram": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": false
            },
            "problems": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/QueryProblem"
              }
            }
          },
          "required": [
            "ok",
            "problems"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            },
            "program": {}
          },
          "required": [
            "ok"
          ]
        }
      ]
    },
    "RespelledQuery_NamedQuery": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": false
            },
            "problems": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/QueryProblem"
              }
            }
          },
          "required": [
            "ok",
            "problems"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            },
            "query": {
              "$ref": "#/$defs/NamedQuery"
            }
          },
          "required": [
            "ok",
            "query"
          ]
        }
      ]
    },
    "RespelledQuery_StoredQuery": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": false
            },
            "problems": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/QueryProblem"
              }
            }
          },
          "required": [
            "ok",
            "problems"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            },
            "query": {
              "$ref": "#/$defs/StoredQuery"
            }
          },
          "required": [
            "ok",
            "query"
          ]
        }
      ]
    },
    "SqliteExplanation": {
      "type": "object",
      "properties": {
        "steps": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SqliteStep"
          }
        },
        "whole": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The ids of the tables that a step reads as a whole. With no table here, each table has a good index."
        },
        "proposals": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryIndex"
          },
          "description": "A good index for each table of `whole` with a condition, a join or an order. The host makes one, and reads the plan again. A table with an `$or` only has one index for each part of it, and SQLite uses them when all of them exist."
        }
      },
      "required": [
        "steps",
        "whole",
        "proposals"
      ]
    },
    "SqliteParameter": {
      "anyOf": [
        {
          "type": "string"
        },
        {
          "type": "number"
        }
      ]
    },
    "SqlitePlanFacts": {
      "type": "object",
      "properties": {
        "indexes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryIndex"
          },
          "description": "The indexes that the host made with `sqliteIndexText`."
        },
        "rows": {
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "string"
              },
              {
                "type": "number"
              }
            ],
            "minItems": 2,
            "maxItems": 2
          },
          "x-procedures-codec": "map",
          "description": "The count of the rows of each table, by the id of the table."
        },
        "statistics": {
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "string"
              },
              {
                "type": "string"
              }
            ],
            "minItems": 2,
            "maxItems": 2
          },
          "x-procedures-codec": "map",
          "description": "The column `stat` of the table `sqlite_stat1`, by the name of the index. `ANALYZE` makes that table."
        }
      }
    },
    "SqlitePlanRow": {
      "type": "object",
      "properties": {
        "detail": {
          "type": "string"
        }
      },
      "required": [
        "detail"
      ]
    },
    "SqliteQuery": {
      "type": "object",
      "properties": {
        "text": {
          "type": "string",
          "description": "The SQL text. It has no value and no name of the document."
        },
        "parameters": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SqliteParameter"
          },
          "description": "The values of the parameters `?` of the text, in their order."
        },
        "columns": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryColumn"
          },
          "description": "The columns of the result, in the order of the columns of SQLite."
        },
        "sources": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SqliteSource"
          },
          "description": "The tables that the text reads, in their order. `explainSqlite` reads a plan with them."
        }
      },
      "required": [
        "text",
        "parameters",
        "columns",
        "sources"
      ]
    },
    "SqliteSource": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The short name in the text and in the plan of SQLite, for example `t0`."
        },
        "table": {
          "type": "string",
          "description": "The id of the table in the query."
        },
        "filter": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The columns of a good index for the filter: each column with an equality, and then one column with a range or the order."
        },
        "either": {
          "type": "array",
          "items": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "description": "The columns of a good index for each part of an `$or`, when each part has one. SQLite reads one index for each part."
        },
        "join": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The columns of a good index for the join. The first table of a query has none."
        },
        "stops": {
          "type": "boolean",
          "description": "This value is true when the limit of the text can end the read of the table before its last row."
        }
      },
      "required": [
        "name",
        "table",
        "filter",
        "join",
        "stops"
      ]
    },
    "SqliteStep": {
      "type": "object",
      "properties": {
        "kind": {
          "$ref": "#/$defs/SqliteStepKind"
        },
        "table": {
          "type": "string",
          "description": "The id of the table that the step reads. A sort has none."
        },
        "index": {
          "$ref": "#/$defs/QueryIndex",
          "description": "The index of the step, when it is one of the indexes of the host."
        },
        "rows": {
          "type": "number",
          "description": "The count of the rows that the step reads, when the host gives the counts. For a `search`, it is the mean count for one value from the statistics of SQLite."
        },
        "text": {
          "type": "string",
          "description": "The step in plain words, with the names of the query."
        }
      },
      "required": [
        "kind",
        "text"
      ]
    },
    "SqliteStepKind": {
      "enum": [
        "index-scan",
        "own-index",
        "scan",
        "search",
        "sort"
      ]
    },
    "SqliteTableNames": {
      "type": "object",
      "properties": {
        "table": {
          "type": "string",
          "description": "The stored name of the table."
        },
        "id": {
          "type": "string",
          "description": "The stored name of the column with the id of each row."
        },
        "fields": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The stored name of each field, by the name of the field in the query."
        }
      },
      "required": [
        "table",
        "id",
        "fields"
      ]
    },
    "StoredQuery": {
      "type": "object",
      "properties": {
        "sets": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "op": {
                "enum": [
                  "except",
                  "intersect",
                  "union",
                  "union-all"
                ]
              },
              "query": {
                "$ref": "#/$defs/StoredQueryBody"
              }
            },
            "required": [
              "op",
              "query"
            ]
          }
        },
        "bound": {
          "const": true
        },
        "format": {
          "const": "query/1"
        },
        "with": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryPart"
          },
          "description": "The named parts, in their order. A part reads the parts before it."
        },
        "order": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryOrder"
          }
        },
        "limit": {
          "type": "number"
        },
        "from": {
          "$ref": "#/$defs/QueryTable"
        },
        "unwind": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryUnwind"
          }
        },
        "compute": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryCompute"
          }
        },
        "where": {
          "$ref": "#/$defs/QueryFilter"
        },
        "group": {
          "$ref": "#/$defs/QueryGroup"
        },
        "windows": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryWindow"
          }
        },
        "select": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QuerySelect"
          }
        },
        "distinct": {
          "type": "boolean",
          "description": "With true, the query gives one row for equal rows of its result."
        },
        "joins": {
          "type": "array",
          "items": {
            "anyOf": [
              {
                "$ref": "#/$defs/QueryJoin"
              },
              {
                "$ref": "#/$defs/StoredQueryStep"
              }
            ]
          }
        }
      },
      "required": [
        "bound",
        "format",
        "from"
      ]
    },
    "StoredQueryBody": {
      "type": "object",
      "properties": {
        "joins": {
          "type": "array",
          "items": {
            "anyOf": [
              {
                "$ref": "#/$defs/QueryJoin"
              },
              {
                "$ref": "#/$defs/StoredQueryStep"
              }
            ]
          }
        },
        "from": {
          "$ref": "#/$defs/QueryTable"
        },
        "unwind": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryUnwind"
          }
        },
        "compute": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryCompute"
          }
        },
        "where": {
          "$ref": "#/$defs/QueryFilter"
        },
        "group": {
          "$ref": "#/$defs/QueryGroup"
        },
        "windows": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QueryWindow"
          }
        },
        "select": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/QuerySelect"
          }
        },
        "distinct": {
          "type": "boolean",
          "description": "With true, the query gives one row for equal rows of its result."
        }
      },
      "required": [
        "from"
      ]
    },
    "StoredQueryStep": {
      "type": "object",
      "properties": {
        "to": {
          "enum": [
            "left",
            "right"
          ],
          "description": "The side of the link that the step goes to."
        },
        "of": {
          "type": "string",
          "description": "The short name of a table before this step."
        },
        "via": {
          "type": "string",
          "description": "The name that the table of `of` gives to the other side of the link. In the stored form, the id of the link."
        },
        "as": {
          "type": "string",
          "description": "The short name of the table that the step adds."
        },
        "pairs": {
          "type": "string",
          "description": "The short name of the join table of a link from many rows to many rows. With it, the query reads the data of the link."
        },
        "kind": {
          "enum": [
            "full",
            "inner",
            "left",
            "right"
          ],
          "description": "The default is `inner`."
        }
      },
      "required": [
        "to",
        "of",
        "via",
        "as"
      ]
    },
    "TextPlace": {
      "type": "object",
      "properties": {
        "start": {
          "type": "number"
        },
        "end": {
          "type": "number"
        },
        "line": {
          "type": "number"
        },
        "column": {
          "type": "number"
        }
      },
      "required": [
        "start",
        "end",
        "line",
        "column"
      ]
    }
  },
  "procedures": [
    {
      "name": "applyLivePatch",
      "path": [
        "coeval",
        "query",
        "applyLivePatch"
      ],
      "description": "This function applies a patch to a list of shown rows, and gives the new list. A page or a table that keeps the rows of a live query uses it.",
      "params": [
        "rows",
        "arg1"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rows": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/LiveRow"
            }
          },
          "arg1": {
            "$ref": "#/$defs/LivePatch"
          }
        },
        "required": [
          "rows",
          "arg1"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/LiveRow"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "bindProgram",
      "path": [
        "coeval",
        "query",
        "bindProgram"
      ],
      "description": "This function gives a formula in its stored form: each name of a column becomes the id of the column. The program is data. A node `{ \"tag\": \"ref\", \"path\": [name] }` reads a column of the table of the formula.",
      "params": [
        "program",
        "table",
        "catalog"
      ],
      "input": {
        "type": "object",
        "properties": {
          "program": {
            "description": "The program with the current names."
          },
          "table": {
            "type": "string",
            "description": "The id of the table of the formula."
          },
          "catalog": {
            "$ref": "#/$defs/QueryCatalog",
            "description": "The catalog of the store."
          }
        },
        "required": [
          "program",
          "table",
          "catalog"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RespelledProgram"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "bindQuery",
      "path": [
        "coeval",
        "query",
        "bindQuery"
      ],
      "description": "This function gives the stored form of a query: each name of a table, a column and a link becomes the id of its record. It also checks the form of the document. Keep the result in a store, because a rename does not change it.",
      "params": [
        "value",
        "catalog"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {
            "description": "A `NamedQuery`. A `QueryDocument` is one also."
          },
          "catalog": {
            "$ref": "#/$defs/QueryCatalog",
            "description": "The catalog of the store, with the current names."
          }
        },
        "required": [
          "value",
          "catalog"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RespelledQuery_StoredQuery"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "checkCypher",
      "path": [
        "coeval",
        "query",
        "checkCypher"
      ],
      "description": "This function reads a Cypher text and checks its names against a catalog: each table, link, column and label. A problem has its place in the text. A name that does not exist gets the near names in its problem. The result has the plain joins of the query. `checkQuery` with the tables of `tablesOfCatalog` then checks the types.",
      "params": [
        "text",
        "catalog"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string",
            "description": "The Cypher text."
          },
          "catalog": {
            "$ref": "#/$defs/QueryCatalog",
            "description": "The catalog of the store, with the current names."
          }
        },
        "required": [
          "text",
          "catalog"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/CheckedCypher"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "crossingsOf",
      "path": [
        "coeval",
        "query",
        "crossingsOf"
      ],
      "description": "This function gives the keys that a patch brings into the shown rows, and the keys that leave them. A row that only moves or changes is in none of the two.",
      "params": [
        "arg0"
      ],
      "input": {
        "type": "object",
        "properties": {
          "arg0": {
            "$ref": "#/$defs/LivePatch"
          }
        },
        "required": [
          "arg0"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "entered": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "left": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "entered",
          "left"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "expandQuery",
      "path": [
        "coeval",
        "query",
        "expandQuery"
      ],
      "description": "This function gives a query with plain joins only, for the checks, the evaluator, the text forms and the SQL compiler. A `NamedQuery` gives a document with names. A `StoredQuery` gives a document with ids, and `tablesOfCatalog` gives the tables of the two.",
      "params": [
        "value",
        "catalog"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {
            "description": "A `NamedQuery` or a `StoredQuery`."
          },
          "catalog": {
            "$ref": "#/$defs/QueryCatalog",
            "description": "The catalog of the store."
          }
        },
        "required": [
          "value",
          "catalog"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ParsedQuery"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "explainSqlite",
      "path": [
        "coeval",
        "query",
        "explainSqlite"
      ],
      "description": "This function gives the plan of a query in plain words, from the rows that SQLite gives for `sqlitePlanText`. `names` is the name map of the compile, and `facts` has the indexes and the counts of the host.",
      "params": [
        "sql",
        "plan",
        "names",
        "facts"
      ],
      "input": {
        "type": "object",
        "properties": {
          "sql": {
            "$ref": "#/$defs/SqliteQuery"
          },
          "plan": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/SqlitePlanRow"
            }
          },
          "names": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "string"
                },
                {
                  "$ref": "#/$defs/SqliteTableNames"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            "x-procedures-codec": "map"
          },
          "facts": {
            "$ref": "#/$defs/SqlitePlanFacts"
          }
        },
        "required": [
          "sql",
          "plan",
          "names"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/SqliteExplanation"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "incrementalFit",
      "path": [
        "coeval",
        "query",
        "incrementalFit"
      ],
      "description": "This function tells if a query fits the plan. Such a query has a `group`. It reads only tables of the store, and it has only inner and left joins. A query that does not fit gives its first part that does not fit. The caller then evaluates it in full.",
      "params": [
        "query"
      ],
      "input": {
        "type": "object",
        "properties": {
          "query": {
            "$ref": "#/$defs/QueryDocument"
          }
        },
        "required": [
          "query"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/IncrementalFit"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "isCellOf",
      "path": [
        "coeval",
        "query",
        "isCellOf"
      ],
      "description": "This function tells if a value is a cell of a type.",
      "params": [
        "type",
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "type": {
            "enum": [
              "date",
              "link",
              "number",
              "ref",
              "text",
              "yes-no"
            ]
          },
          "value": {}
        },
        "required": [
          "type",
          "value"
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
      "name": "joinOfLink",
      "path": [
        "coeval",
        "query",
        "joinOfLink"
      ],
      "description": "This function gives the join that follows a link. The linked table gets the short name `as`. The default kind is `inner`, as in each join.",
      "params": [
        "link",
        "as",
        "kind"
      ],
      "input": {
        "type": "object",
        "properties": {
          "link": {
            "$ref": "#/$defs/QueryLink"
          },
          "as": {
            "type": "string"
          },
          "kind": {
            "enum": [
              "full",
              "inner",
              "left",
              "right"
            ]
          }
        },
        "required": [
          "link",
          "as"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/QueryJoin"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "linksOfQuery",
      "path": [
        "coeval",
        "query",
        "linksOfQuery"
      ],
      "description": "This function gives the links of the tables of a query, in the order of `from` and `joins`. A form offers the columns of each linked table with it. A `ref` field with no `table`, or with a table that `tables` does not have, gives no link.",
      "params": [
        "query",
        "tables"
      ],
      "input": {
        "type": "object",
        "properties": {
          "query": {
            "$ref": "#/$defs/QueryDocument"
          },
          "tables": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "string"
                },
                {
                  "type": "array",
                  "items": {
                    "$ref": "#/$defs/QueryField"
                  }
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            "x-procedures-codec": "map"
          }
        },
        "required": [
          "query",
          "tables"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/QueryLink"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "nameProgram",
      "path": [
        "coeval",
        "query",
        "nameProgram"
      ],
      "description": "This function gives a stored formula with the current names. It is the inverse of `bindProgram`.",
      "params": [
        "program",
        "table",
        "catalog"
      ],
      "input": {
        "type": "object",
        "properties": {
          "program": {
            "description": "The program with ids."
          },
          "table": {
            "type": "string",
            "description": "The id of the table of the formula."
          },
          "catalog": {
            "$ref": "#/$defs/QueryCatalog",
            "description": "The catalog of the store."
          }
        },
        "required": [
          "program",
          "table",
          "catalog"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RespelledProgram"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "nameQuery",
      "path": [
        "coeval",
        "query",
        "nameQuery"
      ],
      "description": "This function gives a stored query with the current names. It is the inverse of `bindQuery`. A record that the catalog does not have is a problem, and so is a name that a query cannot write.",
      "params": [
        "value",
        "catalog"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {
            "description": "A `StoredQuery`."
          },
          "catalog": {
            "$ref": "#/$defs/QueryCatalog",
            "description": "The catalog of the store, with the current names."
          }
        },
        "required": [
          "value",
          "catalog"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RespelledQuery_NamedQuery"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "nearNames",
      "path": [
        "coeval",
        "query",
        "nearNames"
      ],
      "description": "This function gives the names of `known` that are near `name`, the nearest first. A name is near when one edit changes it into `name`. A name of more than four characters can also have two edits. Small and capital letters are equal here.",
      "params": [
        "name",
        "known"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "known": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "name",
          "known"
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
      "name": "parseCypher",
      "path": [
        "coeval",
        "query",
        "parseCypher"
      ],
      "description": "This function reads a Cypher text and gives its query, or the problems with their places. It knows no table and starts no query. `checkCypher` also checks the names against a catalog.",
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
        "$ref": "#/$defs/ParsedCypher"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseNamedQuery",
      "path": [
        "coeval",
        "query",
        "parseNamedQuery"
      ],
      "description": "This function reads a `NamedQuery` and checks its form only. A text form with steps along links uses it.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {}
        },
        "required": [
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RespelledQuery_NamedQuery"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parsePipeline",
      "path": [
        "coeval",
        "query",
        "parsePipeline"
      ],
      "description": "This function reads a pipeline text and gives its `query/1` document, or the problems with their places. It starts no query.",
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
        "$ref": "#/$defs/ParsedQueryText"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseQuery",
      "path": [
        "coeval",
        "query",
        "parseQuery"
      ],
      "description": "This function reads a document and checks its form. It needs no table, so a caller learns from it which tables to read.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {}
        },
        "required": [
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ParsedQuery"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseSql",
      "path": [
        "coeval",
        "query",
        "parseSql"
      ],
      "description": "This function reads a SQL text and gives its `query/1` document, or the problems with their places. It starts no query.",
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
        "$ref": "#/$defs/ParsedQueryText"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "printCypher",
      "path": [
        "coeval",
        "query",
        "printCypher"
      ],
      "description": "This function gives the Cypher text of a query. The query must be good: `parseNamedQuery`, `parseCypher` or `nameQuery` gives such a query.",
      "params": [
        "query"
      ],
      "input": {
        "type": "object",
        "properties": {
          "query": {
            "$ref": "#/$defs/NamedQuery"
          }
        },
        "required": [
          "query"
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
      "name": "printPipeline",
      "path": [
        "coeval",
        "query",
        "printPipeline"
      ],
      "description": "This function gives the pipeline text of a document. The document must be good: `checkQuery` gives such a document.",
      "params": [
        "query"
      ],
      "input": {
        "type": "object",
        "properties": {
          "query": {
            "$ref": "#/$defs/QueryDocument"
          }
        },
        "required": [
          "query"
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
      "name": "printSql",
      "path": [
        "coeval",
        "query",
        "printSql"
      ],
      "description": "This function gives the SQL text of a document. The document must be good: `checkQuery` or `parseQuery` gives such a document.",
      "params": [
        "query"
      ],
      "input": {
        "type": "object",
        "properties": {
          "query": {
            "$ref": "#/$defs/QueryDocument"
          }
        },
        "required": [
          "query"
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
      "name": "problemsInText",
      "path": [
        "coeval",
        "query",
        "problemsInText"
      ],
      "description": "This function gives the problems of a document as problems of its text. A problem of a part with no place gets the place of the part around it.",
      "params": [
        "places",
        "problems"
      ],
      "input": {
        "type": "object",
        "properties": {
          "places": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "string"
                },
                {
                  "$ref": "#/$defs/TextPlace"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            "x-procedures-codec": "map"
          },
          "problems": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/QueryProblem"
            }
          }
        },
        "required": [
          "places",
          "problems"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/QueryTextProblem"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readSqliteRows",
      "path": [
        "coeval",
        "query",
        "readSqliteRows"
      ],
      "description": "This function gives the rows of the evaluator from the rows of SQLite. Each row of SQLite is the list of its cells, in the order of `columns`.",
      "params": [
        "columns",
        "rows"
      ],
      "input": {
        "type": "object",
        "properties": {
          "columns": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/QueryColumn"
            }
          },
          "rows": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {}
            }
          }
        },
        "required": [
          "columns",
          "rows"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "anyOf": [
              {
                "type": "boolean"
              },
              {
                "type": "null"
              },
              {
                "type": "string"
              },
              {
                "type": "number"
              }
            ]
          }
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readsOfProgram",
      "path": [
        "coeval",
        "query",
        "readsOfProgram"
      ],
      "description": "This function gives each column that a stored formula reads, in the order of the document. A literal is data, and it has no read, also when it has the form of a node. The function uses a stack, not recursion. Thus a program of each depth has an answer.",
      "params": [
        "program"
      ],
      "input": {
        "type": "object",
        "properties": {
          "program": {
            "description": "The program with ids. `bindProgram` gives it."
          }
        },
        "required": [
          "program"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/QueryRead"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readsOfQuery",
      "path": [
        "coeval",
        "query",
        "readsOfQuery"
      ],
      "description": "This function gives each table, link and column that a stored query reads, in the order of the parts of a query. The queries of `sets` come last.",
      "params": [
        "query"
      ],
      "input": {
        "type": "object",
        "properties": {
          "query": {
            "description": "A `StoredQuery` as data. `bindQuery` gives it."
          }
        },
        "required": [
          "query"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/QueryRead"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "rowChangesOf",
      "path": [
        "coeval",
        "query",
        "rowChangesOf"
      ],
      "description": "This function gives the changes from the kept rows of a table to its current rows. They are the new rows, the changed rows and the removed rows. A row with equal values is not a change. For two rows with one id, the last one applies.",
      "params": [
        "before",
        "after"
      ],
      "input": {
        "type": "object",
        "properties": {
          "before": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "string"
                },
                {
                  "$ref": "#/$defs/QueryRow"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            "x-procedures-codec": "map"
          },
          "after": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/QueryRow"
            }
          }
        },
        "required": [
          "before",
          "after"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/IncrementalRowChange"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "sqliteCellOf",
      "path": [
        "coeval",
        "query",
        "sqliteCellOf"
      ],
      "description": "This function gives the stored cell of a value of a column. A yes-no value is `1` or `0`. No value, or a value of a wrong type, is `null`.",
      "params": [
        "type",
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "type": {
            "enum": [
              "date",
              "link",
              "number",
              "ref",
              "text",
              "yes-no"
            ]
          },
          "value": {}
        },
        "required": [
          "type",
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "type": "string"
          },
          {
            "type": "number"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "sqliteIndexName",
      "path": [
        "coeval",
        "query",
        "sqliteIndexName"
      ],
      "description": "This function gives the name of an index in SQLite. A rename of a table or a field does not change it, because it comes from the stored names.",
      "params": [
        "index",
        "names"
      ],
      "input": {
        "type": "object",
        "properties": {
          "index": {
            "$ref": "#/$defs/QueryIndex"
          },
          "names": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "string"
                },
                {
                  "$ref": "#/$defs/SqliteTableNames"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            "x-procedures-codec": "map"
          }
        },
        "required": [
          "index",
          "names"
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
      "name": "sqliteIndexText",
      "path": [
        "coeval",
        "query",
        "sqliteIndexText"
      ],
      "description": "This function gives the SQL that makes an index. The SQL does nothing when the index exists.",
      "params": [
        "index",
        "names"
      ],
      "input": {
        "type": "object",
        "properties": {
          "index": {
            "$ref": "#/$defs/QueryIndex"
          },
          "names": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "string"
                },
                {
                  "$ref": "#/$defs/SqliteTableNames"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            "x-procedures-codec": "map"
          }
        },
        "required": [
          "index",
          "names"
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
      "name": "sqliteListOf",
      "path": [
        "coeval",
        "query",
        "sqliteListOf"
      ],
      "description": "This function gives the stored cell of a list: its JSON text. A value that is not a list is `null`.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {}
        },
        "required": [
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "type": "string"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "sqlitePlanText",
      "path": [
        "coeval",
        "query",
        "sqlitePlanText"
      ],
      "description": "This function gives the SQL that asks SQLite for the plan of a query. Its parameters are those of the query.",
      "params": [
        "sql"
      ],
      "input": {
        "type": "object",
        "properties": {
          "sql": {
            "$ref": "#/$defs/SqliteQuery"
          }
        },
        "required": [
          "sql"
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
      "name": "sqliteStopOf",
      "path": [
        "coeval",
        "query",
        "sqliteStopOf"
      ],
      "description": "This function gives the limit that an error of SQLite tells about. A recursive part with too many rows gives `rows`. Each other error gives undefined. The text of `compileSqlite` makes the error `integer overflow` for this limit only, because its other arithmetic is on `REAL` values.",
      "params": [
        "error"
      ],
      "input": {
        "type": "object",
        "properties": {
          "error": {}
        },
        "required": [
          "error"
        ],
        "additionalProperties": false
      },
      "output": {
        "enum": [
          "rows",
          "steps",
          "time",
          null
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "tablesOfCatalog",
      "path": [
        "coeval",
        "query",
        "tablesOfCatalog"
      ],
      "description": "This function gives the fields of each live table of a catalog, for the checks of an expanded query. The fields have the order of the catalog. A `ref` field names the table that it points to.",
      "params": [
        "catalog",
        "spelling"
      ],
      "input": {
        "type": "object",
        "properties": {
          "catalog": {
            "$ref": "#/$defs/QueryCatalog",
            "description": "The catalog of the store."
          },
          "spelling": {
            "$ref": "#/$defs/QuerySpelling",
            "description": "`names` for a query with names, and `ids` for a stored query."
          }
        },
        "required": [
          "catalog",
          "spelling"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "prefixItems": [
            {
              "type": "string"
            },
            {
              "type": "array",
              "items": {
                "$ref": "#/$defs/QueryField"
              }
            }
          ],
          "minItems": 2,
          "maxItems": 2
        },
        "x-procedures-codec": "map"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "tablesOfQuery",
      "path": [
        "coeval",
        "query",
        "tablesOfQuery"
      ],
      "description": "This function gives the ids of the tables of the store that a good document names, each one time. The names of its parts are not in it.",
      "params": [
        "query"
      ],
      "input": {
        "type": "object",
        "properties": {
          "query": {
            "$ref": "#/$defs/QueryDocument"
          }
        },
        "required": [
          "query"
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
      "name": "checkQuery",
      "reason": "function-parameter",
      "detail": "filters.compileSelector: (selector: QueryFilter, policy: FilterPolicy) => (item: unknown) => boolean"
    },
    {
      "name": "compileSqlite",
      "reason": "function-parameter",
      "detail": "filters.compileSelector: (selector: QueryFilter, policy: FilterPolicy) => (item: unknown) => boolean"
    },
    {
      "name": "evaluateQuery",
      "reason": "function-parameter",
      "detail": "filters.compileSelector: (selector: QueryFilter, policy: FilterPolicy) => (item: unknown) => boolean"
    },
    {
      "name": "liveQuery",
      "reason": "function-parameter",
      "detail": "filters.compileSelector: (selector: QueryFilter, policy: FilterPolicy) => (item: unknown) => boolean"
    },
    {
      "name": "startIncremental",
      "reason": "function-parameter",
      "detail": "filters.compileSelector: (selector: QueryFilter, policy: FilterPolicy) => (item: unknown) => boolean"
    }
  ],
  "others": {
    "classes": [
      "LiveQuery"
    ],
    "values": 34,
    "types": 93
  }
};
