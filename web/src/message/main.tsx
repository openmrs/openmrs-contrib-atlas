import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../reminder/reminder.css";
import { MessagePage } from "./MessagePage.tsx";

// No analytics here: the address holds a personal link.
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MessagePage token={window.location.hash.slice(1)} />
  </StrictMode>,
);
