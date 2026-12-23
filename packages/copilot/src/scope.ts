/**
 * The instrumentation scope of the copilot. Each span, metric and log record of the package has it, in the one context of the host.
 * The package registers no tracer, no propagator and no context manager.
 */
import { trace, type Tracer } from "@opentelemetry/api";

/** The name of the scope. */
export const COPILOT_SCOPE = "@procedures/copilot";

/** This function gives the tracer of the scope from the global provider of the host. */
export function copilotTracer(): Tracer {
  return trace.getTracer(COPILOT_SCOPE);
}

/** The default name of the effect of the copilot on the records of its host. A host gives the names of its own effects. */
export const COPILOT_EFFECT = "copilot";
