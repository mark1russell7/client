// The manifest of @mark1russell7/market 0.12.9, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/market",
  "version": "0.12.9",
  "entry": ".",
  "namespace": [
    "market"
  ],
  "$defs": {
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
    "BestOffer": {
      "type": "object",
      "properties": {
        "best": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/OfferChoice"
            }
          ],
          "description": "The offer with the lowest price that is in stock, or else the offer with the lowest price, or null with no offer."
        },
        "offers": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/OfferChoice"
          },
          "description": "The offers, from the lowest price of the goods. Equal prices go in the order of the cost, then of the offer id."
        },
        "skipped": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "offerId": {
                "type": "string"
              },
              "why": {
                "type": "string"
              }
            },
            "required": [
              "offerId",
              "why"
            ]
          },
          "description": "The offers that the choice skipped, each with the reason."
        }
      },
      "required": [
        "best",
        "offers",
        "skipped"
      ]
    },
    "BestOfferOptions": {
      "type": "object",
      "properties": {
        "currency": {
          "type": "string",
          "description": "The currency of the prices, a unit of money of `@mark1russell7/quantity`, for example `USD`. An offer with a price in another currency is skipped."
        },
        "count": {
          "type": "number",
          "description": "The count of units of the order. The default is 1."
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
    "Board": {
      "type": "object",
      "properties": {
        "format": {
          "const": "price-board/1"
        },
        "at": {
          "type": "string"
        },
        "reads": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/BoardRead"
          }
        }
      },
      "required": [
        "format",
        "at",
        "reads"
      ]
    },
    "BoardDrop": {
      "type": "object",
      "properties": {
        "entry": {
          "type": "string"
        },
        "offerId": {
          "type": "string"
        },
        "why": {
          "type": "string"
        }
      },
      "required": [
        "entry",
        "offerId",
        "why"
      ]
    },
    "BoardRead": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "at": {
          "type": "string"
        },
        "observations": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Observation"
          }
        }
      },
      "required": [
        "name",
        "at",
        "observations"
      ]
    },
    "Cited_StoreHours": {
      "type": "object",
      "properties": {
        "value": {
          "$ref": "#/$defs/StoreHours"
        },
        "source": {
          "type": "string",
          "description": "The source of the fact: an `https` URL, or the name of a source, for example `openstreetmap`."
        },
        "at": {
          "type": "string",
          "description": "The instant of the reading, in UTC."
        }
      },
      "required": [
        "value",
        "source",
        "at"
      ]
    },
    "Cited_StorePlace": {
      "type": "object",
      "properties": {
        "value": {
          "$ref": "#/$defs/StorePlace"
        },
        "source": {
          "type": "string",
          "description": "The source of the fact: an `https` URL, or the name of a source, for example `openstreetmap`."
        },
        "at": {
          "type": "string",
          "description": "The instant of the reading, in UTC."
        }
      },
      "required": [
        "value",
        "source",
        "at"
      ]
    },
    "Cited_readonly_string": {
      "type": "object",
      "properties": {
        "value": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "source": {
          "type": "string",
          "description": "The source of the fact: an `https` URL, or the name of a source, for example `openstreetmap`."
        },
        "at": {
          "type": "string",
          "description": "The instant of the reading, in UTC."
        }
      },
      "required": [
        "value",
        "source",
        "at"
      ]
    },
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
    "Dropped": {
      "type": "object",
      "properties": {
        "offerId": {
          "type": "string"
        },
        "why": {
          "type": "string"
        }
      },
      "required": [
        "offerId",
        "why"
      ]
    },
    "FreeAmount": {
      "type": "object",
      "properties": {
        "amount": {
          "$ref": "#/$defs/Quantity"
        },
        "scope": {
          "enum": [
            "account",
            "region",
            "resource"
          ]
        }
      },
      "required": [
        "amount",
        "scope"
      ]
    },
    "Identifiers": {
      "type": "object",
      "properties": {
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
        }
      },
      "required": [
        "gtins",
        "partNumbers"
      ]
    },
    "KeepOptions": {
      "type": "object",
      "properties": {
        "terms": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SourceTerms"
          },
          "description": "The terms of the sources. A store keeps no reading of a source without terms."
        },
        "now": {
          "type": "string",
          "description": "The instant of the decision."
        },
        "ended": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The ids of the offers that ended, as their sources tell. An offer with `endsAt` at or before `now` also ended."
        }
      },
      "required": [
        "terms",
        "now"
      ]
    },
    "Kept": {
      "type": "object",
      "properties": {
        "kept": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Observation"
          },
          "description": "The latest observation of each kept offer, in the order of the offer ids."
        },
        "dropped": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Dropped"
          },
          "description": "Each dropped offer, in the order of the offer ids."
        }
      },
      "required": [
        "kept",
        "dropped"
      ]
    },
    "LatLon": {
      "type": "object",
      "properties": {
        "lat": {
          "type": "number",
          "description": "The latitude in degrees, from -90 to 90."
        },
        "lon": {
          "type": "number",
          "description": "The longitude in degrees. A normalized longitude is from -180 to less than 180."
        }
      },
      "required": [
        "lat",
        "lon"
      ]
    },
    "Location": {
      "type": "object",
      "properties": {
        "provider": {
          "type": "string"
        },
        "region": {
          "type": "string"
        },
        "zone": {
          "type": "string"
        },
        "country": {
          "type": "string",
          "description": "The country of the region, as a code of ISO 3166-1 alpha-2 with two capital letters, for example `NL`."
        },
        "point": {
          "type": "object",
          "properties": {
            "lat": {
              "type": "number"
            },
            "lon": {
              "type": "number"
            }
          },
          "required": [
            "lat",
            "lon"
          ],
          "description": "The point of the place of the region on WGS84, in degrees. The latitude `lat` is from -90 to 90. The longitude `lon` is from -180 to 180. The place is the city of the region. The source or a table of the source gives it."
        }
      },
      "required": [
        "provider",
        "region"
      ]
    },
    "LocationFromOsmOptions": {
      "type": "object",
      "properties": {
        "at": {
          "type": "string",
          "description": "The instant of the reading of the element, in UTC."
        },
        "zone": {
          "type": "string",
          "description": "The IANA time zone of the store, for its open hours."
        }
      },
      "required": [
        "at",
        "zone"
      ]
    },
    "Meter": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "tiers": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Tier"
          }
        },
        "free": {
          "$ref": "#/$defs/FreeAmount"
        }
      },
      "required": [
        "name",
        "tiers"
      ]
    },
    "MeterCost": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "cost": {
          "$ref": "#/$defs/Quantity"
        }
      },
      "required": [
        "name",
        "cost"
      ]
    },
    "MeteredCost": {
      "type": "object",
      "properties": {
        "meters": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/MeterCost"
          },
          "description": "The cost of each meter, in the order of the meters of the reading."
        },
        "upfront": {
          "$ref": "#/$defs/Quantity",
          "description": "The part of the upfront money of a committed term for one period, or zero."
        },
        "total": {
          "$ref": "#/$defs/Quantity",
          "description": "The sum of the cost of each meter and the part of the upfront money."
        }
      },
      "required": [
        "meters",
        "upfront",
        "total"
      ]
    },
    "MeteredCostOptions": {
      "type": "object",
      "properties": {
        "freeUsed": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/Quantity"
          },
          "description": "The part of the free amount of each meter that other usage in its scope used in the same period. The keys are the names of the meters. The default is none."
        }
      }
    },
    "MeteredObservation": {
      "type": "object",
      "properties": {
        "offer": {
          "$ref": "#/$defs/MeteredOffer"
        },
        "reading": {
          "$ref": "#/$defs/MeteredReading"
        }
      },
      "required": [
        "offer",
        "reading"
      ]
    },
    "MeteredOffer": {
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
        "location": {
          "$ref": "#/$defs/Location"
        },
        "term": {
          "$ref": "#/$defs/PriceTerm"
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
        "location",
        "term",
        "specs"
      ]
    },
    "MeteredReading": {
      "type": "object",
      "properties": {
        "offerId": {
          "type": "string"
        },
        "at": {
          "type": "string"
        },
        "period": {
          "$ref": "#/$defs/Quantity"
        },
        "meters": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Meter"
          }
        },
        "upfront": {
          "$ref": "#/$defs/Quantity"
        }
      },
      "required": [
        "offerId",
        "at",
        "period",
        "meters"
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
    "OfferChoice": {
      "type": "object",
      "properties": {
        "observation": {
          "$ref": "#/$defs/Observation"
        },
        "goods": {
          "$ref": "#/$defs/Quantity",
          "description": "The unit price for the count, times the count."
        },
        "cost": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/Quantity"
            }
          ],
          "description": "The goods and the shipping, or null when the shipping cost is not known."
        },
        "inStock": {
          "type": "boolean",
          "description": "True when the availability is `in-stock` or `low-stock`."
        }
      },
      "required": [
        "observation",
        "goods",
        "cost",
        "inStock"
      ]
    },
    "OsmElement": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The element, as `node/123`, `way/45` or `relation/6`."
        },
        "point": {
          "$ref": "#/$defs/LatLon"
        },
        "tags": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The tags of the element, for example `name`, `brand`, `shop`, `opening_hours` and `addr:street`."
        }
      },
      "required": [
        "id",
        "point",
        "tags"
      ]
    },
    "OsmRef": {
      "type": "object",
      "properties": {
        "type": {
          "enum": [
            "node",
            "relation",
            "way"
          ]
        },
        "id": {
          "type": "number"
        }
      },
      "required": [
        "type",
        "id"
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
    "PriceTerm": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "committed"
            },
            "length": {
              "$ref": "#/$defs/Quantity"
            }
          },
          "required": [
            "kind",
            "length"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "on-demand"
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
              "const": "spot"
            },
            "notice": {
              "$ref": "#/$defs/Quantity"
            }
          },
          "required": [
            "kind"
          ]
        }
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
    "ReadInterval": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": false
            },
            "why": {
              "type": "string"
            }
          },
          "required": [
            "ok",
            "why"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            },
            "ms": {
              "type": "number"
            }
          },
          "required": [
            "ok",
            "ms"
          ]
        }
      ]
    },
    "ReadPlan": {
      "type": "object",
      "properties": {
        "due": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names of the due entries, in the order of the entries. An entry with no read is due."
        },
        "queue": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names of the due entries, the entry that is due for the longest time first. An entry with no read comes first. Entries that became due at the same instant keep the order of the entries. Read the entries in this order. Then each due entry comes before the next read of a later due entry."
        },
        "next": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "The first instant after `now` that an entry is due, or null when no entry has an interval."
        }
      },
      "required": [
        "due",
        "queue",
        "next"
      ]
    },
    "ReadSize": {
      "type": "object",
      "properties": {
        "ok": {
          "const": true
        },
        "amount": {
          "$ref": "#/$defs/Quantity",
          "description": "The whole amount of the item, in a unit of mass, of volume or of a count (`{each}`)."
        },
        "count": {
          "type": "number",
          "description": "The count of the pack, for `24 ct / 16.9 fl oz` or `6 x 8 oz`."
        },
        "each": {
          "$ref": "#/$defs/Quantity",
          "description": "The amount of each item of the pack."
        }
      },
      "required": [
        "ok",
        "amount"
      ]
    },
    "Retention": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "keep"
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
              "const": "max-age"
            },
            "age": {
              "$ref": "#/$defs/Quantity"
            }
          },
          "required": [
            "kind",
            "age"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "no-store"
            }
          },
          "required": [
            "kind"
          ]
        }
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
    "ScheduleOptions": {
      "type": "object",
      "properties": {
        "terms": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SourceTerms"
          },
          "description": "The terms of the sources."
        },
        "slack": {
          "$ref": "#/$defs/Quantity",
          "description": "The longest time from the instant of a due read to the instant that its reading is on the board. It is the time between two passes of the loop, plus the longest pass."
        }
      },
      "required": [
        "terms",
        "slack"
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
    "SellerLocation": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The id of the store. An offer names it with `locationId`."
        },
        "seller": {
          "$ref": "#/$defs/Seller",
          "description": "The seller that has the store."
        },
        "name": {
          "type": "string",
          "description": "The name of the store."
        },
        "place": {
          "$ref": "#/$defs/Cited_StorePlace",
          "description": "The place of the store, with its source."
        },
        "brands": {
          "$ref": "#/$defs/Cited_readonly_string",
          "description": "The brands that the store carries."
        },
        "kinds": {
          "$ref": "#/$defs/Cited_readonly_string",
          "description": "The kinds of items that the store carries, for example `jewelry` or `water.bottled`."
        },
        "hours": {
          "$ref": "#/$defs/Cited_StoreHours",
          "description": "The opening hours of the store, with their source."
        }
      },
      "required": [
        "id",
        "seller",
        "name",
        "place"
      ]
    },
    "SettleOptions": {
      "type": "object",
      "properties": {
        "names": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names of the entries of the watch. The board drops the read of each other name. With no list, it keeps each read."
        },
        "terms": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SourceTerms"
          },
          "description": "The terms of the sources. A store keeps no reading of a source without terms."
        },
        "now": {
          "type": "string",
          "description": "The instant of the decision."
        },
        "ended": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The ids of the offers that ended, as their sources tell. An offer with `endsAt` at or before `now` also ended."
        }
      },
      "required": [
        "terms",
        "now"
      ]
    },
    "Settled": {
      "type": "object",
      "properties": {
        "board": {
          "$ref": "#/$defs/Board",
          "description": "The new board. Write it in place of the old board."
        },
        "dropped": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/BoardDrop"
          },
          "description": "The offers that the settle dropped, each with its reason."
        }
      },
      "required": [
        "board",
        "dropped"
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
    "Size": {
      "anyOf": [
        {
          "$ref": "#/$defs/ReadSize"
        },
        {
          "$ref": "#/$defs/UnreadSize"
        }
      ]
    },
    "SourceTerms": {
      "type": "object",
      "properties": {
        "source": {
          "type": "string"
        },
        "retention": {
          "$ref": "#/$defs/Retention"
        },
        "deleteWhenEnded": {
          "type": "boolean"
        },
        "priceModel": {
          "type": "boolean"
        },
        "clause": {
          "type": "string"
        }
      },
      "required": [
        "source",
        "retention",
        "deleteWhenEnded",
        "priceModel",
        "clause"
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
    "StoreHours": {
      "type": "object",
      "properties": {
        "schedule": {
          "$ref": "#/$defs/Schedule"
        },
        "text": {
          "type": "string",
          "description": "The text of the source, for example the `opening_hours` tag of OpenStreetMap."
        },
        "problems": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The parts of the text that the parser skipped. With a problem, a person reads the text with the schedule."
        }
      },
      "required": [
        "schedule"
      ]
    },
    "StorePlace": {
      "type": "object",
      "properties": {
        "point": {
          "$ref": "#/$defs/LatLon"
        },
        "osm": {
          "$ref": "#/$defs/OsmRef"
        },
        "address": {
          "type": "string"
        }
      },
      "required": [
        "point"
      ]
    },
    "Tier": {
      "type": "object",
      "properties": {
        "from": {
          "$ref": "#/$defs/Quantity"
        },
        "unitPrice": {
          "$ref": "#/$defs/Quantity"
        }
      },
      "required": [
        "from",
        "unitPrice"
      ]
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
    "UnreadSize": {
      "type": "object",
      "properties": {
        "ok": {
          "const": false
        },
        "why": {
          "type": "string"
        }
      },
      "required": [
        "ok",
        "why"
      ]
    },
    "WatchEntry": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The name of the entry. Each entry of a watch has its own name."
        },
        "source": {
          "type": "string",
          "description": "The source of the read."
        },
        "every": {
          "$ref": "#/$defs/Quantity",
          "description": "The time from one read of the entry to the next, a time of `@mark1russell7/quantity`."
        }
      },
      "required": [
        "name",
        "source",
        "every"
      ]
    }
  },
  "procedures": [
    {
      "name": "averagePriceId",
      "path": [
        "market",
        "averagePriceId"
      ],
      "description": "This function gives the id of an average price: the source, the series and the month, with colons.",
      "params": [
        "source",
        "series",
        "period"
      ],
      "input": {
        "type": "object",
        "properties": {
          "source": {
            "type": "string"
          },
          "series": {
            "type": "string"
          },
          "period": {
            "type": "string"
          }
        },
        "required": [
          "source",
          "series",
          "period"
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
      "name": "bestOffer",
      "path": [
        "market",
        "bestOffer"
      ],
      "description": "This function chooses the offer to buy from the latest observation of each offer. It skips an offer with a condition that the buyer does not accept, a price in another currency, or a minimum above the count.",
      "params": [
        "observations",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "observations": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Observation"
            }
          },
          "options": {
            "$ref": "#/$defs/BestOfferOptions"
          }
        },
        "required": [
          "observations",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/BestOffer"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "boardObservations",
      "path": [
        "market",
        "boardObservations"
      ],
      "description": "This function gives the current observations of a board at `now`. Each is the latest observation of an offer over the reads, while the terms of its source permit it. Give them to `offersOfPart` and `bestOffer`.",
      "params": [
        "board",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "board": {
            "$ref": "#/$defs/Board"
          },
          "options": {
            "$ref": "#/$defs/KeepOptions"
          }
        },
        "required": [
          "board",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Observation"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "citedSchema",
      "path": [
        "market",
        "citedSchema"
      ],
      "description": "This function gives the schema of a fact with its source and the instant of its reading.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {
            "type": "object",
            "description": "A handle of a zod#ZodType. The procedure that opens it gives it, and handle.close closes it.",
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
            "x-procedures-handle": "zod#ZodType"
          }
        },
        "required": [
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a zod#ZodType. The procedure that opens it gives it, and handle.close closes it.",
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
        "x-procedures-handle": "zod#ZodType"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "costOf",
      "path": [
        "market",
        "costOf"
      ],
      "description": "This function gives the cost of an order of `count` units with its shipping, or null when the shipping cost is not known. The cost is exact, and the function does not round it to the cent.",
      "params": [
        "reading",
        "count"
      ],
      "input": {
        "type": "object",
        "properties": {
          "reading": {
            "$ref": "#/$defs/PriceReading"
          },
          "count": {
            "type": "number"
          }
        },
        "required": [
          "reading",
          "count"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "$ref": "#/$defs/Quantity"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "foldCode",
      "path": [
        "market",
        "foldCode"
      ],
      "description": "This function folds a brand or a part number for a comparison. The result has only capital letters A to Z and digits. Thus `MZ-V8V1T0B/AM` and `mzv8v1t0bam` fold to one text.",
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
        "type": "string"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "gtinCheckDigit",
      "path": [
        "market",
        "gtinCheckDigit"
      ],
      "description": "This function gives the check digit of the digits of a GTIN without its last digit.",
      "params": [
        "body"
      ],
      "input": {
        "type": "object",
        "properties": {
          "body": {
            "type": "string"
          }
        },
        "required": [
          "body"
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
      "name": "isKept",
      "path": [
        "market",
        "isKept"
      ],
      "description": "This function tells if a store keeps a reading at the instant `now`. A store keeps no reading of a source with `no-store`, and no reading of an ended offer when the terms delete them.",
      "params": [
        "terms",
        "reading",
        "now",
        "ended"
      ],
      "input": {
        "type": "object",
        "properties": {
          "terms": {
            "$ref": "#/$defs/SourceTerms"
          },
          "reading": {
            "type": "object",
            "properties": {
              "at": {
                "type": "string"
              }
            },
            "required": [
              "at"
            ]
          },
          "now": {
            "type": "string"
          },
          "ended": {
            "type": "boolean"
          }
        },
        "required": [
          "terms",
          "reading",
          "now"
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
      "name": "keepObservations",
      "path": [
        "market",
        "keepObservations"
      ],
      "description": "This function decides which observations a store keeps. It takes the latest observation of each offer. It keeps an observation while the terms of its source permit it, and while its offer has not ended. A current price is a price that a buyer can pay, so the store drops an ended offer for each source.",
      "params": [
        "observations",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "observations": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Observation"
            }
          },
          "options": {
            "$ref": "#/$defs/KeepOptions"
          }
        },
        "required": [
          "observations",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Kept"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "keepUntil",
      "path": [
        "market",
        "keepUntil"
      ],
      "description": "This function gives the last instant at which a store keeps a reading, or null when the terms set no limit. For a source with `no-store`, the instant is the instant of the reading.",
      "params": [
        "terms",
        "reading"
      ],
      "input": {
        "type": "object",
        "properties": {
          "terms": {
            "$ref": "#/$defs/SourceTerms"
          },
          "reading": {
            "type": "object",
            "properties": {
              "at": {
                "type": "string"
              }
            },
            "required": [
              "at"
            ]
          }
        },
        "required": [
          "terms",
          "reading"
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
      "name": "lastReads",
      "path": [
        "market",
        "lastReads"
      ],
      "description": "This function gives the instant of the last read of each entry of a board, by name, for `planReads`.",
      "params": [
        "board"
      ],
      "input": {
        "type": "object",
        "properties": {
          "board": {
            "$ref": "#/$defs/Board"
          }
        },
        "required": [
          "board"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "type": "string"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "latestAverages",
      "path": [
        "market",
        "latestAverages"
      ],
      "description": "This function gives the last average price of each series, by its month. A later read of the same month replaces an earlier one, because a source can revise a value.",
      "params": [
        "prices"
      ],
      "input": {
        "type": "object",
        "properties": {
          "prices": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/AveragePrice"
            },
            "description": "The average prices, from one or more reads"
          }
        },
        "required": [
          "prices"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/AveragePrice"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "latestObservations",
      "path": [
        "market",
        "latestObservations"
      ],
      "description": "This function gives the latest observation of each offer, in the order of the offer ids. When two readings of one offer have the same instant, the later one in the list applies.",
      "params": [
        "observations"
      ],
      "input": {
        "type": "object",
        "properties": {
          "observations": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Observation"
            }
          }
        },
        "required": [
          "observations"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Observation"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "locationFromOsm",
      "path": [
        "market",
        "locationFromOsm"
      ],
      "description": "This function gives the store record of an element of OpenStreetMap. The source of each fact is `openstreetmap`.",
      "params": [
        "element",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "element": {
            "$ref": "#/$defs/OsmElement"
          },
          "options": {
            "$ref": "#/$defs/LocationFromOsmOptions"
          }
        },
        "required": [
          "element",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/SellerLocation"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "locationOpenAt",
      "path": [
        "market",
        "locationOpenAt"
      ],
      "description": "This function tells if a store is open at an instant, in milliseconds from the epoch. The calendars give the dates of `PH` and `SH`. It gives `undefined` when the store has no hours, or for a bad schedule or instant.",
      "params": [
        "location",
        "instant",
        "calendars"
      ],
      "input": {
        "type": "object",
        "properties": {
          "location": {
            "$ref": "#/$defs/SellerLocation"
          },
          "instant": {
            "type": "number"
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
          "location",
          "instant"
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
      "name": "matchKeys",
      "path": [
        "market",
        "matchKeys"
      ],
      "description": "This function gives the match keys of a record, sorted and with no copy. A key is `gtin:` with the GTIN-14, or `part:` with the folded brand and part number. Two records with a key in common name one product. The function ignores a GTIN that is not valid, and a part number whose brand or number folds to no text.",
      "params": [
        "identifiers"
      ],
      "input": {
        "type": "object",
        "properties": {
          "identifiers": {
            "$ref": "#/$defs/Identifiers"
          }
        },
        "required": [
          "identifiers"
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
      "name": "meteredCost",
      "path": [
        "market",
        "meteredCost"
      ],
      "description": "This function gives the cost of a metered offer for one period, from the usage of each meter in that period. A meter with no usage costs zero. The free amount of a meter comes off its usage first, less `freeUsed`. The tiers then count the rest of the usage from zero. A committed term adds its upfront money times the period over the length.",
      "params": [
        "observation",
        "usage",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "observation": {
            "$ref": "#/$defs/MeteredObservation"
          },
          "usage": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/Quantity"
            }
          },
          "options": {
            "$ref": "#/$defs/MeteredCostOptions"
          }
        },
        "required": [
          "observation",
          "usage"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/MeteredCost"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "meteredKindOf",
      "path": [
        "market",
        "meteredKindOf"
      ],
      "description": "This function gives the kind of the metered amount of the unit of a metered price, for example `time` for `USD/h` and `data-time` for `USD/(GiB·mo)`.",
      "params": [
        "unit"
      ],
      "input": {
        "type": "object",
        "properties": {
          "unit": {
            "type": "string"
          }
        },
        "required": [
          "unit"
        ],
        "additionalProperties": false
      },
      "output": {
        "enum": [
          "count",
          "data",
          "data-time",
          "time"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "offerId",
      "path": [
        "market",
        "offerId"
      ],
      "description": "This function gives the id of an offer: the name of its source, a colon, and the id at the source.",
      "params": [
        "source",
        "sourceId"
      ],
      "input": {
        "type": "object",
        "properties": {
          "source": {
            "type": "string"
          },
          "sourceId": {
            "type": "string"
          }
        },
        "required": [
          "source",
          "sourceId"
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
      "name": "offersOfPart",
      "path": [
        "market",
        "offersOfPart"
      ],
      "description": "This function gives the latest observation of each offer of the part, in the order of the offer ids.",
      "params": [
        "observations",
        "want"
      ],
      "input": {
        "type": "object",
        "properties": {
          "observations": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Observation"
            }
          },
          "want": {
            "$ref": "#/$defs/PartWant"
          }
        },
        "required": [
          "observations",
          "want"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Observation"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "offersPart",
      "path": [
        "market",
        "offersPart"
      ],
      "description": "This function tells if an offer is an offer of the part. One part number of the offer must have a brand of the want and start with a part number of the want. `foldCode` folds each text before the comparison. A part number of another maker does not match: many makers use short numbers like `A1383`.",
      "params": [
        "offer",
        "want"
      ],
      "input": {
        "type": "object",
        "properties": {
          "offer": {
            "type": "object",
            "properties": {
              "partNumbers": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/PartNumber"
                }
              }
            },
            "required": [
              "partNumbers"
            ]
          },
          "want": {
            "$ref": "#/$defs/PartWant"
          }
        },
        "required": [
          "offer",
          "want"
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
      "name": "parseGtin",
      "path": [
        "market",
        "parseGtin"
      ],
      "description": "This function gives the GTIN-14 form of a GTIN, or null. It removes the spaces and the hyphens first. It refuses a length other than 8, 12, 13 or 14 digits, a wrong check digit, and a GTIN of zeros only.",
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
      "name": "parseOsmRef",
      "path": [
        "market",
        "parseOsmRef"
      ],
      "description": "This function gives the element of a text as `node/123`, or `undefined` for a different text.",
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
            "$ref": "#/$defs/OsmRef"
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
      "name": "parseSize",
      "path": [
        "market",
        "parseSize"
      ],
      "description": "This function reads the size of an item from the text of a seller.",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string",
            "description": "The size text, for example `24 ct / 16.9 fl oz`"
          }
        },
        "required": [
          "text"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Size"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "permitsHistory",
      "path": [
        "market",
        "permitsHistory"
      ],
      "description": "This function tells if the terms permit a stored history of the readings of a source.",
      "params": [
        "terms"
      ],
      "input": {
        "type": "object",
        "properties": {
          "terms": {
            "$ref": "#/$defs/SourceTerms"
          }
        },
        "required": [
          "terms"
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
      "name": "permitsTrend",
      "path": [
        "market",
        "permitsTrend"
      ],
      "description": "This function tells if the terms permit a trend of the prices of a source: a history and a model of prices.",
      "params": [
        "terms"
      ],
      "input": {
        "type": "object",
        "properties": {
          "terms": {
            "$ref": "#/$defs/SourceTerms"
          }
        },
        "required": [
          "terms"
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
      "name": "planReads",
      "path": [
        "market",
        "planReads"
      ],
      "description": "This function plans one pass of a watch. An entry is due when it has no last read, or when its interval has passed since its last read. An entry with no interval is not due at any time. `watchProblems` gives its reason.",
      "params": [
        "entries",
        "last",
        "now",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "entries": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/WatchEntry"
            }
          },
          "last": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "string"
            },
            "description": "The instant of the last read of each entry, by name"
          },
          "now": {
            "type": "string"
          },
          "options": {
            "$ref": "#/$defs/ScheduleOptions"
          }
        },
        "required": [
          "entries",
          "last",
          "now",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ReadPlan"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readInterval",
      "path": [
        "market",
        "readInterval"
      ],
      "description": "This function gives the time from one read of an entry to the next, in milliseconds. A reading of a source with the limit `L` stays on the board until `L` after the read. The next reading arrives `slack` after the next read is due, at most. Thus the interval is the shorter of `every` and `L - slack`. Then the board has a current reading of the entry at each instant after its first read.",
      "params": [
        "entry",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "entry": {
            "$ref": "#/$defs/WatchEntry"
          },
          "options": {
            "$ref": "#/$defs/ScheduleOptions"
          }
        },
        "required": [
          "entry",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ReadInterval"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "settleBoard",
      "path": [
        "market",
        "settleBoard"
      ],
      "description": "This function settles a board at `now`. A new read replaces the last read of its entry, so an offer that the new read does not give leaves the read. Then `keepObservations` applies the terms to each read. The board drops the read of an entry that the watch does not have. Write the new board in place of the old board.",
      "params": [
        "board",
        "options",
        "read"
      ],
      "input": {
        "type": "object",
        "properties": {
          "board": {
            "$ref": "#/$defs/Board"
          },
          "options": {
            "$ref": "#/$defs/SettleOptions"
          },
          "read": {
            "$ref": "#/$defs/BoardRead",
            "description": "A new read of an entry, or none to settle the board alone"
          }
        },
        "required": [
          "board",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Settled"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "sizePrice",
      "path": [
        "market",
        "sizePrice"
      ],
      "description": "This function gives the price for each unit of the amount of a size, for example `USD/fl oz`.",
      "params": [
        "price",
        "size"
      ],
      "input": {
        "type": "object",
        "properties": {
          "price": {
            "$ref": "#/$defs/Quantity",
            "description": "The price of the whole item"
          },
          "size": {
            "$ref": "#/$defs/ReadSize",
            "description": "The size of the item that is read"
          }
        },
        "required": [
          "price",
          "size"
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
      "name": "sourceOfOffer",
      "path": [
        "market",
        "sourceOfOffer"
      ],
      "description": "This function gives the name of the source of an offer id: the text before the first colon.",
      "params": [
        "id"
      ],
      "input": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string"
          }
        },
        "required": [
          "id"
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
      "name": "unitPriceFor",
      "path": [
        "market",
        "unitPriceFor"
      ],
      "description": "This function gives the unit price for an order of `count` units. The price of the largest break at or below the count applies, or the price of the reading when no break applies.",
      "params": [
        "reading",
        "count"
      ],
      "input": {
        "type": "object",
        "properties": {
          "reading": {
            "$ref": "#/$defs/PriceReading"
          },
          "count": {
            "type": "number"
          }
        },
        "required": [
          "reading",
          "count"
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
      "name": "watchProblems",
      "path": [
        "market",
        "watchProblems"
      ],
      "description": "This function gives the problems of a watch: an entry with no interval, and two entries with one name.",
      "params": [
        "entries",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "entries": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/WatchEntry"
            }
          },
          "options": {
            "$ref": "#/$defs/ScheduleOptions"
          }
        },
        "required": [
          "entries",
          "options"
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
  "exempt": [],
  "others": {
    "classes": [],
    "values": 43,
    "types": 57
  }
};
