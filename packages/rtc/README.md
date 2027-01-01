# @procedures/rtc

This package gives real-time calls in the browser between people and agents, on WebRTC.

## Entries

| Entry | Contents | Runs in |
| --- | --- | --- |
| `.` | The signal model, perfect negotiation and the room view, as pure functions. | each platform |
| `./relay` | `RtcRelay`: rooms, a mailbox for each peer and a long poll. The procedures `rtc.join`, `rtc.signal`, `rtc.wait` and `rtc.leave`. | the host |
| `./browser` | `startCall()`: a mesh of `RTCPeerConnection`s with their media tracks. | the browser |

## The signal model

- The relay gives each peer an id when the peer joins a room.
- A signal body is `hello`, `description`, `candidate` or `bye`.
- A room event is a signal from a peer, or the join or the leave of a peer.
- Each decoder refuses a value outside the model.

## Perfect negotiation

Each side of a connection can make an offer at each time. Two offers at the same time are a collision.

- `isPolite()` gives the role of each side from the two peer ids. Exactly one side is polite.
- In a collision, the polite side drops its own offer. The impolite side ignores the other offer.
- `onDescription()` and `onCandidateError()` give each decision. The entry `./browser` does the steps.

## The restart of a connection

A connection that loses its path does not find a new path alone, for example after a change of the network. It needs an ICE restart.

- `onConnectionState()`, `restartDue()` and `onRemoteOffer()` decide when a side restarts. They are pure functions with no clock.
- In the state `disconnected`, a side waits for `DISCONNECTED_WAIT` first. A short loss of packets thus causes no restart.
- In the state `failed`, the impolite side restarts at once.
- The polite side waits for `POLITE_RESTART_WAIT` more. Thus the two sides do not restart at the same time.
- With no path after a restart, the next restart comes after the waits of `RESTART_WAITS`. The last wait repeats while the member is in the call.

## The relay

A host makes one relay and gives it a room rule:

```ts
import { RtcRelay, createRtcModule } from "@procedures/rtc/relay";

const relay = new RtcRelay();
const registry = createRegistry(createRtcModule(relay, rule));
```

- The rule tells who the caller is, and if that person can be in a room.
- Each call examines the rule again.
- A peer id belongs to the person that joined with it.
- The relay keeps its state in memory. After a new start of the host, each peer gets `NOT_FOUND`, and the page joins again.
- A peer with no open wait for 45 seconds leaves its room.

## A call in the browser

```ts
import { startCall } from "@procedures/rtc/browser";

const call = startCall({ room, consent: true, relay: calls, local: stream, onState: show });
call.setMuted(true);
await call.leave();
```

- `relay` gives the four relay procedures, for example through a procedure client.
- The ICE servers are input data. The default is none: on one private network, the host candidates are enough.
- The signals to each member go in sequence. A candidate does not come before its offer.
- The impolite side makes the first offer, so a join has no collision of offers. When no offer comes for `OFFER_WAIT`, the polite side makes it.
- When the relay call of a signal fails, the call sends the signal again after the waits of `SIGNAL_WAITS`. A refused signal does not go again.
- The state shows the error of a failed signal until the relay has the signal.
- A connection that stays in the state `new` for `NEW_WAIT` gets one more offer, with new ICE names. The polite side waits for `POLITE_RESTART_WAIT` more.
- The offers of a side have numbers. The call ignores a late answer to an offer that a later offer replaced.
- When a connection loses its path, the call restarts ICE on the same connection. The tracks and the streams stay.
- A connection from your own `connect` needs the method `restartIce()` for this. The connection of the browser has it.
- When the call loses its relay, the status is `reconnecting`. The call joins again after a short wait.

### The telemetry of a call

The entry `./browser` uses the API of OpenTelemetry. The page registers the providers.

- The counter `procedures.rtc.second_offers` counts the offers of connections that stayed `new`.
- Each second offer is a log record `rtc.connection.second_offer` of severity WARN.
- The log records `rtc.signal.failed`, `rtc.connection.failed` and `rtc.relay.lost` have severity ERROR and the type of the error.
- No record has the text of an error or the name of a person.
