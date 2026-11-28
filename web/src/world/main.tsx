import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./world.css";
import { WorldPage } from "./WorldPage.tsx";

// The page the service opens to draw the world images (specs/map-export). No analytics: only the
// service visits it.
const theme =
  new URLSearchParams(window.location.search).get("theme") === "dark" ? "dark" : "light";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <WorldPage theme={theme} />
  </StrictMode>,
);
