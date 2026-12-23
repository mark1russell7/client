/** The part that gives a reader of definitions to an adapter. An adapter file does not know its reader. */

import type { StoreAdapter } from "../contract/adapter.js";
import type { StoreDefinitions } from "./definitions.js";

/** A reader of the definitions of one store. It changes nothing in the store. */
export type DefinitionsReader = () => Promise<StoreDefinitions>;

/** This function gives an adapter that can also read the definitions of its store. */
export function withDefinitions(adapter: StoreAdapter, definitions: DefinitionsReader): StoreAdapter {
  return { ...adapter, definitions };
}
