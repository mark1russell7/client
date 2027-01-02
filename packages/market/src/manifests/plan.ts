// The manifest of @mark1russell7/market 0.12.9, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/market",
  "version": "0.12.9",
  "entry": "./plan",
  "namespace": [
    "market",
    "plan"
  ],
  "$defs": {
    "BuyBreak": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The constraint: `price:<slot>`, `measure:<name>`, `limit:<name>` or `rule:<name>`."
        },
        "count": {
          "type": "number"
        },
        "why": {
          "type": "string"
        }
      },
      "required": [
        "name",
        "count",
        "why"
      ]
    },
    "BuyCandidate": {
      "type": "object",
      "properties": {
        "product": {
          "type": "string"
        },
        "price": {
          "type": "number",
          "description": "The cost of one unit with its shipping, in the currency of the order."
        },
        "max": {
          "type": "number"
        },
        "quote": {
          "type": "string",
          "description": "The `id` of the offer of the price."
        }
      },
      "required": [
        "product",
        "price",
        "max",
        "quote"
      ]
    },
    "BuyCandidates": {
      "type": "object",
      "properties": {
        "currency": {
          "type": "string"
        },
        "candidates": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/BuyCandidate"
          }
        },
        "unpriced": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "product": {
                "type": "string"
              },
              "why": {
                "type": "string"
              }
            },
            "required": [
              "product",
              "why"
            ]
          }
        }
      },
      "required": [
        "currency",
        "candidates",
        "unpriced"
      ]
    },
    "BuyChoice": {
      "type": "object",
      "properties": {
        "config": {
          "type": "string"
        },
        "price": {
          "$ref": "#/$defs/Quantity",
          "description": "The sum of the cost of each item. Each item is one order, with its own shipping."
        },
        "values": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          }
        },
        "items": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/BuyItem"
          }
        }
      },
      "required": [
        "config",
        "price",
        "values",
        "items"
      ]
    },
    "BuyItem": {
      "type": "object",
      "properties": {
        "slot": {
          "type": "string"
        },
        "part": {
          "type": "string"
        },
        "count": {
          "type": "number"
        },
        "offerId": {
          "type": "string"
        },
        "cost": {
          "$ref": "#/$defs/Quantity"
        }
      },
      "required": [
        "slot",
        "part",
        "count",
        "offerId",
        "cost"
      ]
    },
    "BuyKit": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The key of the kit. It is not the key of a product of the candidates."
        },
        "parts": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          },
          "description": "The count of units of each product in one kit, each a whole number of 1 or more."
        },
        "max": {
          "type": "number",
          "description": "The largest count of kits to buy. The default is the most kits that the max of each part permits."
        }
      },
      "required": [
        "id",
        "parts"
      ]
    },
    "BuyNeed": {
      "type": "object",
      "properties": {
        "format": {
          "const": "buy-need/1"
        },
        "id": {
          "type": "string"
        },
        "currency": {
          "type": "string",
          "description": "The currency of the prices, a unit of money of `@mark1russell7/quantity`, for example `USD`."
        },
        "conditions": {
          "type": "array",
          "items": {
            "enum": [
              "for-parts",
              "new",
              "open-box",
              "refurbished",
              "unknown",
              "used"
            ]
          },
          "description": "The conditions that the buyer accepts. The default is `new` only."
        },
        "inputs": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/Fact"
          },
          "description": "The inputs that the programs read at the key `need`, for example the load in watts."
        },
        "slots": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/NeedSlot"
          }
        },
        "measures": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/NeedMeasure"
          }
        },
        "rules": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/NeedRule"
          }
        }
      },
      "required": [
        "format",
        "id",
        "currency",
        "slots"
      ]
    },
    "BuyOrder": {
      "type": "object",
      "properties": {
        "budget": {
          "type": "number"
        },
        "spent": {
          "type": "number"
        },
        "buys": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/OrderBuy"
          }
        },
        "units": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          },
          "description": "The units of each product after the order, with the units of `start` and the units of each kit."
        },
        "kits": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          },
          "description": "The count of each kit that the order buys. Since 0.11.6."
        },
        "stages": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/OrderStageResult"
          }
        }
      },
      "required": [
        "budget",
        "spent",
        "buys",
        "units",
        "kits",
        "stages"
      ]
    },
    "BuyPlan": {
      "type": "object",
      "properties": {
        "format": {
          "const": "buy-plan/1"
        },
        "need": {
          "type": "string",
          "description": "The id of the need."
        },
        "currency": {
          "type": "string"
        },
        "method": {
          "enum": [
            "evolve",
            "grid",
            "none"
          ],
          "description": "`grid` evaluates each basket. `evolve` is a genetic search. `none` tells that a slot that must have a part has no part with an offer."
        },
        "seed": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The seed of a genetic search, or null."
        },
        "run": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "The id of the run of strategy-search, or null for `none`."
        },
        "objectives": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Objective"
          }
        },
        "counts": {
          "$ref": "#/$defs/SweepCounts"
        },
        "front": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/BuyChoice"
          },
          "description": "The baskets on the Pareto front, from the lowest price. Equal prices go in the order of the config id."
        },
        "breaks": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/BuyBreak"
          },
          "description": "The constraints that the evaluated baskets break, in the order of their names."
        },
        "unpriced": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/UnpricedPart"
          },
          "description": "The parts with no usable offer, in the order of the slots and of their parts."
        }
      },
      "required": [
        "format",
        "need",
        "currency",
        "method",
        "seed",
        "run",
        "objectives",
        "counts",
        "front",
        "breaks",
        "unpriced"
      ]
    },
    "CandidateOptions": {
      "type": "object",
      "properties": {
        "currency": {
          "type": "string",
          "description": "The currency of the prices, a unit of money of `@mark1russell7/quantity`, for example `USD`."
        },
        "conditions": {
          "type": "array",
          "items": {
            "enum": [
              "for-parts",
              "new",
              "open-box",
              "refurbished",
              "unknown",
              "used"
            ]
          },
          "description": "The conditions that the buyer accepts. The default is `new` only."
        }
      },
      "required": [
        "currency"
      ]
    },
    "Fact": {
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
    "Goal": {
      "enum": [
        "max",
        "min"
      ]
    },
    "GreedyStop": {
      "enum": [
        "budget",
        "no-gain",
        "units"
      ]
    },
    "NeedMeasure": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "program": {
          "description": "The program, as the JSON form of a Vex expression."
        },
        "goal": {
          "enum": [
            "max",
            "min"
          ]
        },
        "unit": {
          "type": "string",
          "description": "The unit of the values, as text for a reader."
        },
        "min": {
          "type": "number"
        },
        "max": {
          "type": "number"
        }
      },
      "required": [
        "name"
      ]
    },
    "NeedPart": {
      "type": "object",
      "properties": {
        "key": {
          "type": "string"
        },
        "want": {
          "$ref": "#/$defs/PartWant"
        },
        "facts": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/Fact"
          },
          "description": "The facts of the part that the programs read, for example its watts."
        }
      },
      "required": [
        "key",
        "want"
      ]
    },
    "NeedRule": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "program": {
          "description": "The program, as the JSON form of a Vex expression."
        }
      },
      "required": [
        "name"
      ]
    },
    "NeedSlot": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "parts": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/NeedPart"
          }
        },
        "count": {
          "$ref": "#/$defs/SlotCount"
        }
      },
      "required": [
        "name",
        "parts"
      ]
    },
    "Objective": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "goal": {
          "$ref": "#/$defs/Goal"
        },
        "unit": {
          "type": "string",
          "description": "The unit of the values, as text for a reader. The search does not read it."
        }
      },
      "required": [
        "name",
        "goal"
      ]
    },
    "Observation": {
      "type": "object",
      "properties": {
        "offer": {
          "$ref": "#/$defs/Offer"
        },
        "reading": {
          "$ref": "#/$defs/PriceReading"
        }
      },
      "required": [
        "offer",
        "reading"
      ]
    },
    "Offer": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "source": {
          "type": "string"
        },
        "sourceId": {
          "type": "string"
        },
        "productId": {
          "type": "string"
        },
        "title": {
          "type": "string"
        },
        "url": {
          "type": "string"
        },
        "seller": {
          "$ref": "#/$defs/Seller"
        },
        "locationId": {
          "type": "string",
          "description": "The id of the store of the seller that has the offer, for a pickup or for a purchase in the store."
        },
        "condition": {
          "enum": [
            "for-parts",
            "new",
            "open-box",
            "refurbished",
            "unknown",
            "used"
          ]
        },
        "grade": {
          "type": "string"
        },
        "format": {
          "enum": [
            "auction",
            "fixed-price"
          ]
        },
        "endsAt": {
          "type": "string"
        },
        "gtins": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "partNumbers": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PartNumber"
          }
        },
        "specs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Spec"
          }
        }
      },
      "required": [
        "id",
        "source",
        "sourceId",
        "title",
        "seller",
        "condition",
        "format",
        "gtins",
        "partNumbers",
        "specs"
      ]
    },
    "OrderBuy": {
      "type": "object",
      "properties": {
        "stage": {
          "type": "string"
        },
        "product": {
          "type": "string"
        },
        "quote": {
          "type": "string"
        },
        "cost": {
          "type": "number"
        },
        "gain": {
          "type": "array",
          "items": {
            "type": "number"
          }
        },
        "kit": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          },
          "description": "The units of each product of a kit. A purchase of one unit of a product has no field `kit`. Since 0.11.6."
        }
      },
      "required": [
        "stage",
        "product",
        "quote",
        "cost",
        "gain"
      ]
    },
    "OrderOptions": {
      "type": "object",
      "properties": {
        "budget": {
          "type": "number",
          "description": "The money of the order, in the currency of the candidates."
        },
        "stages": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/OrderStage"
          },
          "description": "The stages, in order. Each stage starts from the units of the stage before it, with the money that is left."
        },
        "goal": {
          "enum": [
            "max",
            "min"
          ],
          "description": "The goal of each number of a value. Use `min` for a shortfall. The default is `max`."
        },
        "start": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          },
          "description": "The units that the buyer has before the order. Their cost is not in the budget."
        },
        "lazy": {
          "type": "boolean",
          "description": "With `false`, each step evaluates each product again. Use it when two products give more together than apart."
        },
        "kits": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/BuyKit"
          },
          "description": "The kits: sets of units that one step buys together. Use a kit when no unit of its parts has a gain alone. An example is a dry food and the fuel to cook it. The default is none. Since 0.11.6."
        }
      },
      "required": [
        "budget",
        "stages"
      ]
    },
    "OrderStage": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "value": {
          "type": "object",
          "description": "The value of the units of each product. It is a pure function. One call of a pure procedure, as data, for the function (units: Readonly<Record<string, number>>) => readonly number[]. It reads each parameter as {\"$ref\": \"<name>\"}: units.",
          "required": [
            "$proc"
          ],
          "properties": {
            "$proc": {
              "type": "array",
              "items": {
                "type": "string"
              },
              "minItems": 1
            },
            "input": {},
            "$when": {
              "const": "$never"
            }
          },
          "x-procedures-program": {
            "params": [
              "units"
            ],
            "inputs": [
              {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "type": "number"
                }
              }
            ],
            "output": {
              "type": "array",
              "items": {
                "type": "number"
              }
            }
          }
        }
      },
      "required": [
        "name",
        "value"
      ]
    },
    "OrderStageResult": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "method": {
          "enum": [
            "greedy",
            "single"
          ]
        },
        "before": {
          "type": "array",
          "items": {
            "type": "number"
          }
        },
        "after": {
          "type": "array",
          "items": {
            "type": "number"
          }
        },
        "spent": {
          "type": "number"
        },
        "stop": {
          "$ref": "#/$defs/GreedyStop"
        },
        "evaluations": {
          "type": "number"
        }
      },
      "required": [
        "name",
        "method",
        "before",
        "after",
        "spent",
        "stop",
        "evaluations"
      ]
    },
    "PartNumber": {
      "type": "object",
      "properties": {
        "brand": {
          "type": "string"
        },
        "partNumber": {
          "type": "string"
        }
      },
      "required": [
        "brand",
        "partNumber"
      ]
    },
    "PartWant": {
      "type": "object",
      "properties": {
        "brands": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names of the maker, as the sellers write the brand."
        },
        "partNumbers": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The part numbers of the maker. A part number of an offer matches when it starts with one of them, after the fold."
        }
      },
      "required": [
        "brands",
        "partNumbers"
      ]
    },
    "PlanOptions": {
      "type": "object",
      "properties": {
        "evaluations": {
          "type": "number",
          "description": "The largest count of evaluations. A space with no more baskets gets a grid of each basket. The default is `PLAN_EVALUATIONS`."
        },
        "seed": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "number"
            }
          ],
          "description": "The seed of a genetic search. The default is the id of the need."
        },
        "population": {
          "type": "number",
          "description": "The count of the baskets of a generation of a genetic search. The default is the default of strategy-search."
        }
      }
    },
    "PriceBreak": {
      "type": "object",
      "properties": {
        "quantity": {
          "type": "number"
        },
        "unitPrice": {
          "$ref": "#/$defs/Quantity"
        }
      },
      "required": [
        "quantity",
        "unitPrice"
      ]
    },
    "PriceReading": {
      "type": "object",
      "properties": {
        "offerId": {
          "type": "string"
        },
        "at": {
          "type": "string"
        },
        "price": {
          "$ref": "#/$defs/Quantity"
        },
        "listPrice": {
          "$ref": "#/$defs/Quantity"
        },
        "shipping": {
          "$ref": "#/$defs/Shipping"
        },
        "availability": {
          "enum": [
            "in-stock",
            "low-stock",
            "out-of-stock",
            "preorder",
            "unknown"
          ]
        },
        "available": {
          "type": "number"
        },
        "minimumQuantity": {
          "type": "number"
        },
        "priceBreaks": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PriceBreak"
          }
        },
        "amountPrice": {
          "$ref": "#/$defs/Quantity",
          "description": "The price for each unit of an amount of the item, for example `{ \"value\": 2.49, \"unit\": \"USD/lb\" }` for an item sold by weight. A buyer compares items of different sizes with it."
        },
        "estimate": {
          "const": true,
          "description": "True when the price is an estimate. For an item sold by weight, the final price depends on the weight."
        }
      },
      "required": [
        "offerId",
        "at",
        "price",
        "shipping",
        "availability"
      ]
    },
    "ProductWant": {
      "type": "object",
      "properties": {
        "product": {
          "type": "string"
        },
        "want": {
          "$ref": "#/$defs/PartWant"
        },
        "max": {
          "type": "number",
          "description": "The largest count of units to buy. The default is 1."
        }
      },
      "required": [
        "product",
        "want"
      ]
    },
    "Quantity": {
      "type": "object",
      "properties": {
        "value": {
          "type": "number"
        },
        "unit": {
          "type": "string"
        }
      },
      "required": [
        "value",
        "unit"
      ]
    },
    "Rating": {
      "type": "object",
      "properties": {
        "percent": {
          "type": "number"
        },
        "count": {
          "type": "number"
        }
      },
      "required": [
        "percent",
        "count"
      ]
    },
    "Seller": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "name": {
          "type": "string"
        },
        "rating": {
          "$ref": "#/$defs/Rating"
        }
      }
    },
    "Shipping": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "calculated"
            }
          },
          "required": [
            "kind"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "fixed"
            },
            "cost": {
              "$ref": "#/$defs/Quantity"
            }
          },
          "required": [
            "kind",
            "cost"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "free"
            }
          },
          "required": [
            "kind"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "unknown"
            }
          },
          "required": [
            "kind"
          ]
        }
      ]
    },
    "SlotCount": {
      "type": "object",
      "properties": {
        "min": {
          "type": "number"
        },
        "max": {
          "type": "number"
        }
      },
      "required": [
        "min",
        "max"
      ]
    },
    "Spec": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "value": {
          "type": "string"
        }
      },
      "required": [
        "name",
        "value"
      ]
    },
    "SweepCounts": {
      "type": "object",
      "properties": {
        "feasible": {
          "type": "number"
        },
        "breaks": {
          "type": "number"
        },
        "unread": {
          "type": "number"
        },
        "front": {
          "type": "number"
        }
      },
      "required": [
        "feasible",
        "breaks",
        "unread",
        "front"
      ]
    },
    "UnpricedPart": {
      "type": "object",
      "properties": {
        "slot": {
          "type": "string"
        },
        "part": {
          "type": "string"
        },
        "why": {
          "type": "string"
        }
      },
      "required": [
        "slot",
        "part",
        "why"
      ]
    }
  },
  "procedures": [
    {
      "name": "buyCandidates",
      "path": [
        "market",
        "plan",
        "buyCandidates"
      ],
      "description": "This function gives a candidate for each product with a usable offer. The price is the cost of one unit with its shipping, from the in-stock offer with the lowest cost, as in `planBuys`. Each unit is one order, so the price is an upper limit of the cost of more units.",
      "params": [
        "wants",
        "observations",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "wants": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ProductWant"
            },
            "description": "The products, in the order of the result"
          },
          "observations": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Observation"
            },
            "description": "The observations of the offers"
          },
          "options": {
            "$ref": "#/$defs/CandidateOptions",
            "description": "The currency and the conditions"
          }
        },
        "required": [
          "wants",
          "observations",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/BuyCandidates"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "needProblems",
      "path": [
        "market",
        "plan",
        "needProblems"
      ],
      "description": "This function gives the problems of a need. Two slots, parts, measures or rules with one name are a problem. A bad count is a problem. The slot name `need` and the measure name `price` are problems. A fact with the name of a field of a slot is a problem. A program that is not valid is a problem.",
      "params": [
        "need"
      ],
      "input": {
        "type": "object",
        "properties": {
          "need": {
            "$ref": "#/$defs/BuyNeed"
          }
        },
        "required": [
          "need"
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
      "name": "orderBuys",
      "path": [
        "market",
        "plan",
        "orderBuys"
      ],
      "description": "This function calculates a buy order with a budgeted greedy choice in each stage. Each step buys one unit of the product with the largest gain for each unit of money. The choice is `greedy` of `@mark1russell7/strategy-search`.",
      "params": [
        "candidates",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "candidates": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/BuyCandidate"
            },
            "description": "The candidates, from `buyCandidates`"
          },
          "options": {
            "$ref": "#/$defs/OrderOptions",
            "description": "The budget, the stages, the goal, the start and the kits"
          }
        },
        "required": [
          "candidates",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/BuyOrder"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "planBuys",
      "path": [
        "market",
        "plan",
        "planBuys"
      ],
      "description": "This function makes a buy plan from a need and the observations of the offers. Each slot is a stage of a strategy space. Each part with a usable offer is an option of its stage, with a param `count`. The price of a basket is the sum of the cost of each item.",
      "params": [
        "need",
        "observations",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "need": {
            "$ref": "#/$defs/BuyNeed"
          },
          "observations": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Observation"
            }
          },
          "options": {
            "$ref": "#/$defs/PlanOptions"
          }
        },
        "required": [
          "need",
          "observations"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/BuyPlan"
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
    "values": 6,
    "types": 23
  }
};
