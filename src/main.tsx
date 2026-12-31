import { createRoot } from "react-dom/client";
import "@fontsource/barlow/latin-400.css";
import "@fontsource/barlow/latin-500.css";
import "@fontsource/barlow/latin-600.css";
import "@fontsource/barlow/latin-700.css";
import "@fontsource/barlow-condensed/latin-600.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "@fontsource/barlow-condensed/latin-700-italic.css";
import "./style.css";
import { CasaApp } from "@/components/casa/casa-app";
import { api, load } from "./local-api";

createRoot(document.getElementById("root")!).render(
  <CasaApp initial={load()} api={api} mode="demo" note="Casa de ejemplo con luces simuladas. Lo que cambies se guarda en este navegador." />,
);
