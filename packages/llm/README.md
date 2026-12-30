# @procedures/llm

[![npm](https://img.shields.io/npm/v/@procedures/llm?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/llm)

```sh
npm install @procedures/llm
```

A language model as procedures: a completion, a stream of the answer, and a structured answer that a JSON Schema accepts. The procedures send each request to the Anthropic Messages API.

## The procedures

| Procedure | What it does | Effects |
|---|---|---|
| `llm.complete` | It sends a prompt and a system text, and gives the text, the model, the stop reason and the usage. The model can use tools and procedures. | reads and writes `network` |
| `llm.stream` | It sends the same request with `"stream": true`, and gives the events of the answer as stream items. The model can use tools and procedures. | reads and writes `network` |
| `llm.structured` | It sends a prompt and a JSON Schema, and gives a value that the schema accepts. | reads and writes `network` |
| `llm.embed` | It gives one vector for each text, from an embeddings model of an OpenAI-shape API. | reads and writes `network` |
| `llm.localModels` | It gives the records of the local models that a device keeps and runs. | none |
| `llm.fetchStep` | It gives the next step of a local model file on a device, from the facts of its connection. | none |

- Each model call (`llm.complete`, `llm.stream`, `llm.structured`) declares `reads: ["network"]` and `writes: ["network"]`, with `destructive: false` and `idempotent: false`. A call sends data out of the host and costs money.
- The input has `prompt`, `system`, `model`, `maxTokens`, `temperature`, `effort`, `timeoutMs` and `fallback`.
- The default model is `claude-sonnet-5-5`. The default of `maxTokens` is 16000, and the limit counts the tokens of the thinking too.
- Some models accept only the default temperature. For such a model, the API refuses another value with an error.
- The text of `llm.complete` is the text blocks of the last answer, joined. The thinking blocks are not in it.

```ts
import "@procedures/llm/register";

const { text, usage } = await client.call(["llm", "complete"], { prompt: "Name three prime numbers.", effort: "low" });

const { value } = await client.call(["llm", "structured"], {
  prompt: "Ada Lovelace, born 1815",
  schema: { type: "object", properties: { name: { type: "string" }, born: { type: "integer" } }, required: ["name", "born"] },
});
```

## The API key

The key comes from an environment variable. The default variable is `ANTHROPIC_API_KEY`. An input cannot give a key, and the procedures remove each field that the input schema does not have.

- A variable without a value gives the error `NO_API_KEY`, before a request goes out.
- An error message does not contain the key.
- The procedures send the request with `fetch`, not through `http.request`. The input of a nested call is visible to the interceptors and to the traces of the host, and the key is in a header.

## A host with no API key

A host in a cloud can prove its identity with a token of that cloud. The Anthropic API calls this [workload identity federation](https://platform.claude.com/docs/en/manage-claude/workload-identity-federation). The entry `@procedures/llm/federation` exchanges the identity token for an access token with a short life. The host then keeps no secret.

```ts
import { createLlmModule } from "@procedures/llm/module";
import { federatedCredential, federationRuleFromEnv, googleIdentityToken } from "@procedures/llm/federation";

const rule = federationRuleFromEnv(process.env);
if (rule === undefined) throw new Error("no federation rule");
const credential = federatedCredential({ ...rule, identityToken: googleIdentityToken() });
const registry = createRegistry(createLlmModule({ credential }));
```

- `federationRuleFromEnv` reads the ids of the rule from the standard variables. These are `ANTHROPIC_FEDERATION_RULE_ID`, `ANTHROPIC_ORGANIZATION_ID`, `ANTHROPIC_SERVICE_ACCOUNT_ID` and `ANTHROPIC_WORKSPACE_ID`.
- `googleIdentityToken` asks the metadata server of a Google Cloud machine. For another cloud, give your own `identityToken` function.
- The API accepts an identity token one time, so each exchange gets a new one. The calls that wait at one time share one exchange.
- The credential keeps an access token until one minute before its end. After an answer 401, it gets a new token one time.
- Each exchange gives a span `llm.token.exchange` and a point of the histogram `llm.token.exchange.duration`. No attribute and no error message holds a token.
- `llm.embed` does not use the credential, because it sends its requests to a different API.

## Streaming

`llm.stream` sends the request with `"stream": true` and reads the server-sent events of the answer. `sseEvents` of `@procedures/http` parses the event stream. Each item has a `type`:

| Item | Event of the API | Fields |
|---|---|---|
| `start` | `message_start` | `id`, `model`, and the `usage` at the start: the tokens of the input |
| `text` | `content_block_delta` with `text_delta` | `index` of the content block, and the new `text` |
| `tool_use` | `content_block_stop` of a `tool_use` block | `index`, `id`, `name`, and the parsed `input` |
| `tool_call` | None: a procedure tool starts | `round`, `id`, `name`, `procedure` and `input`. Only an input with `procedures` gives it. |
| `tool_result` | None: a procedure tool ended | The fields of `tool_call`, and `isError` with `output` or `error`. Only an input with `procedures` gives it. |
| `stop` | `message_stop` of the last answer | `model`, `stopReason`, the full `usage`, the full `text` and the `toolUses` |

```ts
for await (const item of client.stream(["llm", "stream"], { prompt: "Write a haiku." })) {
  if (item.type === "text") process.stdout.write(item.text);
}
```

- The stream has the key rule, the injectable `fetch`, the time limit, the deadline and the abort of the other procedures.
- The usage of a `message_delta` event is cumulative. The `stop` item has the last value.
- `client.call` of a stream gives its last item. For `llm.stream`, that is the `stop` item, with the full text.
- The stream has one `stop` item, at the end. The section "Procedures as tools" tells about a stream with more than one answer.
- The procedure ignores the `ping` events, the thinking deltas and the event types that it does not know.
- A `tool_use` item gives `input: null` and the text in `partialJson` when the JSON of the input does not parse. An answer that stops at `maxTokens` can do this.
- After a server-side fallback, the `stop` item gives the fallback model.
- An `error` event gives `API_ERROR`. An overload, a rate limit and a server error are retryable.
- A stream that ends before `message_stop` gives `CONNECTION`, with `retryable: true`.
- A refusal at the end of the stream gives `REFUSAL`, as in `llm.complete`.
- The procedure declares `streaming: true` and `stream: { unbounded: false }`. The answer ends: `maxTokens` and `timeoutMs` limit it.

## Tools

`llm.complete` and `llm.stream` take `tools` and `toolChoice`.

- Each tool has `name`, `description`, `inputSchema` and `strict`. The name has 1 to 128 letters, digits, `_` and `-`. The API gets the schema as `input_schema`.
- `toolChoice` is `{ type: "auto" }` (the default), `{ type: "any" }`, `{ type: "tool", name }` or `{ type: "none" }`. The API gets it as `tool_choice`.
- `disableParallelToolUse: true` on `auto`, `any` or `tool` lets the model use at most one tool in an answer.
- The output of `llm.complete` gives each `tool_use` block of the answer in `toolUses`: `id`, `name` and `input`. The caller starts these tools.
- Claude Sonnet 5.5, Claude Opus 5.5 and Claude Fable 5.1 refuse `any` and `tool` with a 400 error. For these models, use `auto`, a clear prompt and `strict: true`.
- Two tools with the same name, a `toolChoice` without tools, and a `toolChoice` with an unknown name give `BAD_TOOL`, before a request goes out.

## Procedures as tools

With `procedures`, `llm.complete` and `llm.stream` start the tools themselves. The input names the keys of the procedures, for example `weather.current`.

```ts
const { text, toolCalls, rounds } = await client.call(["llm", "complete"], {
  prompt: "What is the weather in Paris?",
  procedures: ["weather.current"],
  maxRounds: 4,
});
```

1. Each procedure becomes a tool. The name is the key with `_` in place of each `.`, for example `weather_current`.
2. The description of the procedure and the JSON Schema of its input go to the API. The input of the procedure must be an object.
3. When the model asks for a tool, the procedure starts the tool through `ctx.client` with the input of the model.
4. The output goes back as a `tool_result`, and the next request has the answer and the results.
5. The loop continues until the model stops, or until `maxRounds` requests went out. The default of `maxRounds` is 8, and the maximum is 64.

The two procedures use one loop (`src/loop.ts`), so the rules of this section and of the next section apply to both.

The output of `llm.complete` has these fields:

| Field | Meaning |
|---|---|
| `toolCalls` | Each procedure call: `id`, `name`, `procedure`, `input`, `isError`, and `output` or `error` |
| `rounds` | The number of requests to the model |
| `roundLimit` | True when `maxRounds` stopped the loop. Then `stopReason` is `tool_use`, and `toolUses` has the blocks that no procedure got. |
| `usage` | The tokens of all the requests |

- The procedures run one at a time, in the sequence of the answer. All the results of one answer go back in one message.
- An error of a procedure goes to the model as a `tool_result` with `is_error: true`. An input that the schema refuses gives `VALIDATION_ERROR` there. The model can try again.
- A forced `toolChoice` (`any` or `tool`) applies to the first request only. The next requests use `auto`, so the model can stop.
- When an answer asks for a tool of `tools` too, no procedure runs. The output gives all the `tool_use` blocks.
- A `tool_result` has at most 200000 characters of the output. A longer output gets a note with its length.
- A procedure without an end (`stream: { unbounded: true }`) gives `BAD_TOOL`.

### Procedures as tools in a stream

`llm.stream` streams each answer with its items, as a stream without procedures does. When an answer stops for its procedure tools, the stream gives two items for each tool, in the sequence of the answer.

```ts
for await (const item of client.stream(["llm", "stream"], { prompt: "What is the weather in Paris?", procedures: ["weather.current"] })) {
  if (item.type === "text") process.stdout.write(item.text);
  if (item.type === "tool_call") console.log(`\n[${item.procedure} starts]`);
  if (item.type === "tool_result") console.log(`[${item.procedure} ended: ${item.isError ? item.error : "ok"}]`);
}
```

1. The items of the answer come first: `start`, the `text` items and the `tool_use` items.
2. Before a tool starts, the stream gives a `tool_call` item.
3. After the tool ends, the stream gives a `tool_result` item. It has `isError`, and `output` or `error`.
4. Then the next answer streams in the same output, with its own `start` item.
5. At the end, the stream gives one `stop` item.

The items of a tool have `round`: the number of the request whose answer asked for the tool. The first request is 1. The `index` of a `text` item or a `tool_use` item counts from 0 in each answer.

The `stop` item has these values:

| Field | Meaning |
|---|---|
| `model` and `stopReason` | The model and the stop reason of the last answer |
| `usage` | The tokens of all the requests, added together. The `start` item of each answer gives the tokens of the input of that request. |
| `text` | The text of all the answers: all the `text` items, joined |
| `toolUses` | The `tool_use` blocks of the last answer. No procedure started them. |
| `toolCalls`, `rounds` and `roundLimit` | The same fields as in the output of `llm.complete`. Only an input with `procedures` gives them. |

- A stream without `procedures` gives the same items as before. Its `stop` item has no `toolCalls`, `rounds` or `roundLimit`.
- The `output` of a `tool_result` item is the full output of the procedure. The model gets at most 200000 characters of it.
- The next request has each content block of the answer, as the events gave it. Thus the text keeps its citations, and the thinking keeps its signature.
- Each request of the loop gets the automatic retry. A request tries again only before its first item.
- An error of the stream after the first item of an answer goes to the reader. The loop does not send that answer again.

### The admission of the host

`llm.complete` and `llm.stream` are data-driven procedures (`markDataDriven` of `@procedures/client`), because the input chooses the callees. Thus the host examines each nested call, as it examines the calls of `client.chain`.

- The capability of the call applies to each procedure tool. A host that permits only `writes: ["network"]` permits only read-only tools.
- The expose rule of the host applies too. A host with `expose` lets the model call only the procedures that it exposes.
- Before the first request, the procedure examines each named procedure with the same rules. A refused procedure gives `FORBIDDEN` or `NOT_EXPOSED`, and no request goes out.
- A procedure that is not in the registry gives `NOT_FOUND`. A refused path tells nothing about the procedure.
- When the host refuses a nested call later (an interceptor can narrow the capability), the call stops with that error.
- The abort of the caller and the deadline also stop the call during a tool.
- The abort stops the wait for a tool at once, with `ABORTED`. The tool gets the same signal, so a tool that reads the signal stops too.
- The procedures are not `runs-refs`: the refs of the input still run before the call. They declare no `calls`, because their callees come from the input.

## Automatic retry

A request that fails with `retryable: true` gets a new try.

- The retryable errors are the statuses 408, 409, 429 and 5xx (529 too), a connection error, and an early error event of a stream.
- The header `x-should-retry` of the API overrides the rule of the status.
- The input `retries` of `llm.complete` and `llm.stream` sets the number of new tries, from 0 to 10. The default is 2, the default of the Anthropic SDKs. `retries: 0` turns the retry off.
- `llm.structured` has `retries` already, for the answers that are not valid. Its input `requestRetries` sets the new tries of a request.
- The wait before a try is the `retry-after-ms` or `retry-after` header. Without a header, the wait comes from `backoffDelay` of `@mark1russell7/service/backoff`.
- The default backoff starts at 500 ms, doubles each time, and stops at 8000 ms. A jitter removes up to a quarter of each wait.
- When the wait ends after the deadline of the call, or `retry-after` asks for more than 60 seconds, the call gives the error at once.
- The abort of the caller stops a wait with `ABORTED`.
- A stream tries again only before its first item. After the first item, an error goes to the caller.
- In the tool loop, each request gets its own new tries. A stream request tries again only before the first item of its answer.
- A `TIMEOUT` does not get a new try.

## Structured answers

`llm.structured` gives a value that the schema accepts, or an error.

- With `constrained: true` (the default), the API constrains the output to the schema (structured outputs).
- The structured outputs of the API do not support some keywords: `minimum`, `maximum`, `multipleOf`, `minLength`, `maxLength`, `minItems`, `maxItems` and others. The procedure removes them from the schema that the API gets, and closes each object with `additionalProperties: false`.
- After the answer, the procedure examines the value against the full schema with `validateJson` of `@procedures/json`.
- A schema that is not valid gives `INVALID_SCHEMA` before the first request. An example is a `$ref` with no target.
- With `constrained: false`, the system text gives the schema. Use it for a schema that the API refuses, for example a recursive schema.
- An answer that is not JSON, or that the schema refuses, gets a new try. The next request has the answer, unchanged, and a user turn with the problems. The input `retries` sets the number of new tries: 0 to 2, and the default is 2.
- After the last try, the error is `INVALID_OUTPUT`. An answer that stopped at `maxTokens` gives `MAX_TOKENS` at once, because a new try with the same limit can fail again.
- The output has `attempts`, the usage of all the calls, and `unchecked`: the words of the schema that are not keywords of draft 2020-12.
- The check has a limit of steps and of levels. When it stops at the limit, the error is `INVALID_OUTPUT`, with no new try.
- The check accepts each regular expression of the schema. Do not take the schema from a caller that you do not trust: some patterns need a very long time.

## Limits and time

- Each request to the API has `timeoutMs`. The default is 10 minutes, and the maximum is 1 hour. A stream gets the same limit for all its events.
- The deadline of the call (`ctx.capability.deadline`) and the abort of the caller (`ctx.signal`) also stop the call. The earliest event wins.
- A stop gives `TIMEOUT`, or `ABORTED` for an abort of the caller.

## Refusals and the fallback

A safety classifier can decline a request. The API then gives the stop reason `refusal`, and the procedure gives the error `REFUSAL` with the category.

With `fallback: true` (the default), the request has `fallbacks: "default"` and the beta header `server-side-fallback-2026-07-01`. The API then sends a declined request again to the fallback model that it recommends. The output gives the model that answered.

- Some models do not accept the field. For such a model, give `fallback: false` in the input, or give `fallback: false` to the module.
- The fallback is a feature of the Claude API. A proxy to another platform can refuse it.
- A fallback in the middle of an answer puts a `fallback` block at the change of the model. With procedures as tools, the next request of the loop sends the answer back without the blocks of the model that declined. Those blocks are its thinking, its `connector_text`, its `tool_use` blocks and each server tool use without a result. The loop runs only the tool uses after the final `fallback` block. The rules are in the API docs, "Refusals and fallback".

## Vectors of texts

`llm.embed` sends the texts to the route `POST /v1/embeddings`. The OpenAI API and `llama-server` have this route.

```ts
const result = await client.exec(["llm", "embed"], { texts: ["A first text", "A second text"], role: "document" });
// result.vectors[0], result.dimensions, result.model, result.inputTokens
```

- `role` is `query` or `document`. Many models want a different `prefix` for each role. Give the prefix of your model, or give prefix rules to the module.
- `encoding: "base64"` asks the server for float32 values in base64. The answer is then smaller. The output has numbers in each case.
- `dimensions` asks for shorter vectors. Some servers ignore the field. The call then fails with `BAD_RESPONSE`, and no vector of a wrong length goes into an index.
- The texts go in batches of `batchSize` texts (default 64). Each request has its own time limit and its own new tries.
- A long text is not split. Split it before the call.
- The default server is the OpenAI API, with the model `text-embedding-3-small` and the key of `OPENAI_API_KEY`.
- A module with another server sends no key, unless `apiKeyEnv` names a variable:

```ts
createRegistry(createLlmModule({ embeddings: { baseUrl: "http://127.0.0.1:8080", model: "my-local-model" } }));
```

`embeddings.model` must be a model ID, as the field `model` of an input. `createLlmModule()` throws a `TypeError` for a different text.

More options of `embeddings` change the texts and the pace of the requests. Each is off by default:

- `prefixes` gives the prefix rules of an input without `prefix`. The first rule that matches the model counts, and the output then has the `prefix`. `DEFAULT_EMBED_PREFIXES` has the rules of the nomic, E5, BGE and mxbai models. A new prefix changes the vectors, so make an index again after this change.
- `minIntervalMs` sends one request at a time to the host, through `polite-crawler/api`, with this shortest time between two requests. The host also rests after 429 and 503.
- `pace` gives the pace of your process, for example `createEmbedPace()`. Then more than one client can share it.

### The telemetry of llm.embed

- The span `embeddings {model}` and one point of `gen_ai.client.operation.duration` are for the whole call.
- Each request has a client span `POST /v1/embeddings`, one point of `http.client.request.duration`, and its tokens in `gen_ai.client.token.usage`. A new try is a new span.
- The request carries the `traceparent` header of its span. It does not carry the baggage of the caller.
- A failed request gives a log record `procedure.llm.embed.failure` with the trace link. `procedure.llm.error.code` has the code of the error, and `procedure.llm.error.retryable` tells if a new try can help.
- The duration histograms have buckets from 0.01 s to 81.92 s, as the semantic conventions of generative AI advise.
- No span, point or record of the package holds a text, a vector or the key.

## The module

`createLlmModule()` gives the same procedures with other settings:

```ts
import { createRegistry } from "@procedures/client";
import { createLlmModule } from "@procedures/llm/module";

const registry = createRegistry(createLlmModule({ apiKeyEnv: "WORK_ANTHROPIC_KEY", defaultModel: "claude-haiku-5-5" }));
```

| Option | Meaning |
|---|---|
| `apiKeyEnv` | The environment variable of the key. The default is `ANTHROPIC_API_KEY`. |
| `credential` | The source of access tokens, in place of an API key. The entry `/federation` makes one. |
| `defaultModel` | The model of an input without `model`. The default is `claude-sonnet-5-5`. |
| `baseUrl` | The base URL of the API. The default is `https://api.anthropic.com`. |
| `fallback` | The default of the `fallback` input. The default is `true`. |
| `fetch` | The `fetch` of the requests. A test gives a fake one. |
| `env` | The variables: a record, or a function that gives them at each call. The default is `process.env`. |
| `retries` | The default number of new tries after a retryable error, from 0 to 10. The default is 2. |
| `backoff` | The `Backoff` policy of `@mark1russell7/service/backoff`. A test gives a short one. |

## A local model with llama.cpp

The server `llama-server` of llama.cpp also serves the Messages API (`/v1/messages`). Thus the procedures can call a local model with no change. Give the address of the server, and set `fallback` to false, because a local server has no fallback model.

```ts
const registry = createRegistry(createLlmModule({ baseUrl: "http://127.0.0.1:8080", apiKeyEnv: "LLAMA_API_KEY", defaultModel: "local", fallback: false }));
```

Start the server with `--api-key` and the value of `LLAMA_API_KEY`, so that only the procedures can use the port. Tools need the option `--jinja` of the server.

`parseLlamaBench(output)` reads the output of `llama-bench -o json`. It gives one `LlamaBenchTest` for each test, with the speed in tokens per second and the speed of each repeat. A test of the answer has `genTokens` more than 0 and `promptTokens` 0. The function starts no process.

The workflow `llm-speed.yml` measures the speed of a local model on the CPU of each kind of runner. Each job starts the memory bandwidth probe and the compute probe of `@mark1russell7/rigor-bench`, then `llama-bench`. The script `bench/speed-run.ts` writes one record `llm-speed-run/1` with the bandwidth, the compute rate and the tests. Only a dispatch starts the workflow.

## Local models in a browser

The entry `@procedures/llm/browser` runs a small model on the device of the reader, with no server. The entry has no Node built-in and needs no DOM types.

| Model | File | Size | Work | Download |
|---|---|---|---|---|
| `SEARCH_MODEL` | all-MiniLM-L6-v2 (Q8_0) | 25.0 MB | A vector of 384 numbers for each text | With no tap |
| `ANSWER_MODEL` | Qwen2.5 0.5B Instruct (Q4_K_M) | 491.4 MB | A short answer to messages | Only after a tap |

`fetchStep(model, facts, { kept, tapped })` gives the next step of a model file:

1. `use`: the device keeps the file.
2. `offline`: the device is offline.
3. `wait-tap`: the file has the rule `tap`, or it is larger than 64 MiB, and the reader did not tap.
4. `wait-network`: the device uses mobile data, or the reader asks to save data. No model file comes on such a network, also after a tap.
5. `fetch`: the device gets the file.

The facts come from `connectionOf()`, and `watchConnection(onChange)` gives each change. A browser with no connection facts is not metered.

`keptFile(model, url, store)` gets a file one time and keeps it. It checks the size and the SHA-256 as the bytes come, so a large file needs no second copy in memory. A file that fails its check is dropped. `pageStore()` keeps the files in the private file store of the origin (OPFS). `memoryStore()` keeps them in memory.

`loadEmbedder(file, host)` and `loadChat(file, host)` load a model with wllama, the WebAssembly build of llama.cpp. The host gives the class `Wllama` of `@wllama/wllama` and the URL of its WebAssembly file. Thus the code of wllama loads only for a model. `workerWasm(url, page)` refuses a URL that is not of the origin of the page, because the worker of wllama cannot get a blob URL under `connect-src 'self'`.

```ts
import { Wllama } from "@wllama/wllama";
import { SEARCH_MODEL, connectionOf, keptFile, loadEmbedder, modelStep, pageStore, workerWasm } from "@procedures/llm/browser";

const store = pageStore();
const { step, reason } = await modelStep(SEARCH_MODEL, store, connectionOf(), false);
if (step === "use" || step === "fetch") {
  const file = await keptFile(SEARCH_MODEL, `/models/${SEARCH_MODEL.file}`, store);
  const embedder = await loadEmbedder(file, { Wllama, wasm: workerWasm("/wllama.wasm", document.baseURI) });
  const [vector] = await embedder.embed(["Where is the water filter?"]);
}
```

Each step gives a span and a duration histogram through `@opentelemetry/api`. The host registers the providers.

| Step | Span | Histogram (seconds) |
|---|---|---|
| Keep a file | `llm.model.keep`, with `llm.model.source`: `store` or `network` | `llm.model.keep.duration` |
| Load a model | `llm.model.load` | `llm.model.load.duration` |
| Run a model | `embeddings {model}` or `chat {model}` | `gen_ai.client.operation.duration` |

The run spans have the attributes of the semantic conventions of generative AI. The counts of tokens go only to the spans. No span holds a text of the input or the output.

## Errors

| Error | Code | Cause |
|---|---|---|
| `LlmError` | `NO_API_KEY` | The variable of the key has no value, or a federation rule has no organization. |
| `LlmError` | `API_ERROR` | The API or the token exchange answered with an error status, or a stream sent an `error` event. `status` has the status. `retryable` is true for 408, 409, 429 and 5xx. |
| `LlmError` | `CONNECTION` | The connection failed, or a stream ended before `message_stop`. `retryable` is true. |
| `LlmError` | `BAD_RESPONSE` | The answer of the API is not a message or an event stream. |
| `LlmError` | `REFUSAL` | A safety classifier declined the request. |
| `LlmError` | `BAD_TOOL` | A tool definition is not valid. |
| `LlmError` | `MAX_TOKENS`, `INVALID_OUTPUT` | `llm.structured` got no valid value. |
| `LocalModelError` | `NO_FILE_STORE`, `NOT_KEPT` | The browser has no file store, or the store did not keep a good file. |
| `LocalModelError` | `FETCH`, `CHECK` | The fetch of a model file failed, or the file has the wrong size or SHA-256. `status` has the status of a fetch. |
| `LocalModelError` | `LOAD`, `WASM_URL`, `BAD_OUTPUT` | llama.cpp refused the file, the WebAssembly URL is not of the page, or a run gave an output of the wrong form. |
| `InvocationError` | `TIMEOUT`, `ABORTED` | The time limit, the deadline or the abort of the caller stopped the call. |
| `InvocationError` | `FORBIDDEN`, `NOT_EXPOSED`, `NOT_FOUND` | The host refused a procedure tool. |

`retryAfterMs` of an `LlmError` gives the wait that the API asked for.

## MCP

These procedures are not in a bundle of MCP tools. A call costs money and sends data out of the host. A host that gives them to Claude adds them on purpose.

## Tests

`pnpm --filter @procedures/llm test` examines the procedures with a fake `fetch`. The fake gives recorded JSON answers and recorded event streams. No test sends a request to the network. The tests of the local models use a fake wllama engine, a fake file store and the connection facts of real browsers.
