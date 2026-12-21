import "@fontsource-variable/atkinson-hyperlegible-next";
import "@fontsource-variable/atkinson-hyperlegible-mono";
import "./styles/tokens.css";
// The fade at the edge of a code block that scrolls sideways (the class scroll-cue)
import "@mark1russell7/site-pages/scroll-cue.css";
import "./styles/app.css";
import "./styles/status.css";
import "./styles/lab.css";
import "./styles/events.css";
import "./styles/graph.css";
import "./styles/home.css";
import "./styles/journey.css";
import "./styles/command.css";
import "./styles/docs.css";
import "./styles/gallery.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { mountApp } from "./lib/prerender-handoff";
import { followHash } from "@mark1russell7/site-pages/chrome";
import { currentRoute, legacyHashUrl, redirect, routePath } from "./lib/router";

// An old link of the site has its route in the hash (`#/catalog/git.status`). It moves to the
// path form before the first render, so the app and the saved HTML agree on the route. A later
// old link in the same tab changes only the hash. It moves to the path form too, and the app
// renders its route. The raw hash keeps the encoded query of the old link.
followHash(() => {
  const legacy = legacyHashUrl(window.location.hash);
  if (legacy !== null) redirect(legacy);
});

const root = document.getElementById("root");
if (root) {
  const { element, options } = mountApp(root, routePath(currentRoute()), undefined, window.location.search);
  createRoot(element, options).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
