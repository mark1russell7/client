import { useEffect, useMemo, useState, type ReactElement } from "react";
import { countOf } from "@mark1russell7/text";
// The types only: the page loads the procedures of a package when it shows them (data/summaries.ts)
import type { JsonSchema, ProcedureInfo, ProcedureSummary } from "../data";
import { packages } from "../data/packages";
import { loadProcedure } from "../data/schemas";
import { catalogCounts, findProcedure, loadPackage, packageDirs } from "../data/summaries";
import { encodeProgram, newCall } from "../lib/program";
import { docHref, href, writeUrl, type Route } from "../lib/router";
import { hasDoc } from "../data/doc-routes";
import { exampleInput, usageCode } from "../lib/usage";
import { compactJson } from "../lib/json-text";
import {
  countBars,
  matchesFilters,
  namespaceCounts,
  namespaceOf,
  needsProcedures,
  packageBars,
  type CatalogFilters,
  type NamespaceCount,
} from "../lib/catalog";
import { PackageChart } from "../components/PackageChart";

function typeText(schema: JsonSchema | undefined): string {
  if (!schema) return "";
  if (schema.enum) return schema.enum.map((value) => JSON.stringify(value)).join(" | ");
  if (schema.anyOf) return schema.anyOf.map(typeText).join(" | ");
  const type = Array.isArray(schema.type) ? schema.type.join(" | ") : (schema.type ?? "any");
  if (type === "array") return `${typeText(schema.items) || "any"}[]`;
  return type;
}

function Badges({ procedure }: { procedure: ProcedureSummary }): ReactElement {
  return (
    <span className="badges">
      {procedure.mcp ? <span className="pill accent" title="Claude Code gets it as a tool">MCP</span> : null}
      {procedure.cli ? <span className="pill" title="The mark CLI has it as a command">CLI</span> : null}
      {procedure.browser ? <span className="pill good" title="Runs in the Composer">browser</span> : null}
      {!procedure.registered ? <span className="pill warn" title="Defined, but not in the default registry">not registered</span> : null}
    </span>
  );
}

/**
 * This component shows the fields of a schema in a table. At phone width, the CSS shows each field
 * as a block. The roles keep the table for a screen reader. Each cell after the type has a label.
 */
