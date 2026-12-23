// The manifest of @mark1russell7/vex 0.20.5, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/vex",
  "version": "0.20.5",
  "entry": "./query",
  "namespace": [
    "vex",
    "query"
  ],
  "$defs": {
    "Axis": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "all"
            }
          },
          "required": [
            "t"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "ancestors"
            }
          },
          "required": [
            "t"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "children"
            }
          },
          "required": [
            "t"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "descendants"
            }
          },
          "required": [
            "t"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "list"
            },
            "list": {
              "$ref": "#/$defs/Expr"
            }
          },
          "required": [
            "t",
            "list"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "neighbors"
            },
            "n": {
              "enum": [
                4,
                8
              ]
            }
          },
          "required": [
            "t",
            "n"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "other"
            }
          },
          "required": [
            "t"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "others"
            }
          },
          "required": [
            "t"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "predecessors"
            }
          },
          "required": [
            "t"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "reachable"
            }
          },
          "required": [
            "t"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "reverse"
            },
            "axis": {
              "$ref": "#/$defs/Axis"
            }
          },
          "required": [
            "t",
            "axis"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "siblings"
            }
          },
          "required": [
            "t"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "successors"
            }
          },
          "required": [
            "t"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "table"
            },
            "name": {
              "type": "string"
            }
          },
          "required": [
            "t",
            "name"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "where"
            },
            "axis": {
              "$ref": "#/$defs/Axis"
            },
            "test": {
              "$ref": "#/$defs/Expr"
            }
          },
          "required": [
            "t",
            "axis",
            "test"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "window"
            },
            "from": {
              "type": "number"
            },
            "to": {
              "type": "number"
            }
          },
          "required": [
            "t",
            "from",
            "to"
          ]
        }
      ]
    },
    "CatalogOptions": {
      "type": "object",
      "properties": {
        "maxFacet": {
          "type": "number",
          "description": "The largest count of different values of a facet. The default is 12."
        },
        "skip": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The fields that the catalog leaves out. The default is `[\"id\"]`."
        }
      }
    },
    "CompileOptions": {
      "type": "object",
      "properties": {
        "searchField": {
          "type": "string",
          "description": "The field of the search words. The default is `search`."
        }
      }
    },
    "DataLimit": {
      "type": "object",
      "properties": {
        "axis": {
          "$ref": "#/$defs/Axis"
        }
      },
      "required": [
        "axis"
      ]
    },
    "Expr": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "tag": {
              "const": "app"
            },
            "op": {
              "type": "string"
            },
            "args": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Expr"
              }
            }
          },
          "required": [
            "tag",
            "op",
            "args"
          ]
        },
        {
          "type": "object",
          "properties": {
            "tag": {
              "const": "call"
            },
            "fn": {
              "type": "string"
            },
            "args": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Expr"
              }
            }
          },
          "required": [
            "tag",
            "fn",
            "args"
          ]
        },
        {
          "type": "object",
          "properties": {
            "tag": {
              "const": "each"
            },
            "axis": {
              "$ref": "#/$defs/Axis"
            },
            "body": {
              "$ref": "#/$defs/Expr"
            },
            "at": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Move"
              }
            },
            "as": {
              "anyOf": [
                {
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
                {
                  "type": "array",
                  "prefixItems": [
                    {
                      "type": "string"
                    }
                  ],
                  "minItems": 1,
                  "maxItems": 1
                }
              ]
            }
          },
          "required": [
            "tag",
            "axis",
            "body"
          ]
        },
        {
          "type": "object",
          "properties": {
            "tag": {
              "const": "ext"
            },
            "kind": {
              "type": "string"
            },
            "data": {}
          },
          "required": [
            "tag",
            "kind"
          ]
        },
        {
          "type": "object",
          "properties": {
            "tag": {
              "const": "fix"
            },
            "name": {
              "type": "string"
            },
            "join": {
              "$ref": "#/$defs/FixJoin"
            },
            "init": {
              "$ref": "#/$defs/Expr"
            },
            "step": {
              "$ref": "#/$defs/Expr"
            }
          },
          "required": [
            "tag",
            "name",
            "join",
            "init",
            "step"
          ]
        },
        {
          "type": "object",
          "properties": {
            "tag": {
              "const": "fn"
            },
            "params": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "body": {
              "$ref": "#/$defs/Expr"
            }
          },
          "required": [
            "tag",
            "params",
            "body"
          ]
        },
        {
          "type": "object",
          "properties": {
            "tag": {
              "const": "fold"
            },
            "axis": {
              "$ref": "#/$defs/Axis"
            },
            "init": {
              "type": "object",
              "properties": {},
              "additionalProperties": {
                "$ref": "#/$defs/Expr"
              }
            },
            "step": {
              "type": "object",
              "properties": {},
              "additionalProperties": {
                "$ref": "#/$defs/Expr"
              }
            },
            "result": {
              "$ref": "#/$defs/Expr"
            },
            "at": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Move"
              }
            },
            "as": {
              "anyOf": [
                {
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
                {
                  "type": "array",
                  "prefixItems": [
                    {
                      "type": "string"
                    }
                  ],
                  "minItems": 1,
                  "maxItems": 1
                }
              ]
            }
          },
          "required": [
            "tag",
            "axis",
            "init",
            "step",
            "result"
          ]
        },
        {
          "type": "object",
          "properties": {
            "tag": {
              "const": "iterate"
            },
            "limit": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "$ref": "#/$defs/DataLimit"
                }
              ]
            },
            "init": {
              "type": "object",
              "properties": {},
              "additionalProperties": {
                "$ref": "#/$defs/Expr"
              }
            },
            "step": {
              "type": "object",
              "properties": {},
              "additionalProperties": {
                "$ref": "#/$defs/Expr"
              }
            },
            "until": {
              "$ref": "#/$defs/Expr"
            },
            "result": {
              "$ref": "#/$defs/Expr"
            }
          },
          "required": [
            "tag",
            "limit",
            "init",
            "step",
            "result"
          ]
        },
        {
          "type": "object",
          "properties": {
            "tag": {
              "const": "last"
            },
            "name": {
              "type": "string"
            }
          },
          "required": [
            "tag",
            "name"
          ]
        },
        {
          "type": "object",
          "properties": {
            "tag": {
              "const": "let"
            },
            "bind": {
              "type": "object",
              "properties": {},
              "additionalProperties": {
                "$ref": "#/$defs/Expr"
              }
            },
            "body": {
              "$ref": "#/$defs/Expr"
            }
          },
          "required": [
            "tag",
            "bind",
            "body"
          ]
        },
        {
          "type": "object",
          "properties": {
            "tag": {
              "const": "lit"
            },
            "value": {}
          },
          "required": [
            "tag"
          ]
        },
        {
          "type": "object",
          "properties": {
            "tag": {
              "const": "rec"
            },
            "fields": {
              "type": "object",
              "properties": {},
              "additionalProperties": {
                "$ref": "#/$defs/Expr"
              }
            }
          },
          "required": [
            "tag",
            "fields"
          ]
        },
        {
          "type": "object",
          "properties": {
            "tag": {
              "const": "ref"
            },
            "path": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "at": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Move"
              }
            }
          },
          "required": [
            "tag",
            "path"
          ]
        },
        {
          "type": "object",
          "properties": {
            "tag": {
              "const": "var"
            },
            "name": {
              "type": "string"
            }
          },
          "required": [
            "tag",
            "name"
          ]
        }
      ]
    },
    "FacetValue": {
      "type": "object",
      "properties": {
        "value": {
          "type": "string"
        },
        "count": {
          "type": "number"
        }
      },
      "required": [
        "value",
        "count"
      ]
    },
    "FieldInfo": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "type": {
          "$ref": "#/$defs/FieldType"
        },
        "count": {
          "type": "number",
          "description": "The count of the records with a value in the field."
        },
        "distinct": {
          "type": "number",
          "description": "The count of the different values."
        },
        "values": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/FacetValue"
          },
          "description": "The values of a facet, the most frequent first, then by value. A field that is not a facet has none."
        },
        "search": {
          "type": "boolean",
          "description": "True for a text field that is not a facet. The search reads it."
        },
        "min": {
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
          ],
          "description": "The smallest value of a number, a time or a date field. Times and dates compare as texts."
        },
        "max": {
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
          ],
          "description": "The largest value of a number, a time or a date field. Times and dates compare as texts."
        }
      },
      "required": [
        "name",
        "type",
        "count",
        "distinct",
        "search"
      ]
    },
    "FieldType": {
      "enum": [
        "boolean",
        "date",
        "number",
        "text",
        "time"
      ]
    },
    "FieldValue": {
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
    "FixJoin": {
      "enum": [
        "and",
        "max",
        "min",
        "or"
      ]
    },
    "Move": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "index"
            },
            "i": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "$ref": "#/$defs/Expr"
                }
              ]
            }
          },
          "required": [
            "t",
            "i"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "key"
            },
            "key": {
              "anyOf": [
                {
                  "type": "string"
                },
                {
                  "$ref": "#/$defs/Expr"
                }
              ]
            }
          },
          "required": [
            "t",
            "key"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "offset"
            },
            "d": {
              "type": "array",
              "items": {
                "type": "number"
              }
            }
          },
          "required": [
            "t",
            "d"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "origin"
            }
          },
          "required": [
            "t"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "other"
            }
          },
          "required": [
            "t"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "parent"
            }
          },
          "required": [
            "t"
          ]
        }
      ]
    },
    "QueryRecord": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        }
      },
      "required": [
        "id"
      ],
      "additionalProperties": {
        "$ref": "#/$defs/FieldValue"
      }
    },
    "RecordView": {
      "type": "object",
      "properties": {
        "text": {
          "type": "string",
          "description": "The search words. Each word must be in the search field of a record."
        },
        "where": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "description": "The facets: the values of each field. In one field, the values are alternatives. The fields must all agree."
        },
        "formula": {
          "$ref": "#/$defs/Expr",
          "description": "An advanced filter: a program that gives a boolean at each record."
        },
        "sort": {
          "$ref": "#/$defs/ViewSort",
          "description": "The order of the matches."
        },
        "group": {
          "type": "string",
          "description": "The field that groups the matches."
        },
        "show": {
          "enum": [
            "glow",
            "only"
          ],
          "description": "The way that a page shows the matches."
        },
        "box": {
          "type": "string",
          "description": "The id of the picked record."
        }
      }
    },
    "ViewLink": {
      "type": "object",
      "properties": {
        "view": {
          "$ref": "#/$defs/RecordView"
        },
        "rest": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "Each part `key=value` of the link that the view does not use, in its order. Thus a newer link keeps its keys in an older page."
        },
        "problems": {
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      },
      "required": [
        "view",
        "rest",
        "problems"
      ]
    },
    "ViewSort": {
      "type": "object",
      "properties": {
        "field": {
          "type": "string"
        },
        "dir": {
          "enum": [
            "asc",
            "desc"
          ]
        }
      },
      "required": [
        "field",
        "dir"
      ]
    }
  },
  "procedures": [
    {
      "name": "compileView",
      "path": [
        "vex",
        "query",
        "compileView"
      ],
      "description": "This function compiles a view to one program that gives true at each record that matches (QUERY.COMPILE). A view with no search word, no value of a facet and no formula gives null. - Each search word gives `contains(lower(search), word)` (QUERY.COMPILE.SEARCH). - One value of a facet gives `eq(field, value)`. Two or more give `includes(values, field)` (QUERY.COMPILE.FACET). - The formula comes with no change. The terms make one `and`.",
      "params": [
        "view",
        "catalog",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "view": {
            "$ref": "#/$defs/RecordView"
          },
          "catalog": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/FieldInfo"
            }
          },
          "options": {
            "$ref": "#/$defs/CompileOptions"
          }
        },
        "required": [
          "view",
          "catalog"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "$ref": "#/$defs/Expr"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "fieldCatalog",
      "path": [
        "vex",
        "query",
        "fieldCatalog"
      ],
      "description": "This function gives the catalog of the fields of the records, by the name of the field (QUERY.CATALOG). A field with no value in each record is not in it. A number that is not finite is no value. A name that a reference cannot read (`isFieldName`, REF.FORBIDDEN) is not in it, for example `__proto__`. The type of a field comes from the forms of its values (QUERY.CATALOG.TYPE). A text, a boolean or a date field with `maxFacet` or fewer different values is a facet (QUERY.CATALOG.FACET).",
      "params": [
        "records",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "records": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/QueryRecord"
            }
          },
          "options": {
            "$ref": "#/$defs/CatalogOptions"
          }
        },
        "required": [
          "records"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/FieldInfo"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "isActive",
      "path": [
        "vex",
        "query",
        "isActive"
      ],
      "description": "This function tells if a view has a search word, a value of a facet or a formula.",
      "params": [
        "view"
      ],
      "input": {
        "type": "object",
        "properties": {
          "view": {
            "$ref": "#/$defs/RecordView"
          }
        },
        "required": [
          "view"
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
      "name": "sameFilter",
      "path": [
        "vex",
        "query",
        "sameFilter"
      ],
      "description": "This function tells if two views have the same filter and order (QUERY.SAME). The search words must be the same. The values of each field must be the same, in any order. The formula and the sort must be the same. The group, the show and the box do not count. A view with no sort has the sort `defaultSort`.",
      "params": [
        "a",
        "b",
        "defaultSort"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/RecordView"
          },
          "b": {
            "$ref": "#/$defs/RecordView"
          },
          "defaultSort": {
            "$ref": "#/$defs/ViewSort"
          }
        },
        "required": [
          "a",
          "b"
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
      "name": "searchWords",
      "path": [
        "vex",
        "query",
        "searchWords"
      ],
      "description": "This function gives the words of a search text: in lower case, split at the white space, with no empty word and no repeat.",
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
      "name": "sortKey",
      "path": [
        "vex",
        "query",
        "sortKey"
      ],
      "description": "This function gives the key program of a sort: `epochMillis(field)` for a time or a date field, else the field (QUERY.SORT).",
      "params": [
        "sort",
        "catalog"
      ],
      "input": {
        "type": "object",
        "properties": {
          "sort": {
            "$ref": "#/$defs/ViewSort"
          },
          "catalog": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/FieldInfo"
            }
          }
        },
        "required": [
          "sort",
          "catalog"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Expr"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "viewFromQuery",
      "path": [
        "vex",
        "query",
        "viewFromQuery"
      ],
      "description": "This function reads a view from the query of a link, with or without `?` (QUERY.LINK.READ). A `#` ends the query. A key is a facet when it is in `facets`, or when it starts with `f.`. A part with another key goes into `rest`. An empty value of a facet is a value, as in `URLSearchParams`. A facet named `__proto__` is a field of `where`. A part with a bad value is a problem, and the view does not get it. `parse` reads the formula (QUERY.LINK.FORMULA).",
      "params": [
        "query",
        "facets",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "query": {
            "type": "string"
          },
          "facets": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "x-procedures-codec": "iterable"
          },
          "options": {
            "type": "object",
            "properties": {},
            "additionalProperties": false,
            "description": "The procedure does not take options.domains: it is not JSON."
          }
        },
        "required": [
          "query",
          "facets"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ViewLink"
      },
      "omitted": [
        "options.domains"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "viewToQuery",
      "path": [
        "vex",
        "query",
        "viewToQuery"
      ],
      "description": "This function gives the query of the link of a view, with no `?` (QUERY.LINK).",
      "params": [
        "view",
        "rest",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "view": {
            "$ref": "#/$defs/RecordView"
          },
          "rest": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "options": {
            "type": "object",
            "properties": {},
            "additionalProperties": false,
            "description": "The procedure does not take options.domains: it is not JSON."
          }
        },
        "required": [
          "view"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "string"
      },
      "omitted": [
        "options.domains"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "matchView",
      "reason": "overlay",
      "detail": "The hand-written procedure vex.query.matchView covers it: it names its domains."
    },
    {
      "name": "sortIds",
      "reason": "overlay",
      "detail": "The hand-written procedure vex.query.sortIds covers it: it names its domains."
    }
  ],
  "others": {
    "classes": [],
    "values": 3,
    "types": 13
  }
};
