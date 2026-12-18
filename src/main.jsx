import { StrictMode } from 'react';
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import AuthProvider from "./shared/auth/AuthProvider.jsx";
import App from './App.jsx'
import "./shared/assets/css/eportal.css";

import "bootstrap/dist/js/bootstrap.bundle.min.js";
import "./shared/assets/icons/tabler-icons/tabler-icons.min.css";
import "primereact/resources/primereact.min.css";
import "primeicons/primeicons.css";
import "primereact/resources/themes/lara-light-blue/theme.css";
import "./shared/assets/icons/feather/css/iconfont.css";
import "./shared/assets/css/feather.css";
import "bootstrap/dist/css/bootstrap.min.css";
import "./customStyle.scss";
import "@fortawesome/fontawesome-free/css/all.min.css";

import "../node_modules/sweetalert2/dist/sweetalert2.min.css";
import "./shared/assets/css/sweetalert.css";
import "./shared/assets/css/portal.css";

import { Provider } from "react-redux";
import ErrorBoundary from "./shared/components/ErrorBoundary";
import { store } from "./app/store.js";
import { installModalAutoFocus } from "./shared/utils/modalAutoFocus";

// Keyboard use: every modal opens with the cursor in its first field.
installModalAutoFocus();

// After a deploy, a tab opened before it still runs the old build, whose screen files
// (assets/*-hash.js) are gone from the server: opening such a screen failed. Reload the
// page once to get the new build (at most once a minute, so a real network fault cannot
// make the page reload over and over).
window.addEventListener("vite:preloadError", (event) => {
    let last = 0;
    try { last = Number(sessionStorage.getItem("sdlhub:reloadedForNewBuild") || 0); } catch { /* storage blocked */ }
    if (Date.now() - last < 60000) return; // already reloaded: show the error instead
    event.preventDefault();
    try { sessionStorage.setItem("sdlhub:reloadedForNewBuild", String(Date.now())); } catch { /* storage blocked */ }
    window.location.reload();
});

ReactDOM.createRoot(document.getElementById("root")).render(
    <StrictMode>
        {/* Last resort for errors outside the page area (header, menu, login). */}
        <ErrorBoundary variant="app">
            <BrowserRouter>
                <Provider store={store}>
                    <AuthProvider>
                        <App />
                    </AuthProvider>
                </Provider>
            </BrowserRouter>
        </ErrorBoundary>
    </StrictMode>,
);
