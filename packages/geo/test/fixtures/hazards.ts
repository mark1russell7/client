/**
 * Made-up answers in the form of the three hazard feeds: the NWS alerts, the USGS event service and
 * the archive of FEMA IPAWS.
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

export const archiveAnswer = {
  metadata: { skip: 0, top: 1, count: 0, entityname: "IpawsArchivedAlerts" },
  IpawsArchivedAlerts: [
    {
      id: "0d0ff5b2-0000-4000-8000-000000000001",
      identifier: "TEST-1",
      sender: "alerts@example.org",
      sent: "2026-05-01T21:20:00.000Z",
      status: "Actual",
      msgType: "Alert",
      info: [
        {
          language: "en-US",
          event: "Flash Flood Warning",
          urgency: "Immediate",
          severity: "Severe",
          certainty: "Likely",
          headline: "Flash flood until 8 PM",
          instruction: null,
          expires: "2026-05-02T01:00:00.000Z",
          senderName: "Test County",
          area: [{ areaDesc: "Shawnee, KS", polygon: "Y" }, { geocode: [] }],
        },
      ],
    },
  ],
};
