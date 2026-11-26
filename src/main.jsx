import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./index.css";

// NOTE: no <React.StrictMode> wrapper: the WebGL scene owns long-lived
// simulation objects that must be created exactly once.
createRoot(document.getElementById("root")).render(<App />);
