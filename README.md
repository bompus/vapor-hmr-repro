# vapor-hmr-repro

Minimal Vite + Vue **Vapor** repro for soft HMR + module-graph footguns.

Upstream: [vuejs/core#15369](https://github.com/vuejs/core/issues/15369) — **closed as not planned**. Soft HMR failure under `dual` is an unsupported **duplicate Vue runtime** setup, not a core HMR bug.

## Versions

- `vue@3.6.0-rc.6`
- `vite@8.2.2`
- `@vitejs/plugin-vue@6.0.8` with `{ features: { vapor: true } }`

## Quick probe

```bash
bun install
bun run probe:hmr           # stock  → soft HMR updates DOM
bun run probe:hmr:dual      # dual   → soft HMR does not update (unsupported)
bun run probe:hmr:pinned    # pinned → soft HMR updates (correct alias pattern)
```

`probe:hmr:dual` / `probe:hmr:pinned` clear `node_modules/.vite` first (a cache warmed under `stock` can mask graph differences). Vite `server.watch.usePolling` is enabled so automated probes see file changes on Windows.

### Results (Windows, 2026-08-28 / 2026-08-29)

| Mode | Mount | Soft HMR updates `hmr-marker-v*` | Notes |
|------|-------|----------------------------------|-------|
| `stock` | yes | **yes** | No aliases; package exports resolve normally |
| `dual` (cold `.vite`) | yes | **no** | `vue` → `vue-entry-shim.js` (raw vapor dist) while `createVaporApp` comes from prebundled `@vue/runtime-vapor` → **two runtimes** |
| `pinned` | yes | **yes** | `vue` → `vue/dist/vue.runtime.esm-bundler.js` + `optimizeDeps.exclude` for Vue pkgs → **one graph** |

## Why `dual` fails (maintainer diagnosis)

From [edison1105 on #15369](https://github.com/vuejs/core/issues/15369#issuecomment-5465632730):

- Bootstrap uses Vite-prebundled `@vue/runtime-vapor`.
- The `vue` shim re-exports **raw** dist files (including a separate `runtime-core`).
- Each runtime owns its own component / HMR state; the later core overwrites `globalThis.__VUE_HMR_RUNTIME__`, so reload becomes a no-op.
- Vue requires a **single** runtime instance.

`vue@3.6.0-rc.6`’s browser bundler entry (`vue.runtime.esm-bundler.js`) already re-exports `@vue/runtime-vapor` (including `createVaporApp`). Prefer that entry over a custom re-export shim.

## Correct local pattern (`pinned`)

If you must alias `vue` (e.g. Vitest hits the `node` export with no vapor):

1. Alias with the **package subpath** `vue/dist/vue.runtime.esm-bundler.js` (not an absolute `node_modules/...` path, and not a homemade `export * from '@vue/runtime-vapor'` shim).
2. Keep `vue`, `@vue/runtime-core`, `@vue/runtime-dom`, `@vue/runtime-vapor` on the **same** module graph.
3. Do **not** mix raw `node_modules/.../dist/*.js` with Vite-prebundled `.vite/deps` copies — use `optimizeDeps.exclude` (and/or consistent aliases) so only one copy loads.

Aliases alone are not enough: Vite can still prebundle bare `@vue/runtime-vapor` into `.vite/deps` while SFCs talk to a raw/aliased copy.

## Historical ask (superseded)

Earlier this README asked upstream to export `createVaporApp` from `vue` or to make plugin-vue import vapor helpers from `@vue/runtime-vapor` consistently. The bundler entry already re-exports vapor; the remaining footgun is **duplicate runtimes from aliases**, which is app/config responsibility.

Related: [vuejs/core#14416](https://github.com/vuejs/core/issues/14416), [vuejs/core#13687](https://github.com/vuejs/core/issues/13687).
