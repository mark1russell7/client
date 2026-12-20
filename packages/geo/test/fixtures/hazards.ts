/**
 * Made-up answers in the form of the two hazard feeds: the NWS alerts and the USGS event service.
 */

export const nwsAnswer = {
  type: "FeatureCollection",
  updated: "2026-05-01T21:20:00+00:00",
  features: [
    {
      type: "Feature",
      properties: {
        id: "urn:oid:test.1",
        event: "Tornado Warning",
        severity: "Extreme",
        urgency: "Immediate",
        certainty: "Observed",
        areaDesc: "Shawnee, KS",
        status: "Actual",
        headline: "Tornado Warning until 5 PM",
        expires: "2026-05-01T17:00:00-05:00",
        ends: null,
        senderName: "NWS Topeka KS",
      },
    },
  ],
};

export const earthquakeAnswer = {
  type: "FeatureCollection",
  metadata: { count: 1 },
  features: [
    {
      type: "Feature",
      id: "us7000test",
      properties: {
        mag: 4.2,
        place: "10 km N of Test, Oklahoma",
        time: 1_777_000_000_000,
        url: "https://earthquake.usgs.gov/earthquakes/eventpage/us7000test",
        status: "reviewed",
        type: "earthquake",
        tsunami: 0,
        alert: null,
      },
      geometry: { type: "Point", coordinates: [-97.1, 36.5, 5] },
    },
  ],
};
