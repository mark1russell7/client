/**
 * The editor of the switches of an event type: each switch with its values, and a live preview of the promises of the
 * set. The page has no logic of its own: the switches, the rules and the promises are data of `@procedures/eventlog`.
 */

import { previewOptions, SWITCHES, type EventOptions, type OptionsPreview, type SwitchInfo } from "@procedures/eventlog/options";
import { useCallback, useEffect, useMemo, useState, type ReactElement } from "react";
import { chosenValue, conflictOf, optionsOfQuery, paramValue, PRESETS, queryOf, withParam, withValue } from "../lib/event-options";
import { docHref, href, writeUrl, type Route } from "../lib/router";

function SwitchField({ one, options, onChange }: { one: SwitchInfo; options: EventOptions; onChange: (options: EventOptions) => void }): ReactElement {
  const chosen = chosenValue(one, options);
  return (
    <fieldset className="event-switch">
      <legend>
        <strong>{one.name}</strong> <span className="muted small">{one.text}</span>
      </legend>
      <div className="event-values">
        {one.values.map((value) => {
          const conflict = value === chosen ? undefined : conflictOf(options, one.name, value.id);
          return (
            <label key={value.id} className={conflict === undefined ? "event-value" : "event-value event-conflict"} title={conflict}>
              <input type="radio" name={one.name} value={value.id} checked={value === chosen} onChange={() => onChange(withValue(options, one.name, value.id))} />
              <span>{value.id}</span>
              {conflict === undefined ? null : <span className="visually-hidden">(the other switches refuse it)</span>}
            </label>
          );
        })}
      </div>
      <p className="small">{chosen.text}</p>
      {chosen.params === undefined ? null : (
        <div className="event-params">
          {chosen.params.map((param) => (
            <label key={param.name} className="small">
              {param.name}{" "}
              <input
                type="number"
                min={Number(param.min)}
                max={Number(param.max)}
                value={paramValue(options, one, param.name)}
                onChange={(event) => onChange(withParam(options, one, param.name, event.target.valueAsNumber || Number(param.min)))}
              />
            </label>
          ))}
        </div>
      )}
    </fieldset>
  );
}

function Preview({ preview }: { preview: OptionsPreview }): ReactElement {
  if (preview.kind === "refused") {
    return (
      <>
        <p className="error-text">
          <strong>The switches contradict each other.</strong> A catalog refuses this set.
        </p>
        <ul className="event-promises">
          {preview.problems.map((problem) => (
            <li key={problem.text}>{problem.text}</li>
          ))}
        </ul>
      </>
    );
  }
  return (
    <>
      <ul className="event-promises">
        {preview.text.map((text) => (
          <li key={text}>{text}</li>
        ))}
      </ul>
      <p className="small muted">
        The config id is <code data-testid="config-id">{preview.id}</code>. Two types with the same switches have the same id.
      </p>
      <h3>In the catalog entry</h3>
      <pre className="event-json">
        <code>{JSON.stringify({ options: preview.options }, null, 2)}</code>
      </pre>
    </>
  );
}

export function Events({ route }: { route: Route }): ReactElement {
  const [options, setOptions] = useState(() => optionsOfQuery(route.query));
  // A link of the site and the Back button give a new route
  useEffect(() => setOptions(optionsOfQuery(route.query)), [route]);
  const change = useCallback((next: EventOptions) => {
    setOptions(next);
    writeUrl(href("events", undefined, queryOf(next)), "replace");
  }, []);
  const preview = useMemo(() => previewOptions(options), [options]);
  return (
    <>
      <h1>The switches of an event type</h1>
      <p className="lead-text">
        Each event type of the <a href={docHref("packages/eventlog")}>event log</a> has 14 switches. Change one, and read what the set promises: which
        faults can lose an event, if an event can come two times, and in which order the events come. The conformance suite holds each promise on each
        backend.
      </p>
      <div className="toolbar event-presets" role="group" aria-label="Sets to start from">
        {PRESETS.map((preset) => (
          <button key={preset.title} type="button" onClick={() => change(preset.options)}>
            {preset.title}
          </button>
        ))}
      </div>
      <div className="events">
        <form className="panel event-switches" aria-label="Switches" onSubmit={(event) => event.preventDefault()}>
          {SWITCHES.map((one) => (
            <SwitchField key={one.name} one={one} options={options} onChange={change} />
          ))}
        </form>
        <section className="panel event-preview" aria-labelledby="promises-title" aria-live="polite">
          <h2 id="promises-title" className="panel-title">
            What this set promises
          </h2>
          <Preview preview={preview} />
        </section>
      </div>
    </>
  );
}
