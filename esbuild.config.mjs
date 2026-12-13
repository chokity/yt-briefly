import * as esbuild from "esbuild";
import { cpSync, mkdirSync, rmSync } from "node:fs";
import process from "node:process";

/** @type {boolean} */
const watch = process.argv.includes("--watch");

rmSync("dist", { recursive: true, force: true });
mkdirSync("dist", { recursive: true });
cpSync("manifest.json", "dist/manifest.json");
cpSync("src/static", "dist", { recursive: true });

/** @type {import("esbuild").BuildOptions} */
const options = {
  entryPoints: {
    background: "src/background/index.ts",
    content: "src/content/index.ts",
    options: "src/options/options.ts",
    history: "src/history/history.ts",
  },
  outdir: "dist",
  bundle: true,
  format: "iife",
  platform: "browser",
  target: ["firefox128"],
  sourcemap: watch ? "inline" : false,
  minify: !watch,
  logLevel: "info",
};

if (watch) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
} else {
  await esbuild.build(options);
}
