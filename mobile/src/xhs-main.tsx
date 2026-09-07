import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { SnowGame } from "../../web/app/game/SnowGame";
import "../../web/app/globals.css";
import "./mobile.css";
import "./xhs-compat.css";

function supportsFlexGap() {
  const flex = document.createElement("div");
  flex.style.position = "absolute";
  flex.style.visibility = "hidden";
  flex.style.display = "flex";
  flex.style.flexDirection = "column";
  flex.style.rowGap = "1px";
  flex.appendChild(document.createElement("div"));
  flex.appendChild(document.createElement("div"));
  document.body.appendChild(flex);
  const supported = flex.scrollHeight === 1;
  if (flex.parentNode) flex.parentNode.removeChild(flex);
  return supported;
}

function updateViewportHeight() {
  const viewport = window.visualViewport;
  const height = viewport ? viewport.height : window.innerHeight;
  document.documentElement.style.setProperty("--app-height", `${height}px`);
}

document.body.classList.add("native-mobile", "xhs-mini-tool");
if (supportsFlexGap()) document.documentElement.classList.add("supports-flex-gap");
updateViewportHeight();
window.addEventListener("resize", updateViewportHeight);
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", updateViewportHeight);
}

const root = document.getElementById("root");
if (!root) throw new Error("Missing XHS mini tool root element.");

createRoot(root).render(
  <StrictMode>
    <SnowGame />
  </StrictMode>,
);
