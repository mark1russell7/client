import { describe, expect, it } from "vitest";
import { createPagePush, PagePushError, pagePushSupport, type PagePush, type PagePushBrowser } from "./web-push-page.js";

const ENDPOINT = "https://push.test/one";
const WORKER = { url: "/push-worker.js", scope: "/inbox/" };

interface World {
  readonly push: PagePush;
  /** The calls to the server, the registrations and the unsubscribes, in their order. */
  readonly seen: unknown[];
}

/** This function gives a browser with a service worker and a server. `subscribed` tells if the browser has a subscription at the start. */
function world(how: { subscribed?: boolean; permission?: string; publicKey?: string | null; keys?: Record<string, string> | undefined; activeAfter?: number } = {}): World {
  const seen: unknown[] = [];
  let looks = 0;
  const subscription = {
    endpoint: ENDPOINT,
    toJSON: () => ("keys" in how ? (how.keys === undefined ? {} : { keys: how.keys }) : { keys: { p256dh: "p", auth: "a" } }),
    unsubscribe: async () => {
      seen.push("unsubscribe");
      throw new Error("the browser failed");
    },
  };
  let current = how.subscribed === true ? subscription : null;
  const registration = {
    get active() {
      return looks++ >= (how.activeAfter ?? 0) ? {} : null;
    },
    pushManager: {
      getSubscription: async () => current,
      subscribe: async (options: { applicationServerKey: Uint8Array }) => {
        seen.push(["subscribe", [...options.applicationServerKey], looks]);
        return (current = subscription);
      },
    },
  };
  const browser: PagePushBrowser = {
    navigator: {
      serviceWorker: {
        register: async (url, options) => {
          seen.push(["register", url, options.scope]);
          return registration;
        },
        getRegistration: async (scope) => (scope === WORKER.scope ? registration : undefined),
      },
    },
    Notification: { permission: how.permission ?? "granted" },
    PushManager: {},
  };
  const server = {
    status: async (endpoint?: string) => {
      seen.push(["status", endpoint]);
      return { on: true, devices: 2, publicKey: how.publicKey === undefined ? "AQL_" : how.publicKey };
    },
    on: async (value: unknown) => {
      seen.push(["on", value]);
      return "on";
    },
    off: async (endpoint: string) => {
      seen.push(["off", endpoint]);
      return "off";
    },
  };
  return { push: createPagePush({ browser, server, worker: WORKER, pollMs: 0 }), seen };
}

describe("the notifications of one browser", () => {
  it("gives the state of the server for the subscription of this browser", async () => {
    const one = world({ subscribed: true });
    expect(await one.push.state()).toEqual({ on: true, devices: 2 });
    expect(one.seen).toEqual([["status", ENDPOINT]]);
  });

  it("is off when the browser has no permission, also when the server has a subscription", async () => {
    expect(await world({ permission: "default" }).push.state()).toEqual({ on: false, devices: 2 });
  });

  it("waits for the worker, subscribes with the key of the server and sends the subscription", async () => {
    const one = world({ activeAfter: 3 });
    expect(await one.push.on(Promise.resolve("granted"))).toBe("on");
    expect(one.seen).toEqual([["status", undefined], ["register", WORKER.url, WORKER.scope], ["subscribe", [1, 2, 255], 4], ["on", { endpoint: ENDPOINT, p256dh: "p", auth: "a" }]]);
  });

  it("refuses with a text for the reader, and gives the server no subscription", async () => {
    const cases: readonly (readonly [World, string | undefined, string, RegExp])[] = [
      [world({ permission: "denied" }), "granted", "blocked", /blocked for this site/],
      [world(), "denied", "denied", /did not allow/],
      [world(), undefined, "denied", /did not allow/],
      [world({ publicKey: null }), "granted", "no-key", /no push key/],
      [world({ keys: undefined }), "granted", "no-keys", /no keys/],
    ];
    for (const [one, asked, kind, message] of cases) {
      const error = await one.push.on(asked === undefined ? undefined : Promise.resolve(asked)).catch((thrown: unknown) => thrown);
      expect(error, kind).toBeInstanceOf(PagePushError);
      expect(error).toMatchObject({ kind, message: expect.stringMatching(message) as unknown });
      expect(one.seen.filter((call) => (call as unknown[])[0] === "on")).toEqual([]);
    }
  });

  it("removes the subscription at the server and in the browser, also when the browser fails, and does nothing with no subscription", async () => {
    const one = world({ subscribed: true });
    expect(await one.push.off()).toBe("off");
    expect(one.seen).toEqual([["off", ENDPOINT], "unsubscribe"]);
    const none = world();
    expect(await none.push.off()).toEqual({ removed: false });
    expect(none.seen).toEqual([]);
  });
});

describe("the support of a browser", () => {
  const phone = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)";
  const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)";

  it("tells an iPhone and an iPad to use the Home Screen", () => {
    expect(pagePushSupport({ navigator: { userAgent: phone } })).toBe("home-screen");
    expect(pagePushSupport({ navigator: { userAgent: mac, maxTouchPoints: 5 } })).toBe("home-screen");
    expect(pagePushSupport({ navigator: { userAgent: phone, standalone: true } })).toBe("none");
    expect(pagePushSupport({ navigator: { userAgent: phone }, matchMedia: () => ({ matches: true }) })).toBe("none");
  });

  it("gives none for each other browser with no web push", async () => {
    expect(pagePushSupport({ navigator: { userAgent: mac, maxTouchPoints: 0 } })).toBe("none");
    expect(pagePushSupport({})).toBe("none");
    const push = createPagePush({ browser: {}, worker: WORKER, server: { status: async () => ({}), on: async () => undefined, off: async () => undefined } });
    await expect(push.on(Promise.resolve("granted"))).rejects.toMatchObject({ kind: "none" });
    expect(await push.state()).toEqual({ on: false, devices: 0 });
  });
});
