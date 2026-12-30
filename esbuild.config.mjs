import esbuild from "esbuild";

const production = process.argv.includes("production");

await esbuild.build({
  entryPoints: ["src/main.ts"],
  outfile: "main.js",
  bundle: true,
  format: "cjs",
  platform: "browser",
  target: "es2022",
  minify: production,
  sourcemap: production ? false : "inline",
  external: [
    "obsidian",
    "@codemirror/view",
    "@codemirror/state",
    "@codemirror/language",
    "@lezer/common",
    "@lezer/highlight",
    "electron",
    "child_process",
    "fs",
    "path",
  ],
});
