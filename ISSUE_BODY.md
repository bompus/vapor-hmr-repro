### Vue version

3.6.0-rc.6

### Link to minimal reproduction

https://github.com/bompus/vapor-hmr-repro

### Steps to reproduce

1. Clone the reproduction repository.
2. `bun install` (or `npm i` / `pnpm i`).
3. Soft HMR **works** (control):

```bash
bun run probe:hmr
# expect softHmrUpdated: true
```

4. Soft HMR **fails** under a custom `vue` alias that re-exports raw `@vue/runtime-vapor` while `main` still imports `createVaporApp` from bare `@vue/runtime-vapor` (Vite prebundle):

```bash
bun run probe:hmr:dual
# expect softHmrUpdated: false (mount still succeeds; label stuck at hmr-marker-v1)
```

Each probe clears `node_modules/.vite` first — a warm cache from `stock` can mask the dual failure.

Manual: `REPRO_MODE=dual bunx vite --port 5188`, open the app, edit `src/App.vue` `hmr-marker-v1` → `v2`, observe the heading not updating without a full reload.

### What is expected?

Either:

1. Soft HMR continues to work when apps must alias / shim `vue` (Chrome extensions, test runners, etc.), **or**
2. A single canonical import path so `createVaporApp` and SFC vapor helpers (`applyTextModel`, …) always share one module graph — with a clear warning if they do not.

Today SFCs resolve vapor helpers via `vue` (see Vite-transformed imports), but `createVaporApp` is not on `vue`'s runtime ESM entry and must come from `@vue/runtime-vapor`. That split is easy to desync under aliases.

### What is actually happening?

- **stock** (`REPRO_MODE=stock`): soft HMR updates the DOM marker.
- **dual** (`REPRO_MODE=dual`): app mounts, but soft HMR does **not** update the marker (probe: `softHmrUpdated: false`).

In a larger Chrome MV3 + WXT setup with a similar dual graph we also observed:

`TypeError: Cannot read properties of null (reading 'isMounted')` at `ensureMounted` → `applyTextModel` (stack mixing `.vite/deps/@vue_runtime-vapor.js` with raw `runtime-vapor.esm-bundler.js`).

### System Info

```shell
Vue: 3.6.0-rc.6
Vite: 8.2.2
@vitejs/plugin-vue: 6.0.8 (features.vapor: true)
OS: Windows 10
```

### Any additional comments?

This is **not** a request to merge any particular project shim. Goal is DX for Vapor adoption: one graph for bootstrap + SFC helpers + HMR.

Happy to adjust the repro (e.g. StackBlitz) or move this to `vitejs/vite-plugin-vue` if maintainers prefer.

Related:

- https://github.com/vuejs/core/issues/14416 (export runtime-vapor / packaging)
- https://github.com/vuejs/core/issues/13687 (Vapor roadmap / ecosystem)
