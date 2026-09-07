import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const root = path.resolve(process.argv[2] ?? "xhs-dist");
const errors = [];
const warnings = [];
const allowedExtensions = new Set([
  ".html",
  ".css",
  ".js",
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".svg",
  ".woff",
  ".woff2",
  ".json",
]);

function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const filename = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(filename) : [filename];
  });
}

function fail(condition, message) {
  if (condition) errors.push(message);
}

if (!existsSync(root) || !statSync(root).isDirectory()) {
  console.error(`ERROR: missing artifact directory ${root}`);
  process.exit(1);
}

const files = walk(root);
const relativeFiles = files.map((filename) =>
  path.relative(root, filename).replaceAll("\\", "/"),
);
const indexFiles = relativeFiles.filter((filename) => filename.endsWith("index.html"));
fail(indexFiles.length !== 1 || indexFiles[0] !== "index.html", "index.html must be the only entry and must be at zip root");

for (const filename of relativeFiles) {
  fail(!allowedExtensions.has(path.extname(filename).toLowerCase()), `unsupported file type: ${filename}`);
  fail(filename.endsWith(".map"), `source map is forbidden: ${filename}`);
}

const html = readFileSync(path.join(root, "index.html"), "utf8");
const js = readFileSync(path.join(root, "assets/app.js"), "utf8");
const css = readFileSync(path.join(root, "assets/style.css"), "utf8");

fail(!/^<!doctype html>/i.test(html), "missing doctype");
fail(!/<html\s+lang="zh-CN"/i.test(html), "missing zh-CN language");
fail(!/charset="?UTF-8/i.test(html), "missing UTF-8 charset");
fail(!/width=device-width/.test(html) || !/initial-scale=1\.0/.test(html) || !/viewport-fit=cover/.test(html), "viewport is incomplete");
fail(/<base\b/i.test(html), "base element is forbidden");
fail(/<iframe\b|<object\b/i.test(html), "iframe/object is forbidden");
fail(/<script\b(?![^>]*\bsrc=)[^>]*>/i.test(html), "inline script is forbidden");
fail(/\son[a-z]+\s*=/i.test(html), "inline event handler is forbidden");
fail(/type\s*=\s*["']module["']/i.test(html), "module script is forbidden");
fail(/(?:src|href)\s*=\s*["'](?:https?:|\/)/i.test(html), "HTML resource must use a local relative path");
fail(/url\(\s*["']?https?:/i.test(css), "CSS external resource is forbidden");
fail(!/<script\s+src="\.\/assets\/app\.js"><\/script>/i.test(html), "classic app script is missing");
fail(!/<link\s+rel="stylesheet"\s+href="\.\/assets\/style\.css"/i.test(html), "local stylesheet is missing");

for (const match of html.matchAll(/(?:src|href)="(\.[^"]+)"/g)) {
  const resolved = path.resolve(root, match[1]);
  fail(!resolved.startsWith(root + path.sep) || !existsSync(resolved), `missing referenced resource: ${match[1]}`);
}

const forbiddenPatterns = [
  [/\bfetch\s*\(/, "fetch"],
  [/XMLHttpRequest/, "XMLHttpRequest"],
  [/new\s+WebSocket\s*\(/, "WebSocket"],
  [/new\s+EventSource\s*\(/, "EventSource"],
  [/new\s+RTCPeerConnection\s*\(/, "WebRTC"],
  [/navigator\.geolocation/, "geolocation"],
  [/navigator\.clipboard/, "clipboard"],
  [/navigator\.(?:bluetooth|usb|hid|serial)/, "hardware connection"],
  [/navigator\.(?:getBattery|connection|credentials|locks)/, "restricted device API"],
  [/navigator\.mediaDevices\.(?:enumerateDevices|getDisplayMedia)/, "restricted media API"],
  [/navigator\.storage\.persist/, "persistent storage"],
  [/serviceWorker/, "service worker"],
  [/new\s+(?:Shared)?Worker\s*\(/, "worker"],
  [/new\s+(?:Accelerometer|Gyroscope|Magnetometer)\s*\(/, "sensor"],
  [/DeviceMotionEvent|DeviceOrientationEvent/, "motion/orientation sensor"],
  [/(?:requestFullscreen|webkitRequestFullscreen)/, "fullscreen API"],
  [/\beval\s*\(|new\s+Function\s*\(/, "dynamic code"],
  [/WebAssembly/, "WebAssembly"],
  [/window\.(?:open|prompt)\s*\(/, "new window/prompt"],
  [/location\.(?:href\s*=(?!=)|assign\s*\()/, "external navigation"],
  [/\bimport\s*\(/, "dynamic import"],
  [/\.at\s*\(/, "Array.at"],
  [/\.roundRect\s*\(/, "Canvas roundRect"],
];

for (const [pattern, label] of forbiddenPatterns) {
  fail(pattern.test(js), `forbidden or unsupported JavaScript remains: ${label}`);
}

fail(/(?:data:[^;,]+;base64,)/i.test(html + css + js), "embedded Base64 resource remains");
fail(/sourceMappingURL/.test(js + css), "source map reference remains");
fail(!/grid-row-gap:\s*(?:0)?\.7rem/.test(css), "Chrome 61 Grid gap fallback is missing");
fail(!/--app-height/.test(css) || !/--safe-area-inset-bottom/.test(css), "viewport/safe-area fallback is missing");
fail(!/^\(function\(\)/.test(js), "app.js is not an IIFE classic-script bundle");

const textBytes = files
  .filter((filename) => /\.(?:html|css|js|json)$/i.test(filename))
  .reduce((sum, filename) => sum + statSync(filename).size, 0);
if (textBytes > 5 * 1024 * 1024) warnings.push("text files exceed 5 MiB");

if (errors.length) {
  for (const error of errors) console.error(`ERROR: ${error}`);
  process.exit(1);
}

for (const warning of warnings) console.warn(`WARN: ${warning}`);
console.log(`PASS: ${relativeFiles.length} files; offline/classic-script/Chrome 61 gates passed; ${warnings.length} warning(s)`);
