/** A host with the talks of the demo, in this process. */

import { Client, createRegistry, LocalTransport, type ProcedureModule } from "@procedures/client";
import type { OrderTalkState, OrderView, TalkHostOptions, TalkOutput } from "../src/index.js";
import { createTalkModule } from "../src/index.js";

/** The answer of an order talk. */
export interface OrderAnswer extends TalkOutput {
  readonly state: OrderTalkState;
  readonly view: OrderView;
}

/** This function gives a caller for the talks. Each state goes through JSON, as it goes over a network. */
export function hostOf(options: TalkHostOptions, ...modules: ProcedureModule[]) {
  const client = new Client({ transport: new LocalTransport({ registry: createRegistry(...modules, createTalkModule(options)) }) });
  const call = async <T>(operation: string, input: unknown): Promise<T> => JSON.parse(JSON.stringify(await client.call({ service: "talk", operation }, input))) as T;
  return {
    start: <T = OrderAnswer>(talk: string): Promise<T> => call<T>("start", { talk }),
    turn: <T = OrderAnswer>(talk: string, state: unknown, text: string, unheard?: number): Promise<T> => call<T>("turn", { talk, state, text, unheard }),
    /** This function does a talk to its end, and gives each answer. */
    async talk(talk: string, person: readonly string[]): Promise<OrderAnswer[]> {
      const answers = [await call<OrderAnswer>("start", { talk })];
      for (const text of person) answers.push(await call<OrderAnswer>("turn", { talk, state: answers.at(-1)!.state, text }));
      return answers;
    },
  };
}
