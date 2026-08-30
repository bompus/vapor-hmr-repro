import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const mode = process.env.REPRO_MODE || "stock";

/**
 * REPRO_MODE:
 * - stock: no aliases — soft HMR works
 * - dual: alias only `vue` → shim that re-exports raw vapor dist while main
 *   still imports createVaporApp from bare `@vue/runtime-vapor` (Vite prebundle).
 *   Two runtimes → soft HMR no-op (unsupported; see vuejs/core#15369)
 * - pinned: alias `vue` → package subpath `vue/dist/vue.runtime.esm-bundler.js`
 *   (already re-exports vapor) + optimizeDeps.exclude — single graph, soft HMR works
 */
export default defineConfig({
  plugins: [vue({ features: { vapor: true } })],
  server: {
    port: 5188,
    strictPort: true,
    // Reliable file events for automated HMR probes (Windows / CI).
    watch: { usePolling: true, interval: 100 },
  },
  resolve:
    mode === "dual"
      ? {
          alias: {
            vue: resolve(root, "vue-entry-shim.js"),
          },
        }
      : mode === "pinned"
        ? {
            alias: {
              // Package subpath — same pattern as a real app pin; avoid absolute
              // node_modules/... paths (clearer, relocatable).
              vue: "vue/dist/vue.runtime.esm-bundler.js",
            },
          }
        : undefined,
  optimizeDeps:
    mode === "pinned"
      ? {
          exclude: [
            "vue",
            "@vue/runtime-dom",
            "@vue/runtime-core",
            "@vue/runtime-vapor",
            "@vue/reactivity",
            "@vue/shared",
          ],
        }
      : undefined,
});
