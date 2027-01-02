/** The demo with a language model on this computer. The made-up server speaks the Messages API, and its first answer has a price. */

import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { Lifecycle } from "@mark1russell7/service";
import { fakeProcess } from "@mark1russell7/service/testing";
import { Client, WebSocketTransport } from "@procedures/client/browser";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createDemo, type Demo } from "../demo/host.ts";
import type { OrderAnswer } from "./host.js";

const requests: { readonly headers: IncomingHttpHeaders; readonly body: string }[] = [];
let server: Server;
let demo: Demo;
let life: Lifecycle;
beforeAll(async () => {
  process.env["ANTHROPIC_API_KEY"] = "zq-a-key-of-the-computer";
  server = createServer((request, response) => {
    let body = "";
    request.on("data", (data: Buffer) => (body += data.toString()));
    request.on("end", () => {
      requests.push({ headers: request.headers, body });
      response.setHeader("content-type", "application/json");
      const text = JSON.stringify(requests.length === 1 ? { acts: [{ type: "add", item: "cola", count: 2, price: 1 }], total: 1 } : { acts: [{ type: "add", item: "cola", count: 2 }] });
      response.end(JSON.stringify({ id: "msg_1", type: "message", role: "assistant", model: "made-up", content: [{ type: "text", text }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  demo = await createDemo({ port: 0, modelUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}` });
  life = await demo.service.run({ process: fakeProcess() });
}, 60_000);
afterAll(async () => {
  delete process.env["ANTHROPIC_API_KEY"];
  await life?.shutdown("the test ended");
  await life?.done;
  await demo?.close();
  server?.close();
});

it("reads the order with the model, and takes each price from the menu", async () => {
  const origin = new URL(demo.host.info.endpoints().find((endpoint) => endpoint.type === "http")!.address).origin;
  const client = new Client({ transport: new WebSocketTransport({ url: `${origin.replace("http", "ws")}/ws` }) });
  const call = async (operation: string, input: unknown): Promise<OrderAnswer> => (await client.call({ service: "talk", operation }, input)) as OrderAnswer;
  const { state } = await call("start", { talk: "pizza" });
  // The rules do not know these words, so the order comes from the model
  const answer = await call("turn", { talk: "pizza", state, text: "My friend and I are thirsty, the brown fizzy one for the two of us" });
  expect(answer.view).toEqual({ lines: [{ line: 1, text: "2 colas", total: "$4.50" }], total: "$4.50" });
  // The schema refuses an act with a price, so the model answers a second time
  expect(requests).toHaveLength(2);
  expect(requests[1]!.body).toContain("the schema does not allow this key");
  // The key of the computer does not go to the server, and the prices of the menu do not go to the model
  expect(JSON.stringify(requests)).not.toContain("zq-a-key");
  expect(requests[0]!.body).not.toMatch(/\$\d|dollar|2\.25/);
  // The page cannot use the model for its own text
  await expect(client.call({ service: "llm", operation: "structured" }, { prompt: "x", schema: {} })).rejects.toThrow();
  expect(requests).toHaveLength(2);
  await client.close?.();
});
