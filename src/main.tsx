import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource-variable/inter-tight";
import "./lib/mergencore/mergencore-button.css";
import App from "./App";
import { FloatingLyricsWindow } from "./pages/FloatingLyricsWindow";
import "./index.css";

const isFloatingLyricsRoute =
  typeof window !== "undefined" && window.location.hash === "#floating-lyrics";

if (isFloatingLyricsRoute) {
  document.documentElement.style.background = "transparent";
  document.body.style.background = "transparent";
  const rootEl = document.getElementById("root");
  if (rootEl) rootEl.style.background = "transparent";
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    {isFloatingLyricsRoute ? <FloatingLyricsWindow /> : <App />}
  </React.StrictMode>,
);
