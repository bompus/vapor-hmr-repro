import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const mode = process.env.REPRO_MODE || "stock";

/**
 * REPRO_MODE:
 * - stock: no aliases — soft HMR works
 * - dual: alias only `vue` → shim that mixes package DOM + deep-path core +
 *   raw vapor, while main imports createVaporApp from bare `@vue/runtime-vapor`
 *   (prebundled against package `@vue/runtime-core`). Two `currentInstance`s.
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
      : undefined,
});
