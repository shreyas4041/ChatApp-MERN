import React from "react";
import ReactDOM from "react-dom/client";
import { Provider } from "react-redux";
import store from "./redux/store";
import App from "./App";
import { I18nProvider } from "./i18n";
import { initPwaSupport } from "./utils/pwa";
import "./index.css"; // Optional global styles
import process from "process";
window.process = process; // Make process available globally in the browser
initPwaSupport();
const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <React.StrictMode>
    <Provider store={store}>
      <I18nProvider>
        <App />
      </I18nProvider>
    </Provider>
  </React.StrictMode>
);
