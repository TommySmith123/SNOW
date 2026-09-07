import { copyFileSync, cpSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const directory = path.dirname(fileURLToPath(import.meta.url));
const outputDirectory = path.resolve(directory, "xhs-dist");
const xhsPlatform = path.resolve(directory, "src/xhs-platform.ts");

function xhsPlatformPlugin(): Plugin {
  return {
    name: "shushu-xhs-platform",
    enforce: "pre",
    resolveId(source, importer) {
      if (
        source === "./platform" &&
        importer?.replaceAll("\\", "/").endsWith("/web/app/game/SnowGame.tsx")
      ) {
        return xhsPlatform;
      }
      return null;
    },
  };
}

function xhsOfflineShellPlugin(): Plugin {
  return {
    name: "shushu-xhs-offline-shell",
    closeBundle() {
      mkdirSync(outputDirectory, { recursive: true });
      copyFileSync(
        path.resolve(directory, "xhs/index.html"),
        path.resolve(outputDirectory, "index.html"),
      );
      cpSync(
        path.resolve(directory, "../web/public/pets"),
        path.resolve(outputDirectory, "pets"),
        { recursive: true },
      );
    },
  };
}

export default defineConfig({
  root: directory,
  publicDir: false,
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
    "navigator.connection": "undefined",
  },
  plugins: [xhsPlatformPlugin(), react(), xhsOfflineShellPlugin()],
  resolve: {
    dedupe: ["react", "react-dom"],
  },
  build: {
    target: ["es2017", "chrome61"],
    outDir: outputDirectory,
    emptyOutDir: true,
    sourcemap: false,
    minify: "esbuild",
    cssCodeSplit: false,
    lib: {
      entry: path.resolve(directory, "src/xhs-main.tsx"),
      name: "ShushuSnowlineMiniTool",
      formats: ["iife"],
      fileName: () => "assets/app.js",
      cssFileName: "assets/style",
    },
  },
});
