/**
 * The network state of a browser, for the waits of an upload. The package compiles with no library of the DOM, so this
 * file declares the shapes that it uses.
 */

/** The network state that an upload reads. */
export interface MediaNetwork {
  /** This function gives false only when the device has no network. */
  online(): boolean;
  /** This function adds a listener for the return of the network. The result removes the listener. */
  onOnline(listener: () => void): () => void;
}

interface BrowserGlobals {
  readonly navigator?: { readonly onLine?: unknown };
  addEventListener?(type: "online", listener: () => void): void;
  removeEventListener?(type: "online", listener: () => void): void;
}

/** This function gives the network state of the browser, or undefined where the platform has none, for example in Node.js. */
export function browserNetwork(): MediaNetwork | undefined {
  const web = globalThis as unknown as BrowserGlobals;
  if (typeof web.navigator?.onLine !== "boolean" || typeof web.addEventListener !== "function") return undefined;
  return {
    online: () => web.navigator?.onLine !== false,
    onOnline(listener) {
      web.addEventListener?.("online", listener);
      return () => web.removeEventListener?.("online", listener);
    },
  };
}
