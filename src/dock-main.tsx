import React from "react";
import ReactDOM from "react-dom/client";
import Dock from "./Dock";
import { initI18n } from "./i18n";
import { installTapSounds } from "./sounds";
import "./Dock.css";

document.addEventListener("contextmenu", (e) => e.preventDefault());

initI18n();
installTapSounds();

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
	<React.StrictMode>
		<Dock />
	</React.StrictMode>
);
