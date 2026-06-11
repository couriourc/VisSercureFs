import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { blockPageReload } from "@/lib/blockShortcuts";
import "./index.css";

blockPageReload();

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
