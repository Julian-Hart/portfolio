import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/press-start-2p";
import "./styles.css";
import App from "./App";

// A small tile of random grain for the page-wide static overlay. Mostly dark
// specks with fainter light ones, so the grain shows without lifting the blacks.
function makeNoiseTile() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(128, 128);
  for (let i = 0; i < img.data.length; i += 4) {
    const light = Math.random() < 0.35;
    const v = light ? 255 : 0;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = Math.random() * (light ? 22 : 70);
  }
  ctx.putImageData(img, 0, 0);
  document.documentElement.style.setProperty("--noise", `url(${c.toDataURL()})`);
}
makeNoiseTile();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
