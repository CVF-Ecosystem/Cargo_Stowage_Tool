import { build, defineConfig, normalizePath, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

function offlineReportBundle(): Plugin {
  const id = "virtual:cargo-offline-bundle";
  let root: string;
  return {
    name: "cargo-offline-report",
    configResolved(config) { root = config.root; },
    resolveId(source) { if (source === id) return "\0" + id; },
    async load(source) {
      if (source !== "\0" + id) return;
      const entry = root + "/src/offline/viewer.ts";
      const licensePath = root + "/node_modules/three/LICENSE";
      const built = await build({
        root, configFile: false, publicDir: false, logLevel: "warn",
        build: {
          write: false, target: "es2022", minify: "esbuild",
          lib: { entry, name: "CargoOfflineReport", formats: ["iife"] },
          rollupOptions: { output: { inlineDynamicImports: true } },
        },
      });
      const result = Array.isArray(built) ? built[0] : built;
      if (!("output" in result)) throw new Error("Expected an offline library build");
      const [chunk] = result.output;
      if (result.output.length !== 1 || chunk.type !== "chunk" || chunk.imports.length || chunk.dynamicImports.length)
        throw new Error("Offline report must contain a single self-contained script");
      const modules = Object.keys(chunk.modules);
      for (const module of modules) this.addWatchFile(module);
      const sources = modules.map(module => normalizePath(module).replace(normalizePath(root) + "/", ""));
      this.info("Offline IIFE modules: " + sources.join(", "));
      this.addWatchFile(licensePath);
      const script = chunk.code.replace(/\r\n?/g, "\n");
      if (script.includes("<!--") || /<\/script[\s/>]/i.test(script)) throw new Error("Offline script cannot be embedded in HTML");
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(script));
      const sha256 = btoa(String.fromCharCode(...new Uint8Array(digest)));
      return `import license from "/node_modules/three/LICENSE?raw";
        export default { ...${JSON.stringify({ script, sha256 })}, license };`;
    },
  };
}

export default defineConfig({
  plugins: [react(), offlineReportBundle()],
  server: { proxy: { "/api": "http://127.0.0.1:8765" } },
  build: { rollupOptions: { output: { manualChunks: { three: ["three"] } } } },
});
