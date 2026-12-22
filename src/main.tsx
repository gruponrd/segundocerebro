import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./styles/tokens.css";
import "./styles/app.css";
import "./styles/proposal-b.css";
import "./styles/visual.css";
import "./app/proposal";

createRoot(document.getElementById("root")!).render(<App />);
