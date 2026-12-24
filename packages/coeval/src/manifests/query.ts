// The manifest of @mark1russell7/coeval 0.39.9, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/coeval",
  "version": "0.39.9",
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
          "description": "One of `QUERY_COLUMN_TYPES`, or the type of a column that a query cannot read."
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
          "description": "One of `QUERY_COLUMN_TYPES`, or the type of a field that a query cannot read."
        },
        "table": {
          "type": "string",
          "description": "The id of the table whose rows a field of the type `ref` links to. A join of the field with the `_id` of that table follows the link."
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
          "type": "string"
        },
        "as": {
          "type": "string",
          "description": "The short name of the table in the query. The default is the id of the table."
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
          "type": "string"
        },
        "as": {
          "type": "string",
          "description": "The short name of the table in the query. The default is the id of the table."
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
      "description": "This function gives the ids of the tables that a document names, each one time.",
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
    }
  ],
  "others": {
    "classes": [],
    "values": 22,
    "types": 65
  }
};
