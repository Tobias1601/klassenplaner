import { render } from "preact";
import { App } from "./ui/App";
import { starten } from "./start";
import "./ui/stil.css";

render(<App />, document.getElementById("app")!);
void starten();
