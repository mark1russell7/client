// The manifest of @mark1russell7/market 0.12.9, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/market",
  "version": "0.12.9",
  "entry": "./supplies",
  "namespace": [
    "market",
    "supplies"
  ],
  "$defs": {
    "AverageJoin": {
      "type": "object",
      "properties": {
        "read": {
          "const": true
        },
        "source": {
          "type": "string",
          "description": "The source of the average prices, for example `bls-ap`."
        },
        "series": {
          "type": "string",
          "description": "The id of the series in the source, for example `APU0000701312`."
        },
        "per": {
          "$ref": "#/$defs/CitedAmount",
          "description": "The amount of the item of the series in one unit of the product, with its reason."
        }
      },
      "required": [
        "read",
        "source",
        "series",
        "per"
      ]
    },
    "AveragePrice": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The id `source:series:period`. `averagePriceId` gives it."
        },
        "source": {
          "type": "string"
        },
        "series": {
          "type": "string",
          "description": "The id of the series in the source, for example `APU0000701312`."
        },
        "item": {
          "type": "string",
          "description": "The item of the series, as the source names it."
        },
        "area": {
          "type": "string",
          "description": "The area of the series, as the source names it, for example `U.S. city average`."
        },
        "period": {
          "type": "string",
          "description": "The month of the price, in the form `YYYY-MM`."
        },
        "price": {
          "$ref": "#/$defs/Quantity",
          "description": "The price for each unit of the item, for example `{ \"value\": 1.101, \"unit\": \"USD/lb\" }`."
        },
        "at": {
          "type": "string",
          "description": "The instant of the read of the source."
        },
        "footnotes": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The footnotes of the source for this price, for example a preliminary value."
        }
      },
      "required": [
        "id",
        "source",
        "series",
        "item",
        "area",
        "period",
        "price",
        "at"
      ]
    },
    "BoilTemperature": {
      "type": "object",
      "properties": {
        "celsius": {
          "type": "number"
        },
        "fact": {
          "type": "string"
        }
      },
      "required": [
        "celsius",
        "fact"
      ]
    },
    "BuyListEnergy": {
      "type": "object",
      "properties": {
        "lines": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/BuyListEnergyLine"
          },
          "description": "The food energy of each product of the list, in the order of the list."
        },
        "read": {
          "type": "boolean",
          "description": "True when each line has a read. When it is false, `energy` is a lower limit."
        },
        "energy": {
          "$ref": "#/$defs/Quantity",
          "description": "The sum of the food energy of the lines with a read, in `kcal`."
        }
      },
      "required": [
        "lines",
        "read",
        "energy"
      ]
    },
    "BuyListEnergyLine": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "product": {
              "type": "string"
            },
            "units": {
              "type": "number"
            },
            "resources": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "read": {
              "const": false
            },
            "why": {
              "type": "string"
            }
          },
          "required": [
            "product",
            "units",
            "resources",
            "read",
            "why"
          ]
        },
        {
          "type": "object",
          "properties": {
            "product": {
              "type": "string"
            },
            "units": {
              "type": "number"
            },
            "resources": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "read": {
              "const": true
            },
            "energy": {
              "$ref": "#/$defs/Quantity"
            }
          },
          "required": [
            "product",
            "units",
            "resources",
            "read",
            "energy"
          ]
        }
      ]
    },
    "CitedAmount": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "read": {
              "const": true
            },
            "amount": {
              "type": "number"
            },
            "unit": {
              "type": "string"
            },
            "definition": {
              "type": "string"
            }
          },
          "required": [
            "read",
            "amount",
            "unit",
            "definition"
          ]
        },
        {
          "type": "object",
          "properties": {
            "read": {
              "const": true
            },
            "amount": {
              "type": "number"
            },
            "unit": {
              "type": "string"
            },
            "fact": {
              "type": "string"
            }
          },
          "required": [
            "read",
            "amount",
            "unit",
            "fact"
          ]
        },
        {
          "type": "object",
          "properties": {
            "read": {
              "const": true
            },
            "amount": {
              "type": "number"
            },
            "unit": {
              "type": "string"
            },
            "scaled": {
              "$ref": "#/$defs/ScaledReason"
            }
          },
          "required": [
            "read",
            "amount",
            "unit",
            "scaled"
          ]
        },
        {
          "type": "object",
          "properties": {
            "read": {
              "const": true
            },
            "amount": {
              "type": "number"
            },
            "unit": {
              "type": "string"
            },
            "size": {
              "const": true
            }
          },
          "required": [
            "read",
            "amount",
            "unit",
            "size"
          ]
        }
      ]
    },
    "CitedRate": {
      "type": "object",
      "properties": {
        "amount": {
          "type": "number"
        },
        "unit": {
          "type": "string"
        },
        "per": {
          "type": "object",
          "properties": {
            "amount": {
              "type": "number"
            },
            "unit": {
              "type": "string"
            }
          },
          "required": [
            "amount",
            "unit"
          ]
        },
        "fact": {
          "type": "string",
          "description": "The `id` of the fact that gives the rate."
        }
      },
      "required": [
        "amount",
        "unit",
        "per",
        "fact"
      ]
    },
    "CitedSpan": {
      "type": "object",
      "properties": {
        "low": {
          "type": "number"
        },
        "high": {
          "type": "number"
        },
        "unit": {
          "type": "string"
        },
        "fact": {
          "type": "string",
          "description": "The `id` of the fact that gives the time."
        },
        "per": {
          "type": "object",
          "properties": {
            "amount": {
              "type": "number"
            },
            "unit": {
              "type": "string"
            }
          },
          "required": [
            "amount",
            "unit"
          ],
          "description": "The mass of the dry food that the time is for, since 0.12.4. Only a cook time has it. A time with no `per` is the time of one pot. A time with `per` grows with the mass of the food. For example, a skillet bread cooks one piece after the other."
        }
      },
      "required": [
        "low",
        "high",
        "unit",
        "fact"
      ]
    },
    "CitedUnit": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "use": {
          "$ref": "#/$defs/UnitUse"
        },
        "text": {
          "type": "string"
        },
        "source": {
          "type": "string"
        },
        "locator": {
          "type": "string",
          "description": "The place of the text in the source, for example a section or a page."
        },
        "checked": {
          "type": "string",
          "description": "The date of the last quote check that found the text in the source. Only a quote has it. `markChecked` sets it."
        }
      },
      "required": [
        "id",
        "use",
        "text",
        "source"
      ]
    },
    "CookFacts": {
      "type": "object",
      "properties": {
        "water": {
          "$ref": "#/$defs/CitedRate"
        },
        "soak": {
          "$ref": "#/$defs/CitedRate"
        },
        "quickSoak": {
          "$ref": "#/$defs/QuickSoak"
        },
        "bulk": {
          "$ref": "#/$defs/CitedRate"
        },
        "piece": {
          "$ref": "#/$defs/CitedRate"
        },
        "time": {
          "$ref": "#/$defs/CitedSpan"
        },
        "unsoakedTime": {
          "$ref": "#/$defs/CitedSpan"
        },
        "unsoakedWater": {
          "$ref": "#/$defs/CitedRate"
        }
      }
    },
    "DeviceFacts": {
      "type": "object",
      "properties": {
        "need": {
          "type": "string"
        },
        "battery": {
          "type": "string"
        },
        "run": {
          "anyOf": [
            {
              "$ref": "#/$defs/CitedRate"
            },
            {
              "$ref": "#/$defs/NoRead"
            }
          ]
        }
      },
      "required": [
        "need",
        "battery",
        "run"
      ]
    },
    "FactorRange": {
      "type": "object",
      "properties": {
        "low": {
          "type": "number"
        },
        "high": {
          "type": "number"
        }
      },
      "required": [
        "low",
        "high"
      ]
    },
    "FoodPlan": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The id, for example `usda.thrifty:2026-10`."
        },
        "title": {
          "type": "string"
        },
        "area": {
          "type": "string",
          "description": "The area, as the source names it, for example `U.S. average`."
        },
        "period": {
          "type": "string",
          "description": "The month of the costs, in the form `YYYY-MM`."
        },
        "source": {
          "$ref": "#/$defs/Source"
        },
        "locator": {
          "type": "string",
          "description": "The place of the table in the source."
        },
        "weekly": {
          "type": "object",
          "properties": {
            "child-1": {
              "$ref": "#/$defs/Quantity"
            },
            "child-2-3": {
              "$ref": "#/$defs/Quantity"
            },
            "child-4-5": {
              "$ref": "#/$defs/Quantity"
            },
            "child-6-8": {
              "$ref": "#/$defs/Quantity"
            },
            "child-9-11": {
              "$ref": "#/$defs/Quantity"
            },
            "female-12-13": {
              "$ref": "#/$defs/Quantity"
            },
            "female-14-19": {
              "$ref": "#/$defs/Quantity"
            },
            "female-20-50": {
              "$ref": "#/$defs/Quantity"
            },
            "female-51-70": {
              "$ref": "#/$defs/Quantity"
            },
            "female-71-up": {
              "$ref": "#/$defs/Quantity"
            },
            "male-12-13": {
              "$ref": "#/$defs/Quantity"
            },
            "male-14-19": {
              "$ref": "#/$defs/Quantity"
            },
            "male-20-50": {
              "$ref": "#/$defs/Quantity"
            },
            "male-51-70": {
              "$ref": "#/$defs/Quantity"
            },
            "male-71-up": {
              "$ref": "#/$defs/Quantity"
            }
          },
          "required": [
            "child-1",
            "child-2-3",
            "child-4-5",
            "child-6-8",
            "child-9-11",
            "female-12-13",
            "female-14-19",
            "female-20-50",
            "female-51-70",
            "female-71-up",
            "male-12-13",
            "male-14-19",
            "male-20-50",
            "male-51-70",
            "male-71-up"
          ],
          "description": "The cost of the food of one week for one person of each group, for example `{ \"value\": 58.7, \"unit\": \"USD/wk\" }`."
        },
        "sizes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/FoodPlanSize"
          },
          "description": "The change of the cost for each size of household. The costs of `weekly` are for the size with the change 0."
        }
      },
      "required": [
        "id",
        "title",
        "area",
        "period",
        "source",
        "locator",
        "weekly",
        "sizes"
      ]
    },
    "FoodPlanCheck": {
      "type": "object",
      "properties": {
        "plan": {
          "$ref": "#/$defs/Quantity",
          "description": "The cost of the plan for the same members and days."
        },
        "cost": {
          "$ref": "#/$defs/Quantity",
          "description": "The cost of the food, in the money of the plan."
        },
        "ratio": {
          "type": "number",
          "description": "The cost of the food divided by the cost of the plan."
        },
        "above": {
          "type": "boolean",
          "description": "True when the food costs more than the plan. The Thrifty plan is the lowest of the four plans of USDA. Thus a list above the cost of the Thrifty plan is not wrong when it has foods that cost more than staples."
        }
      },
      "required": [
        "plan",
        "cost",
        "ratio",
        "above"
      ]
    },
    "FoodPlanMember": {
      "type": "object",
      "properties": {
        "group": {
          "enum": [
            "child-1",
            "child-2-3",
            "child-4-5",
            "child-6-8",
            "child-9-11",
            "female-12-13",
            "female-14-19",
            "female-20-50",
            "female-51-70",
            "female-71-up",
            "male-12-13",
            "male-14-19",
            "male-20-50",
            "male-51-70",
            "male-71-up"
          ]
        },
        "count": {
          "type": "number"
        }
      },
      "required": [
        "group",
        "count"
      ]
    },
    "FoodPlanSize": {
      "type": "object",
      "properties": {
        "from": {
          "type": "number",
          "description": "The smallest count of persons."
        },
        "to": {
          "type": "number",
          "description": "The largest count of persons. Without it, the change applies to each larger household."
        },
        "change": {
          "type": "number",
          "description": "The change of the cost, as a fraction: 0.2 adds 20 percent, and -0.05 subtracts 5 percent."
        }
      },
      "required": [
        "from",
        "change"
      ]
    },
    "FuelEnergy": {
      "type": "object",
      "properties": {
        "heating": {
          "enum": [
            "higher",
            "lower"
          ]
        },
        "amount": {
          "type": "number"
        },
        "unit": {
          "type": "string"
        },
        "per": {
          "type": "object",
          "properties": {
            "amount": {
              "type": "number"
            },
            "unit": {
              "type": "string"
            }
          },
          "required": [
            "amount",
            "unit"
          ]
        },
        "fact": {
          "type": "string",
          "description": "The `id` of the fact that gives the rate."
        }
      },
      "required": [
        "heating",
        "amount",
        "unit",
        "per",
        "fact"
      ]
    },
    "GiftOf": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "resource": {
              "type": "string"
            },
            "read": {
              "const": false
            },
            "why": {
              "type": "string"
            }
          },
          "required": [
            "resource",
            "read",
            "why"
          ]
        },
        {
          "type": "object",
          "properties": {
            "resource": {
              "type": "string"
            },
            "read": {
              "const": true
            },
            "amount": {
              "type": "number"
            },
            "unit": {
              "type": "string"
            }
          },
          "required": [
            "resource",
            "read",
            "amount",
            "unit"
          ]
        }
      ]
    },
    "NoRead": {
      "type": "object",
      "properties": {
        "read": {
          "const": false
        },
        "why": {
          "type": "string"
        }
      },
      "required": [
        "read",
        "why"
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
    "OpenedFacts": {
      "type": "object",
      "properties": {
        "container": {
          "anyOf": [
            {
              "$ref": "#/$defs/NoRead"
            },
            {
              "type": "object",
              "properties": {
                "read": {
                  "const": true
                },
                "amount": {
                  "type": "number"
                },
                "unit": {
                  "type": "string"
                },
                "definition": {
                  "type": "string"
                }
              },
              "required": [
                "read",
                "amount",
                "unit",
                "definition"
              ]
            },
            {
              "type": "object",
              "properties": {
                "read": {
                  "const": true
                },
                "amount": {
                  "type": "number"
                },
                "unit": {
                  "type": "string"
                },
                "fact": {
                  "type": "string"
                }
              },
              "required": [
                "read",
                "amount",
                "unit",
                "fact"
              ]
            },
            {
              "type": "object",
              "properties": {
                "read": {
                  "const": true
                },
                "amount": {
                  "type": "number"
                },
                "unit": {
                  "type": "string"
                },
                "scaled": {
                  "$ref": "#/$defs/ScaledReason"
                }
              },
              "required": [
                "read",
                "amount",
                "unit",
                "scaled"
              ]
            },
            {
              "type": "object",
              "properties": {
                "read": {
                  "const": true
                },
                "amount": {
                  "type": "number"
                },
                "unit": {
                  "type": "string"
                },
                "size": {
                  "const": true
                }
              },
              "required": [
                "read",
                "amount",
                "unit",
                "size"
              ]
            }
          ]
        },
        "noCold": {
          "type": "string"
        }
      },
      "required": [
        "container",
        "noCold"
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
    "QuickSoak": {
      "type": "object",
      "properties": {
        "boil": {
          "$ref": "#/$defs/CitedSpan",
          "description": "The time that the soak water stays at a boil. The heat to boil the water is not in this time."
        },
        "stand": {
          "$ref": "#/$defs/CitedSpan",
          "description": "The time that the food stands in the soak water off the heat."
        },
        "amount": {
          "type": "number"
        },
        "unit": {
          "type": "string"
        },
        "per": {
          "type": "object",
          "properties": {
            "amount": {
              "type": "number"
            },
            "unit": {
              "type": "string"
            }
          },
          "required": [
            "amount",
            "unit"
          ]
        },
        "fact": {
          "type": "string",
          "description": "The `id` of the fact that gives the rate."
        }
      },
      "required": [
        "boil",
        "amount",
        "unit",
        "per",
        "fact"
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
    "RawUse": {
      "type": "object",
      "properties": {
        "read": {
          "const": true
        },
        "eaten": {
          "type": "boolean",
          "description": "`true` when people eat the food raw. `false` when the source tells to eat it cooked."
        },
        "fact": {
          "type": "string",
          "description": "The `id` of the fact that gives the use."
        }
      },
      "required": [
        "read",
        "eaten",
        "fact"
      ]
    },
    "ScaledReason": {
      "type": "object",
      "properties": {
        "rate": {
          "type": "object",
          "properties": {
            "amount": {
              "type": "number"
            },
            "unit": {
              "type": "string"
            },
            "per": {
              "type": "object",
              "properties": {
                "amount": {
                  "type": "number"
                },
                "unit": {
                  "type": "string"
                }
              },
              "required": [
                "amount",
                "unit"
              ]
            },
            "fact": {
              "type": "string"
            }
          },
          "required": [
            "amount",
            "unit",
            "per",
            "fact"
          ],
          "description": "The rate: `amount` of `unit` in `per`, for example 365 kcal in 100 g. `fact` is the `id` of the fact that gives it."
        },
        "of": {
          "anyOf": [
            {
              "type": "object",
              "properties": {
                "amount": {
                  "type": "number"
                },
                "unit": {
                  "type": "string"
                },
                "definition": {
                  "type": "string"
                }
              },
              "required": [
                "amount",
                "unit",
                "definition"
              ]
            },
            {
              "type": "object",
              "properties": {
                "amount": {
                  "type": "number"
                },
                "unit": {
                  "type": "string"
                },
                "fact": {
                  "type": "string"
                }
              },
              "required": [
                "amount",
                "unit",
                "fact"
              ]
            },
            {
              "type": "object",
              "properties": {
                "amount": {
                  "type": "number"
                },
                "unit": {
                  "type": "string"
                },
                "size": {
                  "const": true
                }
              },
              "required": [
                "amount",
                "unit",
                "size"
              ]
            }
          ],
          "description": "The amount that the rate applies to, for example 1 kg, with a fact, a definition or the size of the product."
        }
      },
      "required": [
        "rate",
        "of"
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
    "ShelfLife": {
      "anyOf": [
        {
          "$ref": "#/$defs/NoRead"
        },
        {
          "type": "object",
          "properties": {
            "read": {
              "const": true
            },
            "amount": {
              "type": "number"
            },
            "unit": {
              "type": "string"
            },
            "definition": {
              "type": "string"
            }
          },
          "required": [
            "read",
            "amount",
            "unit",
            "definition"
          ]
        },
        {
          "type": "object",
          "properties": {
            "read": {
              "const": true
            },
            "amount": {
              "type": "number"
            },
            "unit": {
              "type": "string"
            },
            "fact": {
              "type": "string"
            }
          },
          "required": [
            "read",
            "amount",
            "unit",
            "fact"
          ]
        },
        {
          "type": "object",
          "properties": {
            "read": {
              "const": true
            },
            "amount": {
              "type": "number"
            },
            "unit": {
              "type": "string"
            },
            "scaled": {
              "$ref": "#/$defs/ScaledReason"
            }
          },
          "required": [
            "read",
            "amount",
            "unit",
            "scaled"
          ]
        },
        {
          "type": "object",
          "properties": {
            "read": {
              "const": true
            },
            "amount": {
              "type": "number"
            },
            "unit": {
              "type": "string"
            },
            "size": {
              "const": true
            }
          },
          "required": [
            "read",
            "amount",
            "unit",
            "size"
          ]
        },
        {
          "type": "object",
          "properties": {
            "read": {
              "const": true
            },
            "foodKeeper": {
              "type": "number"
            }
          },
          "required": [
            "read",
            "foodKeeper"
          ]
        }
      ]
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
    "Source": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "title": {
          "type": "string"
        },
        "url": {
          "type": "string",
          "description": "The address of the source, with `https:` or `http:`."
        },
        "license": {
          "enum": [
            "all-rights-reserved",
            "cc-by-4.0",
            "cc-by-nc-sa-3.0",
            "cc-by-sa-3.0",
            "cc-by-sa-4.0",
            "cc0",
            "gutenberg",
            "invented",
            "link-only",
            "ogl-uk-3.0",
            "public-domain",
            "us-public-domain"
          ]
        },
        "checked": {
          "type": "string",
          "description": "The date when a person or a job last read the source and compared it with the units that cite it."
        },
        "by": {
          "type": "string",
          "description": "The name that a credit line gives, for example the agency or the authors. The default is the title."
        },
        "note": {
          "type": "string",
          "description": "A term of the publisher in addition to the license, with its date, for example \"No AI ingestion (publisher, 2026-11-23)\"."
        },
        "terms": {
          "type": "string",
          "description": "The page of the publisher that tells the terms of the reuse, with `https:` or `http:`."
        },
        "updated": {
          "type": "string",
          "description": "The date that the source shows as its last change. It is not after the date `checked`."
        },
        "sha256": {
          "type": "string",
          "description": "The SHA-256 hash of the file of the source at the date `checked`, as 64 lowercase hexadecimal digits."
        }
      },
      "required": [
        "id",
        "title",
        "url",
        "license",
        "checked"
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
    "StoveFactor": {
      "type": "object",
      "properties": {
        "factor": {
          "type": "number"
        },
        "bound": {
          "enum": [
            "least",
            "most"
          ]
        },
        "typical": {
          "$ref": "#/$defs/FactorRange"
        },
        "fact": {
          "type": "string"
        }
      },
      "required": [
        "factor",
        "fact"
      ]
    },
    "StoveFacts": {
      "type": "object",
      "properties": {
        "fuel": {
          "type": "string"
        },
        "rate": {
          "$ref": "#/$defs/StoveRate"
        },
        "boil": {
          "$ref": "#/$defs/StoveYield"
        },
        "adverse": {
          "$ref": "#/$defs/StoveFactor"
        },
        "heating": {
          "enum": [
            "higher",
            "lower"
          ]
        }
      },
      "required": [
        "fuel"
      ]
    },
    "StoveRate": {
      "type": "object",
      "properties": {
        "bound": {
          "enum": [
            "least",
            "most"
          ]
        },
        "amount": {
          "type": "number"
        },
        "unit": {
          "type": "string"
        },
        "per": {
          "type": "object",
          "properties": {
            "amount": {
              "type": "number"
            },
            "unit": {
              "type": "string"
            }
          },
          "required": [
            "amount",
            "unit"
          ]
        },
        "fact": {
          "type": "string",
          "description": "The `id` of the fact that gives the rate."
        }
      },
      "required": [
        "amount",
        "unit",
        "per",
        "fact"
      ]
    },
    "StoveYield": {
      "type": "object",
      "properties": {
        "start": {
          "$ref": "#/$defs/BoilTemperature"
        },
        "end": {
          "$ref": "#/$defs/BoilTemperature"
        },
        "bound": {
          "enum": [
            "least",
            "most"
          ]
        },
        "amount": {
          "type": "number"
        },
        "unit": {
          "type": "string"
        },
        "per": {
          "type": "object",
          "properties": {
            "amount": {
              "type": "number"
            },
            "unit": {
              "type": "string"
            }
          },
          "required": [
            "amount",
            "unit"
          ]
        },
        "fact": {
          "type": "string",
          "description": "The `id` of the fact that gives the rate."
        }
      },
      "required": [
        "amount",
        "unit",
        "per",
        "fact"
      ]
    },
    "SupplyCandidate": {
      "type": "object",
      "properties": {
        "basis": {
          "enum": [
            "average",
            "offer"
          ],
          "description": "The basis of the price. `offer`: the price of a live offer, and `quote` is the id of the offer. `average`: the average price of a series, and `quote` is the id of the average price. An average price is an estimate of the cost, not an offer of a seller."
        },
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
        "basis",
        "product",
        "price",
        "max",
        "quote"
      ]
    },
    "SupplyCandidateOptions": {
      "type": "object",
      "properties": {
        "max": {
          "type": "object",
          "description": "The largest count of units of a product, for example from `kitMax`. A candidate with a max of 0 buys no unit. One call of a pure procedure, as data, for the function (product: SupplyProduct) => number. It reads each parameter as {\"$ref\": \"<name>\"}: product.",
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
              "product"
            ],
            "inputs": [
              {
                "$ref": "#/$defs/SupplyProduct"
              }
            ],
            "output": {
              "type": "number"
            }
          }
        },
        "averages": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/AveragePrice"
          },
          "description": "The average prices, from one or more reads, for the products with a join to a series. The default is none."
        },
        "since": {
          "type": "string",
          "description": "The first month of an average price that the result can use, in the form `YYYY-MM`, as in `averageSupplyPrices`."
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
        }
      },
      "required": [
        "max",
        "currency"
      ]
    },
    "SupplyCandidates": {
      "type": "object",
      "properties": {
        "currency": {
          "type": "string"
        },
        "candidates": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SupplyCandidate"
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
    "SupplyCatalog": {
      "type": "object",
      "properties": {
        "format": {
          "const": "supply-catalog/1"
        },
        "sources": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Source"
          }
        },
        "facts": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/CitedUnit"
          }
        },
        "resources": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SupplyResource"
          }
        },
        "products": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SupplyProduct"
          }
        }
      },
      "required": [
        "format",
        "sources",
        "facts",
        "resources",
        "products"
      ]
    },
    "SupplyFinding": {
      "type": "object",
      "properties": {
        "level": {
          "enum": [
            "error",
            "warning"
          ]
        },
        "code": {
          "enum": [
            "bad-date",
            "bad-sha256",
            "bad-url",
            "checked-in-future",
            "duplicate-id",
            "empty-text",
            "empty-title",
            "missing-field",
            "missing-source",
            "stale",
            "supplies-amount",
            "supplies-basis",
            "supplies-cook-profile",
            "supplies-energy",
            "supplies-fact",
            "supplies-food-energy",
            "supplies-format",
            "supplies-kind",
            "supplies-no-read",
            "supplies-no-reason",
            "supplies-resource",
            "supplies-shelf",
            "supplies-twice",
            "supplies-unit",
            "supplies-unused",
            "unknown-license",
            "updated-after-check",
            "use-refused"
          ]
        },
        "record": {
          "enum": [
            "product",
            "resource",
            "source",
            "unit"
          ],
          "description": "The kind of the record with the finding."
        },
        "id": {
          "type": "string",
          "description": "The `id` of the record with the finding."
        },
        "message": {
          "type": "string"
        }
      },
      "required": [
        "level",
        "code",
        "record",
        "id",
        "message"
      ]
    },
    "SupplyGateOptions": {
      "type": "object",
      "properties": {
        "foodKeeper": {
          "anyOf": [
            {
              "type": "array",
              "items": {
                "type": "number"
              },
              "x-procedures-codec": "set"
            },
            {
              "type": "array",
              "items": {
                "type": "number"
              }
            }
          ],
          "description": "The ids of the products of the FoodKeeper data, for example the ids of `FOODKEEPER_PRODUCTS` of the entry `/foodkeeper` of `@mark1russell7/stock`. With this option, a shelf life with an id that is not in the set is an error. With no option, the gate does not examine the ids against the data."
        },
        "at": {
          "type": "string",
          "description": "The date of the gate. Without it, the gate does not examine the age of the checks."
        },
        "maxAgeDays": {
          "type": "number",
          "description": "A source whose check is older than this number of days gets the warning `stale`. The default is 365."
        },
        "require": {
          "type": "array",
          "items": {
            "enum": [
              "by",
              "note",
              "sha256",
              "terms",
              "updated"
            ]
          },
          "description": "The optional fields that each source must have. A field with no text gets the error `missing-field`. A dataset uses it for its own rules, for example `[\"by\", \"terms\"]` for the credit and the evidence of a license."
        },
        "https": {
          "type": "boolean",
          "description": "When this option is true, the address and the terms address of each source must start with `https:`. The default is false."
        },
        "commercial": {
          "type": "boolean",
          "description": "This field is true when the guidebook is commercial. The default is false."
        },
        "fixture": {
          "type": "boolean",
          "description": "This field is true when the guidebook is a test fixture, so the license `invented` passes. The default is false."
        }
      }
    },
    "SupplyGift": {
      "type": "object",
      "properties": {
        "resource": {
          "type": "string"
        },
        "amount": {
          "anyOf": [
            {
              "$ref": "#/$defs/NoRead"
            },
            {
              "type": "object",
              "properties": {
                "read": {
                  "const": true
                },
                "amount": {
                  "type": "number"
                },
                "unit": {
                  "type": "string"
                },
                "definition": {
                  "type": "string"
                }
              },
              "required": [
                "read",
                "amount",
                "unit",
                "definition"
              ]
            },
            {
              "type": "object",
              "properties": {
                "read": {
                  "const": true
                },
                "amount": {
                  "type": "number"
                },
                "unit": {
                  "type": "string"
                },
                "fact": {
                  "type": "string"
                }
              },
              "required": [
                "read",
                "amount",
                "unit",
                "fact"
              ]
            },
            {
              "type": "object",
              "properties": {
                "read": {
                  "const": true
                },
                "amount": {
                  "type": "number"
                },
                "unit": {
                  "type": "string"
                },
                "scaled": {
                  "$ref": "#/$defs/ScaledReason"
                }
              },
              "required": [
                "read",
                "amount",
                "unit",
                "scaled"
              ]
            },
            {
              "type": "object",
              "properties": {
                "read": {
                  "const": true
                },
                "amount": {
                  "type": "number"
                },
                "unit": {
                  "type": "string"
                },
                "size": {
                  "const": true
                }
              },
              "required": [
                "read",
                "amount",
                "unit",
                "size"
              ]
            }
          ]
        }
      },
      "required": [
        "resource",
        "amount"
      ]
    },
    "SupplyPrice": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "product": {
              "type": "string"
            },
            "read": {
              "const": false
            },
            "why": {
              "type": "string"
            }
          },
          "required": [
            "product",
            "read",
            "why"
          ]
        },
        {
          "type": "object",
          "properties": {
            "product": {
              "type": "string"
            },
            "read": {
              "const": true
            },
            "price": {
              "$ref": "#/$defs/Quantity"
            },
            "average": {
              "type": "string"
            },
            "period": {
              "type": "string"
            }
          },
          "required": [
            "product",
            "read",
            "price",
            "average",
            "period"
          ]
        }
      ]
    },
    "SupplyProduct": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "title": {
          "type": "string"
        },
        "kind": {
          "enum": [
            "communication",
            "first-aid",
            "food",
            "heat",
            "light",
            "power",
            "protection",
            "water"
          ]
        },
        "want": {
          "$ref": "#/$defs/PartWant",
          "description": "The part that the offers of a seller must match. A product with no part has no offer, so it has no price."
        },
        "gives": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SupplyGift"
          },
          "description": "The resources that one unit gives. A product that gives no stored resource, for example a radio, gives none."
        },
        "basis": {
          "type": "string",
          "description": "The `id` of a fact that tells why a kit has the product, for example the kit list of a public agency."
        },
        "noBasis": {
          "$ref": "#/$defs/NoRead",
          "description": "The no read of the basis: no source that the catalog read names the product for a kit. The reason tells what is missing. A product with this field and no gift gets a warning, not the error `supplies-basis`."
        },
        "notes": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The ids of more cited facts of the product, for example a license rule, the channels or the radio band. A reader shows them with the product. The gate examines each id."
        },
        "perPerson": {
          "anyOf": [
            {
              "type": "object",
              "properties": {
                "read": {
                  "const": true
                },
                "amount": {
                  "type": "number"
                },
                "unit": {
                  "type": "string"
                },
                "definition": {
                  "type": "string"
                }
              },
              "required": [
                "read",
                "amount",
                "unit",
                "definition"
              ]
            },
            {
              "type": "object",
              "properties": {
                "read": {
                  "const": true
                },
                "amount": {
                  "type": "number"
                },
                "unit": {
                  "type": "string"
                },
                "fact": {
                  "type": "string"
                }
              },
              "required": [
                "read",
                "amount",
                "unit",
                "fact"
              ]
            },
            {
              "type": "object",
              "properties": {
                "read": {
                  "const": true
                },
                "amount": {
                  "type": "number"
                },
                "unit": {
                  "type": "string"
                },
                "scaled": {
                  "$ref": "#/$defs/ScaledReason"
                }
              },
              "required": [
                "read",
                "amount",
                "unit",
                "scaled"
              ]
            },
            {
              "type": "object",
              "properties": {
                "read": {
                  "const": true
                },
                "amount": {
                  "type": "number"
                },
                "unit": {
                  "type": "string"
                },
                "size": {
                  "const": true
                }
              },
              "required": [
                "read",
                "amount",
                "unit",
                "size"
              ]
            }
          ],
          "description": "The count of units for each person of the household, in one bare count unit, for example 1 `{each}` of a sleeping bag. A product with no field `perPerson` is one for the household. `kitMax` gives the count of units from it."
        },
        "forPersons": {
          "type": "number",
          "description": "The count of persons that the count `perPerson` is for, a whole number of 1 or more. The default is 1. Example: 1 tent for each 3 persons is `perPerson` 1 `{each}` and `forPersons` 3. A decimal cannot hold 1/3, and this field can. The fact of `perPerson` gives this count too."
        },
        "energy": {
          "anyOf": [
            {
              "$ref": "#/$defs/NoRead"
            },
            {
              "type": "object",
              "properties": {
                "read": {
                  "const": true
                },
                "amount": {
                  "type": "number"
                },
                "unit": {
                  "type": "string"
                },
                "definition": {
                  "type": "string"
                }
              },
              "required": [
                "read",
                "amount",
                "unit",
                "definition"
              ]
            },
            {
              "type": "object",
              "properties": {
                "read": {
                  "const": true
                },
                "amount": {
                  "type": "number"
                },
                "unit": {
                  "type": "string"
                },
                "fact": {
                  "type": "string"
                }
              },
              "required": [
                "read",
                "amount",
                "unit",
                "fact"
              ]
            },
            {
              "type": "object",
              "properties": {
                "read": {
                  "const": true
                },
                "amount": {
                  "type": "number"
                },
                "unit": {
                  "type": "string"
                },
                "scaled": {
                  "$ref": "#/$defs/ScaledReason"
                }
              },
              "required": [
                "read",
                "amount",
                "unit",
                "scaled"
              ]
            },
            {
              "type": "object",
              "properties": {
                "read": {
                  "const": true
                },
                "amount": {
                  "type": "number"
                },
                "unit": {
                  "type": "string"
                },
                "size": {
                  "const": true
                }
              },
              "required": [
                "read",
                "amount",
                "unit",
                "size"
              ]
            }
          ],
          "description": "The food energy of one unit, in a unit of energy. A cooking converter gives it."
        },
        "size": {
          "anyOf": [
            {
              "$ref": "#/$defs/NoRead"
            },
            {
              "type": "object",
              "properties": {
                "read": {
                  "const": true
                },
                "amount": {
                  "type": "number"
                },
                "unit": {
                  "type": "string"
                },
                "definition": {
                  "type": "string"
                }
              },
              "required": [
                "read",
                "amount",
                "unit",
                "definition"
              ]
            },
            {
              "type": "object",
              "properties": {
                "read": {
                  "const": true
                },
                "amount": {
                  "type": "number"
                },
                "unit": {
                  "type": "string"
                },
                "fact": {
                  "type": "string"
                }
              },
              "required": [
                "read",
                "amount",
                "unit",
                "fact"
              ]
            },
            {
              "type": "object",
              "properties": {
                "read": {
                  "const": true
                },
                "amount": {
                  "type": "number"
                },
                "unit": {
                  "type": "string"
                },
                "scaled": {
                  "$ref": "#/$defs/ScaledReason"
                }
              },
              "required": [
                "read",
                "amount",
                "unit",
                "scaled"
              ]
            },
            {
              "type": "object",
              "properties": {
                "read": {
                  "const": true
                },
                "amount": {
                  "type": "number"
                },
                "unit": {
                  "type": "string"
                },
                "size": {
                  "const": true
                }
              },
              "required": [
                "read",
                "amount",
                "unit",
                "size"
              ]
            }
          ],
          "description": "The amount of one unit as sold: a mass, a volume or a count, for example 1 kg, 530 g or 1 gal. A product with no known size has no field `size`. A no read is for a product that has a size, when the source of the size is not read yet, for example a label."
        },
        "shelf": {
          "$ref": "#/$defs/ShelfLife"
        },
        "average": {
          "anyOf": [
            {
              "$ref": "#/$defs/AverageJoin"
            },
            {
              "$ref": "#/$defs/NoRead"
            }
          ],
          "description": "The series of average prices that gives the price of one unit, or no read with the reason. A product with no join and no part has no price."
        },
        "cook": {
          "$ref": "#/$defs/CookFacts",
          "description": "The cited facts to cook a dry food: the water, the bulk mass and the time. Only a product of the kind food has them."
        },
        "stove": {
          "$ref": "#/$defs/StoveFacts",
          "description": "The cited facts of a stove: its fuel and its fuel rate."
        },
        "device": {
          "$ref": "#/$defs/DeviceFacts",
          "description": "The cited facts of a device that runs on cells: its need, its cells and its run time."
        },
        "opened": {
          "$ref": "#/$defs/OpenedFacts",
          "description": "The cited facts of an opened container: the amount of one container and its use with no cold storage."
        }
      },
      "required": [
        "id",
        "title",
        "kind",
        "gives",
        "shelf"
      ]
    },
    "SupplyResource": {
      "type": "object",
      "properties": {
        "code": {
          "type": "string"
        },
        "unit": {
          "type": "string"
        },
        "title": {
          "type": "string"
        },
        "kind": {
          "enum": [
            "communication",
            "first-aid",
            "food",
            "heat",
            "light",
            "power",
            "protection",
            "water"
          ]
        },
        "fuelEnergy": {
          "$ref": "#/$defs/FuelEnergy",
          "description": "The energy that the combustion of a fuel gives, for example the heat of combustion of `fuel.propane`. A resource with no cited value has no field `fuelEnergy`. `fuelEnergyPerMass` gives the value in `kJ/kg`."
        },
        "foodEnergy": {
          "$ref": "#/$defs/CitedRate",
          "description": "The food energy of a mass of a food, for example 347 kcal in 100 g of dry pinto beans. Only a resource of the kind `food` with a unit of mass has it. It is the one table of the food energy of each food: a garden harvest and a product use the same rate. A product of one food resource with this field cites the same fact for its energy. `foodEnergyPerMass` gives the value in `kcal/kg`. Since 0.11.10."
        },
        "cook": {
          "$ref": "#/$defs/CookFacts",
          "description": "The cook facts of a fresh food, for example the boil time of fresh potatoes. A garden harvest is a resource, not a product, so its cook facts are on the resource. Only a resource of the kind `food` with a unit of mass has them. Since 0.12.2."
        },
        "raw": {
          "anyOf": [
            {
              "$ref": "#/$defs/NoRead"
            },
            {
              "$ref": "#/$defs/RawUse"
            }
          ],
          "description": "The raw use of the food: if people eat it raw, with its fact, or a no read. Only a resource of the kind `food` has it. A food that people do not eat raw needs a cook before a layer counts its food energy. `eatenRaw` gives the value. Since 0.12.2."
        }
      },
      "required": [
        "code",
        "unit",
        "title",
        "kind"
      ]
    },
    "UnitUse": {
      "enum": [
        "fact",
        "quote",
        "summary"
      ]
    }
  },
  "procedures": [
    {
      "name": "averageSupplyPrices",
      "path": [
        "market",
        "supplies",
        "averageSupplyPrices"
      ],
      "description": "This function gives the price of one unit of each product with a join to a series, in the order of the catalog. It takes the last month of each series (`latestAverages`). The price is in the money of the average price.",
      "params": [
        "catalog",
        "prices",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "catalog": {
            "$ref": "#/$defs/SupplyCatalog",
            "description": "The catalog"
          },
          "prices": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/AveragePrice"
            },
            "description": "The average prices, from one or more reads"
          },
          "options": {
            "type": "object",
            "properties": {
              "since": {
                "type": "string"
              }
            },
            "description": "The option `since`: the first month of a price that the result can use, in the form `YYYY-MM`"
          }
        },
        "required": [
          "catalog",
          "prices"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/SupplyPrice"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "buyListEnergy",
      "path": [
        "market",
        "supplies",
        "buyListEnergy"
      ],
      "description": "This function gives the food energy of a buy list, from the catalog. The energy of each product is its field `energy` times its count of units. Each line has the resources of the product. Thus a caller can split the energy of `food.no-cook` from the energy of the dry food.",
      "params": [
        "catalog",
        "units"
      ],
      "input": {
        "type": "object",
        "properties": {
          "catalog": {
            "$ref": "#/$defs/SupplyCatalog",
            "description": "The catalog of supplies"
          },
          "units": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "number"
            },
            "description": "The count of units of each product of the list, by the `id` of the product"
          }
        },
        "required": [
          "catalog",
          "units"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/BuyListEnergy"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "checkSupplies",
      "path": [
        "market",
        "supplies",
        "checkSupplies"
      ],
      "description": "This function examines a catalog. It gives the findings of the sources and the facts (the gate of `@mark1russell7/guidebook`), and the findings of the products:",
      "params": [
        "catalog",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "catalog": {
            "$ref": "#/$defs/SupplyCatalog",
            "description": "The catalog"
          },
          "options": {
            "$ref": "#/$defs/SupplyGateOptions",
            "description": "The options of the gate of the sources, for example the date of the gate, and the known FoodKeeper ids"
          }
        },
        "required": [
          "catalog"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/SupplyFinding"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "cookTimeMass",
      "path": [
        "market",
        "supplies",
        "cookTimeMass"
      ],
      "description": "This function gives the mass of the dry food that a cook time is for, in `kg`, since 0.12.4. A time with no field `per` is the time of one pot, and gives `undefined`. A time with `per` grows with the mass. The time of a batch is the time times the mass of the batch, divided by this mass.",
      "params": [
        "time"
      ],
      "input": {
        "type": "object",
        "properties": {
          "time": {
            "$ref": "#/$defs/CitedSpan",
            "description": "The cook time"
          }
        },
        "required": [
          "time"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Quantity"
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
      "name": "cookWater",
      "path": [
        "market",
        "supplies",
        "cookWater"
      ],
      "description": "This function gives the cook water of a food in `L/kg`, from its cited facts. A water rate for each mass converts directly. A water rate for each volume divides by the bulk mass of the food. A rate for each count of pieces divides by the piece mass (since 0.12.5). A product with no water rate, or with no bulk mass or piece mass for its rate, gives `undefined`. It is not 0. A resource of the catalog with cook facts also takes this function, since 0.12.5. An example is a fresh food of a harvest.",
      "params": [
        "product"
      ],
      "input": {
        "type": "object",
        "properties": {
          "product": {
            "type": "object",
            "properties": {
              "cook": {
                "$ref": "#/$defs/CookFacts",
                "description": "The cited facts to cook a dry food: the water, the bulk mass and the time. Only a product of the kind food has them."
              }
            },
            "description": "The product, or a resource with cook facts"
          }
        },
        "required": [
          "product"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Quantity"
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
      "name": "eatenRaw",
      "path": [
        "market",
        "supplies",
        "eatenRaw"
      ],
      "description": "This function tells if people eat a food raw, from the raw use of its resource. A layer counts the food energy of a harvest as a direct use only for a food that people eat raw. Since 0.12.2.",
      "params": [
        "resource"
      ],
      "input": {
        "type": "object",
        "properties": {
          "resource": {
            "$ref": "#/$defs/SupplyResource",
            "description": "The resource of the food"
          }
        },
        "required": [
          "resource"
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
      "name": "foodEnergyPerMass",
      "path": [
        "market",
        "supplies",
        "foodEnergyPerMass"
      ],
      "description": "This function gives the food energy of a food in `kcal/kg`, from its cited rate. For example, 347 kcal in 100 g gives 3470 kcal/kg. A resource with no field `foodEnergy` gives `undefined`. Since 0.11.10.",
      "params": [
        "resource"
      ],
      "input": {
        "type": "object",
        "properties": {
          "resource": {
            "$ref": "#/$defs/SupplyResource",
            "description": "The resource of the food"
          }
        },
        "required": [
          "resource"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Quantity"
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
      "name": "foodPlanCheck",
      "path": [
        "market",
        "supplies",
        "foodPlanCheck"
      ],
      "description": "This function compares the cost of the food of a buy list with the cost of a food plan for the same members and days. A list of dry staples costs less than the plan, because the plan is a full diet. A ratio above 1 tells that a price or an amount of the list is possibly wrong. A low ratio is normal, because a list can be any part of a diet. The check of the amount of food is a check of its energy, not of its cost.",
      "params": [
        "cost",
        "plan",
        "members",
        "days"
      ],
      "input": {
        "type": "object",
        "properties": {
          "cost": {
            "$ref": "#/$defs/Quantity",
            "description": "The cost of the food, in a money that converts to the money of the plan"
          },
          "plan": {
            "$ref": "#/$defs/FoodPlan",
            "description": "The food plan"
          },
          "members": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/FoodPlanMember"
            },
            "description": "The groups of the members of the household, each with its count of persons"
          },
          "days": {
            "type": "number",
            "description": "The count of days of the food"
          }
        },
        "required": [
          "cost",
          "plan",
          "members",
          "days"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/FoodPlanCheck"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "foodPlanCost",
      "path": [
        "market",
        "supplies",
        "foodPlanCost"
      ],
      "description": "This function gives the cost of a food plan for the members of a household and a count of days. It adds the cost of each person, and then it applies the change for the size of the household.",
      "params": [
        "plan",
        "members",
        "days"
      ],
      "input": {
        "type": "object",
        "properties": {
          "plan": {
            "$ref": "#/$defs/FoodPlan",
            "description": "The food plan"
          },
          "members": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/FoodPlanMember"
            },
            "description": "The groups of the members of the household, each with its count of persons"
          },
          "days": {
            "type": "number",
            "description": "The count of days, a finite number of 0 or more"
          }
        },
        "required": [
          "plan",
          "members",
          "days"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Quantity"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "fuelEnergyPerMass",
      "path": [
        "market",
        "supplies",
        "fuelEnergyPerMass"
      ],
      "description": "This function gives the energy of a fuel in `kJ/kg`, from its cited rate. For example, 2219.2 kJ in 44.0956 g gives 50327 kJ/kg. A resource with no field `fuelEnergy` gives `undefined`. The field `heating` of the rate tells which value it is.",
      "params": [
        "resource"
      ],
      "input": {
        "type": "object",
        "properties": {
          "resource": {
            "$ref": "#/$defs/SupplyResource",
            "description": "The resource of the fuel"
          }
        },
        "required": [
          "resource"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Quantity"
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
      "name": "giftsOf",
      "path": [
        "market",
        "supplies",
        "giftsOf"
      ],
      "description": "This function gives the resources of a count of units of a product, each in the unit of its resource. A gift with no read stays no read: it is not 0.",
      "params": [
        "catalog",
        "id",
        "units"
      ],
      "input": {
        "type": "object",
        "properties": {
          "catalog": {
            "$ref": "#/$defs/SupplyCatalog",
            "description": "The catalog"
          },
          "id": {
            "type": "string",
            "description": "The `id` of the product"
          },
          "units": {
            "type": "number",
            "description": "The count of units"
          }
        },
        "required": [
          "catalog",
          "id",
          "units"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/GiftOf"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "kitMax",
      "path": [
        "market",
        "supplies",
        "kitMax"
      ],
      "description": "This function gives the largest count of units of each product for a household, for `supplyWants`. A product with a count for each person has that count times the persons, divided by its count of persons (`forPersons`). The result goes up to the next whole unit. Each other product has 1. The calculation is exact: the count is the decimal of its number, so 1.1 for each person of 50 persons gives 55, not 56. 1 for each 3 persons of 7 persons gives 3. The procedure calls the function that it gives with the inputs product, and gives the result.",
      "params": [
        "people"
      ],
      "secondCall": [
        "product"
      ],
      "input": {
        "type": "object",
        "properties": {
          "people": {
            "type": "number",
            "description": "The count of persons of the household. The persons are input data of the user."
          },
          "product": {
            "$ref": "#/$defs/SupplyProduct"
          }
        },
        "required": [
          "people",
          "product"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "number"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "quickSoakWater",
      "path": [
        "market",
        "supplies",
        "quickSoakWater"
      ],
      "description": "This function gives the water of the quick soak of a dry food in `L/kg`, from its cited facts. `soakWater` gives the water of the cold soak in the same way. The cook discards this water. The water boils, so it also needs heat. A product with no quick soak, or with a quick soak rate for each volume and no bulk mass, gives `undefined`.",
      "params": [
        "product"
      ],
      "input": {
        "type": "object",
        "properties": {
          "product": {
            "type": "object",
            "properties": {
              "cook": {
                "$ref": "#/$defs/CookFacts",
                "description": "The cited facts to cook a dry food: the water, the bulk mass and the time. Only a product of the kind food has them."
              }
            },
            "description": "The product"
          }
        },
        "required": [
          "product"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Quantity"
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
      "name": "soakWater",
      "path": [
        "market",
        "supplies",
        "soakWater"
      ],
      "description": "This function gives the soak water of a dry food in `L/kg`, from its cited facts, as `cookWater` gives the cook water. The cook discards the soak water. A product with no soak rate, or with a soak rate for each volume and no bulk mass, gives `undefined`.",
      "params": [
        "product"
      ],
      "input": {
        "type": "object",
        "properties": {
          "product": {
            "type": "object",
            "properties": {
              "cook": {
                "$ref": "#/$defs/CookFacts",
                "description": "The cited facts to cook a dry food: the water, the bulk mass and the time. Only a product of the kind food has them."
              }
            },
            "description": "The product"
          }
        },
        "required": [
          "product"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Quantity"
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
      "name": "supplyCandidates",
      "path": [
        "market",
        "supplies",
        "supplyCandidates"
      ],
      "description": "This function gives a candidate of a buy order for each product of the catalog with a price, in the order of the catalog. It joins `buyCandidates` and `averageSupplyPrices`. Each product of the catalog is a candidate or unpriced.",
      "params": [
        "catalog",
        "observations",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "catalog": {
            "$ref": "#/$defs/SupplyCatalog",
            "description": "The catalog"
          },
          "observations": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Observation"
            },
            "description": "The observations of the live offers"
          },
          "options": {
            "$ref": "#/$defs/SupplyCandidateOptions",
            "description": "The currency, the conditions, the largest count of units and the average prices"
          }
        },
        "required": [
          "catalog",
          "observations",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/SupplyCandidates"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "supplyWants",
      "path": [
        "market",
        "supplies",
        "supplyWants"
      ],
      "description": "This function gives the wants of the products with a part, in the order of the catalog, for `buyCandidates`. A product with no part has no offer, so it is not in the result.",
      "params": [
        "catalog",
        "max"
      ],
      "input": {
        "type": "object",
        "properties": {
          "catalog": {
            "$ref": "#/$defs/SupplyCatalog",
            "description": "The catalog"
          },
          "max": {
            "type": "object",
            "description": "The largest count of units of a product. The default is 1 for each product One call of a pure procedure, as data, for the function (product: SupplyProduct) => number. It reads each parameter as {\"$ref\": \"<name>\"}: product.",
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
                "product"
              ],
              "inputs": [
                {
                  "$ref": "#/$defs/SupplyProduct"
                }
              ],
              "output": {
                "type": "number"
              }
            }
          }
        },
        "required": [
          "catalog"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/ProductWant"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "unsoakedCookWater",
      "path": [
        "market",
        "supplies",
        "unsoakedCookWater"
      ],
      "description": "This function gives the cook water of a dry food with no soak in `L/kg`, from its cited facts. `cookWater` gives the cook water after a soak in the same way. It does not derive the value from the soak water or from the cook water after a soak. A product with no unsoaked cook water, or with a rate for each volume and no bulk mass, gives `undefined`. It is not 0.",
      "params": [
        "product"
      ],
      "input": {
        "type": "object",
        "properties": {
          "product": {
            "type": "object",
            "properties": {
              "cook": {
                "$ref": "#/$defs/CookFacts",
                "description": "The cited facts to cook a dry food: the water, the bulk mass and the time. Only a product of the kind food has them."
              }
            },
            "description": "The product"
          }
        },
        "required": [
          "product"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Quantity"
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
    }
  ],
  "exempt": [],
  "others": {
    "classes": [],
    "values": 8,
    "types": 41
  }
};