function SchemaTable({ schema, fields, label }: { schema: JsonSchema; fields: ProcedureInfo["fields"]; label: string }): ReactElement {
  if (fields && fields.length > 0) {
    return (
      <div className="table-wrap scroll-cue" tabIndex={0} role="region" aria-label={label}>
        <table className="schema" role="table">
          <thead role="rowgroup">
            <tr role="row">
              <th role="columnheader">Field</th>
              <th role="columnheader">Type</th>
              <th role="columnheader">Required</th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            {fields.map((field) => (
              <tr key={field.name} role="row">
                <td role="cell" className="schema-name">
                  <code>{field.name}</code>
                </td>
                <td role="cell" className="schema-type">
                  <code>{field.type}</code>
                </td>
                <td role="cell" data-label="Required">
                  {field.optional ? "no" : "yes"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  const properties = Object.entries(schema.properties ?? {});
  if (properties.length === 0) {
    return <p className="muted small">The schema does not list fields ({typeText(schema)}).</p>;
  }
  const required = new Set(schema.required ?? []);
  return (
    <div className="table-wrap scroll-cue" tabIndex={0} role="region" aria-label={label}>
      <table className="schema" role="table">
        <thead role="rowgroup">
          <tr role="row">
            <th role="columnheader">Field</th>
            <th role="columnheader">Type</th>
            <th role="columnheader">Required</th>
            <th role="columnheader">Default</th>
            <th role="columnheader">Description</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {properties.map(([name, property]) => (
            <tr key={name} role="row">
              <td role="cell" className="schema-name">
                <code>{name}</code>
              </td>
              <td role="cell" className="schema-type">
                <code>{typeText(property)}</code>
              </td>
              <td role="cell" data-label="Required">
                {required.has(name) ? "yes" : "no"}
              </td>
              <td role="cell" data-label="Default">
                {property.default !== undefined ? <code>{JSON.stringify(property.default)}</code> : ""}
              </td>
              <td role="cell" data-label="Description" className="small">
                {property.description ?? ""}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function cliCommand(procedure: ProcedureInfo): string {
  const required = new Set(procedure.input.required ?? []);
  const flags = Object.entries(procedure.input.properties ?? {})
    .filter(([name]) => required.has(name))
    .map(([name, property]) => `--${name} <${typeText(property)}>`);
  return ["mark", ...procedure.path, ...flags].join(" ");
}

/** How to call the procedure: from TypeScript, from the CLI and as data. */
function Usage({ procedure, packageName }: { procedure: ProcedureInfo; packageName: string }): ReactElement {
  const input = exampleInput(procedure);
  const code = usageCode(procedure, packageName);
  return (
    <section aria-labelledby="usage-title">
      <h2 id="usage-title">Use it</h2>
      <h3 className="usage-label">In TypeScript</h3>
      <pre className="code scroll-cue" tabIndex={0} aria-label={`Call ${procedure.key} from TypeScript`}>
        {code}
      </pre>
      {procedure.cli ? (
        <>
          <h3 className="usage-label">From the command line</h3>
          <pre className="code scroll-cue" tabIndex={0} aria-label={`Call ${procedure.key} with the mark CLI`}>
            {`$ ${cliCommand(procedure)}`}
          </pre>
        </>
      ) : null}
      <h3 className="usage-label">As data, in a program</h3>
      <pre className="code scroll-cue" tabIndex={0} aria-label={`${procedure.key} as a procedure call in JSON`}>
        {compactJson({ $proc: procedure.path, input }, 72)}
      </pre>
    </section>
  );
}

/** The procedure at a key with its schemas: undefined while they load, or the error when they do not load. */
function useProcedure(key: string): ProcedureInfo | Error | undefined {
  const [procedure, setProcedure] = useState<ProcedureInfo | Error | undefined>(undefined);
  useEffect(() => {
    let current = true;
    setProcedure(undefined);
    loadProcedure(key).then(
      (loaded) => {
        if (current) setProcedure(loaded ?? new Error(`No procedure has the key ${key}.`));
      },
      (error: unknown) => {
        if (current) setProcedure(error instanceof Error ? error : new Error(String(error)));
      },
    );
    return () => {
      current = false;
    };
  }, [key]);
  return procedure;
}

/**
 * The page of one procedure. The header shows at once. The rest of the page is busy
 * (`data-loading`) until the schemas of the package arrive.
 */
function Detail({ summary }: { summary: ProcedureSummary }): ReactElement {
  const procedure = useProcedure(summary.key);
  // The catalog has the start of the description, and the schemas of the package have all of it
  const description = procedure === undefined || procedure instanceof Error ? summary.description : procedure.description;
  return (
    <article className="panel">
      <p className="small">
        <a href={href("catalog")}>← All procedures</a>
      </p>
      <h1>
        <code>{summary.key}</code>
      </h1>
      <p>{description || <span className="muted">No description.</span>}</p>
      <Badges procedure={summary} />
      {procedure === undefined ? (
        <div className="page-loading" data-loading="" aria-busy="true">
          <p className="muted small">Loading the schemas…</p>
        </div>
      ) : procedure instanceof Error ? (
        <p className="error-text" role="alert">
          The schemas of this procedure did not load: {procedure.message} Reload the page to try again.
        </p>
      ) : (
        <DetailBody procedure={procedure} />
      )}
    </article>
  );
}

/** The facts, the usage and the schemas of a procedure. */
function DetailBody({ procedure }: { procedure: ProcedureInfo }): ReactElement {
  const pkg = packages.find((candidate) => candidate.dir === procedure.package);
  return (
    <>
      <dl className="facts">
        <dt>Package</dt>
        <dd>
          <a href={href("architecture", procedure.package)}>{pkg?.name ?? procedure.package}</a>
          {hasDoc(`packages/${procedure.package}`) ? (
            <>
              {" · "}
              <a href={docHref(`packages/${procedure.package}`)}>README</a>
            </>
          ) : null}
        </dd>
        <dt>Path</dt>
        <dd>
          <code>{JSON.stringify(procedure.path)}</code>
        </dd>
        <dt>CLI</dt>
        <dd>
          {procedure.cli ? (
            <code>{cliCommand(procedure)}</code>
          ) : (
            <span className="muted">
              Not a <code>mark</code> command: {procedure.registered ? "its package does not declare client.procedures" : "it is not in the default registry"}.
            </span>
          )}
        </dd>
        {procedure.mcp ? (
          <>
            <dt>MCP tool</dt>
            <dd>
              <code>{procedure.key}</code> on the <code>dev-tools</code> server
            </dd>
          </>
        ) : null}
        <dt>As data</dt>
        <dd>
          <code>{JSON.stringify({ $proc: procedure.path, input: {} })}</code>
        </dd>
        {procedure.tags.length > 0 ? (
          <>
            <dt>Tags</dt>
            <dd>{procedure.tags.join(", ")}</dd>
          </>
        ) : null}
      </dl>
      {procedure.browser ? (
        <p>
          <a href={href("composer", undefined, { p: encodeProgram(newCall(procedure.path, procedure.fields)) })}>
            Try it in the Composer →
          </a>
        </p>
      ) : null}
      <Usage procedure={procedure} packageName={pkg?.name ?? procedure.package} />
      <h2>Input</h2>
      <SchemaTable schema={procedure.input} fields={procedure.fields} label="The fields of the input" />
      <h2>Output</h2>
      <SchemaTable schema={procedure.output} fields={null} label="The fields of the output" />
      <details style={{ marginTop: "var(--space-4)" }}>
        <summary className="small">JSON Schemas</summary>
        <pre className="code scroll-cue" tabIndex={0} aria-label="The JSON Schemas">
          {JSON.stringify({ input: procedure.input, output: procedure.output }, null, 2)}
        </pre>
      </details>
    </>
  );
}

function filtersOf(route: Route): CatalogFilters {
  const q = route.query;
  return {
    query: q.get("q") ?? "",
    pkg: q.get("package") ?? "",
    onlyMcp: q.get("mcp") === "1",
    onlyCli: q.get("cli") === "1",
    onlyBrowser: q.get("browser") === "1",
    showUnregistered: q.get("unregistered") !== "0",
  };
}

/** The filters as a query, so a link keeps them (site improvement idea 8). */
function queryOf(filters: CatalogFilters): Record<string, string> {
  return {
    q: filters.query,
    package: filters.pkg,
    mcp: filters.onlyMcp ? "1" : "",
    cli: filters.onlyCli ? "1" : "",
    browser: filters.onlyBrowser ? "1" : "",
    unregistered: filters.showUnregistered ? "" : "0",
  };
}

/** The procedures of the packages that the page shows. They load on demand, and they stay. */
function usePackages(dirs: readonly string[]): { byPackage: ReadonlyMap<string, readonly ProcedureSummary[]>; error: Error | undefined } {
  const id = [...new Set(dirs)].sort().join(" ");
  const [byPackage, setByPackage] = useState<ReadonlyMap<string, readonly ProcedureSummary[]>>(() => new Map());
  const [error, setError] = useState<Error | undefined>(undefined);
  useEffect(() => {
    if (id === "") return;
    let current = true;
    Promise.all(id.split(" ").map(async (dir) => [dir, await loadPackage(dir)] as const)).then(
      (loaded) => {
        if (!current) return;
        setError(undefined);
        setByPackage((previous) => (loaded.every(([dir]) => previous.has(dir)) ? previous : new Map([...previous, ...loaded])));
      },
      (cause: unknown) => {
        if (current) setError(cause instanceof Error ? cause : new Error(String(cause)));
      },
    );
    return () => {
      current = false;
    };
  }, [id]);
  return { byPackage, error };
}

/** The procedure at a key: undefined while it loads, null when no procedure has the key, or the error of the load. */
function useSummary(key: string): ProcedureSummary | Error | null | undefined {
  const [found, setFound] = useState<{ key: string; value: ProcedureSummary | Error | null }>({ key: "", value: null });
  useEffect(() => {
    if (!key) return;
    let current = true;
    findProcedure(key).then(
      (summary) => {
        if (current) setFound({ key, value: summary ?? null });
      },
      (error: unknown) => {
        if (current) setFound({ key, value: error instanceof Error ? error : new Error(String(error)) });
      },
    );
    return () => {
      current = false;
    };
  }, [key]);
  if (!key) return null;
  return found.key === key ? found.value : undefined;
}

/** The page of a procedure while the procedure loads, or when it does not load. */
function ProcedureState({ procedureKey, error }: { procedureKey: string; error?: Error }): ReactElement {
  return (
    <article className="panel">
      <p className="small">
        <a href={href("catalog")}>← All procedures</a>
      </p>
      <h1>
        <code>{procedureKey}</code>
      </h1>
      {error ? (
        <p className="error-text" role="alert">
          The procedure did not load: {error.message} Reload the page to try again.
        </p>
      ) : (
        <div className="page-loading" data-loading="" aria-busy="true">
          <p className="muted small">Loading the procedure…</p>
        </div>
      )}
    </article>
  );
}

/** A namespace of the list, with its procedures: null when the group is closed, undefined while they load. */
interface Group extends NamespaceCount {
  rows: ProcedureSummary[] | null | undefined;
}

/** This function groups the procedures by namespace, in the order of the name. */
function groupsOf(list: readonly ProcedureSummary[]): Group[] {
  const map = new Map<string, ProcedureSummary[]>();
  for (const procedure of list) {
    const namespace = namespaceOf(procedure.key);
    const rows = map.get(namespace);
    if (rows) rows.push(procedure);
    else map.set(namespace, [procedure]);
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([namespace, rows]) => ({ namespace, count: rows.length, packages: [...new Set(rows.map((row) => row.package))], rows }));
}

function Loading({ text }: { text: string }): ReactElement {
  return (
    <div className="page-loading" data-loading="" aria-busy="true">
      <p className="muted small">{text}</p>
    </div>
  );
}

/**
 * The catalog of the procedures. The page has the count of the procedures of each namespace at
 * once. It loads the procedures of a namespace when the reader opens it. A search and the
 * filters of the MCP tools, the CLI and the browser load all the procedures. Thus the page does
 * not grow with each library that becomes procedures.
 */
export function Catalog({ route }: { route: Route }): ReactElement {
  const [filters, setFilters] = useState<CatalogFilters>(() => filtersOf(route));
  const { query, pkg, onlyMcp, onlyCli, onlyBrowser, showUnregistered } = filters;
  const update = (change: Partial<CatalogFilters>): void => setFilters((previous) => ({ ...previous, ...change }));
  // The namespaces that the reader opened
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());

  // A link or the Back button changes the filters
  useEffect(() => {
    if (!route.rest) setFilters(filtersOf(route));
  }, [route]);

  // The filters change the URL without a new history entry
  useEffect(() => {
    if (route.rest) return;
    writeUrl(href("catalog", undefined, queryOf(filters)), "replace");
  }, [filters, route.rest]);

  // A search needs all the procedures. A package filter opens the namespaces of the package.
  const search = needsProcedures(filters);
  const forced = search || pkg !== "";
  const namespaces = useMemo(() => namespaceCounts(catalogCounts, filters), [filters]);
  const wanted = useMemo(() => {
    if (search) return packageDirs;
    return [...new Set(namespaces.filter((namespace) => forced || open.has(namespace.namespace)).flatMap((namespace) => namespace.packages))];
  }, [search, forced, namespaces, open]);
  const { byPackage, error } = usePackages(wanted);

  const all = useMemo(
    () =>
      search && packageDirs.every((dir) => byPackage.has(dir))
        ? packageDirs.flatMap((dir) => byPackage.get(dir) ?? []).sort((a, b) => a.key.localeCompare(b.key))
        : undefined,
    [search, byPackage],
  );
  const groups = useMemo((): Group[] => {
    if (search) return all ? groupsOf(all.filter((procedure) => matchesFilters(procedure, filters))) : [];
    return namespaces.map((namespace) => {
      if (!forced && !open.has(namespace.namespace)) return { ...namespace, rows: null };
      if (!namespace.packages.every((dir) => byPackage.has(dir))) return { ...namespace, rows: undefined };
      const rows = namespace.packages
        .flatMap((dir) => byPackage.get(dir) ?? [])
        .filter((procedure) => namespaceOf(procedure.key) === namespace.namespace && matchesFilters(procedure, filters))
        .sort((a, b) => a.key.localeCompare(b.key));
      return { ...namespace, rows };
    });
  }, [search, all, filters, namespaces, forced, open, byPackage]);
  const bars = useMemo(() => (all ? packageBars(all, filters) : countBars(catalogCounts, filters)), [all, filters]);

  const selected = useSummary(route.rest);
  if (route.rest && selected === undefined) return <ProcedureState key={route.rest} procedureKey={route.rest} />;
  if (selected instanceof Error) return <ProcedureState key={route.rest} procedureKey={route.rest} error={selected} />;
  // A new key gives a new Detail, so the page never shows the schemas of the previous procedure
  if (selected) return <Detail key={selected.key} summary={selected} />;

  const count = search && !all ? undefined : groups.reduce((sum, group) => sum + group.count, 0);
  const allOpen = namespaces.length > 0 && namespaces.every((namespace) => open.has(namespace.namespace));
  const toggle = (namespace: string): void =>
    setOpen((previous) => {
      const next = new Set(previous);
      if (next.has(namespace)) next.delete(namespace);
      else next.add(namespace);
      return next;
    });

  return (
    <>
      <h1>Procedures</h1>
      <p>
        Every procedure of the workspace, generated from the registry at build time. The input and output schemas are
        the schemas that the CLI and the MCP server use. Open a namespace to see its procedures, or search all of them.
      </p>
      <div className="catalog">
        <aside className="panel filters" aria-label="Filters">
          <input
            type="search"
            placeholder="Search"
            aria-label="Search the procedures"
            value={query}
            onChange={(event) => update({ query: event.target.value })}
          />
          <select value={pkg} onChange={(event) => update({ pkg: event.target.value })} aria-label="Package">
            <option value="">All packages</option>
            {packageDirs.map((owner) => (
              <option key={owner} value={owner}>
                {owner}
              </option>
            ))}
          </select>
          <label>
            <input type="checkbox" checked={onlyMcp} onChange={(event) => update({ onlyMcp: event.target.checked })} /> Only MCP tools
          </label>
          <label>
            <input type="checkbox" checked={onlyCli} onChange={(event) => update({ onlyCli: event.target.checked })} /> Only CLI
            commands
          </label>
          <label>
            <input type="checkbox" checked={onlyBrowser} onChange={(event) => update({ onlyBrowser: event.target.checked })} /> Only
            browser procedures
          </label>
          <label>
            <input
              type="checkbox"
              checked={showUnregistered}
              onChange={(event) => update({ showUnregistered: event.target.checked })}
            />{" "}
            Show the procedures that are not registered
          </label>
          <p className="muted small" aria-live="polite">
            {count === undefined ? "Searching all the procedures…" : countOf(count, "procedure")}
          </p>
          {forced ? null : (
            <button
              type="button"
              className="ghost small-button"
              aria-expanded={allOpen}
              onClick={() => setOpen(allOpen ? new Set() : new Set(namespaces.map((namespace) => namespace.namespace)))}
            >
              {allOpen ? "Close all namespaces" : "Open all namespaces"}
            </button>
          )}
        </aside>
        <div className="proc-list">
          <PackageChart bars={bars} filters={filters} onSelect={(owner) => update({ pkg: owner })} />
          {error ? (
            <p className="error-text" role="alert">
              The procedures did not load: {error.message} Reload the page to try again.
            </p>
          ) : null}
          {search && !all && !error ? <Loading text="Loading all the procedures…" /> : null}
          {groups.map((group) => (
            <section className="proc-group" key={group.namespace}>
              {forced ? (
                <h3>{group.namespace}.*</h3>
              ) : (
                <h3>
                  <button
                    type="button"
                    className="proc-group-toggle"
                    aria-expanded={group.rows !== null}
                    aria-controls={`procedures-${group.namespace}`}
                    onClick={() => toggle(group.namespace)}
                  >
                    <span className="proc-group-name">{group.namespace}.*</span>{" "}
                    <span className="small muted">
                      {countOf(group.count, "procedure")} · {group.packages.join(", ")}
                    </span>
                  </button>
                </h3>
              )}
              <div id={`procedures-${group.namespace}`}>
                {group.rows === undefined && !error ? <Loading text="Loading the procedures…" /> : null}
                {(group.rows ?? []).map((procedure) => (
                  <a className="proc-row" key={procedure.key} href={href("catalog", procedure.key)}>
                    <code>{procedure.key}</code>
                    <span className="small muted">{procedure.description}</span>
                    <Badges procedure={procedure} />
                  </a>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </>
  );
}
