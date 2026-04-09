import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import { VideoProvider } from "./context/VideoContext";

createRoot(document.getElementById("root")!).render(
  <VideoProvider>
    <App />
  </VideoProvider>
);
