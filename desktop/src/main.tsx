import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { initPaths } from "./lib/paths";
import { leaveSplash } from "./splash";
import "@stillmvd/tauri-ship/ship.css";
import "./styles.css";

await initPaths();

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

leaveSplash();

if (import.meta.env.DEV) {
  window.addEventListener("keydown", (e) => {
    if (e.ctrlKey && e.code === "KeyR") location.reload();
  });
}
