import "@fontsource-variable/inter";
import "@fontsource-variable/space-grotesk";
import "highlight.js/styles/github-dark.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
