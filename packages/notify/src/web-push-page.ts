/**
 * The web push of a page: the state of this browser, and the start and the stop of its notifications. The server half is
 * `@procedures/notify/web-push`.
 *
 * - The page asks for the permission in the click of the reader, before it loads this module. iOS refuses a request after an await.
 * - The module has no state and no import. It gets the parts of the browser and the calls of the server as input.
 * - The server keeps the subscription of each browser. Its endpoint is a secret.
 */

/** The push subscription of a browser, as this module uses it. */
export interface PagePushSubscription {
  readonly endpoint: string;
  toJSON(): { readonly keys?: Readonly<Record<string, string>> };
  unsubscribe(): Promise<boolean>;
}

/** The registration of the service worker that shows the notifications. */
export interface PagePushRegistration {
  readonly active?: unknown;
  readonly pushManager: {
    getSubscription(): Promise<PagePushSubscription | null>;
    subscribe(options: { userVisibleOnly: true; applicationServerKey: Uint8Array<ArrayBuffer> }): Promise<PagePushSubscription>;
  };
}

/** The parts of the browser that this module reads. A `Window` fits it. A browser with no web push has not each of them. */
export interface PagePushBrowser {
  readonly navigator?: {
    readonly userAgent?: string;
    readonly maxTouchPoints?: number;
    readonly standalone?: boolean;
    readonly serviceWorker?: { register(url: string, options: { scope: string }): Promise<PagePushRegistration>; getRegistration(scope: string): Promise<PagePushRegistration | undefined> };
  };
  readonly Notification?: { readonly permission: string };
  readonly PushManager?: unknown;
  matchMedia?(query: string): { readonly matches: boolean };
}

/** The state of the server for a browser. */
export interface PagePushStatus {
  /** True when the server has the subscription of the endpoint. */
  readonly on?: boolean;
  /** The count of the browsers of the reader. */
  readonly devices?: number;
  /** The public VAPID key of the server, in base64url. */
  readonly publicKey?: string | null;
}

/** The calls of the page to its server. */
export interface PagePushServer {
  /** This function gives the state of an endpoint. With no endpoint, it gives the count and the key. */
  status(endpoint?: string): Promise<PagePushStatus>;
  /** This function gives the subscription to the server. */
  on(subscription: { readonly endpoint: string; readonly p256dh: string; readonly auth: string }): Promise<unknown>;
  /** This function removes the subscription at the server. */
  off(endpoint: string): Promise<unknown>;
}

/** The parts of the page that the notifications use. */
export interface PagePushOptions {
  readonly browser: PagePushBrowser;
  readonly server: PagePushServer;
  /** The address and the scope of the service worker. */
  readonly worker: { readonly url: string; readonly scope: string };
  /** The time between two looks at a new worker, in milliseconds. The default is 200. The page looks 50 times. */
  readonly pollMs?: number | undefined;
}

/**
 * The support of web push in a browser.
 * - `ok`: the browser has web push, and the reader did not block it.
 * - `home-screen`: an iPhone or an iPad has web push only for a page on the Home Screen.
 * - `blocked`: the reader blocked the notifications of the site.
 * - `none`: the browser has no web push.
 */
export type PagePushSupport = "ok" | "home-screen" | "blocked" | "none";

/** The reason that the notifications did not start. */
export type PagePushRefusal = Exclude<PagePushSupport, "ok"> | "denied" | "no-key" | "no-keys";

const TEXTS: Readonly<Record<PagePushRefusal, string>> = {
  "home-screen": "On an iPhone or an iPad, add this page to the Home Screen first (Share, then Add to Home Screen). Then open it from there.",
  blocked: "Notifications are blocked for this site. Allow them in the settings of the browser.",
  none: "This browser has no web push.",
  denied: "The browser did not allow notifications.",
  "no-key": "The server has no push key yet.",
  "no-keys": "The subscription of the browser has no keys.",
};

/** The error of a start that did not work. Its message is a text for the reader. */
export class PagePushError extends Error {
  readonly kind: PagePushRefusal;

  constructor(kind: PagePushRefusal) {
    super(TEXTS[kind]);
    this.name = "PagePushError";
    this.kind = kind;
  }
}

/** This function tells if a browser can get the notifications of a page. */
export function pagePushSupport(browser: PagePushBrowser): PagePushSupport {
  const { navigator, Notification: notification, PushManager: manager } = browser;
  if (navigator?.serviceWorker !== undefined && notification !== undefined && manager !== undefined) return notification.permission === "denied" ? "blocked" : "ok";
  const agent = navigator?.userAgent ?? "";
  // An iPad gives the user agent of a Mac, but a Mac has no touch points.
  const ios = /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && (navigator?.maxTouchPoints ?? 0) > 1);
  const installed = navigator?.standalone === true || browser.matchMedia?.("(display-mode: standalone)").matches === true;
  return ios && !installed ? "home-screen" : "none";
}

/** The notifications of one browser. */
export interface PagePush {
  /** This function tells if this browser gets the notifications of the reader, and the count of the browsers of the reader. */
  state(): Promise<{ readonly on: boolean; readonly devices: number }>;
  /** This function starts the notifications. `asked` is the answer of the reader to `Notification.requestPermission()`. */
  on(asked: Promise<string> | undefined): Promise<unknown>;
  /** This function stops the notifications of this browser. */
  off(): Promise<unknown>;
}

/** This function makes the notifications of one browser. */
export function createPagePush({ browser, server, worker, pollMs = 200 }: PagePushOptions): PagePush {
  const workers = browser.navigator?.serviceWorker;
  const subscribed = async (): Promise<PagePushSubscription | null> => (await workers?.getRegistration(worker.scope))?.pushManager.getSubscription() ?? null;
  return {
    async state() {
      const status = await server.status((await subscribed())?.endpoint);
      return { on: status.on === true && browser.Notification?.permission === "granted", devices: status.devices ?? 0 };
    },
    async on(asked) {
      const support = pagePushSupport(browser);
      if (support !== "ok") throw new PagePushError(support);
      if ((await asked) !== "granted") throw new PagePushError("denied");
      const { publicKey } = await server.status();
      if (!publicKey) throw new PagePushError("no-key");
      const registration = await workers!.register(worker.url, { scope: worker.scope });
      // A new worker must be active before a subscribe.
      for (let count = 0; count < 50 && !registration.active; count++) await new Promise((resolve) => setTimeout(resolve, pollMs));
      const key = Uint8Array.from(atob(publicKey.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0));
      const subscription = (await registration.pushManager.getSubscription()) ?? (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
      const { p256dh, auth } = subscription.toJSON().keys ?? {};
      if (p256dh === undefined || auth === undefined) throw new PagePushError("no-keys");
      return server.on({ endpoint: subscription.endpoint, p256dh, auth });
    },
    async off() {
      const subscription = await subscribed();
      if (subscription === null) return { removed: false };
      const removed = await server.off(subscription.endpoint);
      await subscription.unsubscribe().catch(() => false);
      return removed;
    },
  };
}
