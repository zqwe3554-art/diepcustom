import { defineConfig } from "tsup";

export default defineConfig({
    entry: ["src/Runtime/OfflineEntry.ts"],
    format: ["esm"],
    platform: "browser",
    target: "es2021",
    outDir: "client/offline",
    clean: false,
    splitting: false,
    sourcemap: true,
    minify: false,
    skipNodeModulesBundle: true,
    define: {
        "process.env.NODE_ENV": JSON.stringify("production"),
        "process.env": JSON.stringify({})
    }
});
