import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./embed.css";
import { EmbedPage } from "./EmbedPage.tsx";

// The map other websites frame (specs/map-embed). No analytics: it would set cookies on their
// pages.
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <EmbedPage search={window.location.search} origin={window.location.origin} />
  </StrictMode>,
);
