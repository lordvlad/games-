import { render } from "preact";
import { App } from "./App";
import "./styles.css";

render(<App />, document.getElementById("app")!);

// Inside the APK the WebView serves the assets itself, so no service worker there.
if ("serviceWorker" in navigator && !(window as any).AndroidBridge) navigator.serviceWorker.register("sw.js").catch(() => {});
