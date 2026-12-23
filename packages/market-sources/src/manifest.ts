// The manifest of @mark1russell7/market-sources 0.6.18, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/market-sources",
  "version": "0.6.18",
  "entry": ".",
  "namespace": [
    "market",
    "sources"
  ],
  "$defs": {
    "AverageParseResult": {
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
                "type": "string"
              }
            },
            "threshold": {
              "const": true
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
            "prices": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/AveragePrice"
              }
            },
            "notes": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "ok",
            "prices",
            "notes"
          ]
        }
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
    "AzureFilter": {
      "type": "object",
      "properties": {
        "armRegionName": {
          "type": "string"
        },
        "location": {
          "type": "string"
        },
        "meterId": {
          "type": "string"
        },
        "meterName": {
          "type": "string"
        },
        "productId": {
          "type": "string"
        },
        "skuId": {
          "type": "string"
        },
        "productName": {
          "type": "string"
        },
        "skuName": {
          "type": "string"
        },
        "serviceName": {
          "type": "string"
        },
        "serviceId": {
          "type": "string"
        },
        "serviceFamily": {
          "type": "string"
        },
        "priceType": {
          "type": "string"
        },
        "armSkuName": {
          "type": "string"
        }
      }
    },
    "AzureRegion": {
      "type": "object",
      "properties": {
        "region": {
          "type": "string",
          "description": "The programmatic name of the region, for example `westeurope`. The Azure Retail Prices API names it `armRegionName`."
        },
        "country": {
          "type": "string",
          "description": "The code of ISO 3166-1 alpha-2 of the country of the region."
        },
        "place": {
          "type": "string",
          "description": "The physical location of the region, as the list names it: a city, a state or a country."
        }
      },
      "required": [
        "region",
        "country",
        "place"
      ]
    },
    "AzureRegionsResult": {
      "type": "object",
      "properties": {
        "regions": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/AzureRegion"
          }
        },
        "notes": {
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      },
      "required": [
        "regions",
        "notes"
      ]
    },
    "AzureRegionsSource": {
      "type": "object",
      "properties": {
        "page": {
          "type": "string",
          "description": "The address of the page of the list of the regions."
        },
        "read": {
          "type": "string",
          "description": "The date of the read, as `YYYY-MM-DD`."
        },
        "terms": {
          "type": "string",
          "description": "The terms of the data. The page states no license. Thus the table keeps only facts, and no text of the page."
        },
        "attribution": {
          "type": "string",
          "description": "The attribution that each copy of the data keeps."
        }
      },
      "required": [
        "page",
        "read",
        "terms",
        "attribution"
      ]
    },
    "AzureSizeTablesResult": {
      "type": "object",
      "properties": {
        "sizes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/AzureVmSize"
          }
        },
        "includes": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The path of each include file that the page names, relative to the page. An include file can have a table too."
        },
        "notes": {
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      },
      "required": [
        "sizes",
        "includes",
        "notes"
      ]
    },
    "AzureUnit": {
      "type": "object",
      "properties": {
        "count": {
          "type": "number"
        },
        "unit": {
          "type": "string"
        }
      },
      "required": [
        "count",
        "unit"
      ]
    },
    "AzureVmSize": {
      "type": "object",
      "properties": {
        "sku": {
          "type": "string"
        },
        "vcpu": {
          "type": "number"
        },
        "memoryGiB": {
          "type": "number"
        }
      },
      "required": [
        "sku",
        "vcpu",
        "memoryGiB"
      ]
    },
    "BlsSeries": {
      "type": "object",
      "properties": {
        "series": {
          "type": "string"
        },
        "item": {
          "type": "string"
        },
        "area": {
          "type": "string"
        },
        "unit": {
          "type": "string",
          "description": "The unit of the amount of the item, a unit of `@mark1russell7/quantity`, for example `lb`."
        }
      },
      "required": [
        "series",
        "item",
        "area",
        "unit"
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
    "GeoNamesCity": {
      "type": "object",
      "properties": {
        "geonameId": {
          "type": "string",
          "description": "The GeoNames id, digits only."
        },
        "name": {
          "type": "string",
          "description": "The name of the city."
        },
        "keys": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The keys of the name, the ASCII name and each alternate name (`placeKey`)."
        },
        "country": {
          "type": "string",
          "description": "The ISO 3166-1 alpha-2 code of the country."
        },
        "admin1": {
          "type": "string",
          "description": "The admin1 code of GeoNames in the country, for example `NJ`."
        },
        "lat": {
          "type": "number",
          "description": "The latitude on WGS84, in degrees."
        },
        "lon": {
          "type": "number",
          "description": "The longitude on WGS84, in degrees."
        },
        "population": {
          "type": "number",
          "description": "The count of the people."
        }
      },
      "required": [
        "geonameId",
        "name",
        "keys",
        "country",
        "admin1",
        "lat",
        "lon",
        "population"
      ]
    },
    "KrogerAddress": {
      "type": "object",
      "properties": {
        "line1": {
          "type": "string",
          "description": "The first line of the street address."
        },
        "line2": {
          "type": "string",
          "description": "The second line of the street address, when the API gives one that is not empty."
        },
        "city": {
          "type": "string"
        },
        "state": {
          "type": "string",
          "description": "The code of the state, for example `OH`."
        },
        "zipCode": {
          "type": "string"
        }
      },
      "required": [
        "line1",
        "city",
        "state",
        "zipCode"
      ]
    },
    "KrogerLocation": {
      "type": "object",
      "properties": {
        "locationId": {
          "type": "string",
          "description": "The location id: the 3-digit division number, then the 5-digit store number."
        },
        "chain": {
          "type": "string",
          "description": "The name of the chain, for example `KROGER`."
        },
        "name": {
          "type": "string",
          "description": "The name of the location."
        },
        "address": {
          "$ref": "#/$defs/KrogerAddress",
          "description": "The address. It is undefined when the answer has no full address."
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
          "description": "The point of the store. It is undefined when the answer has no valid latitude and longitude."
        },
        "phone": {
          "type": "string",
          "description": "The phone number of the location, as the API gives it."
        }
      },
      "required": [
        "locationId",
        "name"
      ]
    },
    "KrogerLocationsResult": {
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
                "type": "string"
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
            "locations": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/KrogerLocation"
              }
            },
            "notes": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "ok",
            "locations",
            "notes"
          ]
        }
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
    "MeteredParseResult": {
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
                "type": "string"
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
            "observations": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/MeteredObservation"
              }
            },
            "notes": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "next": {
              "anyOf": [
                {
                  "type": "null"
                },
                {
                  "type": "string"
                }
              ]
            }
          },
          "required": [
            "ok",
            "observations",
            "notes",
            "next"
          ]
        }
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
    "ParseResult": {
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
                "type": "string"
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
            "observations": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Observation"
              }
            },
            "notes": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "ok",
            "observations",
            "notes"
          ]
        }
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
    "PlaceResult": {
      "type": "object",
      "properties": {
        "placed": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PlacedRegion"
          }
        },
        "unplaced": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "key": {
                "type": "string"
              },
              "reason": {
                "type": "string"
              }
            },
            "required": [
              "key",
              "reason"
            ]
          }
        }
      },
      "required": [
        "placed",
        "unplaced"
      ]
    },
    "PlacedRegion": {
      "type": "object",
      "properties": {
        "key": {
          "type": "string",
          "description": "The key of the region: `<provider>/<region id>`."
        },
        "lat": {
          "type": "number",
          "description": "The latitude on WGS84, in degrees."
        },
        "lon": {
          "type": "number",
          "description": "The longitude on WGS84, in degrees."
        },
        "geonameId": {
          "type": "string",
          "description": "The GeoNames id of the city."
        },
        "city": {
          "type": "string",
          "description": "The name of the city in GeoNames."
        }
      },
      "required": [
        "key",
        "lat",
        "lon",
        "geonameId",
        "city"
      ]
    },
    "PlanAnswers": {
      "type": "object",
      "properties": {
        "plans": {
          "type": "array",
          "items": {}
        },
        "regions": {
          "type": "array",
          "items": {}
        },
        "places": {
          "type": "array",
          "items": {}
        }
      },
      "required": [
        "plans"
      ]
    },
    "PlanListRead": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string"
        },
        "query": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          }
        },
        "items": {
          "type": "string"
        },
        "paging": {
          "$ref": "#/$defs/PlanPaging"
        }
      },
      "required": [
        "path",
        "query",
        "items",
        "paging"
      ]
    },
    "PlanNextPage": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "end"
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
              "const": "fault"
            },
            "why": {
              "type": "string"
            }
          },
          "required": [
            "kind",
            "why"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "next"
            },
            "after": {
              "type": "string"
            }
          },
          "required": [
            "kind",
            "after"
          ]
        }
      ]
    },
    "PlanPaging": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "cursor"
            },
            "param": {
              "type": "string"
            },
            "next": {
              "type": "string"
            }
          },
          "required": [
            "kind",
            "param",
            "next"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "none"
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
              "const": "page"
            },
            "param": {
              "type": "string"
            },
            "pages": {
              "type": "string"
            }
          },
          "required": [
            "kind",
            "param",
            "pages"
          ]
        }
      ]
    },
    "PlanPlaces": {
      "type": "object",
      "properties": {
        "read": {
          "$ref": "#/$defs/PlanListRead"
        },
        "id": {
          "type": "string"
        },
        "country": {
          "type": "string"
        }
      },
      "required": [
        "read",
        "id",
        "country"
      ]
    },
    "PlanProvider": {
      "type": "object",
      "properties": {
        "source": {
          "type": "string"
        },
        "provider": {
          "type": "string"
        },
        "name": {
          "type": "string"
        },
        "host": {
          "type": "string"
        },
        "paceMs": {
          "type": "number"
        },
        "currency": {
          "type": "string"
        },
        "terms": {
          "$ref": "#/$defs/SourceTerms"
        },
        "plans": {
          "$ref": "#/$defs/PlanListRead"
        },
        "id": {
          "type": "string"
        },
        "label": {
          "type": "string"
        },
        "regions": {
          "$ref": "#/$defs/PlanRegions"
        },
        "regionPrices": {
          "$ref": "#/$defs/PlanRegionPrices"
        },
        "places": {
          "$ref": "#/$defs/PlanPlaces"
        },
        "prices": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PlanTerm"
          }
        },
        "specs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PlanSpec"
          }
        }
      },
      "required": [
        "source",
        "provider",
        "name",
        "host",
        "paceMs",
        "currency",
        "terms",
        "plans",
        "id",
        "regions",
        "regionPrices",
        "prices",
        "specs"
      ]
    },
    "PlanProviderRead": {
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
                "type": "string"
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
            "provider": {
              "$ref": "#/$defs/PlanProvider"
            }
          },
          "required": [
            "ok",
            "provider"
          ]
        }
      ]
    },
    "PlanRegionPrices": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "list"
            },
            "path": {
              "type": "string"
            },
            "id": {
              "type": "string"
            }
          },
          "required": [
            "kind",
            "path",
            "id"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "map"
            },
            "path": {
              "type": "string"
            }
          },
          "required": [
            "kind",
            "path"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "none"
            }
          },
          "required": [
            "kind"
          ]
        }
      ]
    },
    "PlanRegions": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "field"
            },
            "path": {
              "type": "string"
            }
          },
          "required": [
            "kind",
            "path"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "list"
            },
            "read": {
              "$ref": "#/$defs/PlanListRead"
            },
            "plan": {
              "type": "string"
            },
            "region": {
              "type": "string"
            },
            "available": {
              "type": "string"
            }
          },
          "required": [
            "kind",
            "read",
            "plan",
            "region",
            "available"
          ]
        }
      ]
    },
    "PlanSpec": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "path": {
          "type": "string"
        },
        "unit": {
          "type": "string"
        }
      },
      "required": [
        "name",
        "path"
      ]
    },
    "PlanTerm": {
      "type": "object",
      "properties": {
        "key": {
          "type": "string"
        },
        "term": {
          "$ref": "#/$defs/PriceTerm"
        },
        "when": {
          "type": "string"
        },
        "hourly": {
          "type": "string"
        },
        "monthly": {
          "type": "string"
        },
        "regionHourly": {
          "type": "string"
        },
        "regionMonthly": {
          "type": "string"
        }
      },
      "required": [
        "key",
        "term",
        "hourly"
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
    "RegionAlias": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The name of the city."
        },
        "admin1": {
          "type": "string",
          "description": "The admin1 code of GeoNames of the city."
        },
        "reason": {
          "type": "string",
          "description": "The reason of the alias."
        }
      },
      "required": [
        "name",
        "reason"
      ]
    },
    "RegionPlace": {
      "type": "object",
      "properties": {
        "key": {
          "type": "string",
          "description": "The key of the region: `<provider>/<region id>`, for example `vultr/ams`."
        },
        "country": {
          "type": "string",
          "description": "The ISO 3166-1 alpha-2 code of the country of the region."
        },
        "name": {
          "type": "string",
          "description": "The name of the place."
        },
        "admin1": {
          "type": "string",
          "description": "The admin1 code of GeoNames of the place, when the provider gives it."
        }
      },
      "required": [
        "key",
        "country",
        "name"
      ]
    },
    "RegionPointsSource": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The name of the source."
        },
        "url": {
          "type": "string",
          "description": "The page or the file of the source."
        },
        "read": {
          "type": "string",
          "description": "The day of the read, `YYYY-MM-DD`."
        },
        "terms": {
          "type": "string",
          "description": "The license or the terms of the source."
        },
        "attribution": {
          "type": "string",
          "description": "The text of the attribution."
        }
      },
      "required": [
        "name",
        "url",
        "read",
        "terms",
        "attribution"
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
    }
  },
  "procedures": [
    {
      "name": "azureNextPage",
      "path": [
        "market",
        "sources",
        "azureNextPage"
      ],
      "description": "This function gives the link of the next page of an answer, or null. A link to another address gives null.",
      "params": [
        "answer"
      ],
      "input": {
        "type": "object",
        "properties": {
          "answer": {}
        },
        "required": [
          "answer"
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
      "name": "azurePricesUrl",
      "path": [
        "market",
        "sources",
        "azurePricesUrl"
      ],
      "description": "This function gives the URL of a read of the Azure Retail Prices API with a filter. Each field of the filter gives the term `field eq 'value'`, and the terms join with `and`. Without a currency, the API gives US dollars.",
      "params": [
        "filter",
        "currency"
      ],
      "input": {
        "type": "object",
        "properties": {
          "filter": {
            "$ref": "#/$defs/AzureFilter"
          },
          "currency": {
            "type": "string"
          }
        },
        "required": [
          "filter"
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
      "name": "azureRegion",
      "path": [
        "market",
        "sources",
        "azureRegion"
      ],
      "description": "This function gives the region of Azure with a programmatic name, for example `westeurope`. It gives `undefined` when the dataset does not have the name. The match ignores the case.",
      "params": [
        "name"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          }
        },
        "required": [
          "name"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/AzureRegion"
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
      "name": "azureRegionsDataText",
      "path": [
        "market",
        "sources",
        "azureRegionsDataText"
      ],
      "description": "This function gives the text of the data file `src/azure-regions-data.ts` from the regions and their source.",
      "params": [
        "source",
        "regions"
      ],
      "input": {
        "type": "object",
        "properties": {
          "source": {
            "$ref": "#/$defs/AzureRegionsSource"
          },
          "regions": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/AzureRegion"
            }
          }
        },
        "required": [
          "source",
          "regions"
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
      "name": "azureUnit",
      "path": [
        "market",
        "sources",
        "azureUnit"
      ],
      "description": "This function gives the unit of a unit of measure of the API, or undefined when the parser does not know it. A count with no word gives `{count}`, for example `10K` gives 10,000 of `{count}`. A word of data or time gives its unit, and `/Month` multiplies it by a month. Only `1/Hour` and `1/Month` give a time alone.",
      "params": [
        "unitOfMeasure"
      ],
      "input": {
        "type": "object",
        "properties": {
          "unitOfMeasure": {
            "type": "string"
          }
        },
        "required": [
          "unitOfMeasure"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/AzureUnit"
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
      "name": "azureVmOs",
      "path": [
        "market",
        "sources",
        "azureVmOs"
      ],
      "description": "This function gives the operating system of a row of the service `Virtual Machines` from its product name: `windows` or `linux`. The price of a machine with a Windows license is in a product with the word `Windows` in its name. The price of each other product of the service has no license of an operating system, thus the machine runs Linux.",
      "params": [
        "productName"
      ],
      "input": {
        "type": "object",
        "properties": {
          "productName": {
            "type": "string"
          }
        },
        "required": [
          "productName"
        ],
        "additionalProperties": false
      },
      "output": {
        "enum": [
          "linux",
          "windows"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "azureVmSize",
      "path": [
        "market",
        "sources",
        "azureVmSize"
      ],
      "description": "This function gives the size of a virtual machine from its ARM SKU name, for example `Standard_D2s_v5`. It gives `undefined` when the dataset does not have the name. The match ignores the case.",
      "params": [
        "armSkuName"
      ],
      "input": {
        "type": "object",
        "properties": {
          "armSkuName": {
            "type": "string"
          }
        },
        "required": [
          "armSkuName"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/AzureVmSize"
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
      "name": "bestBuyCondition",
      "path": [
        "market",
        "sources",
        "bestBuyCondition"
      ],
      "description": "This function gives the condition of a product of the Best Buy Products API. The text `New` gives `new`, a text with `refurbished` gives `refurbished`, and a pre-owned product gives `used`.",
      "params": [
        "condition",
        "preowned"
      ],
      "input": {
        "type": "object",
        "properties": {
          "condition": {},
          "preowned": {}
        },
        "required": [
          "condition",
          "preowned"
        ],
        "additionalProperties": false
      },
      "output": {
        "enum": [
          "for-parts",
          "new",
          "open-box",
          "refurbished",
          "unknown",
          "used"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "blsRequest",
      "path": [
        "market",
        "sources",
        "blsRequest"
      ],
      "description": "This function gives the request of version 1 of the API for some series, from a first year to a last year. The API gives the last three years when the request has no years.",
      "params": [
        "series",
        "years"
      ],
      "input": {
        "type": "object",
        "properties": {
          "series": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "years": {
            "type": "object",
            "properties": {
              "start": {
                "type": "number"
              },
              "end": {
                "type": "number"
              }
            },
            "required": [
              "start",
              "end"
            ]
          }
        },
        "required": [
          "series"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "method": {
            "const": "POST"
          },
          "url": {
            "type": "string"
          },
          "headers": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "string"
            }
          },
          "body": {
            "type": "string"
          }
        },
        "required": [
          "method",
          "url",
          "headers",
          "body"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "checkKrogerLocation",
      "path": [
        "market",
        "sources",
        "checkKrogerLocation"
      ],
      "description": "This function examines a location id.",
      "params": [
        "locationId"
      ],
      "input": {
        "type": "object",
        "properties": {
          "locationId": {
            "type": "string"
          }
        },
        "required": [
          "locationId"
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
      "name": "divisionsOf",
      "path": [
        "market",
        "sources",
        "divisionsOf"
      ],
      "description": "This function gives the admin1 codes of the divisions of each name, by `<country>|<placeKey of the name>`.",
      "params": [
        "rows"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rows": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "country": {
                  "type": "string"
                },
                "code": {
                  "type": "string"
                },
                "name": {
                  "type": "string"
                }
              },
              "required": [
                "country",
                "code",
                "name"
              ]
            }
          }
        },
        "required": [
          "rows"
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
                "type": "string"
              },
              "x-procedures-codec": "set"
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
      "name": "ebayCondition",
      "path": [
        "market",
        "sources",
        "ebayCondition"
      ],
      "description": "This function gives the condition of an eBay condition id, for example `3000` gives `used`. An id that the table of eBay does not have gives `unknown`.",
      "params": [
        "conditionId"
      ],
      "input": {
        "type": "object",
        "properties": {
          "conditionId": {}
        },
        "required": [
          "conditionId"
        ],
        "additionalProperties": false
      },
      "output": {
        "enum": [
          "for-parts",
          "new",
          "open-box",
          "refurbished",
          "unknown",
          "used"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "isAzurePricesUrl",
      "path": [
        "market",
        "sources",
        "isAzurePricesUrl"
      ],
      "description": "This function tells if a link goes to the Azure Retail Prices API (`AZURE_PRICES_LINK`).",
      "params": [
        "link"
      ],
      "input": {
        "type": "object",
        "properties": {
          "link": {
            "type": "string"
          }
        },
        "required": [
          "link"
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
      "name": "krogerGtin",
      "path": [
        "market",
        "sources",
        "krogerGtin"
      ],
      "description": "This function gives the GTIN-14 of a Kroger product id, or null. The id is the 13 digits of a barcode with no check digit. An id with 7 zeros or more first is not a GTIN-8 or longer, for example a PLU code of produce. An id with the GS1 prefix 02, 04 or 2 (restricted circulation) is a code of the store, for example an item by weight.",
      "params": [
        "productId"
      ],
      "input": {
        "type": "object",
        "properties": {
          "productId": {}
        },
        "required": [
          "productId"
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
      "name": "linodePlace",
      "path": [
        "market",
        "sources",
        "linodePlace"
      ],
      "description": "This function gives the place of a Linode region from its label. The label is `<city>, <code>`, and a city with two regions has a number, for example `London 2, UK`. In the United States, the code is the code of the state.",
      "params": [
        "id",
        "label",
        "country"
      ],
      "input": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string"
          },
          "label": {
            "type": "string"
          },
          "country": {
            "type": "string"
          }
        },
        "required": [
          "id",
          "label",
          "country"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RegionPlace"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseAzureRegionsPage",
      "path": [
        "market",
        "sources",
        "parseAzureRegionsPage"
      ],
      "description": "This function reads the tables of the page of the list of the regions of Azure, as HTML. A table that has the heads `Physical location`, `Geography` and `Programmatic name` gives one region for each row. The country comes from the geography, or from the physical location for a geography of more than one country. A region in two tables gives one region. A row with no valid name or no known country gives a note, and a region with two places gives a note.",
      "params": [
        "html"
      ],
      "input": {
        "type": "object",
        "properties": {
          "html": {
            "type": "string"
          }
        },
        "required": [
          "html"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/AzureRegionsResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseAzureRetailPricePages",
      "path": [
        "market",
        "sources",
        "parseAzureRetailPricePages"
      ],
      "description": "This function reads the pages of one read of the Azure Retail Prices API at the instant `at`. Each SKU in a region on a term gives one offer, with a meter for each meter of the SKU. The `next` of the result is the link of the last page.",
      "params": [
        "answers",
        "at"
      ],
      "input": {
        "type": "object",
        "properties": {
          "answers": {
            "type": "array",
            "items": {}
          },
          "at": {
            "type": "string"
          }
        },
        "required": [
          "answers",
          "at"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/MeteredParseResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseAzureRetailPrices",
      "path": [
        "market",
        "sources",
        "parseAzureRetailPrices"
      ],
      "description": "This function reads one page of the Azure Retail Prices API (`GET /api/retail/prices`) at the instant `at`. The prices of one SKU can continue on the next page: `parseAzureRetailPricePages` reads all the pages together.",
      "params": [
        "answer",
        "at"
      ],
      "input": {
        "type": "object",
        "properties": {
          "answer": {},
          "at": {
            "type": "string"
          }
        },
        "required": [
          "answer",
          "at"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/MeteredParseResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseAzureSizeTables",
      "path": [
        "market",
        "sources",
        "parseAzureSizeTables"
      ],
      "description": "This function reads the size tables of one page of the Azure documentation in Markdown. A size table has the columns `Size Name`, `vCPUs` and `Memory (GiB)` or `Memory (GB)`. A row that has no `Standard_` name, or no count of vCPUs and memory, gives a note.",
      "params": [
        "markdown"
      ],
      "input": {
        "type": "object",
        "properties": {
          "markdown": {
            "type": "string"
          }
        },
        "required": [
          "markdown"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/AzureSizeTablesResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseBestBuyOpenBox",
      "path": [
        "market",
        "sources",
        "parseBestBuyOpenBox"
      ],
      "description": "This function reads the answer of the Best Buy Open Box API (`GET /beta/products/{sku}/openBox`, or a search of `/beta/products/openBox(...)`) at the instant `at`. Each open-box offer of a SKU gives one observation, with the source id `{sku}/open-box/{listingId}`.",
      "params": [
        "answer",
        "at"
      ],
      "input": {
        "type": "object",
        "properties": {
          "answer": {},
          "at": {
            "type": "string"
          }
        },
        "required": [
          "answer",
          "at"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ParseResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseBestBuyProduct",
      "path": [
        "market",
        "sources",
        "parseBestBuyProduct"
      ],
      "description": "This function reads the answer of one product of the Best Buy Products API (`GET /v1/products/{sku}.json`) at the instant `at`.",
      "params": [
        "answer",
        "at"
      ],
      "input": {
        "type": "object",
        "properties": {
          "answer": {},
          "at": {
            "type": "string"
          }
        },
        "required": [
          "answer",
          "at"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ParseResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseBestBuyProducts",
      "path": [
        "market",
        "sources",
        "parseBestBuyProducts"
      ],
      "description": "This function reads the answer of a search of the Best Buy Products API (`GET /v1/products(...)?format=json`) at the instant `at`. The answer has its products in the list `products`, in the page form and in the cursor form.",
      "params": [
        "answer",
        "at"
      ],
      "input": {
        "type": "object",
        "properties": {
          "answer": {},
          "at": {
            "type": "string"
          }
        },
        "required": [
          "answer",
          "at"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ParseResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseBlsSeries",
      "path": [
        "market",
        "sources",
        "parseBlsSeries"
      ],
      "description": "This function reads an answer of version 1 of the BLS Public Data API for series of average prices.",
      "params": [
        "json",
        "at",
        "known"
      ],
      "input": {
        "type": "object",
        "properties": {
          "json": {
            "description": "The JSON of the answer"
          },
          "at": {
            "type": "string",
            "description": "The instant of the answer"
          },
          "known": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/BlsSeries"
            },
            "description": "The known series. The default is `BLS_STAPLES`."
          }
        },
        "required": [
          "json",
          "at"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/AverageParseResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseDigiKeyKeywordSearch",
      "path": [
        "market",
        "sources",
        "parseDigiKeyKeywordSearch"
      ],
      "description": "This function reads the answer of `KeywordSearch` of the Digi-Key Product Information API v4 (`POST /products/v4/search/keyword`) at the instant `at`. It reads the lists `Products` and `ExactMatches`, and an offer in both lists counts once.",
      "params": [
        "answer",
        "at"
      ],
      "input": {
        "type": "object",
        "properties": {
          "answer": {},
          "at": {
            "type": "string"
          }
        },
        "required": [
          "answer",
          "at"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ParseResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseDigiKeyProductDetails",
      "path": [
        "market",
        "sources",
        "parseDigiKeyProductDetails"
      ],
      "description": "This function reads the answer of `ProductDetails` of the Digi-Key Product Information API v4 (`GET /products/v4/search/{productNumber}/productdetails`) at the instant `at`. Each variation of the product (a package type) gives one observation. The currency comes from `SearchLocaleUsed.Currency`.",
      "params": [
        "answer",
        "at"
      ],
      "input": {
        "type": "object",
        "properties": {
          "answer": {},
          "at": {
            "type": "string"
          }
        },
        "required": [
          "answer",
          "at"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ParseResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseEbayItem",
      "path": [
        "market",
        "sources",
        "parseEbayItem"
      ],
      "description": "This function reads the answer of `getItem` of the eBay Browse API (`GET /buy/browse/v1/item/{item_id}`) at the instant `at`. It gives one observation, or a note when the item does not map to an offer.",
      "params": [
        "answer",
        "at"
      ],
      "input": {
        "type": "object",
        "properties": {
          "answer": {},
          "at": {
            "type": "string"
          }
        },
        "required": [
          "answer",
          "at"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ParseResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseEbaySearch",
      "path": [
        "market",
        "sources",
        "parseEbaySearch"
      ],
      "description": "This function reads the answer of `search` of the eBay Browse API (`GET /buy/browse/v1/item_summary/search`) at the instant `at`. An answer with no results has the `total` 0 and no `itemSummaries`, and it gives no observations.",
      "params": [
        "answer",
        "at"
      ],
      "input": {
        "type": "object",
        "properties": {
          "answer": {},
          "at": {
            "type": "string"
          }
        },
        "required": [
          "answer",
          "at"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ParseResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseGeoNamesCities",
      "path": [
        "market",
        "sources",
        "parseGeoNamesCities"
      ],
      "description": "This function reads the cities table of GeoNames (for example `cities15000.txt`): one row of 19 columns for each place, divided by tabs. It keeps only the populated places (the feature class `P`). It skips a row with no id, no country or no point.",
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
          "$ref": "#/$defs/GeoNamesCity"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseKrogerLocation",
      "path": [
        "market",
        "sources",
        "parseKrogerLocation"
      ],
      "description": "This function reads the answer of Location details of the Kroger Locations API (`GET /v1/locations/{id}`). It gives one location, or none with a note.",
      "params": [
        "answer"
      ],
      "input": {
        "type": "object",
        "properties": {
          "answer": {}
        },
        "required": [
          "answer"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/KrogerLocationsResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseKrogerLocations",
      "path": [
        "market",
        "sources",
        "parseKrogerLocations"
      ],
      "description": "This function reads the answer of Location search of the Kroger Locations API (`GET /v1/locations`). The order of the locations is the order of the answer. The API has no pages: one answer has all the results.",
      "params": [
        "answer"
      ],
      "input": {
        "type": "object",
        "properties": {
          "answer": {}
        },
        "required": [
          "answer"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/KrogerLocationsResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseKrogerProduct",
      "path": [
        "market",
        "sources",
        "parseKrogerProduct"
      ],
      "description": "This function reads the answer of Product details of the Kroger Products API (`GET /v1/products/{id}`) at the instant `at`. The request had the location id `locationId`, because the API gives a price only for a location. Each item of the product is one offer at that location.",
      "params": [
        "answer",
        "at",
        "locationId"
      ],
      "input": {
        "type": "object",
        "properties": {
          "answer": {},
          "at": {
            "type": "string"
          },
          "locationId": {
            "type": "string"
          }
        },
        "required": [
          "answer",
          "at",
          "locationId"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ParseResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseKrogerProducts",
      "path": [
        "market",
        "sources",
        "parseKrogerProducts"
      ],
      "description": "This function reads the answer of Product search of the Kroger Products API (`GET /v1/products`) at the instant `at`. The request had the location id `locationId`. An answer with no results has an empty `data`.",
      "params": [
        "answer",
        "at",
        "locationId"
      ],
      "input": {
        "type": "object",
        "properties": {
          "answer": {},
          "at": {
            "type": "string"
          },
          "locationId": {
            "type": "string"
          }
        },
        "required": [
          "answer",
          "at",
          "locationId"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ParseResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parsePlanLists",
      "path": [
        "market",
        "sources",
        "parsePlanLists"
      ],
      "description": "This function reads the answers of a plan list at the instant `at`. It gives one metered offer for each plan, available region and price term. A provider with regions of the kind `list` needs the pages of that list. A provider with a list of places needs the pages of that list, and each offer gets the country of its region. The result has no link of a next page: the client reads each page of a list before the parse.",
      "params": [
        "provider",
        "answers",
        "at"
      ],
      "input": {
        "type": "object",
        "properties": {
          "provider": {
            "$ref": "#/$defs/PlanProvider"
          },
          "answers": {
            "$ref": "#/$defs/PlanAnswers"
          },
          "at": {
            "type": "string"
          }
        },
        "required": [
          "provider",
          "answers",
          "at"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/MeteredParseResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parsePlanProvider",
      "path": [
        "market",
        "sources",
        "parsePlanProvider"
      ],
      "description": "This function examines a provider record, for example a record from a JSON file.",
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
        "$ref": "#/$defs/PlanProviderRead"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "placeKey",
      "path": [
        "market",
        "sources",
        "placeKey"
      ],
      "description": "This function gives the key of a name: no accents, lower case, one space between the words.",
      "params": [
        "name"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          }
        },
        "required": [
          "name"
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
      "name": "placeRegions",
      "path": [
        "market",
        "sources",
        "placeRegions"
      ],
      "description": "This function gives the point of each region from the cities of GeoNames.",
      "params": [
        "places",
        "cities",
        "divisions",
        "aliases"
      ],
      "input": {
        "type": "object",
        "properties": {
          "places": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/RegionPlace"
            },
            "description": "The place of each region, as its provider names it"
          },
          "cities": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/GeoNamesCity"
            },
            "description": "The cities of GeoNames (`parseGeoNamesCities`)"
          },
          "divisions": {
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
                    "type": "string"
                  },
                  "x-procedures-codec": "set"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            "x-procedures-codec": "map",
            "description": "The admin1 codes of the divisions of each name, by `<country>|<placeKey of the name>`"
          },
          "aliases": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/RegionAlias"
            },
            "description": "The city of each region whose provider names an area"
          }
        },
        "required": [
          "places",
          "cities",
          "divisions"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PlaceResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "planListUrl",
      "path": [
        "market",
        "sources",
        "planListUrl"
      ],
      "description": "This function gives the address of one page of a list of a provider. `after` is the value of the paging parameter of the page. Without it, the address is the address of the first page.",
      "params": [
        "provider",
        "read",
        "after"
      ],
      "input": {
        "type": "object",
        "properties": {
          "provider": {
            "$ref": "#/$defs/PlanProvider"
          },
          "read": {
            "$ref": "#/$defs/PlanListRead"
          },
          "after": {
            "type": "string"
          }
        },
        "required": [
          "provider",
          "read"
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
      "name": "planNextPage",
      "path": [
        "market",
        "sources",
        "planNextPage"
      ],
      "description": "This function gives the page after an answer. `page` is the number of the page of the answer, from 1. A paging field that is missing or of a wrong type gives a fault, not the end. A part of a list gives wrong offers. A cursor of empty text or null is the end.",
      "params": [
        "read",
        "answer",
        "page"
      ],
      "input": {
        "type": "object",
        "properties": {
          "read": {
            "$ref": "#/$defs/PlanListRead"
          },
          "answer": {},
          "page": {
            "type": "number"
          }
        },
        "required": [
          "read",
          "answer",
          "page"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PlanNextPage"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "redact",
      "path": [
        "market",
        "sources",
        "redact"
      ],
      "description": "This function puts `SECRET_MARK` in the place of each secret and of its forms in a URL and in a form body. It uses `redactSecrets` of `@mark1russell7/text`. Then it cuts the text to `MESSAGE_LIMIT`. Each client gives it to the send as its `redact`.",
      "params": [
        "text",
        "secrets"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          },
          "secrets": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "text",
          "secrets"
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
      "name": "regionPoint",
      "path": [
        "market",
        "sources",
        "regionPoint"
      ],
      "description": "This function gives the point of the place of a region on WGS84, or `undefined` for a region with no point.",
      "params": [
        "provider",
        "region"
      ],
      "input": {
        "type": "object",
        "properties": {
          "provider": {
            "type": "string"
          },
          "region": {
            "type": "string"
          }
        },
        "required": [
          "provider",
          "region"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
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
            ]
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
      "name": "regionPointsDataText",
      "path": [
        "market",
        "sources",
        "regionPointsDataText"
      ],
      "description": "This function gives the text of the file `src/region-points-data.ts`.",
      "params": [
        "sources",
        "placed"
      ],
      "input": {
        "type": "object",
        "properties": {
          "sources": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/RegionPointsSource"
            }
          },
          "placed": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PlacedRegion"
            }
          }
        },
        "required": [
          "sources",
          "placed"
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
    }
  ],
  "exempt": [
    {
      "name": "createAzureClient",
      "reason": "function-parameter",
      "detail": "options.transport: Transport<S>"
    },
    {
      "name": "createBestBuyClient",
      "reason": "function-parameter",
      "detail": "options.transport: Transport<S>"
    },
    {
      "name": "createBlsClient",
      "reason": "function-parameter",
      "detail": "options.transport: Transport<S>"
    },
    {
      "name": "createDigiKeyClient",
      "reason": "function-parameter",
      "detail": "options.transport: Transport<S>"
    },
    {
      "name": "createEbayClient",
      "reason": "function-parameter",
      "detail": "options.transport: Transport<S>"
    },
    {
      "name": "createKrogerClient",
      "reason": "function-parameter",
      "detail": "options.transport: Transport<S>"
    },
    {
      "name": "createKrogerLocationClient",
      "reason": "function-parameter",
      "detail": "options.transport: Transport<S>"
    },
    {
      "name": "createPlanClient",
      "reason": "function-parameter",
      "detail": "options.transport: Transport<S>"
    }
  ],
  "others": {
    "classes": [
      "ApiError"
    ],
    "values": 82,
    "types": 62
  }
};
