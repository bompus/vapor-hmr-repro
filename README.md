# vapor-hmr-repro

Minimal Vite + Vue **Vapor** repro for soft HMR behavior.

## Versions

- `vue@3.6.0-rc.6`
- `vite@8.2.2`
- `@vitejs/plugin-vue@6.0.8` with `{ features: { vapor: true } }`

## Quick probe

```bash
bun install
bun run probe:hmr          # stock → soft HMR updates DOM
bun run probe:hmr:dual     # custom `vue` alias → soft HMR does not update
```

Each `probe:hmr:dual` run clears `node_modules/.vite` first (a cache warmed under
`stock` can mask the dual failure). Vite `server.watch.usePolling` is enabled so
automated probes see file changes on Windows.

### Results (Windows, 2026-08-28)

| Mode | Mount | Soft HMR updates `hmr-marker-v*` | Notes |
|------|-------|----------------------------------|-------|
| `stock` | yes | **yes** | `createVaporApp` from `@vue/runtime-vapor`; SFC helpers from optimized `vue` |
| `dual` (cold `.vite`) | yes | **no** | `vue` → `vue-entry-shim.js` (raw vapor + deep-path core); main still uses prebundled `@vue/runtime-vapor` |

## Why `dual` matters

Vapor SFCs compiled by `@vitejs/plugin-vue` import helpers (`applyTextModel`, `defineVaporComponent`, …) from `vue`.

`createVaporApp` is **not** exported from the main `vue` runtime build today, so apps import it from `@vue/runtime-vapor`.

If anything aliases `vue` to a module that re-exports the **raw** `runtime-vapor` ESM (common when shimming for extensions / tests), Vite can keep a **prebundled** `@vue/runtime-vapor` for `main.ts` while SFCs talk to a **second** vapor graph. Soft HMR then fails to refresh component state (this repro), and in heavier graphs we have also seen:

`TypeError: Cannot read properties of null (reading 'isMounted')` in `ensureMounted` / `applyTextModel`.

## Ask for upstream

1. Export `createVaporApp` (and vapor SFC helpers) from the same `vue` entry SFCs already use, **or** make `@vitejs/plugin-vue` import vapor helpers from `@vue/runtime-vapor` consistently with app bootstrap.
2. Document the dual-graph footgun for Vapor + Vite aliases / `optimizeDeps`.
3. Optional: detect mismatched vapor/`currentInstance` graphs in dev and warn.

Related: [vuejs/core#14416](https://github.com/vuejs/core/issues/14416), [vuejs/core#13687](https://github.com/vuejs/core/issues/13687).
