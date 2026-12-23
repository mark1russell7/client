/** Answers of the services in their documented shapes, with values made for the tests. */

import { AZURE_PRICES_URL } from "@mark1russell7/market-sources";

/** The instant of the reads. */
export const AT = "2026-12-01T00:00:00.000Z";

/** This function gives a page of the Azure price service: one meter for each price, in one SKU for each. */
export function azurePage(prices: readonly number[], next: string | null = null): object {
  return {
    BillingCurrency: "USD",
    Items: prices.map((price, at) => ({
      currencyCode: "USD",
      tierMinimumUnits: 0,
      retailPrice: price,
      unitPrice: price,
      armRegionName: "eastus",
      location: "US East",
      effectiveStartDate: "2024-01-01T00:00:00Z",
      meterId: `meter-${price}`,
      meterName: "D2s v5",
      productId: "DZH000",
      skuId: `DZH000/${price}-${at}`,
      productName: "Virtual Machines Dsv5 Series",
      skuName: "D2s v5",
      serviceName: "Virtual Machines",
      serviceId: "DZH001",
      serviceFamily: "Compute",
      unitOfMeasure: "1 Hour",
      type: "Consumption",
      isPrimaryMeterRegion: true,
      armSkuName: "Standard_D2s_v5",
    })),
    NextPageLink: next,
    Count: prices.length,
  };
}

/** The address of a second page. */
export const NEXT_PAGE = `${AZURE_PRICES_URL}?api-version=2023-01-01-preview&$skip=1000`;

/** An answer of the statistics service: one month of one series. */
export const blsAnswer: object = {
  status: "REQUEST_SUCCEEDED",
  responseTime: 1,
  message: [],
  Results: { series: [{ seriesID: "APU0000701312", data: [{ year: "2026", period: "M10", periodName: "October", value: "1.101", footnotes: [{}] }] }] },
};

/** The two lists of Vultr: one plan in one region. */
export const vultrPlans: object = {
  plans: [{ id: "vc2-1c-1gb", vcpu_count: 1, ram: 1024, disk: 25, disk_count: 1, bandwidth: 1024, monthly_cost: 5, hourly_cost: 0.007, type: "vc2", locations: ["ewr"], deploy_ondemand: true, deploy_preemptible: false }],
  meta: { total: 1, links: { next: "", prev: "" } },
};
export const vultrRegions: object = {
  regions: [{ id: "ewr", city: "New Jersey", country: "US", continent: "North America", options: [] }],
  meta: { total: 1, links: { next: "", prev: "" } },
};
